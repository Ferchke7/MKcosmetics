package sqlite

import (
	"context"
	"fmt"
	"math"
	"strings"
	"time"

	"mkcosmetics/server/internal/domain/entity"
	"mkcosmetics/server/internal/domain/repository"
)

var countryPresets = map[string]struct {
	NameRu string
	NameUz string
	Flag   string
}{
	"UZ": {NameRu: "Узбекистан", NameUz: "O'zbekiston", Flag: "🇺🇿"},
	"RU": {NameRu: "Россия", NameUz: "Rossiya", Flag: "🇷🇺"},
	"KZ": {NameRu: "Казахстан", NameUz: "Qozog'iston", Flag: "🇰🇿"},
	"KR": {NameRu: "Южная Корея", NameUz: "Janubiy Koreya", Flag: "🇰🇷"},
	"US": {NameRu: "США", NameUz: "AQSH", Flag: "🇺🇸"},
	"TR": {NameRu: "Турция", NameUz: "Turkiya", Flag: "🇹🇷"},
	"KG": {NameRu: "Кыргызстан", NameUz: "Qirg'iziston", Flag: "🇰🇬"},
}

type visitorRepository struct {
	db *DB
}

// NewVisitorRepository creates a new SQLite VisitorRepository implementation
func NewVisitorRepository(db *DB) repository.VisitorRepository {
	return &visitorRepository{db: db}
}

func (r *visitorRepository) RecordVisit(ctx context.Context, params repository.RecordVisitParams) error {
	code := strings.ToUpper(strings.TrimSpace(params.CountryCode))
	if code == "" {
		code = "UZ"
	}

	// 1. Increment country visits counter
	queryStats := `
		INSERT INTO visitor_stats (country_code, visits, updated_at)
		VALUES (?, 1, CURRENT_TIMESTAMP)
		ON CONFLICT(country_code) DO UPDATE SET
			visits = visits + 1,
			updated_at = CURRENT_TIMESTAMP;
	`
	_, err := r.db.ExecContext(ctx, queryStats, code)
	if err != nil {
		return err
	}

	// 2. Log visitor record with real geo and metadata
	if params.IP != "" {
		queryLog := `
			INSERT INTO visitor_logs (ip, country_code, country_name, city, flag, user_agent, path, visited_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP);
		`
		_, _ = r.db.ExecContext(ctx, queryLog,
			params.IP,
			code,
			params.CountryName,
			params.City,
			params.Flag,
			params.UserAgent,
			params.Path,
		)
	}

	return nil
}

func (r *visitorRepository) GetStats(ctx context.Context) (*entity.VisitorStats, error) {
	query := `
		SELECT country_code, visits, updated_at
		FROM visitor_stats
		ORDER BY visits DESC;
	`

	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var (
		countries   []entity.CountryStat
		totalVisits int64
		latestTime  time.Time
	)

	for rows.Next() {
		var (
			code       string
			visits     int64
			updatedStr string
		)
		if err := rows.Scan(&code, &visits, &updatedStr); err != nil {
			return nil, err
		}

		totalVisits += visits
		if t, err := time.Parse(time.RFC3339, updatedStr); err == nil && t.After(latestTime) {
			latestTime = t
		}

		preset, exists := countryPresets[code]
		if !exists {
			preset = struct {
				NameRu string
				NameUz string
				Flag   string
			}{
				NameRu: code,
				NameUz: code,
				Flag:   "🌐",
			}
		}

		countries = append(countries, entity.CountryStat{
			Code:   code,
			NameRu: preset.NameRu,
			NameUz: preset.NameUz,
			Flag:   preset.Flag,
			Visits: visits,
		})
	}

	if latestTime.IsZero() {
		latestTime = time.Now()
	}

	return &entity.VisitorStats{
		TotalVisits: totalVisits,
		Countries:   countries,
		LastUpdated: latestTime,
	}, nil
}

const (
	botUAClause    = `(LOWER(user_agent) LIKE '%bot%' OR LOWER(user_agent) LIKE '%crawl%' OR LOWER(user_agent) LIKE '%spider%' OR LOWER(user_agent) LIKE '%slurp%' OR LOWER(user_agent) LIKE '%curl%' OR LOWER(user_agent) LIKE '%wget%' OR LOWER(user_agent) LIKE '%python%' OR LOWER(user_agent) LIKE '%headless%' OR LOWER(user_agent) LIKE '%yandex%' OR LOWER(user_agent) LIKE '%googlebot%' OR LOWER(user_agent) LIKE '%bingpreview%' OR LOWER(user_agent) LIKE '%lighthouse%')`
	mobileUAClause = `(LOWER(user_agent) LIKE '%mobile%' OR LOWER(user_agent) LIKE '%iphone%' OR LOWER(user_agent) LIKE '%android%' OR LOWER(user_agent) LIKE '%ipad%')`
)

func parseVisitedAt(raw string) time.Time {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return time.Now()
	}
	layouts := []string{
		time.RFC3339Nano,
		time.RFC3339,
		"2006-01-02 15:04:05.999999999-07:00",
		"2006-01-02 15:04:05.999999999Z",
		"2006-01-02 15:04:05",
		"2006-01-02T15:04:05",
	}
	for _, layout := range layouts {
		if t, err := time.Parse(layout, raw); err == nil {
			return t
		}
	}
	return time.Now()
}

func hydrateVisitorLog(l *entity.VisitorLog, visitedStr string) {
	if l.Flag == "" || l.CountryName == "" {
		if preset, exists := countryPresets[l.CountryCode]; exists {
			if l.CountryName == "" {
				l.CountryName = preset.NameRu
			}
			if l.Flag == "" {
				l.Flag = preset.Flag
			}
		} else {
			if l.CountryName == "" {
				l.CountryName = l.CountryCode
			}
			if l.Flag == "" {
				l.Flag = "🌐"
			}
		}
	}
	l.VisitedAt = parseVisitedAt(visitedStr)
}

func (r *visitorRepository) GetRecentLogs(ctx context.Context, limit int) ([]entity.VisitorLog, error) {
	if limit <= 0 {
		limit = 50
	}
	query := `
		SELECT id, ip, country_code, country_name, city, flag, user_agent, path, visited_at
		FROM visitor_logs
		ORDER BY visited_at DESC, id DESC
		LIMIT ?;
	`
	rows, err := r.db.QueryContext(ctx, query, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	logs := make([]entity.VisitorLog, 0)
	for rows.Next() {
		var (
			l          entity.VisitorLog
			visitedStr string
		)
		if err := rows.Scan(
			&l.ID,
			&l.IP,
			&l.CountryCode,
			&l.CountryName,
			&l.City,
			&l.Flag,
			&l.UserAgent,
			&l.Path,
			&visitedStr,
		); err != nil {
			return nil, err
		}

		hydrateVisitorLog(&l, visitedStr)
		logs = append(logs, l)
	}

	return logs, nil
}

func (r *visitorRepository) GetLogsPaged(ctx context.Context, filter repository.VisitorLogFilter) (*repository.VisitorLogsPage, error) {
	page := filter.Page
	if page < 1 {
		page = 1
	}
	pageSize := filter.PageSize
	if pageSize <= 0 {
		pageSize = 25
	}
	if pageSize > 500 {
		pageSize = 500
	}

	whereParts := make([]string, 0, 6)
	args := make([]interface{}, 0, 10)

	country := strings.ToUpper(strings.TrimSpace(filter.CountryCode))
	if country != "" && country != "ALL" {
		whereParts = append(whereParts, "UPPER(country_code) = ?")
		args = append(args, country)
	}

	switch strings.ToLower(strings.TrimSpace(filter.Device)) {
	case "bot":
		whereParts = append(whereParts, botUAClause)
	case "mobile":
		whereParts = append(whereParts, "("+mobileUAClause+" AND NOT "+botUAClause+")")
	case "desktop":
		whereParts = append(whereParts, "(NOT "+mobileUAClause+" AND NOT "+botUAClause+")")
	}

	search := strings.ToLower(strings.TrimSpace(filter.Search))
	if search != "" {
		like := "%" + search + "%"
		whereParts = append(whereParts, "(LOWER(ip) LIKE ? OR LOWER(city) LIKE ? OR LOWER(country_name) LIKE ? OR LOWER(country_code) LIKE ? OR LOWER(path) LIKE ? OR LOWER(user_agent) LIKE ?)")
		args = append(args, like, like, like, like, like, like)
	}

	dateFrom := strings.TrimSpace(filter.DateFrom)
	if len(dateFrom) == 10 {
		whereParts = append(whereParts, "DATE(visited_at) >= ?")
		args = append(args, dateFrom)
	}

	dateTo := strings.TrimSpace(filter.DateTo)
	if len(dateTo) == 10 {
		whereParts = append(whereParts, "DATE(visited_at) <= ?")
		args = append(args, dateTo)
	}

	whereSQL := ""
	if len(whereParts) > 0 {
		whereSQL = " WHERE " + strings.Join(whereParts, " AND ")
	}

	// 1. Aggregate metrics over the filtered set
	aggQuery := fmt.Sprintf(`
		SELECT
			COUNT(*),
			COUNT(DISTINCT ip),
			COALESCE(SUM(CASE WHEN DATE(visited_at) = DATE('now') THEN 1 ELSE 0 END), 0),
			COALESCE(SUM(CASE WHEN %s THEN 1 ELSE 0 END), 0)
		FROM visitor_logs%s;
	`, botUAClause, whereSQL)

	var total, uniqueIPs, todayVisits, botVisits int64
	if err := r.db.QueryRowContext(ctx, aggQuery, args...).Scan(&total, &uniqueIPs, &todayVisits, &botVisits); err != nil {
		return nil, err
	}

	totalPages := int(math.Ceil(float64(total) / float64(pageSize)))
	if totalPages < 1 {
		totalPages = 1
	}
	if page > totalPages {
		page = totalPages
	}
	offset := (page - 1) * pageSize

	// 2. Strict allowlist for ORDER BY column and direction
	orderCol := "visited_at"
	switch strings.ToLower(strings.TrimSpace(filter.SortBy)) {
	case "ip":
		orderCol = "ip"
	case "country", "country_code":
		orderCol = "country_code"
	case "city":
		orderCol = "city"
	case "path":
		orderCol = "path"
	case "visited_at", "visitedat", "time", "":
		orderCol = "visited_at"
	}

	orderDir := "DESC"
	if strings.EqualFold(strings.TrimSpace(filter.SortDir), "asc") {
		orderDir = "ASC"
	}

	dataQuery := fmt.Sprintf(`
		SELECT id, ip, country_code, country_name, city, flag, user_agent, path, visited_at
		FROM visitor_logs%s
		ORDER BY %s %s, id %s
		LIMIT ? OFFSET ?;
	`, whereSQL, orderCol, orderDir, orderDir)

	dataArgs := make([]interface{}, 0, len(args)+2)
	dataArgs = append(dataArgs, args...)
	dataArgs = append(dataArgs, pageSize, offset)

	rows, err := r.db.QueryContext(ctx, dataQuery, dataArgs...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	logs := make([]entity.VisitorLog, 0, pageSize)
	for rows.Next() {
		var (
			l          entity.VisitorLog
			visitedStr string
		)
		if err := rows.Scan(
			&l.ID,
			&l.IP,
			&l.CountryCode,
			&l.CountryName,
			&l.City,
			&l.Flag,
			&l.UserAgent,
			&l.Path,
			&visitedStr,
		); err != nil {
			return nil, err
		}

		hydrateVisitorLog(&l, visitedStr)
		logs = append(logs, l)
	}

	return &repository.VisitorLogsPage{
		Logs:        logs,
		Total:       total,
		Page:        page,
		PageSize:    pageSize,
		TotalPages:  totalPages,
		UniqueIPs:   uniqueIPs,
		TodayVisits: todayVisits,
		BotVisits:   botVisits,
	}, nil
}
