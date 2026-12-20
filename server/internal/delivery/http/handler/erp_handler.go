package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"mkcosmetics/server/internal/infrastructure/persistence/sqlite"
	"mkcosmetics/server/internal/usecase"
)

type ERPHandler struct {
	erpRepo *sqlite.ERPRepository
	authUC  *usecase.AuthUseCase
}

func NewERPHandler(erpRepo *sqlite.ERPRepository, authUC *usecase.AuthUseCase) *ERPHandler {
	return &ERPHandler{
		erpRepo: erpRepo,
		authUC:  authUC,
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

	// Validate JSON well-formedness before persisting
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
