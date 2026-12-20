package router

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"mkcosmetics/server/internal/delivery/http/handler"
	appMiddleware "mkcosmetics/server/internal/delivery/http/middleware"
	"mkcosmetics/server/internal/domain/repository"
)

type Config struct {
	StaticDir string
}

func NewRouter(
	cfg Config,
	healthHandler *handler.HealthHandler,
	feedHandler *handler.FeedHandler,
	visitorHandler *handler.VisitorHandler,
	authHandler *handler.AuthHandler,
	adminHandler *handler.AdminHandler,
	orderHandler *handler.OrderHandler,
	uploadHandler *handler.UploadHandler,
	analyticsHandler *handler.AnalyticsHandler,
	cargoHandler *handler.CargoHandler,
	variantHandler *handler.VariantHandler,
	staffHandler *handler.StaffHandler,
	exportHandler *handler.ExportHandler,
	salesHandler *handler.SalesHandler,
	customerHandler *handler.CustomerHandler,
	articleHandler *handler.ArticleHandler,
	telegramHandler *handler.TelegramHandler,
	catalogHandler *handler.CatalogHandler,
	seoHandler *handler.SEOHandler,
	erpHandler *handler.ERPHandler,
	catalogRepo repository.CatalogRepository,
	authMiddleware *appMiddleware.AuthMiddleware,
) http.Handler {
	r := chi.NewRouter()

	// Global Middlewares
	// Micro-WAF runs first to drop scanner junk (wp-login, .env, SQLi probes) before compression/routing
	r.Use(appMiddleware.MicroWAF)
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Compress(5))

	// Strict CORS Setup (restricted to storefront domain + local dev)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins: []string{
			"https://mkkoreacosmetic.com",
			"https://www.mkkoreacosmetic.com",
			"http://localhost:5173",
			"http://localhost:3001",
			"http://127.0.0.1:5173",
		},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token", "X-Country-Code", "CF-IPCountry", "X-ERP-Key"},
		ExposedHeaders:   []string{"Link", "Content-Disposition"},
		AllowCredentials: false,
		MaxAge:           300,
	}))

	// Security, HSTS & Permissions Policy Middleware
	r.Use(func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
			w.Header().Set("Content-Security-Policy", "default-src 'self' https: data: blob: 'unsafe-inline' 'unsafe-eval'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https: blob:; style-src 'self' 'unsafe-inline' https:; font-src 'self' data: https:; img-src * data: blob:; media-src * data: blob:; connect-src *;")
			w.Header().Set("Permissions-Policy", "camera=(self), microphone=(), geolocation=(), payment=()")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			w.Header().Set("X-Frame-Options", "SAMEORIGIN")
			w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
			next.ServeHTTP(w, r)
		})
	})

	// Tiered per-IP Rate Limiters (lightweight in-memory, <2MB RAM)
	apiLimiter := appMiddleware.NewRateLimiter(180, time.Minute, "Слишком много запросов к API. Повторите через минуту.")
	loginLimiter := appMiddleware.NewRateLimiter(5, time.Minute, "Слишком много попыток входа. Подождите 1 минуту.")
	orderLimiter := appMiddleware.NewRateLimiter(5, 5*time.Minute, "Слишком много заказов с одного IP. Попробуйте через пару минут.")
	visitorLimiter := appMiddleware.NewRateLimiter(30, time.Minute, "Превышен лимит запросов.")

	// Static Uploads Serving with 30-Day Browser & CDN Caching
	uploadDir := filepath.Join("data", "uploads")
	_ = os.MkdirAll(uploadDir, 0755)
	uploadFS := http.FileServer(http.Dir(uploadDir))
	r.Handle("/uploads/*", http.StripPrefix("/uploads/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "public, max-age=2592000, immutable")
		uploadFS.ServeHTTP(w, r)
	})))

	// Search Engines, Crawlers & AI Robots
	r.Get("/robots.txt", seoHandler.GetRobotsTXT)
	r.Head("/robots.txt", seoHandler.GetRobotsTXT)
	r.Get("/llms.txt", seoHandler.GetLLMsTXT)
	r.Head("/llms.txt", seoHandler.GetLLMsTXT)
	r.Get("/llms-full.txt", seoHandler.GetLLMsFullTXT)
	r.Head("/llms-full.txt", seoHandler.GetLLMsFullTXT)
	r.Get("/sitemap.xml", seoHandler.GetSitemapXML)
	r.Head("/sitemap.xml", seoHandler.GetSitemapXML)
	r.Get("/sitemap-main.xml", seoHandler.GetSitemapMainXML)
	r.Head("/sitemap-main.xml", seoHandler.GetSitemapMainXML)
	r.Get("/sitemap-categories.xml", seoHandler.GetSitemapCategoriesXML)
	r.Head("/sitemap-categories.xml", seoHandler.GetSitemapCategoriesXML)
	r.Get("/sitemap-brands.xml", seoHandler.GetSitemapBrandsXML)
	r.Head("/sitemap-brands.xml", seoHandler.GetSitemapBrandsXML)
	r.Get("/sitemap-products.xml", seoHandler.GetSitemapProductsXML)
	r.Head("/sitemap-products.xml", seoHandler.GetSitemapProductsXML)

	// API Routes
	r.Route("/api", func(api chi.Router) {
		api.Use(apiLimiter.Middleware)
		api.Get("/health", healthHandler.HealthCheck)

		// Public Telegram Webhook & Feed (Sync protected behind admin auth!)
		api.Route("/telegram", func(tg chi.Router) {
			tg.Get("/feed", feedHandler.GetFeed)
			tg.With(authMiddleware.RequireAuth).Post("/sync", feedHandler.Sync)
			tg.With(appMiddleware.MaxBodyBytes(1<<20)).Post("/webhook", telegramHandler.HandleWebhook)
		})

		// Public Beauty Articles Magazine (From Telegram)
		api.Route("/articles", func(art chi.Router) {
			art.Get("/", articleHandler.GetAll)
			art.Get("/{id}", articleHandler.GetByID)
			art.Get("/slug/{slug}", articleHandler.GetBySlug)
		})

		api.Route("/visitor", func(v chi.Router) {
			v.With(visitorLimiter.Middleware, appMiddleware.MaxBodyBytes(64<<10)).Post("/track", visitorHandler.Track)
			v.Get("/stats", visitorHandler.GetStats)
		})

		// Public Catalog (b-catalog sync)
		api.Route("/catalog", func(c chi.Router) {
			c.Get("/home", catalogHandler.GetHome)
			c.Get("/products", catalogHandler.GetProducts)
			c.Get("/products/{slug}", catalogHandler.GetBySlug)
			c.Get("/categories", catalogHandler.GetCategories)
			c.Get("/brands", catalogHandler.GetBrands)
			c.Get("/delivery", catalogHandler.GetDeliveryOptions)
		})

		// Public Orders & Tracking (rate-limited & body-size capped against spam/OOM)
		api.Route("/orders", func(o chi.Router) {
			o.With(orderLimiter.Middleware, appMiddleware.MaxBodyBytes(1<<20)).Post("/", orderHandler.CreateOrder)
			o.Get("/track/{orderNumber}", orderHandler.TrackOrder)
		})

		// Public Product Variants query
		api.Get("/variants", variantHandler.GetAll)

		// Isolated MK ERP Pro Cloud Sync (Protected by X-ERP-Key or Admin JWT; zero impact on storefront tables)
		if erpHandler != nil {
			api.Route("/erp", func(erp chi.Router) {
				erp.Get("/workspace", erpHandler.GetWorkspace)
				erp.Get("/barcode/{code}", erpHandler.LookupBarcode)
				erp.Get("/barcode", erpHandler.LookupBarcode)
				erp.With(appMiddleware.MaxBodyBytes(16 << 20)).Put("/workspace", erpHandler.SaveWorkspace)
				erp.With(loginLimiter.Middleware, appMiddleware.MaxBodyBytes(64 << 10)).Post("/update-key", erpHandler.UpdateAccessKey)
			})
		}

		// Authentication Routes (strict brute-force protection: 5 req/min per IP)
		api.Route("/auth", func(a chi.Router) {
			a.With(loginLimiter.Middleware, appMiddleware.MaxBodyBytes(64<<10)).Post("/login", authHandler.Login)
			a.Group(func(protected chi.Router) {
				protected.Use(authMiddleware.RequireAuth)
				protected.Get("/me", authHandler.Me)
				protected.With(appMiddleware.MaxBodyBytes(64<<10)).Post("/change-password", authHandler.ChangePassword)
			})
		})

		// Protected Admin, CRM, HRM & ERP Routes
		api.Route("/admin", func(admin chi.Router) {
			admin.Use(authMiddleware.RequireAuth)
			admin.Use(appMiddleware.MaxBodyBytes(32 << 20)) // 32MB ceiling for Excel/photo uploads

			admin.Get("/stats", adminHandler.GetDashboard)
			admin.Get("/visitors", adminHandler.GetVisitorLogs)
			admin.Post("/sync", adminHandler.TriggerSync)
			admin.Post("/upload", uploadHandler.UploadFile)
			admin.Post("/telegram/import-dummy", adminHandler.ImportDummyProducts)
			admin.Get("/telegram/bot-config", telegramHandler.GetBotConfig)

			// Deep ECharts Analytics
			admin.Route("/analytics", func(an chi.Router) {
				an.Get("/deep", analyticsHandler.GetDeepAnalytics)
			})

			// Catalog Sync & Overrides (b-catalog)
			admin.Route("/catalog", func(cat chi.Router) {
				cat.Post("/sync", catalogHandler.AdminSync)
				cat.Post("/import", catalogHandler.AdminImport)
				cat.Post("/import-excel", catalogHandler.ImportExcel)
				cat.Get("/import-status", catalogHandler.GetImportStatus)
				cat.Post("/clear-excel", catalogHandler.ClearExcel)
				cat.Post("/reset", catalogHandler.ResetCatalog)
				cat.Get("/status", catalogHandler.AdminGetStatus)
				cat.Get("/products", catalogHandler.AdminGetProducts)
				cat.Put("/products/{id}", catalogHandler.AdminUpdateOverrides)
			})

			// Products Management & Full Catalog XLSX Export
			admin.Route("/products", func(p chi.Router) {
				p.Post("/", adminHandler.CreateProduct)
				p.Get("/export/xlsx", exportHandler.ExportProductsXLSX)
				p.Put("/{id}", adminHandler.UpdateProduct)
				p.Delete("/{id}", adminHandler.DeleteProduct)
			})

			// Orders & Multi-format Export & Telegram Bot Forwarding
			admin.Route("/orders", func(o chi.Router) {
				o.Get("/", orderHandler.GetAdminOrders)
				o.Get("/export/csv", exportHandler.ExportCSV)
				o.Get("/export/xlsx", exportHandler.ExportOrdersXLSX)
				o.Put("/{id}/status", orderHandler.UpdateStatus)
				o.Put("/{id}/notes", orderHandler.UpdateNotes)
				o.Put("/{id}/process", orderHandler.ProcessOrder)
				o.Post("/{id}/receipt", orderHandler.AttachReceipt)
				o.Post("/{id}/notify-telegram", telegramHandler.NotifyOrderTelegram)
				o.Delete("/{id}", orderHandler.DeleteOrder)
			})

			// Enterprise CRM: Customers Management
			admin.Route("/customers", func(c chi.Router) {
				c.Get("/", customerHandler.GetAll)
				c.Get("/export/xlsx", customerHandler.ExportXLSX)
				c.Get("/{id}", customerHandler.GetByID)
				c.Put("/{id}", customerHandler.Update)
				c.Delete("/{id}", customerHandler.Delete)
			})

			// Enterprise HRM: Staff & Commission Management
			admin.Route("/staff", func(s chi.Router) {
				s.Get("/", staffHandler.GetAll)
				s.Post("/", staffHandler.Create)
				s.Put("/{id}", staffHandler.Update)
				s.Delete("/{id}", staffHandler.Delete)
				s.Get("/payroll", staffHandler.GetPayroll)
				s.Get("/payroll/export-csv", staffHandler.ExportPayrollCSV)
				s.Get("/export/payroll/xlsx", exportHandler.ExportPayrollXLSX)
			})

			// Unit Economics & Sales Ledger
			admin.Route("/sales", func(sl chi.Router) {
				sl.Get("/unit-economics", salesHandler.GetUnitEconomics)
				sl.Get("/export-ledger", salesHandler.ExportLedgerCSV)
			})

			// Air Cargo Logistics Management
			admin.Route("/cargo", func(cg chi.Router) {
				cg.Get("/batches", cargoHandler.GetAll)
				cg.Get("/batches/{id}", cargoHandler.GetByID)
				cg.Post("/batches", cargoHandler.Create)
				cg.Put("/batches/{id}", cargoHandler.Update)
				cg.Delete("/batches/{id}", cargoHandler.Delete)
				cg.Post("/batches/assign-order", cargoHandler.AssignOrder)
			})

			// Product Variants & Matrix
			admin.Route("/variants", func(v chi.Router) {
				v.Get("/", variantHandler.GetAll)
				v.Post("/", variantHandler.Create)
				v.Put("/{id}", variantHandler.Update)
				v.Delete("/{id}", variantHandler.Delete)
			})
		})
	})

	// Static SPA Serving (Frontend Build) with SEO Dynamic Pre-rendering
	if cfg.StaticDir != "" {
		if _, err := os.Stat(cfg.StaticDir); err == nil {
			fileServer := http.FileServer(http.Dir(cfg.StaticDir))
			seoInjector := NewSEOInjector(catalogRepo, cfg.StaticDir)

			spaHandler := func(w http.ResponseWriter, r *http.Request) {
				if strings.HasPrefix(r.URL.Path, "/api") || strings.HasPrefix(r.URL.Path, "/uploads") {
					http.NotFound(w, r)
					return
				}

				// Strict .well-known handler (RFC 8615) - Never bleed into SPA
				if strings.HasPrefix(r.URL.Path, "/.well-known/") {
					cleanRel := filepath.Clean(strings.TrimPrefix(r.URL.Path, "/.well-known/"))
					targetFile := filepath.Join(cfg.StaticDir, ".well-known", cleanRel)
					if info, err := os.Stat(targetFile); err == nil && !info.IsDir() {
						w.Header().Set("Cache-Control", "public, max-age=86400")
						if strings.HasSuffix(targetFile, "security.txt") {
							w.Header().Set("Content-Type", "text/plain; charset=utf-8")
						} else if strings.HasSuffix(targetFile, "traffic-advice") || strings.HasSuffix(targetFile, ".json") {
							w.Header().Set("Content-Type", "application/json; charset=utf-8")
						}
						http.ServeFile(w, r, targetFile)
						return
					}
					http.NotFound(w, r)
					return
				}

				// Web App Manifest
				if r.URL.Path == "/site.webmanifest" || r.URL.Path == "/manifest.json" {
					manifestPath := filepath.Join(cfg.StaticDir, "site.webmanifest")
					if info, err := os.Stat(manifestPath); err == nil && !info.IsDir() {
						w.Header().Set("Content-Type", "application/manifest+json; charset=utf-8")
						w.Header().Set("Cache-Control", "public, max-age=604800")
						http.ServeFile(w, r, manifestPath)
						return
					}
				}

				requestedPath := filepath.Join(cfg.StaticDir, filepath.Clean(r.URL.Path))
				if info, err := os.Stat(requestedPath); err == nil && !info.IsDir() {
					ext := strings.ToLower(filepath.Ext(requestedPath))
					if strings.HasPrefix(r.URL.Path, "/assets/") || ext == ".webp" || ext == ".png" || ext == ".jpg" || ext == ".jpeg" || ext == ".woff2" || ext == ".svg" || ext == ".ico" {
						w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
					} else {
						w.Header().Set("Cache-Control", "public, max-age=86400")
					}
					fileServer.ServeHTTP(w, r)
					return
				}

				// SPA Fallback: serve dynamic SEO-enriched index.html
				w.Header().Set("Cache-Control", "no-cache, must-revalidate")
				if seoInjector.ServeDynamicSPA(w, r) {
					return
				}

				indexPath := filepath.Join(cfg.StaticDir, "index.html")
				http.ServeFile(w, r, indexPath)
			}

			r.Get("/*", spaHandler)
			r.Head("/*", spaHandler)
		}
	}

	return r
}
