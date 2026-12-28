package router

import (
	"context"
	"encoding/json"
	"fmt"
	"html"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"mkcosmetics/server/internal/delivery/http/handler"
	"mkcosmetics/server/internal/domain/entity"
	"mkcosmetics/server/internal/domain/repository"
)

const seoBaseURL = "https://mkkoreacosmetic.com"

type SEOInjector struct {
	catalogRepo repository.CatalogRepository
	staticDir   string
	mu          sync.RWMutex
	cachedIndex []byte
	lastRead    time.Time
}

func NewSEOInjector(catalogRepo repository.CatalogRepository, staticDir string) *SEOInjector {
	return &SEOInjector{
		catalogRepo: catalogRepo,
		staticDir:   staticDir,
	}
}

func (inj *SEOInjector) getIndexHTML() []byte {
	inj.mu.RLock()
	if len(inj.cachedIndex) > 0 && time.Since(inj.lastRead) < 10*time.Minute {
		defer inj.mu.RUnlock()
		return inj.cachedIndex
	}
	inj.mu.RUnlock()

	inj.mu.Lock()
	defer inj.mu.Unlock()

	indexPath := filepath.Join(inj.staticDir, "index.html")
	data, err := os.ReadFile(indexPath)
	if err != nil {
		return nil
	}
	inj.cachedIndex = data
	inj.lastRead = time.Now()
	return data
}

func writeHTML(w http.ResponseWriter, status int, body []byte) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if status != http.StatusOK {
		w.WriteHeader(status)
	}
	_, _ = w.Write(body)
}

func writeNoindexHTML(w http.ResponseWriter, status int, body []byte) {
	w.Header().Set("X-Robots-Tag", "noindex, nofollow")
	writeHTML(w, status, body)
}

// isCrawlerUserAgent returns true for search engines, AI answer engines, and link-preview bots
// that benefit from pre-rendered semantic HTML inside <div id="root">. Regular browsers receive
// the clean SPA shell (with all <head> meta tags and Schema.org JSON-LD intact) so unstyled
// fallback HTML never flashes before React mounts.
func isCrawlerUserAgent(ua string) bool {
	if ua == "" {
		return false
	}
	l := strings.ToLower(ua)
	bots := []string{
		"googlebot", "google-inspectiontool", "google-extended", "adsbot-google", "mediapartners-google",
		"yandex", "bingbot", "msnbot", "duckduckbot", "duckassistbot", "slurp", "baiduspider", "applebot",
		"gptbot", "oai-searchbot", "chatgpt-user",
		"claudebot", "claude-web", "anthropic-ai",
		"perplexitybot", "perplexity-user",
		"mistralai-user", "amazonbot", "meta-externalagent", "facebookexternalhit",
		"telegrambot", "whatsapp", "twitterbot", "slackbot", "linkedinbot", "discordbot", "vkshare",
		"lighthouse", "chrome-lighthouse", "pagespeed", "semrushbot", "ahrefsbot", "screaming frog",
	}
	for _, b := range bots {
		if strings.Contains(l, b) {
			return true
		}
	}
	return false
}

// ServeDynamicSPA serves index.html with pre-rendered SEO title, meta tags, Schema.org JSON-LD,
// and (for crawlers/AI bots) semantic HTML body inside <div id="root">.
func (inj *SEOInjector) ServeDynamicSPA(w http.ResponseWriter, r *http.Request) bool {
	rawHTML := inj.getIndexHTML()
	if len(rawHTML) == 0 {
		return false
	}

	path := r.URL.Path
	renderRoot := isCrawlerUserAgent(r.UserAgent())

	// Normalize trailing slashes for known non-root routes to prevent duplicate URLs
	if path != "/" && strings.HasSuffix(path, "/") {
		trimmed := strings.TrimRight(path, "/")
		if trimmed == "" {
			trimmed = "/"
		}
		target := trimmed
		if r.URL.RawQuery != "" {
			target += "?" + r.URL.RawQuery
		}
		http.Redirect(w, r, target, http.StatusMovedPermanently)
		return true
	}

	// 1. Product Detail Page
	if strings.HasPrefix(path, "/product/") {
		slug := strings.Trim(strings.TrimPrefix(path, "/product/"), "/")
		if slug != "" && inj.catalogRepo != nil {
			ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
			defer cancel()

			product, err := inj.catalogRepo.GetBySlug(ctx, slug)
			if err == nil && product != nil && !product.IsHidden && !product.Archived {
				rendered := inj.injectProductSEO(rawHTML, product, slug, renderRoot)
				writeHTML(w, http.StatusOK, rendered)
				return true
			}
		}

		// Missing / archived product: genuine 404 with noindex to prevent Google Soft 404
		rendered := inj.injectNotFoundSEO(rawHTML, "Товар не найден (404) | MK KOREA COSMETIC", "Запрошенный товар не найден или снят с продажи.", renderRoot)
		writeNoindexHTML(w, http.StatusNotFound, rendered)
		return true
	}

	// 2a. Clean Category Path: /catalog/<categorySlug> -> Full SSR + self-canonical (genuine 404 if unknown)
	if strings.HasPrefix(path, "/catalog/") {
		catSlug := strings.Trim(strings.TrimPrefix(path, "/catalog/"), "/")
		if catSlug == "" || catSlug == "all" || catSlug == "vse-tovary-i-uslugi-588129" {
			http.Redirect(w, r, "/catalog", http.StatusMovedPermanently)
			return true
		}

		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()

		catDisplay := ""
		found := false
		if inj.catalogRepo != nil {
			if cats, err := inj.catalogRepo.GetCategories(ctx); err == nil {
				for _, c := range cats {
					if c.Slug == catSlug {
						found = true
						catDisplay = strings.TrimSpace(c.Title)
						break
					}
				}
			}
		}
		if !found {
			rendered := inj.injectNotFoundSEO(rawHTML, "Категория не найдена (404) | MK KOREA COSMETIC", "Запрошенная категория каталога не найдена.", renderRoot)
			writeNoindexHTML(w, http.StatusNotFound, rendered)
			return true
		}

		page := parsePageNum(r.URL.Query().Get("page"))
		rendered, _ := inj.injectCatalogSEO(ctx, rawHTML, "", catSlug, catDisplay, page, renderRoot)
		writeHTML(w, http.StatusOK, rendered)
		return true
	}

	// 2b. Catalog Root / Brand / Search / Legacy query normalization
	if path == "/catalog" {
		query := r.URL.Query()
		q := query.Get("q")
		if q == "{search_term_string}" || strings.Contains(q, "search_term_string") {
			http.Redirect(w, r, "/catalog", http.StatusMovedPermanently)
			return true
		}

		page := parsePageNum(query.Get("page"))

		// Legacy ?category=... or ?categorySlug=... (without brand/q) -> 301 to clean /catalog/<slug>
		if (query.Has("category") || query.Has("categorySlug")) && !query.Has("brand") && q == "" {
			catSlug := strings.TrimSpace(query.Get("categorySlug"))
			if catSlug == "" {
				catSlug = strings.TrimSpace(query.Get("category"))
			}
			var target string
			if catSlug != "" && catSlug != "all" && catSlug != "vse-tovary-i-uslugi-588129" {
				target = "/catalog/" + url.PathEscape(catSlug)
			} else {
				target = "/catalog"
			}
			if page > 1 {
				target += fmt.Sprintf("?page=%d", page)
			}
			http.Redirect(w, r, target, http.StatusMovedPermanently)
			return true
		}

		// Fix unencoded '&' split from GSC-discovered /catalog?brand=ZO&FRIENDS -> /catalog?brand=ZO%26FRIENDS
		if query.Get("brand") == "ZO" && query.Has("FRIENDS") {
			http.Redirect(w, r, "/catalog?brand=ZO%26FRIENDS", http.StatusMovedPermanently)
			return true
		}

		// Empty ?brand parameter (e.g. /catalog?brand) -> 301 to /catalog
		if query.Has("brand") && strings.TrimSpace(query.Get("brand")) == "" {
			http.Redirect(w, r, "/catalog", http.StatusMovedPermanently)
			return true
		}

		// Dead ?discount=true parameter without brand/category -> 301 to /catalog
		if query.Has("discount") && !query.Has("brand") && !query.Has("categorySlug") {
			http.Redirect(w, r, "/catalog", http.StatusMovedPermanently)
			return true
		}

		// Trim whitespace and unwrap quote-wrapped duplicate brands (e.g. "Lebelage" -> LEBELAGE) in one 301 hop
		rawBrand := query.Get("brand")
		trimmedBrand := strings.TrimSpace(rawBrand)
		unquotedBrand := trimmedBrand
		if strings.HasPrefix(unquotedBrand, `"`) && strings.HasSuffix(unquotedBrand, `"`) && len(unquotedBrand) > 2 {
			unquotedBrand = strings.TrimSpace(strings.Trim(unquotedBrand, `"`))
		}
		if rawBrand != "" && rawBrand != unquotedBrand {
			target := "/catalog?brand=" + encodeURIComponent(unquotedBrand)
			if inj.catalogRepo != nil {
				ctxNorm, cancelNorm := context.WithTimeout(r.Context(), 2*time.Second)
				if brands, err := inj.catalogRepo.GetBrands(ctxNorm); err == nil {
					lowerReq := strings.ToLower(unquotedBrand)
					for _, b := range brands {
						canon := strings.TrimSpace(b.Name)
						if canon != "" && (strings.ToLower(canon) == lowerReq || strings.ToLower(strings.TrimSpace(b.Slug)) == lowerReq) {
							target = "/catalog?brand=" + encodeURIComponent(canon)
							break
						}
					}
				}
				cancelNorm()
			}
			if page > 1 {
				target += fmt.Sprintf("&page=%d", page)
			}
			http.Redirect(w, r, target, http.StatusMovedPermanently)
			return true
		}

		cat := strings.TrimSpace(query.Get("categorySlug"))

		// Internal search query pages: noindex + X-Robots-Tag to prevent crawl traps
		if q != "" {
			rendered := inj.injectNoindexSEO(rawHTML, "Поиск по каталогу | MK KOREA COSMETIC")
			writeNoindexHTML(w, http.StatusOK, rendered)
			return true
		}

		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()

		// Normalize brand casing/slug (e.g. su:m37 -> SU:M37) via 301
		if trimmedBrand != "" && inj.catalogRepo != nil {
			if brands, err := inj.catalogRepo.GetBrands(ctx); err == nil {
				lowerReq := strings.ToLower(trimmedBrand)
				for _, b := range brands {
					canon := strings.TrimSpace(b.Name)
					if canon == "" {
						continue
					}
					if strings.ToLower(canon) == lowerReq || strings.ToLower(strings.TrimSpace(b.Slug)) == lowerReq {
						if trimmedBrand != canon {
							target := "/catalog?brand=" + encodeURIComponent(canon)
							if page > 1 {
								target += fmt.Sprintf("&page=%d", page)
							}
							http.Redirect(w, r, target, http.StatusMovedPermanently)
							return true
						}
						break
					}
				}
			}
		}

		rendered, noindex := inj.injectCatalogSEO(ctx, rawHTML, trimmedBrand, cat, "", page, renderRoot)
		if noindex {
			writeNoindexHTML(w, http.StatusOK, rendered)
		} else {
			writeHTML(w, http.StatusOK, rendered)
		}
		return true
	}

	// 3. Home Page
	if path == "/" || path == "" {
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		rendered := inj.injectHomeSEO(ctx, rawHTML, renderRoot)
		writeHTML(w, http.StatusOK, rendered)
		return true
	}

	// 4. Delivery Page
	if path == "/delivery" {
		rendered := inj.injectDeliverySEO(rawHTML, renderRoot)
		writeHTML(w, http.StatusOK, rendered)
		return true
	}

	// 5. About Page
	if path == "/about" {
		rendered := inj.injectAboutSEO(rawHTML, renderRoot)
		writeHTML(w, http.StatusOK, rendered)
		return true
	}

	// 6. Contacts Page
	if path == "/contacts" {
		rendered := inj.injectContactsSEO(rawHTML, renderRoot)
		writeHTML(w, http.StatusOK, rendered)
		return true
	}

	// 7. Non-indexable utility & transactional SPA pages
	if path == "/wishlist" {
		writeNoindexHTML(w, http.StatusOK, inj.injectNoindexSEO(rawHTML, "Избранное | MK KOREA COSMETIC"))
		return true
	}
	if path == "/checkout" || path == "/cart" {
		writeNoindexHTML(w, http.StatusOK, inj.injectNoindexSEO(rawHTML, "Оформление заказа | MK KOREA COSMETIC"))
		return true
	}
	if path == "/admin" || strings.HasPrefix(path, "/admin/") || path == "/erp" || path == "/erp-beta" {
		writeNoindexHTML(w, http.StatusOK, inj.injectNoindexSEO(rawHTML, "Личный кабинет | MK KOREA COSMETIC"))
		return true
	}

	// 8. Any unknown path -> genuine HTTP 404 with noindex (eliminates Google Soft 404 errors)
	rendered := inj.injectNotFoundSEO(rawHTML, "Страница не найдена (404) | MK KOREA COSMETIC", "Запрошенная страница не существует или была перемещена.", renderRoot)
	writeNoindexHTML(w, http.StatusNotFound, rendered)
	return true
}

func parsePageNum(raw string) int {
	p, err := strconv.Atoi(strings.TrimSpace(raw))
	if err != nil || p < 1 {
		return 1
	}
	return p
}

func encodeURIComponent(s string) string {
	return strings.ReplaceAll(url.QueryEscape(s), "+", "%20")
}

func formatNumber(n int64) string {
	in := fmt.Sprintf("%d", n)
	out := ""
	for i, c := range in {
		if i > 0 && (len(in)-i)%3 == 0 {
			out += " "
		}
		out += string(c)
	}
	return out
}

func cleanPreviewText(s string, maxRunes int) string {
	s = strings.ReplaceAll(s, "\r\n", " ")
	s = strings.ReplaceAll(s, "\n", " ")
	s = strings.ReplaceAll(s, "\t", " ")
	s = strings.ReplaceAll(s, "*", "")
	s = strings.ReplaceAll(s, "#", "")

	fields := strings.Fields(s)
	joined := strings.Join(fields, " ")

	runes := []rune(joined)
	if len(runes) <= maxRunes {
		return joined
	}
	return string(runes[:maxRunes-3]) + "..."
}

func detectImageMimeType(imgURL string) string {
	clean := strings.ToLower(strings.SplitN(imgURL, "?", 2)[0])
	switch {
	case strings.HasSuffix(clean, ".jpg"), strings.HasSuffix(clean, ".jpeg"):
		return "image/jpeg"
	case strings.HasSuffix(clean, ".webp"):
		return "image/webp"
	case strings.HasSuffix(clean, ".png"):
		return "image/png"
	case strings.HasSuffix(clean, ".gif"):
		return "image/gif"
	default:
		return ""
	}
}

func ogImageTypeTag(imgURL string) string {
	if mime := detectImageMimeType(imgURL); mime != "" {
		return fmt.Sprintf("\n    <meta property=\"og:image:type\" content=\"%s\" />", mime)
	}
	return ""
}

func buildBreadcrumbJSON(items []struct {
	Name string
	Item string
}) string {
	type BreadcrumbItem struct {
		Type     string `json:"@type"`
		Position int    `json:"position"`
		Name     string `json:"name"`
		Item     string `json:"item"`
	}
	type BreadcrumbSchema struct {
		Context         string           `json:"@context"`
		Type            string           `json:"@type"`
		ItemListElement []BreadcrumbItem `json:"itemListElement"`
	}
	elems := make([]BreadcrumbItem, 0, len(items))
	for i, it := range items {
		elems = append(elems, BreadcrumbItem{
			Type:     "ListItem",
			Position: i + 1,
			Name:     it.Name,
			Item:     it.Item,
		})
	}
	b, _ := json.Marshal(BreadcrumbSchema{
		Context:         "https://schema.org",
		Type:            "BreadcrumbList",
		ItemListElement: elems,
	})
	return string(b)
}

func (inj *SEOInjector) injectProductSEO(baseHTML []byte, p *entity.CatalogProduct, slug string, includeRoot bool) []byte {
	brand := strings.TrimSpace(p.Brand)
	if p.BrandOverride != "" {
		brand = strings.TrimSpace(p.BrandOverride)
	}
	if brand == "" {
		brand = "Корейская косметика"
	}

	titleText := fmt.Sprintf("%s %s — купить со склада в Южной Корее | MK KOREA COSMETIC", p.Name, brand)

	var ogTitleText string
	if p.PriceKRW > 0 {
		ogTitleText = fmt.Sprintf("%s • %s — %s ₩", p.Name, brand, formatNumber(p.PriceKRW))
	} else {
		ogTitleText = fmt.Sprintf("%s • %s", p.Name, brand)
	}

	descSource := strings.TrimSpace(p.Excerpt)
	if descSource == "" {
		descSource = strings.TrimSpace(p.Description)
	}
	descText := cleanPreviewText(descSource, 200)
	if len([]rune(descText)) < 50 {
		parts := []string{fmt.Sprintf("Оригинальная корейская косметика %s (%s)", p.Name, brand)}
		if strings.TrimSpace(p.CategoryName) != "" {
			parts = append(parts, fmt.Sprintf("категория «%s»", strings.TrimSpace(p.CategoryName)))
		}
		if p.PriceKRW > 0 {
			parts = append(parts, fmt.Sprintf("цена %s KRW (₩)", formatNumber(p.PriceKRW)))
		}
		descText = strings.Join(parts, ", ") + ". Прямые поставки со склада в Кванджу (Южная Корея), доставка по Корее и авиадоставка по миру."
	}

	canonicalURL := fmt.Sprintf("%s/product/%s", seoBaseURL, url.PathEscape(strings.TrimSpace(slug)))

	// Collect product images
	imgURL := seoBaseURL + "/og-image.jpg"
	isDefaultImage := true
	imagesList := make([]string, 0, len(p.Photos)+1)
	seenImgs := make(map[string]struct{}, len(p.Photos)+1)
	addImg := func(raw string) {
		raw = strings.TrimSpace(raw)
		if raw == "" {
			return
		}
		if strings.HasPrefix(raw, "/") {
			raw = seoBaseURL + raw
		}
		if !strings.HasPrefix(raw, "https://") {
			return
		}
		if _, exists := seenImgs[raw]; exists {
			return
		}
		seenImgs[raw] = struct{}{}
		imagesList = append(imagesList, raw)
	}

	for _, ph := range p.Photos {
		if ph.Full != "" {
			addImg(ph.Full)
		} else if ph.W600 != "" {
			addImg(ph.W600)
		}
	}
	if len(imagesList) == 0 {
		for _, raw := range p.Images {
			addImg(raw)
		}
	}
	if len(imagesList) > 0 {
		imgURL = imagesList[0]
		isDefaultImage = false
	} else {
		imagesList = []string{imgURL}
	}

	// JSON-LD Product Schema (strictly honest pricing, availability, and seller metadata)
	type BrandSchema struct {
		Type string `json:"@type"`
		Name string `json:"name"`
	}
	type SellerSchema struct {
		ID   string `json:"@id,omitempty"`
		Type string `json:"@type"`
		Name string `json:"name"`
		URL  string `json:"url"`
	}
	type CountrySchema struct {
		Type string `json:"@type"`
		Name string `json:"name"`
	}
	type OfferSchema struct {
		Type            string       `json:"@type"`
		URL             string       `json:"url"`
		PriceCurrency   string       `json:"priceCurrency"`
		Price           int64        `json:"price"`
		PriceValidUntil string       `json:"priceValidUntil,omitempty"`
		Availability    string       `json:"availability"`
		ItemCondition   string       `json:"itemCondition"`
		Seller          SellerSchema `json:"seller"`
	}
	type ProductSchema struct {
		Context         string         `json:"@context"`
		Type            string         `json:"@type"`
		Name            string         `json:"name"`
		Image           []string       `json:"image"`
		Description     string         `json:"description"`
		SKU             string         `json:"sku,omitempty"`
		Category        string         `json:"category,omitempty"`
		Brand           BrandSchema    `json:"brand"`
		CountryOfOrigin *CountrySchema `json:"countryOfOrigin,omitempty"`
		Offers          *OfferSchema   `json:"offers,omitempty"`
	}

	availability := "https://schema.org/InStock"
	stockText := "В наличии на складе в Кванджу (Южная Корея)"
	if !p.InStock {
		availability = "https://schema.org/OutOfStock"
		stockText = "Нет в наличии (под заказ со склада в Южной Корее)"
	}

	var offer *OfferSchema
	if p.PriceKRW > 0 {
		offer = &OfferSchema{
			Type:            "Offer",
			URL:             canonicalURL,
			PriceCurrency:   "KRW",
			Price:           p.PriceKRW,
			PriceValidUntil: time.Now().AddDate(1, 0, 0).Format("2006-01-02"),
			Availability:    availability,
			ItemCondition:   "https://schema.org/NewCondition",
			Seller: SellerSchema{
				ID:   seoBaseURL + "/#organization",
				Type: "Organization",
				Name: "MK KOREA COSMETIC",
				URL:  seoBaseURL + "/",
			},
		}
	}

	prodJSON := ProductSchema{
		Context:     "https://schema.org/",
		Type:        "Product",
		Name:        p.Name,
		Image:       imagesList,
		Description: descText,
		SKU:         p.Code,
		Category:    p.CategoryName,
		CountryOfOrigin: &CountrySchema{
			Type: "Country",
			Name: "KR",
		},
		Brand: BrandSchema{
			Type: "Brand",
			Name: brand,
		},
		Offers: offer,
	}
	prodBytes, _ := json.Marshal(prodJSON)

	crumbs := []struct {
		Name string
		Item string
	}{
		{Name: "Главная", Item: seoBaseURL + "/"},
		{Name: "Каталог", Item: seoBaseURL + "/catalog"},
	}
	if p.CategoryName != "" && p.CategorySlug != "" {
		crumbs = append(crumbs, struct {
			Name string
			Item string
		}{
			Name: p.CategoryName,
			Item: fmt.Sprintf("%s/catalog/%s", seoBaseURL, url.PathEscape(strings.TrimSpace(p.CategorySlug))),
		})
	}
	crumbs = append(crumbs, struct {
		Name string
		Item string
	}{
		Name: p.Name,
		Item: canonicalURL,
	})
	breadJSON := buildBreadcrumbJSON(crumbs)

	imgDims := ""
	if isDefaultImage {
		imgDims = "\n    <meta property=\"og:image:width\" content=\"1200\" />\n    <meta property=\"og:image:height\" content=\"630\" />"
	}

	priceMeta := ""
	if p.PriceKRW > 0 {
		priceMeta = fmt.Sprintf("\n    <meta property=\"product:price:amount\" content=\"%d\" />\n    <meta property=\"product:price:currency\" content=\"KRW\" />", p.PriceKRW)
	}

	metaTags := fmt.Sprintf(`
    <title>%s</title>
    <meta name="description" content="%s" />
    <meta name="keywords" content="%s, %s, корейская косметика, косметика из кореи, оптом, Южная Корея, оригинал, уход за кожей" />
    <link rel="canonical" href="%s" />

    <!-- Open Graph / Telegram / WhatsApp / Facebook -->
    <meta property="og:site_name" content="MK KOREA COSMETIC" />
    <meta property="og:type" content="product" />
    <meta property="og:title" content="%s" />
    <meta property="og:description" content="%s" />
    <meta property="og:url" content="%s" />
    <meta property="og:image" content="%s" />
    <meta property="og:image:secure_url" content="%s" />%s%s
    <meta property="og:image:alt" content="%s" />
    <meta property="og:locale" content="ru_RU" />%s

    <!-- Twitter Card -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="%s" />
    <meta name="twitter:description" content="%s" />
    <meta name="twitter:image" content="%s" />

    <!-- Schema.org JSON-LD -->
    <script type="application/ld+json">%s</script>
    <script type="application/ld+json">%s</script>
`,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		html.EscapeString(p.Name),
		html.EscapeString(brand),
		html.EscapeString(canonicalURL),
		html.EscapeString(ogTitleText),
		html.EscapeString(descText),
		html.EscapeString(canonicalURL),
		html.EscapeString(imgURL),
		html.EscapeString(imgURL),
		ogImageTypeTag(imgURL),
		imgDims,
		html.EscapeString(p.Name),
		priceMeta,
		html.EscapeString(ogTitleText),
		html.EscapeString(descText),
		html.EscapeString(imgURL),
		string(prodBytes),
		breadJSON,
	)

	// Server-side semantic HTML inside <div id="root"> for Googlebot & non-JS AI Search bots
	var rootBuf strings.Builder
	rootBuf.WriteString(`<main style="max-width:1100px;margin:0 auto;padding:24px;font-family:sans-serif">`)
	rootBuf.WriteString(`<nav aria-label="Breadcrumb"><a href="` + seoBaseURL + `/">Главная</a> / <a href="` + seoBaseURL + `/catalog">Каталог</a>`)
	if p.CategorySlug != "" && p.CategoryName != "" {
		rootBuf.WriteString(fmt.Sprintf(` / <a href="%s/catalog/%s">%s</a>`, seoBaseURL, url.PathEscape(strings.TrimSpace(p.CategorySlug)), html.EscapeString(p.CategoryName)))
	}
	rootBuf.WriteString(`</nav>`)
	rootBuf.WriteString(`<article itemscope itemtype="https://schema.org/Product">`)
	rootBuf.WriteString(fmt.Sprintf(`<h1 itemprop="name">%s</h1>`, html.EscapeString(p.Name)))
	rootBuf.WriteString(fmt.Sprintf(`<p>Бренд: <a href="%s/catalog?brand=%s" itemprop="brand">%s</a></p>`, seoBaseURL, encodeURIComponent(brand), html.EscapeString(brand)))
	if p.PriceKRW > 0 {
		rootBuf.WriteString(fmt.Sprintf(`<p>Цена: <strong>%s KRW (₩)</strong>`, formatNumber(p.PriceKRW)))
		if p.OldPriceKRW > p.PriceKRW {
			rootBuf.WriteString(fmt.Sprintf(` <del>%s ₩</del>`, formatNumber(p.OldPriceKRW)))
		}
		rootBuf.WriteString(fmt.Sprintf(` · %s (100%% оригинал K-FDA).</p>`, stockText))
	} else {
		rootBuf.WriteString(fmt.Sprintf(`<p>%s (100%% оригинал K-FDA).</p>`, stockText))
	}
	if p.Code != "" {
		rootBuf.WriteString(fmt.Sprintf(`<p>Артикул (SKU): <span itemprop="sku">%s</span></p>`, html.EscapeString(p.Code)))
	}
	if imgURL != "" {
		rootBuf.WriteString(fmt.Sprintf(`<img src="%s" alt="%s" itemprop="image" width="600" height="750" />`, html.EscapeString(imgURL), html.EscapeString(p.Name)))
	}
	bodyDesc := strings.TrimSpace(p.Description)
	if bodyDesc == "" {
		bodyDesc = descText
	}
	rootBuf.WriteString(fmt.Sprintf(`<section itemprop="description"><p>%s</p></section>`, html.EscapeString(cleanPreviewText(bodyDesc, 1200))))
	rootBuf.WriteString(`<section><p>Прямые поставки оригинальной корейской косметики оптом и в розницу со склада в Кванджу (Южная Корея). Курьер по Корее 1–2 рабочих дня, самовывоз в Кванджу бесплатно, международное авиа-карго с вылетом из Инчхона. Контакты: Telegram @mkcosmetkor, WhatsApp +82 10 8390 5577.</p></section>`)
	rootBuf.WriteString(`</article></main>`)

	if !includeRoot {
		return replaceHeadContent(baseHTML, metaTags)
	}
	return replaceHeadAndRootContent(baseHTML, metaTags, rootBuf.String())
}

func (inj *SEOInjector) injectCatalogSEO(ctx context.Context, baseHTML []byte, brand, category, categoryTitle string, page int, includeRoot bool) ([]byte, bool) {
	titleText := "Каталог корейской косметики со склада в Южной Корее — оптом и в розницу | MK KOREA COSMETIC"
	descText := "Широкий ассортимент оригинальной корейской косметики напрямую из Южной Кореи (склад в Кванджу). The History of Whoo, O HUI, SU:M37, Sulwhasoo, HERA, CNP Laboratory, USOLAB, Medi-Peel, Manyo. Оптовые и розничные цены в KRW."
	canonicalURL := seoBaseURL + "/catalog"
	h1Text := "Каталог корейской косметики — MK KOREA COSMETIC"

	crumbs := []struct {
		Name string
		Item string
	}{
		{Name: "Главная", Item: seoBaseURL + "/"},
		{Name: "Каталог", Item: seoBaseURL + "/catalog"},
	}

	if brand != "" {
		titleText = fmt.Sprintf("%s — корейская косметика оптом и в розницу со склада в Южной Корее | MK KOREA COSMETIC", brand)
		descText = fmt.Sprintf("Купить оригинальную косметику %s напрямую со склада в Кванджу (Южная Корея). 100%% оригинал K-FDA, оптовые и розничные поставки по Корее и миру.", brand)
		canonicalURL = fmt.Sprintf("%s/catalog?brand=%s", seoBaseURL, encodeURIComponent(brand))
		h1Text = fmt.Sprintf("Корейская косметика %s — оригинал со склада в Южной Корее", brand)
		crumbs = append(crumbs, struct {
			Name string
			Item string
		}{Name: brand, Item: canonicalURL})
	} else if category != "" {
		catDisplay := strings.TrimSpace(categoryTitle)
		if catDisplay == "" {
			catDisplay = category
			if inj.catalogRepo != nil {
				if cats, err := inj.catalogRepo.GetCategories(ctx); err == nil {
					for _, c := range cats {
						if c.Slug == category && strings.TrimSpace(c.Title) != "" {
							catDisplay = strings.TrimSpace(c.Title)
							break
						}
					}
				}
			}
		}
		titleText = fmt.Sprintf("%s — корейская косметика со склада в Южной Корее | MK KOREA COSMETIC", catDisplay)
		descText = fmt.Sprintf("Каталог категории «%s» от ведущих корейских брендов со склада в Кванджу (Южная Корея). Доставка по Корее 1–2 дня и авиадоставка по миру.", catDisplay)
		canonicalURL = fmt.Sprintf("%s/catalog/%s", seoBaseURL, url.PathEscape(category))
		h1Text = fmt.Sprintf("%s — корейская косметика из Южной Кореи", catDisplay)
		crumbs = append(crumbs, struct {
			Name string
			Item string
		}{Name: catDisplay, Item: canonicalURL})
	}

	if page > 1 {
		sep := "?"
		if strings.Contains(canonicalURL, "?") {
			sep = "&"
		}
		canonicalURL = fmt.Sprintf("%s%spage=%d", canonicalURL, sep, page)
		titleText = fmt.Sprintf("%s — страница %d", titleText, page)
		h1Text = fmt.Sprintf("%s (страница %d)", h1Text, page)
	}

	// Fetch SSR product items for HTML body + ItemList JSON-LD
	type ListItemSchema struct {
		Type     string `json:"@type"`
		Position int    `json:"position"`
		Name     string `json:"name"`
		URL      string `json:"url"`
	}
	type ItemListSchema struct {
		Type            string           `json:"@type"`
		NumberOfItems   int              `json:"numberOfItems"`
		ItemListElement []ListItemSchema `json:"itemListElement"`
	}
	type CollectionPageSchema struct {
		Context     string          `json:"@context"`
		Type        string          `json:"@type"`
		Name        string          `json:"name"`
		Description string          `json:"description"`
		URL         string          `json:"url"`
		InLanguage  string          `json:"inLanguage"`
		MainEntity  *ItemListSchema `json:"mainEntity,omitempty"`
	}

	var listItems []ListItemSchema
	var rootBuf strings.Builder
	rootBuf.WriteString(`<main style="max-width:1100px;margin:0 auto;padding:24px;font-family:sans-serif">`)
	rootBuf.WriteString(`<nav aria-label="Breadcrumb"><a href="` + seoBaseURL + `/">Главная</a> / <a href="` + seoBaseURL + `/catalog">Каталог</a></nav>`)
	rootBuf.WriteString(fmt.Sprintf(`<h1>%s</h1><p>%s</p>`, html.EscapeString(h1Text), html.EscapeString(descText)))

	const pageSize = 24
	totalMatched := 0
	if inj.catalogRepo != nil {
		filter := repository.CatalogFilter{
			CategorySlug: category,
			Page:         page,
			PageSize:     pageSize,
			IncludeAdmin: false,
		}
		if brand != "" {
			filter.Brands = []string{brand}
		}
		if items, total, err := inj.catalogRepo.List(ctx, filter); err == nil {
			totalMatched = total
			if len(items) > 0 {
				listItems = make([]ListItemSchema, 0, len(items))
				rootBuf.WriteString(fmt.Sprintf(`<p>Показано %d из %d позиций (прямой склад в Кванджу, Южная Корея).</p>`, len(items), total))
				rootBuf.WriteString(`<section><ul>`)
				for _, it := range items {
					itSlug := strings.TrimSpace(it.Slug)
					if itSlug == "" || it.IsHidden || it.Archived {
						continue
					}
					itBrand := strings.TrimSpace(it.Brand)
					if it.BrandOverride != "" {
						itBrand = strings.TrimSpace(it.BrandOverride)
					}
					itURL := fmt.Sprintf("%s/product/%s", seoBaseURL, url.PathEscape(itSlug))
					rootBuf.WriteString(fmt.Sprintf(
						`<li><a href="%s">%s</a> — %s — %s KRW (₩)</li>`,
						html.EscapeString(itURL),
						html.EscapeString(it.Name),
						html.EscapeString(itBrand),
						formatNumber(it.PriceKRW),
					))
					listItems = append(listItems, ListItemSchema{
						Type:     "ListItem",
						Position: (page-1)*pageSize + len(listItems) + 1,
						Name:     it.Name,
						URL:      itURL,
					})
				}
				rootBuf.WriteString(`</ul></section>`)
			}
		}
	}
	rootBuf.WriteString(`</main>`)

	isEmptyBrand := brand != "" && totalMatched == 0
	robotsMeta := ""
	canonicalTag := fmt.Sprintf(`<link rel="canonical" href="%s" />`, html.EscapeString(canonicalURL))
	if isEmptyBrand {
		robotsMeta = "\n    <meta name=\"robots\" content=\"noindex, nofollow\" />"
		canonicalTag = ""
	}

	coll := CollectionPageSchema{
		Context:     "https://schema.org",
		Type:        "CollectionPage",
		Name:        h1Text,
		Description: descText,
		URL:         canonicalURL,
		InLanguage:  "ru",
	}
	if len(listItems) > 0 {
		coll.MainEntity = &ItemListSchema{
			Type:            "ItemList",
			NumberOfItems:   len(listItems),
			ItemListElement: listItems,
		}
	}
	collBytes, _ := json.Marshal(coll)
	breadJSON := buildBreadcrumbJSON(crumbs)

	metaTags := fmt.Sprintf(`
    <title>%s</title>
    <meta name="description" content="%s" />
    <meta name="keywords" content="корейская косметика, косметика из кореи, оптом из кореи, склад в кванджу, sulwhasoo, whoo, o hui, sum37, hera, medi-peel, manyo" />%s
    %s

    <!-- Open Graph -->
    <meta property="og:site_name" content="MK KOREA COSMETIC" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="%s" />
    <meta property="og:description" content="%s" />
    <meta property="og:url" content="%s" />
    <meta property="og:image" content="%s/og-image.jpg" />
    <meta property="og:image:secure_url" content="%s/og-image.jpg" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="%s" />
    <meta property="og:locale" content="ru_RU" />

    <!-- Twitter -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="%s" />
    <meta name="twitter:description" content="%s" />
    <meta name="twitter:image" content="%s/og-image.jpg" />

    <!-- Schema.org JSON-LD -->
    <script type="application/ld+json">%s</script>
    <script type="application/ld+json">%s</script>
`,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		robotsMeta,
		canonicalTag,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		html.EscapeString(canonicalURL),
		seoBaseURL,
		seoBaseURL,
		html.EscapeString(h1Text),
		html.EscapeString(titleText),
		html.EscapeString(descText),
		seoBaseURL,
		string(collBytes),
		breadJSON,
	)

	if !includeRoot {
		return replaceHeadContent(baseHTML, metaTags), isEmptyBrand
	}
	return replaceHeadAndRootContent(baseHTML, metaTags, rootBuf.String()), isEmptyBrand
}

func (inj *SEOInjector) injectHomeSEO(ctx context.Context, baseHTML []byte, includeRoot bool) []byte {
	titleText := "MK KOREA COSMETIC — Люксовая корейская косметика со склада в Южной Корее"
	descText := "Оптово-розничный склад оригинальной корейской косметики в Кванджу (Южная Корея): The History of Whoo, O HUI, SU:M37, Sulwhasoo, HERA, JOGABI, OSHIAREE PST-CELL, USOLAB, CNP Laboratory, Medi-Peel, Manyo. Прямые поставки из Кореи."
	canonicalURL := seoBaseURL + "/"

	websiteJSON := `{
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": "https://mkkoreacosmetic.com/#website",
  "name": "MK KOREA COSMETIC",
  "alternateName": ["MK Cosmetics", "MK Корея Косметик"],
  "url": "https://mkkoreacosmetic.com/",
  "inLanguage": "ru",
  "publisher": {
    "@id": "https://mkkoreacosmetic.com/#organization"
  }
}`

	orgJSON := `{
  "@context": "https://schema.org",
  "@type": "WholesaleStore",
  "@id": "https://mkkoreacosmetic.com/#organization",
  "name": "MK KOREA COSMETIC",
  "alternateName": ["MK Cosmetics", "MK Корея Косметик"],
  "url": "https://mkkoreacosmetic.com/",
  "logo": "https://mkkoreacosmetic.com/logo.png",
  "image": "https://mkkoreacosmetic.com/og-image.jpg",
  "description": "Оптово-розничный склад оригинальной люксовой и профессиональной корейской косметики в Кванджу (Южная Корея). 100% оригинал K-FDA со свежими батч-кодами, прямые цены в KRW.",
  "telephone": "+82-10-8390-5577",
  "sameAs": [
    "https://t.me/mkcosmetkor",
    "https://www.instagram.com/muhabbat.kim.mk/",
    "https://wa.me/821083905577"
  ],
  "address": {
    "@type": "PostalAddress",
    "addressLocality": "Gwangju",
    "addressCountry": "KR"
  },
  "openingHoursSpecification": [
    {
      "@type": "OpeningHoursSpecification",
      "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      "opens": "10:00",
      "closes": "19:00"
    }
  ],
  "contactPoint": [
    {
      "@type": "ContactPoint",
      "telephone": "+82-10-8390-5577",
      "contactType": "sales",
      "areaServed": ["KR", "RU", "KZ", "UZ", "KG", "BY", "US", "AE", "EU"],
      "availableLanguage": ["Russian", "Korean", "English"]
    }
  ],
  "knowsAbout": [
    "Корейская косметика",
    "K-Beauty",
    "JOGABI",
    "OSHIAREE PST-CELL",
    "USOLAB",
    "The History of Whoo",
    "Sulwhasoo",
    "O HUI",
    "SU:M37",
    "HERA",
    "CNP Laboratory",
    "Medi-Peel",
    "Manyo",
    "Оптовые поставки косметики из Южной Кореи"
  ],
  "priceRange": "$$",
  "currenciesAccepted": "KRW",
  "paymentAccepted": "Cash, Credit Card, Bank Transfer",
  "areaServed": ["KR", "RU", "KZ", "UZ", "KG", "BY"]
}`

	homeFaqs := []struct {
		Q string
		A string
	}{
		{
			Q: "Оригинальная ли косметика и откуда осуществляются отправки?",
			A: "100% оригинальная сертифицированная продукция с внутреннего рынка Южной Кореи (K-FDA). Все заказы комплектуются и отправляются напрямую с нашего оптового склада в Кванджу (Южная Корея) со свежими сроками годности и заводскими батч-кодами.",
		},
		{
			Q: "Как осуществляется доставка в Россию, Казахстан, Узбекистан и СНГ?",
			A: "Мы отправляем заказы авиа-карго напрямую из Южной Кореи (вылет из Инчхона). Перелёт занимает 2–5 рабочих дней; средний полный срок доставки до двери в СНГ составляет 7–14 рабочих дней в зависимости от города назначения (Москва, Алматы, Ташкент, Астана и др.). Каждому отправлению присваивается трек-номер для отслеживания.",
		},
		{
			Q: "Работаете ли вы оптом для магазинов, студий и косметологов?",
			A: "Да, MK KOREA COSMETIC — прямой оптовый поставщик. Мы предоставляем прозрачный оптовый прайс-лист в вонах (KRW), гибкую систему накопительных и объемных скидок, а также быструю сборку и отправку партий любого масштаба.",
		},
		{
			Q: "Какие способы оплаты принимаются?",
			A: "Принимаем банковский перевод в Южной Корее (무통장입금 — KB Kookmin, Shinhan, Woori), международные и корейские банковские карты, наличные при самовывозе в Кванджу. Для оптовых и международных заказов варианты оплаты (включая USDT) можно уточнить у менеджера.",
		},
		{
			Q: "Как оформить заказ через сайт?",
			A: "Добавьте интересующие товары в корзину и нажмите «Оформить заказ». Вы можете подтвердить заказ через сайт или связаться с нашим персональным менеджером в WhatsApp / Telegram для быстрой консультации.",
		},
		{
			Q: "Помогаете ли вы с подбором ухода?",
			A: "Да! Наши эксперты находятся в Корее и отлично знают составы и совместимость компонентов. Напишите нам в WhatsApp или Telegram свой тип кожи и задачи — мы составим индивидуальную программу ухода.",
		},
	}

	type FAQAnswer struct {
		Type string `json:"@type"`
		Text string `json:"text"`
	}
	type FAQQuestion struct {
		Type           string    `json:"@type"`
		Name           string    `json:"name"`
		AcceptedAnswer FAQAnswer `json:"acceptedAnswer"`
	}
	type FAQSchema struct {
		Context    string        `json:"@context"`
		Type       string        `json:"@type"`
		MainEntity []FAQQuestion `json:"mainEntity"`
	}
	faqEntities := make([]FAQQuestion, 0, len(homeFaqs))
	for _, f := range homeFaqs {
		faqEntities = append(faqEntities, FAQQuestion{
			Type:           "Question",
			Name:           f.Q,
			AcceptedAnswer: FAQAnswer{Type: "Answer", Text: f.A},
		})
	}
	faqBytes, _ := json.Marshal(FAQSchema{
		Context:    "https://schema.org",
		Type:       "FAQPage",
		MainEntity: faqEntities,
	})

	metaTags := fmt.Sprintf(`
    <title>%s</title>
    <meta name="description" content="%s" />
    <meta name="keywords" content="косметика из кореи, корейская косметика, корейская косметика оптом, косметика из южной кореи склад, кванджу, jogabi, oshiaree pst-cell, usolab, sulwhasoo, whoo, o hui, sum37, hera" />
    <link rel="canonical" href="%s" />

    <!-- Open Graph -->
    <meta property="og:site_name" content="MK KOREA COSMETIC" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="%s" />
    <meta property="og:description" content="%s" />
    <meta property="og:url" content="%s" />
    <meta property="og:image" content="%s/og-image.jpg" />
    <meta property="og:image:secure_url" content="%s/og-image.jpg" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="MK KOREA COSMETIC — оригинальная корейская косметика со склада в Кванджу" />
    <meta property="og:locale" content="ru_RU" />

    <!-- Twitter -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="%s" />
    <meta name="twitter:description" content="%s" />
    <meta name="twitter:image" content="%s/og-image.jpg" />

    <!-- Schema.org Rich Snippets JSON-LD -->
    <script type="application/ld+json">%s</script>
    <script type="application/ld+json">%s</script>
    <script type="application/ld+json">%s</script>
`,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		canonicalURL,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		canonicalURL,
		seoBaseURL,
		seoBaseURL,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		seoBaseURL,
		websiteJSON,
		orgJSON,
		string(faqBytes),
	)

	// Rich server-side semantic HTML for Googlebot first-pass and non-JS AI crawlers (GPTBot, ClaudeBot, PerplexityBot)
	var rootBuf strings.Builder
	rootBuf.WriteString(`<main style="max-width:1100px;margin:0 auto;padding:24px;font-family:sans-serif">`)
	rootBuf.WriteString(`<h1>Люксовый уход напрямую из Кореи — MK KOREA COSMETIC</h1>`)
	rootBuf.WriteString(`<p>Оптово-розничный склад оригинальной люксовой и профессиональной корейской косметики в Кванджу (Южная Корея). 100% оригинал K-FDA со свежими батч-кодами, прямые цены в южнокорейских вонах (KRW ₩) без посредников.</p>`)
	rootBuf.WriteString(`<nav aria-label="Основные разделы"><a href="` + seoBaseURL + `/catalog">Каталог</a> · <a href="` + seoBaseURL + `/delivery">Доставка и оплата</a> · <a href="` + seoBaseURL + `/about">О компании</a> · <a href="` + seoBaseURL + `/contacts">Контакты</a></nav>`)

	if inj.catalogRepo != nil {
		if cats, err := inj.catalogRepo.GetCategories(ctx); err == nil && len(cats) > 0 {
			rootBuf.WriteString(`<section><h2>Категории каталога</h2><ul>`)
			for _, c := range cats {
				if strings.TrimSpace(c.Slug) == "" || c.Count <= 0 {
					continue
				}
				rootBuf.WriteString(fmt.Sprintf(`<li><a href="%s/catalog/%s">%s</a> (%d)</li>`, seoBaseURL, url.PathEscape(strings.TrimSpace(c.Slug)), html.EscapeString(c.Title), c.Count))
			}
			rootBuf.WriteString(`</ul></section>`)
		}
		if brands, err := inj.catalogRepo.GetBrands(ctx); err == nil && len(brands) > 0 {
			cleanBrands := handler.FilterAndDedupeBrands(brands)
			if len(cleanBrands) > 0 {
				rootBuf.WriteString(`<section><h2>Популярные бренды</h2><ul>`)
				limit := len(cleanBrands)
				if limit > 25 {
					limit = 25
				}
				for _, br := range cleanBrands[:limit] {
					rootBuf.WriteString(fmt.Sprintf(`<li><a href="%s/catalog?brand=%s">%s</a> (%d)</li>`, seoBaseURL, encodeURIComponent(br.Name), html.EscapeString(br.Name), br.Count))
				}
				rootBuf.WriteString(`</ul></section>`)
			}
		}
	}

	rootBuf.WriteString(`<section><h2>Доставка и контакты</h2><p>Курьер по Южной Корее 1–2 рабочих дня (CJ Logistics, Post Office, Lotte). Самовывоз в Кванджу — бесплатно (Пн–Сб 10:00–19:00 KST). Международное авиа-карго из Инчхона в Россию, Казахстан, Узбекистан, Кыргызстан, Беларусь, Европу, США, ОАЭ и Азию. Телефон / WhatsApp: +82 10 8390 5577, Telegram: @mkcosmetkor, Instagram: @muhabbat.kim.mk.</p></section>`)
	rootBuf.WriteString(`<section id="faq"><h2>Вопросы и ответы о покупке и доставке</h2>`)
	for _, f := range homeFaqs {
		rootBuf.WriteString(fmt.Sprintf(`<h3>%s</h3><p>%s</p>`, html.EscapeString(f.Q), html.EscapeString(f.A)))
	}
	rootBuf.WriteString(`</section></main>`)

	if !includeRoot {
		return replaceHeadContent(baseHTML, metaTags)
	}
	return replaceHeadAndRootContent(baseHTML, metaTags, rootBuf.String())
}

// stripTag removes every HTML tag starting with prefix up to its matching closing '>'.
func stripTag(s, prefix string) string {
	for {
		idx := strings.Index(s, prefix)
		if idx == -1 {
			break
		}
		endRel := strings.IndexByte(s[idx:], '>')
		if endRel == -1 {
			break
		}
		s = s[:idx] + s[idx+endRel+1:]
	}
	return s
}

func replaceHeadContent(baseHTML []byte, newHeadTags string) []byte {
	s := string(baseHTML)

	// Remove default title
	if start := strings.Index(s, "<title>"); start != -1 {
		if end := strings.Index(s[start:], "</title>"); end != -1 {
			s = s[:start] + s[start+end+len("</title>"):]
		}
	}

	// Remove default fallback meta/og/twitter/canonical tags so injected ones take full precedence
	s = stripTag(s, `<meta name="description"`)
	s = stripTag(s, `<meta name="keywords"`)
	s = stripTag(s, `<meta name="robots"`)
	s = stripTag(s, `<meta property="og:`)
	s = stripTag(s, `<meta property="product:`)
	s = stripTag(s, `<meta name="twitter:`)
	s = stripTag(s, `<link rel="canonical"`)

	headEnd := strings.Index(s, "</head>")
	if headEnd != -1 {
		s = s[:headEnd] + newHeadTags + s[headEnd:]
	}

	return []byte(s)
}

func replaceHeadAndRootContent(baseHTML []byte, newHeadTags, rootHTML string) []byte {
	updated := string(replaceHeadContent(baseHTML, newHeadTags))
	if rootHTML != "" {
		updated = strings.Replace(updated, `<div id="root"></div>`, `<div id="root">`+rootHTML+`</div>`, 1)
	}
	return []byte(updated)
}

func (inj *SEOInjector) injectDeliverySEO(baseHTML []byte, includeRoot bool) []byte {
	titleText := "Доставка и оплата корейской косметики из Южной Кореи | MK KOREA COSMETIC"
	descText := "Курьерская доставка по Южной Корее (1–2 раб. дня), бесплатный самовывоз в Кванджу и международное авиа-карго из Инчхона в Россию, Казахстан, Узбекистан, СНГ, Европу, США и Азию."
	canonicalURL := seoBaseURL + "/delivery"

	deliveryFaqs := []struct {
		Q string
		A string
	}{
		{
			Q: "В какие страны осуществляется доставка корейской косметики?",
			A: "Мы осуществляем доставку курьером по Южной Корее, бесплатный самовывоз в Кванджу, а также регулярное международное авиа-карго из Инчхона в Россию, Казахстан, Узбекистан, Кыргызстан, Беларусь, Европу, США, ОАЭ и страны Азии.",
		},
		{
			Q: "Каковы сроки доставки из Южной Кореи?",
			A: "По Южной Корее курьерская доставка занимает 1–2 рабочих дня. Международное авиа-карго занимает 2–5 рабочих дней с момента вылета из Инчхона (средний полный срок до двери в СНГ — 7–14 рабочих дней).",
		},
		{
			Q: "Как оплачивается доставка?",
			A: "Самовывоз в Кванджу бесплатный (0 ₩). Доставка по Корее рассчитывается курьерской службой при отправке. Международное авиа-карго оплачивается по фактическому весу при получении в пункте выдачи.",
		},
		{
			Q: "Какие способы оплаты заказов доступны?",
			A: "Банковский перевод в Южной Корее (무통장입금 — KB Kookmin, Shinhan, Woori), международные и корейские банковские карты, а также наличный расчёт при самовывозе в Кванджу.",
		},
	}

	type FAQAnswer struct {
		Type string `json:"@type"`
		Text string `json:"text"`
	}
	type FAQQuestion struct {
		Type           string    `json:"@type"`
		Name           string    `json:"name"`
		AcceptedAnswer FAQAnswer `json:"acceptedAnswer"`
	}
	type FAQSchema struct {
		Context    string        `json:"@context"`
		Type       string        `json:"@type"`
		MainEntity []FAQQuestion `json:"mainEntity"`
	}
	faqEntities := make([]FAQQuestion, 0, len(deliveryFaqs))
	for _, f := range deliveryFaqs {
		faqEntities = append(faqEntities, FAQQuestion{
			Type:           "Question",
			Name:           f.Q,
			AcceptedAnswer: FAQAnswer{Type: "Answer", Text: f.A},
		})
	}
	faqBytes, _ := json.Marshal(FAQSchema{
		Context:    "https://schema.org",
		Type:       "FAQPage",
		MainEntity: faqEntities,
	})

	pageJSON := fmt.Sprintf(`{"@context":"https://schema.org","@type":"WebPage","name":%q,"description":%q,"url":%q,"inLanguage":"ru","publisher":{"@id":"https://mkkoreacosmetic.com/#organization"}}`, titleText, descText, canonicalURL)
	breadJSON := buildBreadcrumbJSON([]struct {
		Name string
		Item string
	}{
		{Name: "Главная", Item: seoBaseURL + "/"},
		{Name: "Доставка и оплата", Item: canonicalURL},
	})

	metaTags := fmt.Sprintf(`
    <title>%s</title>
    <meta name="description" content="%s" />
    <meta name="keywords" content="доставка косметики из кореи, карго корея, самовывоз кванджу, доставка в россию, доставка в казахстан, доставка в узбекистан" />
    <link rel="canonical" href="%s" />

    <!-- Open Graph -->
    <meta property="og:site_name" content="MK KOREA COSMETIC" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="%s" />
    <meta property="og:description" content="%s" />
    <meta property="og:url" content="%s" />
    <meta property="og:image" content="%s/og-image.jpg" />
    <meta property="og:image:secure_url" content="%s/og-image.jpg" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:locale" content="ru_RU" />

    <!-- Twitter -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="%s" />
    <meta name="twitter:description" content="%s" />
    <meta name="twitter:image" content="%s/og-image.jpg" />

    <script type="application/ld+json">%s</script>
    <script type="application/ld+json">%s</script>
    <script type="application/ld+json">%s</script>
`,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		canonicalURL,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		canonicalURL,
		seoBaseURL,
		seoBaseURL,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		seoBaseURL,
		pageJSON,
		breadJSON,
		string(faqBytes),
	)

	var rootBuf strings.Builder
	rootBuf.WriteString(`<main style="max-width:1100px;margin:0 auto;padding:24px;font-family:sans-serif">`)
	rootBuf.WriteString(`<nav aria-label="Breadcrumb"><a href="` + seoBaseURL + `/">Главная</a> / Доставка и оплата</nav>`)
	rootBuf.WriteString(`<h1>Доставка и оплата — MK KOREA COSMETIC</h1>`)
	rootBuf.WriteString(`<p>Прямые поставки оригинальной корейской косметики со склада в Кванджу (Южная Корея) без посредников.</p>`)
	rootBuf.WriteString(`<section><h2>Доставка по Южной Корее</h2><p>Курьерскими службами CJ Logistics, Post Office, Lotte за 1–2 рабочих дня. Отправка ежедневно с понедельника по субботу.</p></section>`)
	rootBuf.WriteString(`<section><h2>Самовывоз (Кванджу, Южная Корея)</h2><p>Бесплатно (0 ₩). График: Пн–Сб с 10:00 до 19:00 KST по предварительному согласованию.</p></section>`)
	rootBuf.WriteString(`<section><h2>Международная доставка по всему миру</h2><p>Экспресс авиа-карго с вылетом из Инчхона в СНГ, США, Европу, ОАЭ и страны Азии: 2–5 рабочих дней в пути; оплата по фактическому весу при получении.</p></section>`)
	rootBuf.WriteString(`<section><h2>Способы оплаты (KRW ₩)</h2><p>Банковский перевод в Корее (KB Kookmin, Shinhan, Woori), международные и корейские карты, наличные при самовывозе.</p></section>`)
	rootBuf.WriteString(`<section><h2>Вопросы и ответы</h2>`)
	for _, f := range deliveryFaqs {
		rootBuf.WriteString(fmt.Sprintf(`<h3>%s</h3><p>%s</p>`, html.EscapeString(f.Q), html.EscapeString(f.A)))
	}
	rootBuf.WriteString(`</section></main>`)

	if !includeRoot {
		return replaceHeadContent(baseHTML, metaTags)
	}
	return replaceHeadAndRootContent(baseHTML, metaTags, rootBuf.String())
}

func (inj *SEOInjector) injectAboutSEO(baseHTML []byte, includeRoot bool) []byte {
	titleText := "О компании MK KOREA COSMETIC — Оптово-розничный склад в Южной Корее"
	descText := "MK KOREA COSMETIC — прямой поставщик сертифицированной корейской косметики оптом и в розницу. Склад в Кванджу (Южная Корея), 100% оригинальная продукция K-FDA, цены в KRW."
	canonicalURL := seoBaseURL + "/about"

	pageJSON := fmt.Sprintf(`{"@context":"https://schema.org","@type":"AboutPage","name":%q,"description":%q,"url":%q,"inLanguage":"ru","mainEntity":{"@id":"https://mkkoreacosmetic.com/#organization"}}`, titleText, descText, canonicalURL)
	breadJSON := buildBreadcrumbJSON([]struct {
		Name string
		Item string
	}{
		{Name: "Главная", Item: seoBaseURL + "/"},
		{Name: "О компании", Item: canonicalURL},
	})

	metaTags := fmt.Sprintf(`
    <title>%s</title>
    <meta name="description" content="%s" />
    <meta name="keywords" content="о компании mk korea cosmetic, оптовый склад косметики кванджу, поставщик корейской косметики, официальная корейская косметика" />
    <link rel="canonical" href="%s" />

    <!-- Open Graph -->
    <meta property="og:site_name" content="MK KOREA COSMETIC" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="%s" />
    <meta property="og:description" content="%s" />
    <meta property="og:url" content="%s" />
    <meta property="og:image" content="%s/og-image.jpg" />
    <meta property="og:image:secure_url" content="%s/og-image.jpg" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:locale" content="ru_RU" />

    <!-- Twitter -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="%s" />
    <meta name="twitter:description" content="%s" />
    <meta name="twitter:image" content="%s/og-image.jpg" />

    <script type="application/ld+json">%s</script>
    <script type="application/ld+json">%s</script>
`,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		canonicalURL,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		canonicalURL,
		seoBaseURL,
		seoBaseURL,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		seoBaseURL,
		pageJSON,
		breadJSON,
	)

	rootHTML := `<main style="max-width:1100px;margin:0 auto;padding:24px;font-family:sans-serif">` +
		`<nav aria-label="Breadcrumb"><a href="` + seoBaseURL + `/">Главная</a> / О компании</nav>` +
		`<h1>О бренде MK KOREA COSMETIC</h1>` +
		`<p>Мы находимся в Кванджу (Республика Корея) и предоставляем доступ к 100% оригинальной корейской косметике напрямую со складов производителей и официальных дистрибьюторов в Южной Корее.</p>` +
		`<ul><li>100% подлинность: проверка сроков годности, батч-кодов и стандартов K-FDA.</li>` +
		`<li>Корейские цены: прямой расчёт в южнокорейских вонах (KRW ₩) без лишних наценок.</li>` +
		`<li>Экспертный отбор: The History of Whoo, O HUI, SU:M37, Sulwhasoo, HERA, CNP Laboratory, USOLAB, Medi-Peel, Manyo, Round Lab, Anua, Medicube, Torriden.</li></ul>` +
		`<p><a href="` + seoBaseURL + `/catalog">Перейти в каталог</a></p></main>`

	if !includeRoot {
		return replaceHeadContent(baseHTML, metaTags)
	}
	return replaceHeadAndRootContent(baseHTML, metaTags, rootHTML)
}

func (inj *SEOInjector) injectContactsSEO(baseHTML []byte, includeRoot bool) []byte {
	titleText := "Контакты оптово-розничного склада в Южной Корее | MK KOREA COSMETIC"
	descText := "Свяжитесь с MK KOREA COSMETIC: WhatsApp +82 10 8390 5577, Telegram @mkcosmetkor, Instagram @muhabbat.kim.mk. Склад в Кванджу (Республика Корея), Пн–Сб 10:00–19:00 KST."
	canonicalURL := seoBaseURL + "/contacts"

	pageJSON := fmt.Sprintf(`{"@context":"https://schema.org","@type":"ContactPage","name":%q,"description":%q,"url":%q,"inLanguage":"ru","mainEntity":{"@id":"https://mkkoreacosmetic.com/#organization"}}`, titleText, descText, canonicalURL)
	breadJSON := buildBreadcrumbJSON([]struct {
		Name string
		Item string
	}{
		{Name: "Главная", Item: seoBaseURL + "/"},
		{Name: "Контакты", Item: canonicalURL},
	})

	metaTags := fmt.Sprintf(`
    <title>%s</title>
    <meta name="description" content="%s" />
    <meta name="keywords" content="контакты mk korea cosmetic, телефон склад корея, кванджу, whatsapp корейская косметика, telegram канал корейская косметика" />
    <link rel="canonical" href="%s" />

    <!-- Open Graph -->
    <meta property="og:site_name" content="MK KOREA COSMETIC" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="%s" />
    <meta property="og:description" content="%s" />
    <meta property="og:url" content="%s" />
    <meta property="og:image" content="%s/og-image.jpg" />
    <meta property="og:image:secure_url" content="%s/og-image.jpg" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:locale" content="ru_RU" />

    <!-- Twitter -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="%s" />
    <meta name="twitter:description" content="%s" />
    <meta name="twitter:image" content="%s/og-image.jpg" />

    <script type="application/ld+json">%s</script>
    <script type="application/ld+json">%s</script>
`,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		canonicalURL,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		canonicalURL,
		seoBaseURL,
		seoBaseURL,
		html.EscapeString(titleText),
		html.EscapeString(descText),
		seoBaseURL,
		pageJSON,
		breadJSON,
	)

	rootHTML := `<main style="max-width:1100px;margin:0 auto;padding:24px;font-family:sans-serif">` +
		`<nav aria-label="Breadcrumb"><a href="` + seoBaseURL + `/">Главная</a> / Контакты</nav>` +
		`<h1>Контакты MK KOREA COSMETIC</h1>` +
		`<ul><li>Телефон и WhatsApp: <a href="tel:+821083905577">+82 10 8390 5577</a> (<a href="https://wa.me/821083905577">wa.me/821083905577</a>)</li>` +
		`<li>Telegram: <a href="https://t.me/mkcosmetkor">@mkcosmetkor</a></li>` +
		`<li>Instagram: <a href="https://www.instagram.com/muhabbat.kim.mk/">@muhabbat.kim.mk</a></li>` +
		`<li>Адрес склада: Республика Корея, Кванджу</li>` +
		`<li>Режим работы: Пн–Сб, 10:00–19:00 KST</li></ul></main>`

	if !includeRoot {
		return replaceHeadContent(baseHTML, metaTags)
	}
	return replaceHeadAndRootContent(baseHTML, metaTags, rootHTML)
}

func (inj *SEOInjector) injectNoindexSEO(baseHTML []byte, title string) []byte {
	if title == "" {
		title = "MK KOREA COSMETIC"
	}
	metaTags := fmt.Sprintf(`
    <title>%s</title>
    <meta name="robots" content="noindex, nofollow" />
`,
		html.EscapeString(title),
	)
	return replaceHeadContent(baseHTML, metaTags)
}

func (inj *SEOInjector) injectNotFoundSEO(baseHTML []byte, title, message string, includeRoot bool) []byte {
	metaTags := fmt.Sprintf(`
    <title>%s</title>
    <meta name="robots" content="noindex, nofollow" />
`,
		html.EscapeString(title),
	)
	if !includeRoot {
		return replaceHeadContent(baseHTML, metaTags)
	}
	rootHTML := fmt.Sprintf(`<main style="max-width:800px;margin:0 auto;padding:48px 24px;font-family:sans-serif;text-align:center"><h1>%s</h1><p>%s</p><p><a href="%s/">На главную</a> · <a href="%s/catalog">Перейти в каталог</a></p></main>`,
		html.EscapeString(title),
		html.EscapeString(message),
		seoBaseURL,
		seoBaseURL,
	)
	return replaceHeadAndRootContent(baseHTML, metaTags, rootHTML)
}
