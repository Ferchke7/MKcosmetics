package handler

import (
	"context"
	"encoding/xml"
	"fmt"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"
	"unicode"

	"mkcosmetics/server/internal/domain/entity"
	"mkcosmetics/server/internal/domain/repository"
)

func encodeURIComponent(s string) string {
	return strings.ReplaceAll(url.QueryEscape(s), "+", "%20")
}

// nonBrandNoiseWords filters out generic words accidentally parsed as "brands" from product titles
// so sitemaps and /llms.txt only advertise real cosmetic brands.
var nonBrandNoiseWords = map[string]bool{
	"korean": true, "korea": true, "skin": true, "life": true, "make": true,
	"night": true, "salon": true, "super": true, "veil": true, "black": true,
	"happy": true, "healthy": true, "luxury": true, "red": true, "premium": true,
	"radiant": true, "inner": true, "centric": true, "medicated": true, "cactus": true,
	"angels": true, "blood": true, "body": true, "aqua": true, "years": true,
	"trian": true, "infl": true, "blue": true, "white": true, "gold": true,
	"green": true, "pink": true, "silver": true, "rich": true, "soft": true,
	"pure": true, "deep": true, "real": true, "mild": true, "fresh": true,
	"clear": true, "total": true, "double": true, "multi": true, "active": true,
	"natural": true, "essential": true, "intensive": true, "moist": true, "glow": true,
	"moisture": true, "repair": true, "lifting": true, "lifting cream": true, "whitening": true,
	"anti-inflammatory": true, "concentrated ginseng": true, "miracle toning": true,
	"capsule aqua": true, "capsule cica": true, "capsule pdrn": true, "water-ful": true,
	"mk collection": true, "фруктовое": true, "функциональное": true, "биологически": true,
	"концентрат": true, "корейская": true, "медовые": true, "сменный": true, "черный": true,
	"крем": true, "маска": true, "набор": true, "пробник": true, "пробники": true,
	"шампунь": true, "пенка": true, "тонер": true, "сыворотка": true, "бальзам": true,
}

func isIndexableBrand(name string, count int) bool {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" || count < 2 {
		return false
	}
	if strings.HasPrefix(trimmed, `"`) || strings.HasPrefix(trimmed, `'`) || strings.HasSuffix(trimmed, `"`) {
		return false
	}
	if len([]rune(trimmed)) < 2 {
		return false
	}
	lower := strings.ToLower(trimmed)
	if nonBrandNoiseWords[lower] {
		return false
	}
	// Reject brands whose first word is Cyrillic generic descriptor (all known Korean brands are Latin/numbers)
	hasLetter := false
	hasCyrillic := false
	for _, r := range trimmed {
		if unicode.IsLetter(r) {
			hasLetter = true
			if unicode.In(r, unicode.Cyrillic) {
				hasCyrillic = true
			}
		}
	}
	if !hasLetter || hasCyrillic {
		return false
	}
	return true
}

// FilterAndDedupeBrands filters out generic non-brand noise and merges case-duplicate brand names.
func FilterAndDedupeBrands(brands []entity.CatalogBrand) []entity.CatalogBrand {
	type agg struct {
		canonical string
		slug      string
		count     int
		bestCount int
	}
	merged := make(map[string]*agg, len(brands))
	for _, b := range brands {
		name := strings.TrimSpace(b.Name)
		if name == "" {
			continue
		}
		// Normalize punctuation-only brand variants (e.g. "Y.N.M" and "YNM") for deduplication
		key := strings.ReplaceAll(strings.ToLower(name), ".", "")
		key = strings.ReplaceAll(key, `"`, "")
		entry, ok := merged[key]
		if !ok {
			merged[key] = &agg{
				canonical: name,
				slug:      b.Slug,
				count:     b.Count,
				bestCount: b.Count,
			}
			continue
		}
		entry.count += b.Count
		// Prefer cleaner name without dots/quotes when tied on count
		cleanCandidate := !strings.ContainsAny(name, `."`)
		cleanCurrent := !strings.ContainsAny(entry.canonical, `."`)
		if b.Count > entry.bestCount || (b.Count == entry.bestCount && cleanCandidate && !cleanCurrent) {
			entry.canonical = name
			entry.slug = b.Slug
			entry.bestCount = b.Count
		}
	}

	out := make([]entity.CatalogBrand, 0, len(merged))
	for _, entry := range merged {
		if !isIndexableBrand(entry.canonical, entry.count) {
			continue
		}
		out = append(out, entity.CatalogBrand{
			Name:  entry.canonical,
			Slug:  entry.slug,
			Count: entry.count,
		})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Count != out[j].Count {
			return out[i].Count > out[j].Count
		}
		return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name)
	})
	return out
}

type SEOHandler struct {
	catalogRepo repository.CatalogRepository
}

func NewSEOHandler(catalogRepo repository.CatalogRepository) *SEOHandler {
	return &SEOHandler{
		catalogRepo: catalogRepo,
	}
}

func formatRobotsGroup(agent string) string {
	return fmt.Sprintf(`User-agent: %s
Allow: /
Allow: /catalog
Allow: /product/
Allow: /uploads/
Disallow: /admin/
Disallow: /admin
Disallow: /api/
Disallow: /erp
Disallow: /erp-beta
Disallow: /*?*q=*
Disallow: /*search_term_string*
`, agent)
}

// Robots.txt Handler
func (h *SEOHandler) GetRobotsTXT(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=86400")

	// Note: /checkout and /wishlist are intentionally NOT disallowed here so Googlebot
	// can crawl them and honor their X-Robots-Tag / <meta name="robots" content="noindex, nofollow">
	// without generating "Indexed, though blocked by robots.txt" Search Console warnings.
	agents := []string{
		"*",
		"Googlebot",
		"Yandex",
		"OAI-SearchBot",
		"GPTBot",
		"ChatGPT-User",
		"PerplexityBot",
		"ClaudeBot",
		"Claude-Web",
		"anthropic-ai",
		"Google-Extended",
		"Applebot-Extended",
		"Amazonbot",
		"Meta-ExternalAgent",
		"DuckAssistBot",
		"MistralAI-User",
	}

	var b strings.Builder
	for _, agent := range agents {
		b.WriteString(formatRobotsGroup(agent))
		b.WriteString("\n")
	}

	b.WriteString(`User-agent: Googlebot-Image
Allow: /uploads/
Allow: /

User-agent: YandexImages
Allow: /uploads/
Allow: /

# AI / LLM Catalog Discovery (GEO 2026-2027)
# https://mkkoreacosmetic.com/llms.txt
# https://mkkoreacosmetic.com/llms-full.txt

Sitemap: https://mkkoreacosmetic.com/sitemap.xml
`)
	_, _ = w.Write([]byte(b.String()))
}

// Sitemap XML structures with Google Image Sitemap Extensions
type SitemapImage struct {
	XMLName xml.Name `xml:"image:image"`
	Loc     string   `xml:"image:loc"`
	Title   string   `xml:"image:title,omitempty"`
	Caption string   `xml:"image:caption,omitempty"`
}

type SitemapURL struct {
	XMLName    xml.Name       `xml:"url"`
	Loc        string         `xml:"loc"`
	LastMod    string         `xml:"lastmod,omitempty"`
	ChangeFreq string         `xml:"changefreq,omitempty"`
	Priority   string         `xml:"priority,omitempty"`
	Images     []SitemapImage `xml:"image:image,omitempty"`
}

type SitemapURLSet struct {
	XMLName    xml.Name     `xml:"urlset"`
	XMLNS      string       `xml:"xmlns,attr"`
	XMLNSImage string       `xml:"xmlns:image,attr,omitempty"`
	URLs       []SitemapURL `xml:"url"`
}

// Sitemap Index structures (Standard protocol for multi-part sitemaps)
type SitemapIndexEntry struct {
	XMLName xml.Name `xml:"sitemap"`
	Loc     string   `xml:"loc"`
	LastMod string   `xml:"lastmod,omitempty"`
}

type SitemapIndex struct {
	XMLName  xml.Name            `xml:"sitemapindex"`
	XMLNS    string              `xml:"xmlns,attr"`
	Sitemaps []SitemapIndexEntry `xml:"sitemap"`
}

func writeXML(w http.ResponseWriter, data interface{}) {
	w.Header().Set("Content-Type", "application/xml; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=3600")

	_, _ = w.Write([]byte(xml.Header))
	enc := xml.NewEncoder(w)
	enc.Indent("", "  ")
	_ = enc.Encode(data)
}

func (h *SEOHandler) latestProductUpdated(ctx context.Context) (time.Time, map[string]time.Time, map[string]time.Time) {
	var globalMax time.Time
	catMax := make(map[string]time.Time)
	brandMax := make(map[string]time.Time)

	if h.catalogRepo == nil {
		return globalMax, catMax, brandMax
	}
	products, _, err := h.catalogRepo.List(ctx, repository.CatalogFilter{
		Page:         1,
		PageSize:     10000,
		IncludeAdmin: false,
	})
	if err != nil {
		return globalMax, catMax, brandMax
	}
	for _, p := range products {
		if p.IsHidden || p.Archived || p.UpdatedAt.IsZero() {
			continue
		}
		if p.UpdatedAt.After(globalMax) {
			globalMax = p.UpdatedAt
		}
		if p.CategorySlug != "" && p.UpdatedAt.After(catMax[p.CategorySlug]) {
			catMax[p.CategorySlug] = p.UpdatedAt
		}
		brandName := strings.TrimSpace(p.Brand)
		if p.BrandOverride != "" {
			brandName = strings.TrimSpace(p.BrandOverride)
		}
		if brandName != "" {
			key := strings.ToLower(brandName)
			if p.UpdatedAt.After(brandMax[key]) {
				brandMax[key] = p.UpdatedAt
			}
		}
	}
	return globalMax, catMax, brandMax
}

// GetSitemapXML returns the Master Sitemap Index referencing specialized child sitemaps
func (h *SEOHandler) GetSitemapXML(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	baseURL := "https://mkkoreacosmetic.com"
	globalMax, _, _ := h.latestProductUpdated(ctx)
	lastMod := ""
	if !globalMax.IsZero() {
		lastMod = globalMax.Format("2006-01-02")
	}

	idx := SitemapIndex{
		XMLNS: "http://www.sitemaps.org/schemas/sitemap/0.9",
		Sitemaps: []SitemapIndexEntry{
			{Loc: baseURL + "/sitemap-main.xml", LastMod: lastMod},
			{Loc: baseURL + "/sitemap-categories.xml", LastMod: lastMod},
			{Loc: baseURL + "/sitemap-brands.xml", LastMod: lastMod},
			{Loc: baseURL + "/sitemap-products.xml", LastMod: lastMod},
		},
	}

	writeXML(w, idx)
}

// GetSitemapMainXML returns static landing pages
func (h *SEOHandler) GetSitemapMainXML(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	baseURL := "https://mkkoreacosmetic.com"
	globalMax, _, _ := h.latestProductUpdated(ctx)
	catalogLastMod := ""
	if !globalMax.IsZero() {
		catalogLastMod = globalMax.Format("2006-01-02")
	}

	urlSet := SitemapURLSet{
		XMLNS: "http://www.sitemaps.org/schemas/sitemap/0.9",
		URLs:  make([]SitemapURL, 0, 10),
	}

	staticPages := []struct {
		path     string
		freq     string
		priority string
		lastMod  string
	}{
		{"/", "daily", "1.0", catalogLastMod},
		{"/catalog", "daily", "0.9", catalogLastMod},
		{"/delivery", "weekly", "0.7", ""},
		{"/about", "monthly", "0.6", ""},
		{"/contacts", "monthly", "0.6", ""},
	}

	for _, p := range staticPages {
		urlSet.URLs = append(urlSet.URLs, SitemapURL{
			Loc:        baseURL + p.path,
			LastMod:    p.lastMod,
			ChangeFreq: p.freq,
			Priority:   p.priority,
		})
	}

	writeXML(w, urlSet)
}

// GetSitemapCategoriesXML returns all non-empty catalog categories with real lastmod timestamps
func (h *SEOHandler) GetSitemapCategoriesXML(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	baseURL := "https://mkkoreacosmetic.com"
	_, catMax, _ := h.latestProductUpdated(ctx)

	urlSet := SitemapURLSet{
		XMLNS: "http://www.sitemaps.org/schemas/sitemap/0.9",
		URLs:  make([]SitemapURL, 0, 50),
	}

	categories, err := h.catalogRepo.GetCategories(ctx)
	if err == nil {
		for _, cat := range categories {
			slug := strings.TrimSpace(cat.Slug)
			if slug == "" || cat.Count <= 0 {
				continue
			}
			lastMod := ""
			if t, ok := catMax[slug]; ok && !t.IsZero() {
				lastMod = t.Format("2006-01-02")
			}
			urlSet.URLs = append(urlSet.URLs, SitemapURL{
				Loc:        fmt.Sprintf("%s/catalog/%s", baseURL, url.PathEscape(slug)),
				LastMod:    lastMod,
				ChangeFreq: "daily",
				Priority:   "0.8",
			})
		}
	}

	writeXML(w, urlSet)
}

// GetSitemapBrandsXML returns real, deduplicated catalog brands with >= 2 active products
func (h *SEOHandler) GetSitemapBrandsXML(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	baseURL := "https://mkkoreacosmetic.com"
	_, _, brandMax := h.latestProductUpdated(ctx)

	urlSet := SitemapURLSet{
		XMLNS: "http://www.sitemaps.org/schemas/sitemap/0.9",
		URLs:  make([]SitemapURL, 0, 100),
	}

	brands, err := h.catalogRepo.GetBrands(ctx)
	if err == nil {
		cleanBrands := FilterAndDedupeBrands(brands)
		for _, b := range cleanBrands {
			lastMod := ""
			if t, ok := brandMax[strings.ToLower(b.Name)]; ok && !t.IsZero() {
				lastMod = t.Format("2006-01-02")
			}
			urlSet.URLs = append(urlSet.URLs, SitemapURL{
				Loc:        fmt.Sprintf("%s/catalog?brand=%s", baseURL, encodeURIComponent(b.Name)),
				LastMod:    lastMod,
				ChangeFreq: "daily",
				Priority:   "0.8",
			})
		}
	}

	writeXML(w, urlSet)
}

// GetSitemapProductsXML returns all active catalog products with Google Images extensions
func (h *SEOHandler) GetSitemapProductsXML(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 25*time.Second)
	defer cancel()

	baseURL := "https://mkkoreacosmetic.com"

	urlSet := SitemapURLSet{
		XMLNS:      "http://www.sitemaps.org/schemas/sitemap/0.9",
		XMLNSImage: "http://www.google.com/schemas/sitemap-image/1.1",
		URLs:       make([]SitemapURL, 0, 2000),
	}

	filter := repository.CatalogFilter{
		Page:         1,
		PageSize:     10000,
		IncludeAdmin: false,
	}

	products, _, err := h.catalogRepo.List(ctx, filter)
	if err == nil {
		seenSlugs := make(map[string]struct{}, len(products))
		for _, p := range products {
			slug := strings.TrimSpace(p.Slug)
			if slug == "" || p.IsHidden || p.Archived {
				continue
			}
			if _, dup := seenSlugs[slug]; dup {
				continue
			}
			seenSlugs[slug] = struct{}{}

			lastMod := ""
			if !p.UpdatedAt.IsZero() {
				lastMod = p.UpdatedAt.Format("2006-01-02")
			}

			productURL := SitemapURL{
				Loc:        fmt.Sprintf("%s/product/%s", baseURL, url.PathEscape(slug)),
				LastMod:    lastMod,
				ChangeFreq: "weekly",
				Priority:   "0.8",
				Images:     make([]SitemapImage, 0, len(p.Photos)),
			}

			brandName := strings.TrimSpace(p.Brand)
			if p.BrandOverride != "" {
				brandName = strings.TrimSpace(p.BrandOverride)
			}
			if brandName == "" {
				brandName = "Корейская косметика"
			}

			caption := fmt.Sprintf("%s — %s. Прямые поставки из Южной Кореи (Кванджу)", p.Name, brandName)

			seenImgs := make(map[string]struct{}, len(p.Photos))
			for _, photo := range p.Photos {
				imgURL := strings.TrimSpace(photo.Full)
				if imgURL == "" {
					imgURL = strings.TrimSpace(photo.W600)
				}
				if imgURL == "" {
					continue
				}
				if strings.HasPrefix(imgURL, "/") {
					imgURL = baseURL + imgURL
				}
				if !strings.HasPrefix(imgURL, "https://") {
					continue
				}
				if _, dup := seenImgs[imgURL]; dup {
					continue
				}
				seenImgs[imgURL] = struct{}{}

				productURL.Images = append(productURL.Images, SitemapImage{
					Loc:     imgURL,
					Title:   p.Name,
					Caption: caption,
				})
			}

			if len(productURL.Images) == 0 && len(p.Images) > 0 {
				for _, rawImg := range p.Images {
					rawImg = strings.TrimSpace(rawImg)
					if rawImg == "" {
						continue
					}
					if strings.HasPrefix(rawImg, "/") {
						rawImg = baseURL + rawImg
					}
					if !strings.HasPrefix(rawImg, "https://") {
						continue
					}
					if _, dup := seenImgs[rawImg]; dup {
						continue
					}
					seenImgs[rawImg] = struct{}{}

					productURL.Images = append(productURL.Images, SitemapImage{
						Loc:     rawImg,
						Title:   p.Name,
						Caption: caption,
					})
				}
			}

			urlSet.URLs = append(urlSet.URLs, productURL)
		}
	}

	writeXML(w, urlSet)
}

// GetLLMsTXT serves /llms.txt for AI search engines (ChatGPT Search, Perplexity, Claude, Gemini)
func (h *SEOHandler) GetLLMsTXT(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()

	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=3600")

	var b strings.Builder
	b.WriteString("# MK KOREA COSMETIC\n\n")
	b.WriteString("> Оптово-розничный интернет-магазин и прямой склад оригинальной люксовой и профессиональной корейской косметики в Южной Корее (Кванджу). 100% оригинал K-FDA со свежими батч-кодами, прямые цены в южнокорейских вонах (KRW ₩) без посредников.\n\n")

	b.WriteString("## Ключевые факты\n")
	b.WriteString("- Название: MK KOREA COSMETIC (MK Cosmetics / MK Корея Косметик)\n")
	b.WriteString("- Сайт: https://mkkoreacosmetic.com/\n")
	b.WriteString("- Формат: оптовые и розничные продажи (штучные заказы и поставки для магазинов, салонов и косметологов)\n")
	b.WriteString("- Расположение склада и самовывоз: Кванджу, Республика Корея (Gwangju, South Korea)\n")
	b.WriteString("- График работы: Пн–Сб, 10:00–19:00 KST (UTC+9)\n")
	b.WriteString("- Валюта каталога: южнокорейская вона (KRW ₩)\n")
	b.WriteString("- Подлинность: 100% оригинал с внутреннего рынка Южной Кореи, сертификация K-FDA, проверка сроков годности и батч-кодов перед отправкой\n")
	b.WriteString("- Контакты: WhatsApp/телефон +82 10 8390 5577 (https://wa.me/821083905577), Telegram @mkcosmetkor (https://t.me/mkcosmetkor), Instagram @muhabbat.kim.mk (https://www.instagram.com/muhabbat.kim.mk/)\n\n")

	b.WriteString("## Основные разделы\n")
	b.WriteString("- [Главная страница](https://mkkoreacosmetic.com/)\n")
	b.WriteString("- [Каталог косметики](https://mkkoreacosmetic.com/catalog)\n")
	b.WriteString("- [Доставка и оплата](https://mkkoreacosmetic.com/delivery): курьер по Южной Корее (1–2 раб. дня, CJ Logistics / Post Office / Lotte), самовывоз в Кванджу (бесплатно, 0 ₩), международное авиа-карго с вылетом из Инчхона (2–5 раб. дней в воздухе; 7–14 раб. дней средний полный срок до двери в СНГ, а также отправка в Европу, США, ОАЭ и Азию).\n")
	b.WriteString("- [О компании MK Cosmetics](https://mkkoreacosmetic.com/about)\n")
	b.WriteString("- [Контакты в Южной Корее](https://mkkoreacosmetic.com/contacts)\n")
	b.WriteString("- [Полный каталог товаров для ИИ (Markdown)](https://mkkoreacosmetic.com/llms-full.txt)\n")
	b.WriteString("- [Sitemap XML](https://mkkoreacosmetic.com/sitemap.xml)\n\n")

	if cats, err := h.catalogRepo.GetCategories(ctx); err == nil && len(cats) > 0 {
		b.WriteString("## Категории каталога\n")
		for _, c := range cats {
			slug := strings.TrimSpace(c.Slug)
			if slug == "" || c.Count <= 0 {
				continue
			}
			b.WriteString(fmt.Sprintf("- [%s](https://mkkoreacosmetic.com/catalog/%s) (%d товаров)\n", c.Title, url.PathEscape(slug), c.Count))
		}
		b.WriteString("\n")
	}

	if brands, err := h.catalogRepo.GetBrands(ctx); err == nil && len(brands) > 0 {
		cleanBrands := FilterAndDedupeBrands(brands)
		if len(cleanBrands) > 0 {
			b.WriteString("## Популярные корейские бренды в наличии\n")
			limit := len(cleanBrands)
			if limit > 35 {
				limit = 35
			}
			for _, br := range cleanBrands[:limit] {
				b.WriteString(fmt.Sprintf("- [%s](https://mkkoreacosmetic.com/catalog?brand=%s) (%d позиций)\n", br.Name, encodeURIComponent(br.Name), br.Count))
			}
			b.WriteString("\n")
		}
	}

	b.WriteString("## Доставка и оплата\n")
	b.WriteString("- По Южной Корее: курьерская доставка 1–2 рабочих дня (CJ Logistics, Post Office, Lotte), стоимость рассчитывается службой при отправке.\n")
	b.WriteString("- Самовывоз: Кванджу, Республика Корея — бесплатно (0 ₩), Пн–Сб 10:00–19:00 KST по предварительному согласованию.\n")
	b.WriteString("- Международное авиа-карго: отправка из Южной Кореи (вылет из Инчхона) в Россию, Казахстан, Узбекистан, Кыргызстан, Беларусь, Европу, США, ОАЭ и страны Азии; оплата доставки по фактическому весу при получении.\n")
	b.WriteString("- Способы оплаты: банковский перевод в Корее (무통장입금 — KB Kookmin, Shinhan, Woori), международные и корейские банковские карты, наличные при самовывозе, USDT для оптовых/международных заказов (уточняется у менеджера).\n\n")

	b.WriteString("## Частые вопросы (FAQ)\n")
	b.WriteString("### Оригинальная ли косметика и откуда отправляются заказы?\n")
	b.WriteString("100% оригинальная сертифицированная продукция с внутреннего рынка Южной Кореи (K-FDA). Все заказы комплектуются и отправляются напрямую со склада в Кванджу со свежими сроками годности и заводскими батч-кодами.\n\n")
	b.WriteString("### Как работает доставка в Россию, Казахстан, Узбекистан и СНГ?\n")
	b.WriteString("Отправка авиа-карго напрямую из Южной Кореи (вылет из Инчхона). Перелёт занимает 2–5 рабочих дней; средний полный срок доставки до двери в СНГ составляет 7–14 рабочих дней с трек-номером для отслеживания.\n\n")
	b.WriteString("### Работаете ли вы оптом для магазинов, студий и косметологов?\n")
	b.WriteString("Да. Доступен прямой корейский оптовый прайс-лист в KRW, скидки на объём и сборка сборных грузов любого масштаба через менеджера в Telegram @mkcosmetkor или WhatsApp +82 10 8390 5577.\n\n")
	b.WriteString("### Помогаете ли вы с подбором ухода?\n")
	b.WriteString("Да, консультанты помогают подобрать средства под тип кожи и задачи и проверить совместимость активов в Telegram и WhatsApp.\n")

	_, _ = w.Write([]byte(b.String()))
}

// GetLLMsFullTXT serves /llms-full.txt with the full active product catalog in clean Markdown for AI crawlers
func (h *SEOHandler) GetLLMsFullTXT(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
	defer cancel()

	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=3600")

	var b strings.Builder
	b.WriteString("# MK KOREA COSMETIC — Полный каталог оригинальной корейской косметики (KRW ₩)\n\n")
	b.WriteString("Прямые поставки со склада в Южной Корее (Кванджу). 100% оригинал K-FDA. Контакты: Telegram @mkcosmetkor, WhatsApp +82 10 8390 5577, Instagram @muhabbat.kim.mk.\n\n")

	products, _, err := h.catalogRepo.List(ctx, repository.CatalogFilter{
		Page:         1,
		PageSize:     5000,
		IncludeAdmin: false,
	})
	if err == nil {
		for _, p := range products {
			slug := strings.TrimSpace(p.Slug)
			if slug == "" || p.IsHidden || p.Archived {
				continue
			}
			brand := strings.TrimSpace(p.Brand)
			if p.BrandOverride != "" {
				brand = strings.TrimSpace(p.BrandOverride)
			}
			if brand == "" {
				brand = "K-Beauty"
			}
			stock := "В наличии"
			if !p.InStock {
				stock = "Нет в наличии"
			}
			b.WriteString(fmt.Sprintf("- **%s** (%s", p.Name, brand))
			if strings.TrimSpace(p.CategoryName) != "" {
				b.WriteString(fmt.Sprintf(", %s", strings.TrimSpace(p.CategoryName)))
			}
			b.WriteString(fmt.Sprintf(") — %d KRW (₩)", p.PriceKRW))
			if p.OldPriceKRW > p.PriceKRW {
				b.WriteString(fmt.Sprintf(" (было %d KRW)", p.OldPriceKRW))
			}
			b.WriteString(fmt.Sprintf(" · %s | https://mkkoreacosmetic.com/product/%s\n", stock, url.PathEscape(slug)))
		}
	}

	_, _ = w.Write([]byte(b.String()))
}
