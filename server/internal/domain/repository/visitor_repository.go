package repository

import (
	"context"
	"mkcosmetics/server/internal/domain/entity"
)

// RecordVisitParams contains details of an incoming visitor
type RecordVisitParams struct {
	IP          string
	CountryCode string
	CountryName string
	City        string
	Flag        string
	UserAgent   string
	Path        string
}

// VisitorLogFilter specifies server-side pagination, filtering, and sorting for visitor logs
type VisitorLogFilter struct {
	Page        int
	PageSize    int
	CountryCode string
	Device      string // "", "mobile", "desktop", "bot"
	Search      string
	DateFrom    string // YYYY-MM-DD
	DateTo      string // YYYY-MM-DD
	SortBy      string // "visited_at", "ip", "country_code", "city", "path"
	SortDir     string // "asc", "desc"
}

// VisitorLogsPage contains a paginated slice of visitor logs and aggregate metrics
type VisitorLogsPage struct {
	Logs        []entity.VisitorLog `json:"logs"`
	Total       int64               `json:"total"`
	Page        int                 `json:"page"`
	PageSize    int                 `json:"pageSize"`
	TotalPages  int                 `json:"totalPages"`
	UniqueIPs   int64               `json:"uniqueIps"`
	TodayVisits int64               `json:"todayVisits"`
	BotVisits   int64               `json:"botVisits"`
}

// VisitorRepository defines operations for visitor tracking and geo stats
type VisitorRepository interface {
	RecordVisit(ctx context.Context, params RecordVisitParams) error
	GetStats(ctx context.Context) (*entity.VisitorStats, error)
	GetRecentLogs(ctx context.Context, limit int) ([]entity.VisitorLog, error)
	GetLogsPaged(ctx context.Context, filter VisitorLogFilter) (*VisitorLogsPage, error)
}
