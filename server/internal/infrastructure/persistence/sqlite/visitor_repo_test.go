package sqlite

import (
	"context"
	"fmt"
	"path/filepath"
	"testing"

	"mkcosmetics/server/internal/domain/repository"
)

func TestVisitorRepository_GetLogsPaged(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "visitor_test.db")
	db, err := NewDB(dbPath)
	if err != nil {
		t.Fatalf("NewDB failed: %v", err)
	}
	defer db.Close()

	repo := NewVisitorRepository(db)
	ctx := context.Background()

	// Seed 25 diverse visitor records
	samples := []repository.RecordVisitParams{
		{IP: "185.139.137.10", CountryCode: "UZ", CountryName: "Узбекистан", City: "Tashkent", Flag: "🇺🇿", UserAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile", Path: "/"},
		{IP: "185.139.137.11", CountryCode: "UZ", CountryName: "Узбекистан", City: "Samarkand", Flag: "🇺🇿", UserAgent: "Mozilla/5.0 (Linux; Android 14) Mobile", Path: "/catalog"},
		{IP: "211.234.100.5", CountryCode: "KR", CountryName: "Южная Корея", City: "Seoul", Flag: "🇰🇷", UserAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", Path: "/product/whoo-cream"},
		{IP: "66.249.66.1", CountryCode: "US", CountryName: "США", City: "Mountain View", Flag: "🇺🇸", UserAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", Path: "/sitemap.xml"},
		{IP: "95.108.213.4", CountryCode: "RU", CountryName: "Россия", City: "Moscow", Flag: "🇷🇺", UserAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", Path: "/brands"},
	}

	for i := 0; i < 25; i++ {
		s := samples[i%len(samples)]
		s.IP = fmt.Sprintf("10.0.%d.%d", i/5, i%5+1)
		if i == 0 {
			s.IP = "185.139.137.10"
		}
		if err := repo.RecordVisit(ctx, s); err != nil {
			t.Fatalf("RecordVisit %d failed: %v", i, err)
		}
	}

	// 1. Basic pagination: page 1 of 3 (pageSize 10)
	page1, err := repo.GetLogsPaged(ctx, repository.VisitorLogFilter{Page: 1, PageSize: 10})
	if err != nil {
		t.Fatalf("GetLogsPaged page 1 failed: %v", err)
	}
	if page1.Total != 25 || page1.TotalPages != 3 || len(page1.Logs) != 10 || page1.Page != 1 {
		t.Fatalf("unexpected page 1: total=%d pages=%d len=%d page=%d", page1.Total, page1.TotalPages, len(page1.Logs), page1.Page)
	}
	if page1.BotVisits != 5 {
		t.Fatalf("expected 5 bot visits, got %d", page1.BotVisits)
	}
	if page1.TodayVisits != 25 {
		t.Fatalf("expected 25 today visits, got %d", page1.TodayVisits)
	}

	// 2. Page 3 should have remaining 5 rows
	page3, err := repo.GetLogsPaged(ctx, repository.VisitorLogFilter{Page: 3, PageSize: 10})
	if err != nil {
		t.Fatalf("GetLogsPaged page 3 failed: %v", err)
	}
	if len(page3.Logs) != 5 || page3.Page != 3 {
		t.Fatalf("expected 5 rows on page 3, got len=%d page=%d", len(page3.Logs), page3.Page)
	}

	// 3. Out-of-range page clamps to last page
	page99, err := repo.GetLogsPaged(ctx, repository.VisitorLogFilter{Page: 99, PageSize: 10})
	if err != nil {
		t.Fatalf("GetLogsPaged page 99 failed: %v", err)
	}
	if page99.Page != 3 || len(page99.Logs) != 5 {
		t.Fatalf("expected clamp to page 3 with 5 rows, got page=%d len=%d", page99.Page, len(page99.Logs))
	}

	// 4. Country filter
	uzPage, err := repo.GetLogsPaged(ctx, repository.VisitorLogFilter{Page: 1, PageSize: 20, CountryCode: "UZ"})
	if err != nil {
		t.Fatalf("country filter failed: %v", err)
	}
	if uzPage.Total != 10 {
		t.Fatalf("expected 10 UZ rows, got %d", uzPage.Total)
	}

	// 5. Device filters
	botPage, err := repo.GetLogsPaged(ctx, repository.VisitorLogFilter{Page: 1, PageSize: 20, Device: "bot"})
	if err != nil || botPage.Total != 5 {
		t.Fatalf("expected 5 bot rows, got total=%d err=%v", botPage.Total, err)
	}
	mobilePage, err := repo.GetLogsPaged(ctx, repository.VisitorLogFilter{Page: 1, PageSize: 20, Device: "mobile"})
	if err != nil || mobilePage.Total != 10 {
		t.Fatalf("expected 10 mobile rows, got total=%d err=%v", mobilePage.Total, err)
	}
	desktopPage, err := repo.GetLogsPaged(ctx, repository.VisitorLogFilter{Page: 1, PageSize: 20, Device: "desktop"})
	if err != nil || desktopPage.Total != 10 {
		t.Fatalf("expected 10 desktop rows, got total=%d err=%v", desktopPage.Total, err)
	}

	// 6. Search filter
	searchPage, err := repo.GetLogsPaged(ctx, repository.VisitorLogFilter{Page: 1, PageSize: 20, Search: "seoul"})
	if err != nil || searchPage.Total != 5 {
		t.Fatalf("expected 5 Seoul rows, got total=%d err=%v", searchPage.Total, err)
	}

	// 7. Sort by country ASC
	sortedPage, err := repo.GetLogsPaged(ctx, repository.VisitorLogFilter{Page: 1, PageSize: 5, SortBy: "country_code", SortDir: "asc"})
	if err != nil || len(sortedPage.Logs) == 0 || sortedPage.Logs[0].CountryCode != "KR" {
		t.Fatalf("expected KR first when sorting by country ASC, got %+v err=%v", sortedPage.Logs, err)
	}
}
