package handler

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"

	"mkcosmetics/server/internal/domain/repository"
	"mkcosmetics/server/internal/infrastructure/persistence/sqlite"
	"mkcosmetics/server/internal/usecase"
)

type barcodeCacheEntry struct {
	resp      BarcodeLookupResponse
	expiresAt time.Time
}

type ERPHandler struct {
	erpRepo      *sqlite.ERPRepository
	catalogRepo  repository.CatalogRepository
	authUC       *usecase.AuthUseCase
	httpClient   *http.Client
	barcodeMu    sync.RWMutex
	barcodeCache map[string]barcodeCacheEntry
}

func NewERPHandler(erpRepo *sqlite.ERPRepository, catalogRepo repository.CatalogRepository, authUC *usecase.AuthUseCase) *ERPHandler {
	return &ERPHandler{
		erpRepo:      erpRepo,
		catalogRepo:  catalogRepo,
		authUC:       authUC,
		httpClient:   &http.Client{Timeout: 4500 * time.Millisecond},
		barcodeCache: make(map[string]barcodeCacheEntry, 128),
	}
}

func (h *ERPHandler) checkAdminJWT(r *http.Request) bool {
	authHeader := r.Header.Get("Authorization")
	if !strings.HasPrefix(authHeader, "Bearer ") {
		return false
	}
	tokenStr := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	if tokenStr == "" || h.authUC == nil {
		return false
	}
	claims, err := h.authUC.ValidateToken(tokenStr)
	return err == nil && claims != nil
}

func extractWorkspaceID(r *http.Request) string {
	ws := strings.TrimSpace(r.URL.Query().Get("ws"))
	if ws == "" || len(ws) > 64 {
		return "gwangju-main"
	}
	for _, ch := range ws {
		if !((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') || ch == '-' || ch == '_') {
			return "gwangju-main"
		}
	}
	return ws
}

func (h *ERPHandler) GetWorkspace(w http.ResponseWriter, r *http.Request) {
	wsID := extractWorkspaceID(r)
	erpKey := strings.TrimSpace(r.Header.Get("X-ERP-Key"))
	isAdmin := h.checkAdminJWT(r)

	rec, err := h.erpRepo.GetWorkspace(r.Context(), wsID, erpKey, isAdmin)
	if err != nil {
		if errors.Is(err, sqlite.ErrERPUnauthorized) {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Неверный ключ облачной синхронизации склада",
			})
			return
		}
		http.Error(w, `{"success":false,"error":"database read error"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	if rec == nil || strings.TrimSpace(rec.StateJSON) == "" {
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"success":   true,
			"exists":    false,
			"version":   0,
			"updatedBy": "",
			"updatedAt": "",
		})
		return
	}

	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"success":   true,
		"exists":    true,
		"version":   rec.Version,
		"state":     json.RawMessage(rec.StateJSON),
		"updatedBy": rec.UpdatedBy,
		"updatedAt": rec.UpdatedAt,
	})
}

type saveERPWorkspaceRequest struct {
	State     json.RawMessage `json:"state"`
	UpdatedBy string          `json:"updatedBy"`
}

func (h *ERPHandler) SaveWorkspace(w http.ResponseWriter, r *http.Request) {
	wsID := extractWorkspaceID(r)
	erpKey := strings.TrimSpace(r.Header.Get("X-ERP-Key"))
	isAdmin := h.checkAdminJWT(r)

	var req saveERPWorkspaceRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || len(req.State) < 2 {
		http.Error(w, `{"success":false,"error":"invalid ERP state payload"}`, http.StatusBadRequest)
		return
	}

	if !json.Valid(req.State) {
		http.Error(w, `{"success":false,"error":"malformed JSON"}`, http.StatusBadRequest)
		return
	}

	updatedBy := strings.TrimSpace(req.UpdatedBy)
	if len(updatedBy) > 120 {
		updatedBy = updatedBy[:120]
	}
	if updatedBy == "" {
		updatedBy = "ERP Operator"
	}

	rec, err := h.erpRepo.SaveWorkspace(r.Context(), wsID, erpKey, isAdmin, string(req.State), updatedBy)
	if err != nil {
		if errors.Is(err, sqlite.ErrERPUnauthorized) {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Неверный ключ облачной синхронизации склада",
			})
			return
		}
		http.Error(w, `{"success":false,"error":"database write error"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"success":   true,
		"version":   rec.Version,
		"updatedBy": rec.UpdatedBy,
		"updatedAt": rec.UpdatedAt,
	})
}

type updateERPKeyRequest struct {
	NewKey string `json:"newKey"`
}

func (h *ERPHandler) UpdateAccessKey(w http.ResponseWriter, r *http.Request) {
	wsID := extractWorkspaceID(r)
	erpKey := strings.TrimSpace(r.Header.Get("X-ERP-Key"))
	isAdmin := h.checkAdminJWT(r)

	var req updateERPKeyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"success":false,"error":"invalid request"}`, http.StatusBadRequest)
		return
	}
	newKey := strings.TrimSpace(req.NewKey)
	if len(newKey) < 4 || len(newKey) > 64 {
		http.Error(w, `{"success":false,"error":"Ключ должен содержать от 4 до 64 символов"}`, http.StatusBadRequest)
		return
	}

	if err := h.erpRepo.UpdateAccessKey(r.Context(), wsID, erpKey, isAdmin, newKey); err != nil {
		if errors.Is(err, sqlite.ErrERPUnauthorized) {
			http.Error(w, `{"success":false,"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}
		http.Error(w, `{"success":false,"error":"failed to update key"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
	})
}

/* ============================================================================
   MULTI-SOURCE BARCODE AUTO-LOOKUP (Like Бизнес.Ру / МойСклад / InvenTree)
   Priority:
     1) Local Storefront SQLite Catalog (catalog_products)
     2) Open Beauty Facts API v2 (cosmetics & K-Beauty EAN-13 880...)
     3) Open Food Facts API v2 (supplements / БАДы / vitamins)
     4) UPCitemdb Trial API (general retail fallback)
   Plus GS1-128 / DataMatrix AI parsing ((01) GTIN, (17) EXP YYMMDD, (10) LOT)
   ============================================================================ */

type BarcodeProductInfo struct {
	Title       string `json:"title"`
	Brand       string `json:"brand"`
	Category    string `json:"category"`
	Quantity    string `json:"quantity,omitempty"`
	WeightGrams int    `json:"weightGrams"`
	Description string `json:"description,omitempty"`
	PhotoURL    string `json:"photoUrl,omitempty"`
	PriceKRW    int64  `json:"priceKrw,omitempty"`
	Stock       int    `json:"stock,omitempty"`
	CatalogSlug string `json:"catalogSlug,omitempty"`
	CatalogID   int64  `json:"catalogId,omitempty"`
}

type BarcodeLookupResponse struct {
	Success   bool                `json:"success"`
	Found     bool                `json:"found"`
	Source    string              `json:"source"` // catalog | openbeautyfacts | openfoodfacts | upcitemdb | unknown
	RawCode   string              `json:"rawCode"`
	GTIN      string              `json:"gtin"`
	Country   string              `json:"country"`
	ExpDate   string              `json:"expDate,omitempty"`
	BatchCode string              `json:"batchCode,omitempty"`
	Product   *BarcodeProductInfo `json:"product,omitempty"`
}

var (
	reGS1ParensGTIN = regexp.MustCompile(`\(01\)(\d{13,14})`)
	reGS1ParensEXP  = regexp.MustCompile(`\(17\)(\d{6})`)
	reGS1ParensLOT  = regexp.MustCompile(`\(10\)([^\(\x1d]+)`)
	reGS1RawGTIN    = regexp.MustCompile(`^01(\d{14})`)
	reGS1RawEXP     = regexp.MustCompile(`(?:^|\x1d|01\d{14})17(\d{6})`)
	reGS1RawLOT     = regexp.MustCompile(`(?:\x1d|17\d{6})10([^\x1d]{1,20})`)
	reWeightG       = regexp.MustCompile(`(?i)\b(\d{2,4})\s*(?:g|gr|г|гр)\b`)
	reWeightML      = regexp.MustCompile(`(?i)\b(\d{2,4})\s*(?:ml|мл)\b`)
	reDigitsOnly    = regexp.MustCompile(`\D+`)
)

func formatGS1Date(yymmdd string) string {
	if len(yymmdd) != 6 {
		return ""
	}
	yy, err1 := strconv.Atoi(yymmdd[0:2])
	mm, err2 := strconv.Atoi(yymmdd[2:4])
	dd, err3 := strconv.Atoi(yymmdd[4:6])
	if err1 != nil || err2 != nil || err3 != nil || mm < 1 || mm > 12 {
		return ""
	}
	if dd == 0 {
		dd = 28
	}
	if dd > 31 {
		return ""
	}
	return fmt.Sprintf("20%02d-%02d-%02d", yy, mm, dd)
}

func ParseGS1Barcode(raw string) (gtin, expDate, batch string) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", "", ""
	}

	if m := reGS1ParensGTIN.FindStringSubmatch(trimmed); len(m) == 2 {
		gtin = strings.TrimPrefix(m[1], "0")
		if len(m[1]) == 13 {
			gtin = m[1]
		}
		if e := reGS1ParensEXP.FindStringSubmatch(trimmed); len(e) == 2 {
			expDate = formatGS1Date(e[1])
		}
		if l := reGS1ParensLOT.FindStringSubmatch(trimmed); len(l) == 2 {
			batch = strings.TrimSpace(l[1])
		}
		return gtin, expDate, batch
	}

	if m := reGS1RawGTIN.FindStringSubmatch(trimmed); len(m) == 2 && len(trimmed) > 16 {
		gtin = strings.TrimPrefix(m[1], "0")
		if e := reGS1RawEXP.FindStringSubmatch(trimmed); len(e) == 2 {
			expDate = formatGS1Date(e[1])
		}
		if l := reGS1RawLOT.FindStringSubmatch(trimmed); len(l) == 2 {
			batch = strings.TrimSpace(l[1])
		}
		return gtin, expDate, batch
	}

	digits := reDigitsOnly.ReplaceAllString(trimmed, "")
	if len(digits) == 14 && strings.HasPrefix(digits, "0") {
		return digits[1:], "", ""
	}
	return digits, "", ""
}

func LookupGS1Country(gtin string) string {
	if len(gtin) < 3 {
		return ""
	}
	prefix3, err := strconv.Atoi(gtin[:3])
	if err != nil {
		return ""
	}
	switch {
	case prefix3 == 880:
		return "Южная Корея"
	case (prefix3 >= 450 && prefix3 <= 459) || (prefix3 >= 490 && prefix3 <= 499):
		return "Япония"
	case prefix3 >= 690 && prefix3 <= 699:
		return "Китай"
	case prefix3 >= 460 && prefix3 <= 469:
		return "Россия"
	case prefix3 == 487:
		return "Казахстан"
	case prefix3 == 478:
		return "Узбекистан"
	case prefix3 == 470:
		return "Кыргызстан"
	case prefix3 == 481:
		return "Беларусь"
	case prefix3 == 482:
		return "Украина"
	case prefix3 >= 300 && prefix3 <= 379:
		return "Франция"
	case prefix3 >= 400 && prefix3 <= 440:
		return "Германия"
	case prefix3 >= 800 && prefix3 <= 839:
		return "Италия"
	case prefix3 >= 840 && prefix3 <= 849:
		return "Испания"
	case prefix3 >= 500 && prefix3 <= 509:
		return "Великобритания"
	case prefix3 >= 0 && prefix3 <= 139:
		return "США / Канада"
	case prefix3 >= 868 && prefix3 <= 869:
		return "Турция"
	case prefix3 == 590:
		return "Польша"
	case prefix3 == 471:
		return "Тайвань"
	case prefix3 == 885:
		return "Таиланд"
	default:
		return ""
	}
}

func estimateWeightFromText(text string, category string) int {
	if m := reWeightG.FindStringSubmatch(text); len(m) == 2 {
		if g, err := strconv.Atoi(m[1]); err == nil && g >= 20 && g <= 5000 {
			return g
		}
	}
	if m := reWeightML.FindStringSubmatch(text); len(m) == 2 {
		if ml, err := strconv.Atoi(m[1]); err == nil && ml >= 10 && ml <= 2000 {
			return int(float64(ml) * 1.65)
		}
	}
	lower := strings.ToLower(text + " " + category)
	if strings.Contains(lower, "set") || strings.Contains(lower, "набор") {
		return 1100
	}
	return 230
}

type offAPIResponse struct {
	Status  int `json:"status"`
	Product struct {
		ProductName     string `json:"product_name"`
		ProductNameRu   string `json:"product_name_ru"`
		ProductNameEn   string `json:"product_name_en"`
		Brands          string `json:"brands"`
		Quantity        string `json:"quantity"`
		Categories      string `json:"categories"`
		IngredientsText string `json:"ingredients_text"`
		ImageFrontURL   string `json:"image_front_url"`
		ImageURL        string `json:"image_url"`
	} `json:"product"`
}

type upcItemDBResponse struct {
	Items []struct {
		Title       string   `json:"title"`
		Brand       string   `json:"brand"`
		Category    string   `json:"category"`
		Description string   `json:"description"`
		Size        string   `json:"size"`
		Weight      string   `json:"weight"`
		Images      []string `json:"images"`
	} `json:"items"`
}

func (h *ERPHandler) fetchOpenFacts(ctx context.Context, host string, code string) *BarcodeProductInfo {
	endpoint := fmt.Sprintf("https://%s/api/v2/product/%s.json?fields=product_name,product_name_ru,product_name_en,brands,quantity,categories,ingredients_text,image_front_url,image_url", host, url.PathEscape(code))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil
	}
	req.Header.Set("User-Agent", "MKCosmeticsERP/1.0 (https://mkkoreacosmetic.com)")
	req.Header.Set("Accept", "application/json")

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return nil
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil
	}

	var parsed offAPIResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil || parsed.Status != 1 {
		return nil
	}

	title := strings.TrimSpace(parsed.Product.ProductNameRu)
	if title == "" {
		title = strings.TrimSpace(parsed.Product.ProductName)
	}
	if title == "" {
		title = strings.TrimSpace(parsed.Product.ProductNameEn)
	}
	if title == "" {
		return nil
	}

	brand := strings.TrimSpace(strings.Split(parsed.Product.Brands, ",")[0])
	qty := strings.TrimSpace(parsed.Product.Quantity)
	cat := strings.TrimSpace(strings.Split(parsed.Product.Categories, ",")[0])
	photo := strings.TrimSpace(parsed.Product.ImageFrontURL)
	if photo == "" {
		photo = strings.TrimSpace(parsed.Product.ImageURL)
	}

	fullTitle := title
	if qty != "" && !strings.Contains(strings.ToLower(title), strings.ToLower(qty)) {
		fullTitle = title + " " + qty
	}

	desc := strings.TrimSpace(parsed.Product.IngredientsText)
	if len([]rune(desc)) > 240 {
		desc = string([]rune(desc)[:240]) + "..."
	}

	return &BarcodeProductInfo{
		Title:       fullTitle,
		Brand:       brand,
		Category:    cat,
		Quantity:    qty,
		WeightGrams: estimateWeightFromText(fullTitle, cat),
		Description: desc,
		PhotoURL:    photo,
	}
}

func (h *ERPHandler) fetchUPCItemDB(ctx context.Context, code string) *BarcodeProductInfo {
	endpoint := "https://api.upcitemdb.com/prod/trial/lookup?upc=" + url.QueryEscape(code)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil
	}
	req.Header.Set("User-Agent", "MKCosmeticsERP/1.0")
	req.Header.Set("Accept", "application/json")

	resp, err := h.httpClient.Do(req)
	if err != nil {
		return nil
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil
	}

	var parsed upcItemDBResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil || len(parsed.Items) == 0 {
		return nil
	}
	item := parsed.Items[0]
	title := strings.TrimSpace(item.Title)
	if title == "" {
		return nil
	}
	photo := ""
	if len(item.Images) > 0 {
		photo = item.Images[0]
	}
	desc := strings.TrimSpace(item.Description)
	if len([]rune(desc)) > 240 {
		desc = string([]rune(desc)[:240]) + "..."
	}
	return &BarcodeProductInfo{
		Title:       title,
		Brand:       strings.TrimSpace(item.Brand),
		Category:    strings.TrimSpace(item.Category),
		Quantity:    strings.TrimSpace(item.Size),
		WeightGrams: estimateWeightFromText(title+" "+item.Size+" "+item.Weight, item.Category),
		Description: desc,
		PhotoURL:    photo,
	}
}

func (h *ERPHandler) LookupBarcode(w http.ResponseWriter, r *http.Request) {
	rawCode := chi.URLParam(r, "code")
	if rawCode == "" {
		rawCode = r.URL.Query().Get("code")
	}
	if decoded, err := url.PathUnescape(rawCode); err == nil && decoded != "" {
		rawCode = decoded
	}

	gtin, expDate, batchCode := ParseGS1Barcode(rawCode)
	w.Header().Set("Content-Type", "application/json")

	if len(gtin) < 4 || len(gtin) > 18 {
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(BarcodeLookupResponse{
			Success: false,
			Found:   false,
			Source:  "unknown",
			RawCode: rawCode,
			GTIN:    gtin,
		})
		return
	}

	country := LookupGS1Country(gtin)

	// 1. Check in-memory cache first
	h.barcodeMu.RLock()
	cached, ok := h.barcodeCache[gtin]
	h.barcodeMu.RUnlock()
	if ok && time.Now().Before(cached.expiresAt) {
		res := cached.resp
		res.RawCode = rawCode
		if expDate != "" {
			res.ExpDate = expDate
		}
		if batchCode != "" {
			res.BatchCode = batchCode
		}
		_ = json.NewEncoder(w).Encode(res)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	// 2. Check our own storefront SQLite catalog first
	if h.catalogRepo != nil {
		items, _, err := h.catalogRepo.List(ctx, repository.CatalogFilter{
			Query:        gtin,
			Page:         1,
			PageSize:     5,
			IncludeAdmin: true,
		})
		if err == nil && len(items) > 0 {
			p := items[0]
			photo := ""
			if len(p.Photos) > 0 {
				if p.Photos[0].W600 != "" {
					photo = p.Photos[0].W600
				} else {
					photo = p.Photos[0].Full
				}
			}
			res := BarcodeLookupResponse{
				Success:   true,
				Found:     true,
				Source:    "catalog",
				RawCode:   rawCode,
				GTIN:      gtin,
				Country:   country,
				ExpDate:   expDate,
				BatchCode: batchCode,
				Product: &BarcodeProductInfo{
					Title:       p.Title,
					Brand:       p.Brand,
					Category:    p.CategoryTitle,
					WeightGrams: estimateWeightFromText(p.Title, p.CategoryTitle),
					Description: p.Excerpt,
					PhotoURL:    photo,
					PriceKRW:    p.PriceKRW,
					Stock:       p.Stock,
					CatalogSlug: p.Slug,
					CatalogID:   p.ID,
				},
			}
			h.storeBarcodeCache(gtin, res, 12*time.Hour)
			_ = json.NewEncoder(w).Encode(res)
			return
		}
	}

	// 3. Query public open barcode databases in parallel (cosmetics -> supplements -> retail)
	type extRes struct {
		source string
		info   *BarcodeProductInfo
	}
	ch := make(chan extRes, 3)

	go func() {
		ch <- extRes{source: "openbeautyfacts", info: h.fetchOpenFacts(ctx, "world.openbeautyfacts.org", gtin)}
	}()
	go func() {
		ch <- extRes{source: "openfoodfacts", info: h.fetchOpenFacts(ctx, "world.openfoodfacts.org", gtin)}
	}()
	go func() {
		ch <- extRes{source: "upcitemdb", info: h.fetchUPCItemDB(ctx, gtin)}
	}()

	results := make(map[string]*BarcodeProductInfo, 3)
	for i := 0; i < 3; i++ {
		r := <-ch
		if r.info != nil {
			results[r.source] = r.info
		}
	}

	chosenSource := "unknown"
	var chosenInfo *BarcodeProductInfo
	for _, src := range []string{"openbeautyfacts", "openfoodfacts", "upcitemdb"} {
		if info, exists := results[src]; exists && info != nil {
			chosenSource = src
			chosenInfo = info
			break
		}
	}

	res := BarcodeLookupResponse{
		Success:   true,
		Found:     chosenInfo != nil,
		Source:    chosenSource,
		RawCode:   rawCode,
		GTIN:      gtin,
		Country:   country,
		ExpDate:   expDate,
		BatchCode: batchCode,
		Product:   chosenInfo,
	}

	ttl := 2 * time.Hour
	if res.Found {
		ttl = 24 * time.Hour
	}
	h.storeBarcodeCache(gtin, res, ttl)
	_ = json.NewEncoder(w).Encode(res)
}

func (h *ERPHandler) storeBarcodeCache(gtin string, res BarcodeLookupResponse, ttl time.Duration) {
	h.barcodeMu.Lock()
	defer h.barcodeMu.Unlock()
	if len(h.barcodeCache) >= 2000 {
		h.barcodeCache = make(map[string]barcodeCacheEntry, 128)
	}
	h.barcodeCache[gtin] = barcodeCacheEntry{
		resp:      res,
		expiresAt: time.Now().Add(ttl),
	}
}
