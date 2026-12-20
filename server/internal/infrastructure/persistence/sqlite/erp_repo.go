package sqlite

import (
	"context"
	"crypto/subtle"
	"database/sql"
	"errors"
	"time"
)

var (
	ErrERPUnauthorized = errors.New("invalid ERP workspace access key")
)

type ERPWorkspaceRecord struct {
	WorkspaceID string
	Version     int64
	AccessKey   string
	StateJSON   string
	UpdatedBy   string
	UpdatedAt   string
}

type ERPRepository struct {
	db *DB
}

func NewERPRepository(db *DB) *ERPRepository {
	return &ERPRepository{db: db}
}

func (r *ERPRepository) ensureDefaultRow(ctx context.Context, workspaceID string) error {
	_, err := r.db.ExecContext(ctx, `
		INSERT OR IGNORE INTO erp_workspaces (workspace_id, version, access_key, state_json, updated_by, updated_at)
		VALUES (?, 0, 'mk2026', '', 'system', CURRENT_TIMESTAMP)
	`, workspaceID)
	return err
}

func keyMatches(expected, provided string) bool {
	if expected == "" || provided == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(expected), []byte(provided)) == 1
}

func (r *ERPRepository) GetWorkspace(ctx context.Context, workspaceID string, providedKey string, isAdminJWT bool) (*ERPWorkspaceRecord, error) {
	if err := r.ensureDefaultRow(ctx, workspaceID); err != nil {
		return nil, err
	}

	var rec ERPWorkspaceRecord
	var updatedAt time.Time
	err := r.db.QueryRowContext(ctx, `
		SELECT workspace_id, version, access_key, state_json, updated_by, updated_at
		FROM erp_workspaces
		WHERE workspace_id = ?
	`, workspaceID).Scan(&rec.WorkspaceID, &rec.Version, &rec.AccessKey, &rec.StateJSON, &rec.UpdatedBy, &updatedAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	rec.UpdatedAt = updatedAt.UTC().Format(time.RFC3339)

	if !isAdminJWT && !keyMatches(rec.AccessKey, providedKey) {
		return nil, ErrERPUnauthorized
	}

	return &rec, nil
}

func (r *ERPRepository) SaveWorkspace(ctx context.Context, workspaceID string, providedKey string, isAdminJWT bool, stateJSON string, updatedBy string) (*ERPWorkspaceRecord, error) {
	rec, err := r.GetWorkspace(ctx, workspaceID, providedKey, isAdminJWT)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	nextVersion := rec.Version + 1
	_, err = r.db.ExecContext(ctx, `
		UPDATE erp_workspaces
		SET version = ?, state_json = ?, updated_by = ?, updated_at = ?
		WHERE workspace_id = ?
	`, nextVersion, stateJSON, updatedBy, now, workspaceID)
	if err != nil {
		return nil, err
	}

	rec.Version = nextVersion
	rec.StateJSON = stateJSON
	rec.UpdatedBy = updatedBy
	rec.UpdatedAt = now.Format(time.RFC3339)
	return rec, nil
}

func (r *ERPRepository) UpdateAccessKey(ctx context.Context, workspaceID string, currentKey string, isAdminJWT bool, newKey string) error {
	if _, err := r.GetWorkspace(ctx, workspaceID, currentKey, isAdminJWT); err != nil {
		return err
	}
	_, err := r.db.ExecContext(ctx, `
		UPDATE erp_workspaces
		SET access_key = ?, updated_at = CURRENT_TIMESTAMP
		WHERE workspace_id = ?
	`, newKey, workspaceID)
	return err
}
