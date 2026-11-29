package middleware

import (
	"fmt"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

// ClientIP safely extracts the caller's IP address, respecting Cloudflare and reverse proxies.
func ClientIP(r *http.Request) string {
	if cfIP := strings.TrimSpace(r.Header.Get("CF-Connecting-IP")); cfIP != "" {
		return cfIP
	}
	if realIP := strings.TrimSpace(r.Header.Get("X-Real-IP")); realIP != "" {
		return realIP
	}
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		if first := strings.TrimSpace(parts[0]); first != "" {
			return first
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}
	return r.RemoteAddr
}

type rateBucket struct {
	count   int
	resetAt time.Time
}

// RateLimiter is a lightweight, zero-dependency in-memory fixed-window rate limiter per IP.
type RateLimiter struct {
	mu       sync.Mutex
	buckets  map[string]*rateBucket
	limit    int
	window   time.Duration
	message  string
	maxItems int
}

// NewRateLimiter creates a per-IP rate limiter with background stale-entry cleanup.
func NewRateLimiter(limit int, window time.Duration, message string) *RateLimiter {
	if message == "" {
		message = "Слишком много запросов. Пожалуйста, подождите немного."
	}
	rl := &RateLimiter{
		buckets:  make(map[string]*rateBucket, 256),
		limit:    limit,
		window:   window,
		message:  message,
		maxItems: 50000,
	}

	// Periodic cleanup to keep memory footprint tiny on low-RAM VPS
	go func() {
		ticker := time.NewTicker(5 * time.Minute)
		defer ticker.Stop()
		for range ticker.C {
			rl.cleanup()
		}
	}()

	return rl
}

func (rl *RateLimiter) cleanup() {
	now := time.Now()
	rl.mu.Lock()
	defer rl.mu.Unlock()
	for ip, b := range rl.buckets {
		if now.After(b.resetAt) {
			delete(rl.buckets, ip)
		}
	}
}

func (rl *RateLimiter) Allow(ip string) (bool, time.Duration) {
	now := time.Now()
	rl.mu.Lock()
	defer rl.mu.Unlock()

	// Guard against memory exhaustion under randomized spoofed-IP floods
	if len(rl.buckets) >= rl.maxItems {
		for k, v := range rl.buckets {
			if now.After(v.resetAt) {
				delete(rl.buckets, k)
			}
		}
		if len(rl.buckets) >= rl.maxItems {
			rl.buckets = make(map[string]*rateBucket, 256)
		}
	}

	b, exists := rl.buckets[ip]
	if !exists || now.After(b.resetAt) {
		rl.buckets[ip] = &rateBucket{
			count:   1,
			resetAt: now.Add(rl.window),
		}
		return true, 0
	}

	if b.count >= rl.limit {
		retryAfter := time.Until(b.resetAt)
		if retryAfter < time.Second {
			retryAfter = time.Second
		}
		return false, retryAfter
	}

	b.count++
	return true, 0
}

// Middleware returns a chi-compatible HTTP middleware enforcing this rate limit.
func (rl *RateLimiter) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := ClientIP(r)
		allowed, retryAfter := rl.Allow(ip)
		if !allowed {
			secs := int(retryAfter.Seconds())
			if secs < 1 {
				secs = 1
			}
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.Header().Set("Retry-After", fmt.Sprintf("%d", secs))
			w.WriteHeader(http.StatusTooManyRequests)
			_, _ = fmt.Fprintf(w, `{"success":false,"error":%q,"retryAfterSeconds":%d}`, rl.message, secs)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// MaxBodyBytes wraps r.Body with http.MaxBytesReader to protect VPS RAM from oversized payloads.
func MaxBodyBytes(maxBytes int64) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Body != nil && (r.Method == http.MethodPost || r.Method == http.MethodPut || r.Method == http.MethodPatch) {
				r.Body = http.MaxBytesReader(w, r.Body, maxBytes)
			}
			next.ServeHTTP(w, r)
		})
	}
}

var blockedPathPrefixes = []string{
	"/wp-admin",
	"/wp-login",
	"/wp-content",
	"/wp-includes",
	"/wordpress",
	"/phpmyadmin",
	"/pma",
	"/myadmin",
	"/adminer",
	"/cgi-bin/",
	"/vendor/phpunit",
	"/boaform",
	"/actuator/",
	"/.env",
	"/.git",
	"/.svn",
	"/.hg",
	"/.aws",
	"/.ssh",
	"/.docker",
	"/.htaccess",
	"/.htpasswd",
	"/.ds_store",
}

var blockedPathSuffixes = []string{
	".php",
	".phtml",
	".asp",
	".aspx",
	".jsp",
	".cgi",
	".bak",
	".sql",
	".env",
	".ini",
	".swp",
}

var blockedPayloadSubstrings = []string{
	"../",
	"..\\",
	"/etc/passwd",
	"/etc/shadow",
	"/proc/self",
	"cmd.exe",
	"powershell",
	"union select",
	"union all select",
	"information_schema",
	"sleep(",
	"benchmark(",
	"waitfor delay",
	"<script",
	"javascript:",
	"onerror=",
	"onload=",
	"base64_decode(",
}

// MicroWAF drops common automated vulnerability scanners, path traversal, and SQLi/XSS probes
// with near-zero CPU/RAM overhead before they ever touch the SPA router or SQLite.
func MicroWAF(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rawPath := strings.ToLower(r.URL.Path)

		// Never block RFC 8615 /.well-known/ routes
		if !strings.HasPrefix(rawPath, "/.well-known/") {
			for _, prefix := range blockedPathPrefixes {
				if strings.HasPrefix(rawPath, prefix) {
					w.WriteHeader(http.StatusForbidden)
					return
				}
			}
			for _, suffix := range blockedPathSuffixes {
				if strings.HasSuffix(rawPath, suffix) {
					w.WriteHeader(http.StatusForbidden)
					return
				}
			}
		}

		// Inspect decoded path + query string for obvious traversal / SQLi / XSS probes
		decodedPath, _ := url.PathUnescape(r.URL.Path)
		decodedQuery, _ := url.QueryUnescape(r.URL.RawQuery)
		combined := strings.ToLower(r.URL.Path + " " + decodedPath + " " + r.URL.RawQuery + " " + decodedQuery)

		for _, sig := range blockedPayloadSubstrings {
			if strings.Contains(combined, sig) {
				w.WriteHeader(http.StatusForbidden)
				return
			}
		}

		next.ServeHTTP(w, r)
	})
}
