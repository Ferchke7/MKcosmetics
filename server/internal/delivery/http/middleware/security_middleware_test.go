package middleware

import (
	"bytes"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestMicroWAF(t *testing.T) {
	okHandler := MicroWAF(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	blockedURLs := []string{
		"/wp-login.php",
		"/wp-admin/install.php",
		"/.env",
		"/.git/config",
		"/phpmyadmin/index.php",
		"/backup.sql",
		"/catalog?q=1%20UNION%20SELECT%20*%20FROM%20users",
		"/product/../../etc/passwd",
		"/catalog?q=%3Cscript%3Ealert(1)%3C/script%3E",
	}

	for _, u := range blockedURLs {
		req := httptest.NewRequest(http.MethodGet, u, nil)
		rec := httptest.NewRecorder()
		okHandler.ServeHTTP(rec, req)
		if rec.Code != http.StatusForbidden {
			t.Errorf("expected 403 for malicious URL %q, got %d", u, rec.Code)
		}
	}

	allowedURLs := []string{
		"/",
		"/catalog",
		"/catalog?brand=SU%3AM37",
		"/catalog?categorySlug=krema-588144",
		"/product/the-whoo-clarifyng-cleancer-oil-200ml-300-g-17048197",
		"/.well-known/security.txt",
		"/.well-known/traffic-advice",
		"/api/catalog/products?pageSize=24",
	}

	for _, u := range allowedURLs {
		req := httptest.NewRequest(http.MethodGet, u, nil)
		rec := httptest.NewRecorder()
		okHandler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Errorf("expected 200 for legitimate URL %q, got %d", u, rec.Code)
		}
	}
}

func TestRateLimiter(t *testing.T) {
	rl := NewRateLimiter(3, time.Minute, "Too many requests")
	h := rl.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	for i := 1; i <= 3; i++ {
		req := httptest.NewRequest(http.MethodPost, "/api/auth/login", nil)
		req.RemoteAddr = "203.0.113.10:12345"
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("attempt %d: expected 200, got %d", i, rec.Code)
		}
	}

	// 4th attempt should be rate-limited
	req := httptest.NewRequest(http.MethodPost, "/api/auth/login", nil)
	req.RemoteAddr = "203.0.113.10:12345"
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("attempt 4: expected 429, got %d", rec.Code)
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Errorf("expected Retry-After header on 429 response")
	}

	// Different IP should still be allowed
	reqOther := httptest.NewRequest(http.MethodPost, "/api/auth/login", nil)
	reqOther.RemoteAddr = "203.0.113.99:54321"
	recOther := httptest.NewRecorder()
	h.ServeHTTP(recOther, reqOther)
	if recOther.Code != http.StatusOK {
		t.Fatalf("other IP: expected 200, got %d", recOther.Code)
	}
}

func TestMaxBodyBytes(t *testing.T) {
	h := MaxBodyBytes(16)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, err := io.ReadAll(r.Body)
		if err != nil {
			http.Error(w, "too large", http.StatusRequestEntityTooLarge)
			return
		}
		w.WriteHeader(http.StatusOK)
	}))

	reqSmall := httptest.NewRequest(http.MethodPost, "/api/orders", bytes.NewReader([]byte("small")))
	recSmall := httptest.NewRecorder()
	h.ServeHTTP(recSmall, reqSmall)
	if recSmall.Code != http.StatusOK {
		t.Fatalf("expected 200 for small body, got %d", recSmall.Code)
	}

	reqBig := httptest.NewRequest(http.MethodPost, "/api/orders", bytes.NewReader(bytes.Repeat([]byte("a"), 100)))
	recBig := httptest.NewRecorder()
	h.ServeHTTP(recBig, reqBig)
	if recBig.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("expected 413 for oversized body, got %d", recBig.Code)
	}
}
