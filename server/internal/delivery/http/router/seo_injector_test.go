package router

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"

	"mkcosmetics/server/internal/delivery/http/handler"
	"mkcosmetics/server/internal/domain/entity"
	"mkcosmetics/server/internal/domain/repository"
)

type mockCatalogRepo struct {
	products   []entity.CatalogProduct
	categories []entity.CatalogCategory
	brands     []entity.CatalogBrand
}

func (m *mockCatalogRepo) UpsertProducts(context.Context, []entity.CatalogProduct) (int, int, error) {
	return 0, 0, nil
}
func (m *mockCatalogRepo) ImportExcelProducts(context.Context, []entity.ExcelImportProduct) (int, int, error) {
	return 0, 0, nil
}
func (m *mockCatalogRepo) UpsertCategories(context.Context, []entity.CatalogCategory) error {
	return nil
}
func (m *mockCatalogRepo) ArchiveMissing(context.Context, []int64) (int, error) { return 0, nil }
func (m *mockCatalogRepo) List(_ context.Context, f repository.CatalogFilter) ([]entity.CatalogProduct, int, error) {
	var out []entity.CatalogProduct
	for _, p := range m.products {
		if f.CategorySlug != "" && p.CategorySlug != f.CategorySlug {
			continue
		}
		if len(f.Brands) > 0 {
			matched := false
			for _, want := range f.Brands {
				if strings.EqualFold(p.Brand, want) || strings.EqualFold(p.BrandOverride, want) {
					matched = true
					break
				}
			}
			if !matched {
				continue
			}
		}
		out = append(out, p)
	}
	return out, len(out), nil
}
func (m *mockCatalogRepo) GetBySlug(_ context.Context, slug string) (*entity.CatalogProduct, error) {
	for i := range m.products {
		if m.products[i].Slug == slug {
			return &m.products[i], nil
		}
	}
	return nil, os.ErrNotExist
}
func (m *mockCatalogRepo) GetByID(context.Context, int64) (*entity.CatalogProduct, error) {
	return nil, os.ErrNotExist
}
func (m *mockCatalogRepo) GetByIDs(context.Context, []int64) ([]entity.CatalogProduct, error) {
	return nil, nil
}
func (m *mockCatalogRepo) GetCategories(context.Context) ([]entity.CatalogCategory, error) {
	return m.categories, nil
}
func (m *mockCatalogRepo) GetBrands(context.Context) ([]entity.CatalogBrand, error) {
	return m.brands, nil
}
func (m *mockCatalogRepo) GetHits(context.Context, int) ([]entity.CatalogProduct, error) {
	return nil, nil
}
func (m *mockCatalogRepo) GetSets(context.Context, int) ([]entity.CatalogProduct, error) {
	return nil, nil
}
func (m *mockCatalogRepo) GetRelated(context.Context, int64, int64, int) ([]entity.CatalogProduct, error) {
	return nil, nil
}
func (m *mockCatalogRepo) UpdateOverrides(context.Context, int64, *bool, *bool, *string, *string, *string, *string, *int64) error {
	return nil
}
func (m *mockCatalogRepo) LogSync(context.Context, entity.CatalogSyncResult) error { return nil }
func (m *mockCatalogRepo) GetLatestSyncLogs(context.Context, int) ([]entity.CatalogSyncResult, error) {
	return nil, nil
}
func (m *mockCatalogRepo) GetCatalogStats(context.Context) (int, int, int, int, int, error) {
	return 0, 0, 0, 0, 0, nil
}
func (m *mockCatalogRepo) ClearExcelProducts(context.Context) (int64, error) { return 0, nil }
func (m *mockCatalogRepo) ResetCatalog(context.Context) error                { return nil }

func newTestFixture(t *testing.T) (*SEOInjector, *handler.SEOHandler) {
	t.Helper()
	dir := t.TempDir()
	indexHTML := `<!DOCTYPE html>
<html lang="ru"><head>
<meta charset="UTF-8">
<title>Default</title>
<meta name="description" content="Default desc">
<link rel="canonical" href="https://mkkoreacosmetic.com/" />
<link rel="alternate" type="text/plain" title="LLMs.txt" href="https://mkkoreacosmetic.com/llms.txt" />
<meta property="og:title" content="Default" />
<meta property="og:url" content="https://mkkoreacosmetic.com/" />
<meta name="twitter:card" content="summary_large_image" />
</head><body><div id="root"></div></body></html>`
	if err := os.WriteFile(filepath.Join(dir, "index.html"), []byte(indexHTML), 0644); err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 20, 10, 0, 0, 0, time.UTC)
	repo := &mockCatalogRepo{
		categories: []entity.CatalogCategory{
			{ID: 1, Title: "Крема", Slug: "krema-588144", Count: 2},
			{ID: 2, Title: "Пустая", Slug: "empty-cat", Count: 0},
		},
		brands: []entity.CatalogBrand{
			{Name: "Sulwhasoo", Slug: "sulwhasoo", Count: 10},
			{Name: "HANAMI", Slug: "hanami", Count: 2},
			{Name: "Hanami", Slug: "hanami", Count: 1},
			{Name: "Y.N.M", Slug: "y.n.m", Count: 2},
			{Name: "YNM", Slug: "ynm", Count: 2},
			{Name: "Medicated", Slug: "medicated", Count: 2},
			{Name: "LEBELAGE", Slug: "lebelage", Count: 3},
			{Name: "Korean", Slug: "korean", Count: 7},
			{Name: "Фруктовое", Slug: "fruktovoe", Count: 3},
			{Name: `"Lebelage"`, Slug: "lebelage", Count: 2},
			{Name: "SingleItemBrand", Slug: "single", Count: 1},
		},
		products: []entity.CatalogProduct{
			{
				Slug:         "test-in-stock",
				Name:         "Sulwhasoo First Care Cream 60ml",
				Brand:        "Sulwhasoo",
				CategoryName: "Крема",
				CategorySlug: "krema-588144",
				PriceKRW:     65000,
				InStock:      true,
				Code:         "SW-001",
				Photos:       []entity.CatalogPhoto{{Full: "https://cdn.b-catalog.ru/img/test1"}},
				UpdatedAt:    now,
			},
			{
				Slug:         "test-out-of-stock",
				Name:         "Sold Out Cream",
				Brand:        "Sulwhasoo",
				CategoryName: "Крема",
				CategorySlug: "krema-588144",
				PriceKRW:     55000,
				InStock:      false,
				UpdatedAt:    now,
			},
			{
				Slug:     "",
				Name:     "No Slug Item",
				Brand:    "Sulwhasoo",
				PriceKRW: 10000,
				InStock:  true,
			},
		},
	}
	return NewSEOInjector(repo, dir), handler.NewSEOHandler(repo)
}

var jsonLDRe = regexp.MustCompile(`(?s)<script type="application/ld\+json">(.*?)</script>`)

func assertValidJSONLD(t *testing.T, body string, minCount int) []map[string]any {
	t.Helper()
	matches := jsonLDRe.FindAllStringSubmatch(body, -1)
	if len(matches) < minCount {
		t.Fatalf("expected at least %d JSON-LD blocks, got %d", minCount, len(matches))
	}
	var parsed []map[string]any
	for i, m := range matches {
		var obj map[string]any
		if err := json.Unmarshal([]byte(m[1]), &obj); err != nil {
			t.Fatalf("invalid JSON-LD[%d]: %v | raw=%s", i, err, m[1])
		}
		parsed = append(parsed, obj)
	}
	return parsed
}

func TestSEOInjectorRoutes(t *testing.T) {
	inj, _ := newTestFixture(t)

	// 1. Clean category URL MUST return 200 (no redirect loop!) and full SSR HTML for bots
	req := httptest.NewRequest(http.MethodGet, "/catalog/krema-588144", nil)
	req.Header.Set("User-Agent", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")
	rec := httptest.NewRecorder()
	if !inj.ServeDynamicSPA(rec, req) {
		t.Fatal("expected ServeDynamicSPA to handle /catalog/krema-588144")
	}
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for /catalog/krema-588144, got %d (loc=%q)", rec.Code, rec.Header().Get("Location"))
	}
	body := rec.Body.String()
	if !strings.Contains(body, `rel="canonical" href="https://mkkoreacosmetic.com/catalog/krema-588144"`) {
		t.Errorf("missing clean category canonical in %s", body)
	}
	if !strings.Contains(body, `title="LLMs.txt"`) {
		t.Errorf("llms.txt alternate link was stripped")
	}
	if strings.Contains(body, "Сеул") || strings.Contains(body, "Seoul") {
		t.Errorf("stale Seoul reference found in category SSR HTML")
	}
	assertValidJSONLD(t, body, 2)

	// 2. Legacy ?categorySlug= redirects 301 to clean /catalog/<slug> preserving page
	req = httptest.NewRequest(http.MethodGet, "/catalog?categorySlug=krema-588144&page=2", nil)
	rec = httptest.NewRecorder()
	inj.ServeDynamicSPA(rec, req)
	if rec.Code != http.StatusMovedPermanently || rec.Header().Get("Location") != "/catalog/krema-588144?page=2" {
		t.Fatalf("expected 301 -> /catalog/krema-588144?page=2, got %d %q", rec.Code, rec.Header().Get("Location"))
	}

	// 2b. Root container category 301s straight to /catalog (no 404 hop!)
	req = httptest.NewRequest(http.MethodGet, "/catalog?category=vse-tovary-i-uslugi-588129", nil)
	rec = httptest.NewRecorder()
	inj.ServeDynamicSPA(rec, req)
	if rec.Code != http.StatusMovedPermanently || rec.Header().Get("Location") != "/catalog" {
		t.Fatalf("expected 301 -> /catalog for root container, got %d %q", rec.Code, rec.Header().Get("Location"))
	}

	// 2c. Unencoded & in ZO&FRIENDS and quoted "Lebelage" 301 to canonical brand URLs
	req = httptest.NewRequest(http.MethodGet, "/catalog?brand=ZO&FRIENDS", nil)
	rec = httptest.NewRecorder()
	inj.ServeDynamicSPA(rec, req)
	if rec.Code != http.StatusMovedPermanently || rec.Header().Get("Location") != "/catalog?brand=ZO%26FRIENDS" {
		t.Fatalf("expected 301 -> /catalog?brand=ZO%%26FRIENDS, got %d %q", rec.Code, rec.Header().Get("Location"))
	}

	req = httptest.NewRequest(http.MethodGet, `/catalog?brand=%22Lebelage%22`, nil)
	rec = httptest.NewRecorder()
	inj.ServeDynamicSPA(rec, req)
	if rec.Code != http.StatusMovedPermanently || rec.Header().Get("Location") != "/catalog?brand=LEBELAGE" {
		t.Fatalf("expected 301 -> /catalog?brand=LEBELAGE, got %d %q", rec.Code, rec.Header().Get("Location"))
	}

	// 3. Unknown category returns genuine 404 with noindex and no canonical
	req = httptest.NewRequest(http.MethodGet, "/catalog/does-not-exist", nil)
	rec = httptest.NewRecorder()
	inj.ServeDynamicSPA(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for unknown category, got %d", rec.Code)
	}
	if rec.Header().Get("X-Robots-Tag") != "noindex, nofollow" {
		t.Errorf("missing X-Robots-Tag noindex, nofollow")
	}
	if strings.Contains(rec.Body.String(), `rel="canonical"`) {
		t.Errorf("404 page should not emit canonical link")
	}

	// 4. Brand casing normalization 301
	req = httptest.NewRequest(http.MethodGet, "/catalog?brand=sulwhasoo", nil)
	rec = httptest.NewRecorder()
	inj.ServeDynamicSPA(rec, req)
	if rec.Code != http.StatusMovedPermanently || rec.Header().Get("Location") != "/catalog?brand=Sulwhasoo" {
		t.Fatalf("expected 301 brand normalization, got %d %q", rec.Code, rec.Header().Get("Location"))
	}

	// 5. Unknown empty brand returns noindex without canonical
	req = httptest.NewRequest(http.MethodGet, "/catalog?brand=NonExistentXYZ", nil)
	rec = httptest.NewRecorder()
	inj.ServeDynamicSPA(rec, req)
	if rec.Header().Get("X-Robots-Tag") != "noindex, nofollow" {
		t.Errorf("expected noindex header for empty unknown brand")
	}
	if strings.Contains(rec.Body.String(), `rel="canonical"`) {
		t.Errorf("empty unknown brand should not emit canonical")
	}

	// 6. Product in-stock & out-of-stock JSON-LD checks
	req = httptest.NewRequest(http.MethodGet, "/product/test-in-stock", nil)
	rec = httptest.NewRecorder()
	inj.ServeDynamicSPA(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for product, got %d", rec.Code)
	}
	pBody := rec.Body.String()
	lds := assertValidJSONLD(t, pBody, 2)
	offers := lds[0]["offers"].(map[string]any)
	if offers["availability"] != "https://schema.org/InStock" {
		t.Errorf("expected InStock, got %v", offers["availability"])
	}
	if _, hasShip := offers["shippingDetails"]; hasShip {
		t.Errorf("unexpected misleading shippingDetails present")
	}
	if _, hasRet := offers["hasMerchantReturnPolicy"]; hasRet {
		t.Errorf("unexpected unverified return policy present")
	}
	crumbs := lds[1]["itemListElement"].([]any)
	catCrumb := crumbs[2].(map[string]any)
	if catCrumb["item"] != "https://mkkoreacosmetic.com/catalog/krema-588144" {
		t.Errorf("expected clean category breadcrumb, got %v", catCrumb["item"])
	}
	if strings.Contains(pBody, "categorySlug=") || strings.Contains(pBody, "Сеул") {
		t.Errorf("product HTML contains redirecting categorySlug or stale Seoul reference")
	}

	req = httptest.NewRequest(http.MethodGet, "/product/test-out-of-stock", nil)
	rec = httptest.NewRecorder()
	inj.ServeDynamicSPA(rec, req)
	oosLDs := assertValidJSONLD(t, rec.Body.String(), 2)
	if oosLDs[0]["offers"].(map[string]any)["availability"] != "https://schema.org/OutOfStock" {
		t.Errorf("expected OutOfStock for out-of-stock product")
	}

	// 7. Static & home pages have non-empty SSR HTML for crawlers, and EMPTY #root (no flash!) for regular browsers
	for _, path := range []string{"/", "/about", "/delivery", "/contacts"} {
		req = httptest.NewRequest(http.MethodGet, path, nil)
		req.Header.Set("User-Agent", "GPTBot/1.2")
		rec = httptest.NewRecorder()
		inj.ServeDynamicSPA(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s: expected 200, got %d", path, rec.Code)
		}
		b := rec.Body.String()
		if strings.Contains(b, `<div id="root"></div>`) {
			t.Errorf("%s: root div is empty for crawler — non-JS AI bots see zero content", path)
		}
		if strings.Contains(b, "Сеул") || strings.Contains(b, "Seoul") {
			t.Errorf("%s: contains stale Seoul reference", path)
		}
		assertValidJSONLD(t, b, 2)

		// Regular browser gets clean SPA mount point (zero flash of unstyled SSR text) with head SEO + JSON-LD intact
		bReq := httptest.NewRequest(http.MethodGet, path, nil)
		bReq.Header.Set("User-Agent", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36")
		bRec := httptest.NewRecorder()
		inj.ServeDynamicSPA(bRec, bReq)
		if bRec.Code != http.StatusOK {
			t.Fatalf("%s (browser): expected 200, got %d", path, bRec.Code)
		}
		if !strings.Contains(bRec.Body.String(), `<div id="root"></div>`) {
			t.Errorf("%s (browser): expected empty #root to prevent SSR flash", path)
		}
		assertValidJSONLD(t, bRec.Body.String(), 2)
	}

	// Regular browser gets empty #root on product & category pages (zero unstyled flash)
	for _, p := range []string{"/product/test-in-stock", "/catalog/krema-588144", "/catalog"} {
		bReq := httptest.NewRequest(http.MethodGet, p, nil)
		bReq.Header.Set("User-Agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1")
		bRec := httptest.NewRecorder()
		inj.ServeDynamicSPA(bRec, bReq)
		if bRec.Code != http.StatusOK || !strings.Contains(bRec.Body.String(), `<div id="root"></div>`) {
			t.Errorf("%s (browser): expected 200 and empty #root, got %d", p, bRec.Code)
		}
		assertValidJSONLD(t, bRec.Body.String(), 2)
	}

	// 8. Trailing slash redirect
	req = httptest.NewRequest(http.MethodGet, "/delivery/", nil)
	rec = httptest.NewRecorder()
	inj.ServeDynamicSPA(rec, req)
	if rec.Code != http.StatusMovedPermanently || rec.Header().Get("Location") != "/delivery" {
		t.Fatalf("expected 301 /delivery/ -> /delivery, got %d %q", rec.Code, rec.Header().Get("Location"))
	}

	// 9. Arbitrary unknown path returns genuine 404 (no Soft 404!)
	req = httptest.NewRequest(http.MethodGet, "/this-page-does-not-exist", nil)
	rec = httptest.NewRecorder()
	inj.ServeDynamicSPA(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for unknown path, got %d", rec.Code)
	}
	if rec.Header().Get("X-Robots-Tag") != "noindex, nofollow" {
		t.Errorf("expected X-Robots-Tag on 404")
	}

	// 10. Utility pages have X-Robots-Tag noindex
	for _, path := range []string{"/wishlist", "/checkout", "/admin", "/erp", "/catalog?q=serum"} {
		req = httptest.NewRequest(http.MethodGet, path, nil)
		rec = httptest.NewRecorder()
		inj.ServeDynamicSPA(rec, req)
		if rec.Header().Get("X-Robots-Tag") != "noindex, nofollow" {
			t.Errorf("%s: expected X-Robots-Tag noindex, nofollow", path)
		}
	}
}

func TestStripTagSafe(t *testing.T) {
	in := `<meta name="description" content="a"><meta name="keep" content="b" /><meta property="og:title" content="c" />`
	out := stripTag(in, `<meta name="description"`)
	if !strings.Contains(out, `<meta name="keep" content="b" />`) {
		t.Fatalf("stripTag corrupted adjacent tag: %q", out)
	}
	if strings.Contains(out, `description`) {
		t.Fatalf("stripTag failed to remove target tag: %q", out)
	}
}

func TestSEOHandlerOutputs(t *testing.T) {
	_, h := newTestFixture(t)

	// robots.txt
	rec := httptest.NewRecorder()
	h.GetRobotsTXT(rec, httptest.NewRequest(http.MethodGet, "/robots.txt", nil))
	robots := rec.Body.String()
	if strings.Contains(robots, "Disallow: /wishlist") || strings.Contains(robots, "Disallow: /checkout") {
		t.Errorf("robots.txt should allow crawling /wishlist and /checkout so Google reads their noindex header")
	}
	if strings.Count(robots, "Disallow: /admin/") < 10 {
		t.Errorf("expected Disallow: /admin/ in every named AI/search crawler block")
	}
	if strings.Count(robots, "Sitemap:") != 1 {
		t.Errorf("expected single canonical Sitemap directive, got %d", strings.Count(robots, "Sitemap:"))
	}

	// sitemap-brands.xml filtering & dedupe
	rec = httptest.NewRecorder()
	h.GetSitemapBrandsXML(rec, httptest.NewRequest(http.MethodGet, "/sitemap-brands.xml", nil))
	var bSet handler.SitemapURLSet
	if err := xml.Unmarshal(rec.Body.Bytes(), &bSet); err != nil {
		t.Fatalf("invalid sitemap-brands.xml: %v", err)
	}
	if len(bSet.URLs) != 4 {
		t.Fatalf("expected Sulwhasoo, LEBELAGE, YNM, and HANAMI in sitemap-brands.xml, got %+v", bSet.URLs)
	}
	for _, u := range bSet.URLs {
		if strings.Contains(u.Loc, "Y.N.M") || strings.Contains(u.Loc, "Medicated") || strings.Contains(u.Loc, "Lebelage") {
			t.Errorf("unexpected duplicate/noise brand in sitemap-brands.xml: %s", u.Loc)
		}
	}

	// sitemap-categories.xml omits empty category
	rec = httptest.NewRecorder()
	h.GetSitemapCategoriesXML(rec, httptest.NewRequest(http.MethodGet, "/sitemap-categories.xml", nil))
	var cSet handler.SitemapURLSet
	if err := xml.Unmarshal(rec.Body.Bytes(), &cSet); err != nil {
		t.Fatalf("invalid sitemap-categories.xml: %v", err)
	}
	if len(cSet.URLs) != 1 || cSet.URLs[0].Loc != "https://mkkoreacosmetic.com/catalog/krema-588144" {
		t.Fatalf("unexpected categories sitemap: %+v", cSet.URLs)
	}

	// sitemap-products.xml skips empty slug
	rec = httptest.NewRecorder()
	h.GetSitemapProductsXML(rec, httptest.NewRequest(http.MethodGet, "/sitemap-products.xml", nil))
	if !strings.Contains(rec.Body.String(), "test-in-stock") || strings.Contains(rec.Body.String(), "/product/<") || strings.Contains(rec.Body.String(), "Сеул") {
		t.Fatalf("unexpected products sitemap: %s", rec.Body.String())
	}

	// llms.txt
	rec = httptest.NewRecorder()
	h.GetLLMsTXT(rec, httptest.NewRequest(http.MethodGet, "/llms.txt", nil))
	llms := rec.Body.String()
	if strings.Contains(llms, "Сеул") || strings.Contains(llms, "categorySlug=") {
		t.Errorf("llms.txt contains stale Seoul or redirecting categorySlug link")
	}
	if !strings.Contains(llms, "Кванджу") || !strings.Contains(llms, "/catalog/krema-588144") {
		t.Errorf("llms.txt missing Gwangju or clean category URL")
	}
}
