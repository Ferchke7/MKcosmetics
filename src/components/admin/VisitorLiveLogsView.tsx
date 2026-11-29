import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Globe2,
  RefreshCw,
  Search,
  MapPin,
  Clock,
  Laptop,
  Smartphone,
  Bot,
  Compass,
  ArrowUpRight,
  Activity,
  Users,
  Calendar,
  Download,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronUp,
  ChevronDown,
  ArrowUpDown,
  Copy,
  Check,
  X,
  RotateCcw,
  Info,
  Rows3,
} from 'lucide-react';
import {
  adminService,
  AdminVisitorLog,
  AdminStats,
  AdminVisitorLogsPage,
  VisitorLogsQuery,
} from '../../services/admin/adminService';

interface VisitorLiveLogsViewProps {
  token: string;
}

type SortField = NonNullable<VisitorLogsQuery['sortBy']>;
type SortDir = NonNullable<VisitorLogsQuery['sortDir']>;
type DeviceFilter = NonNullable<VisitorLogsQuery['device']>;

interface ParsedDevice {
  category: 'bot' | 'mobile' | 'desktop';
  label: string;
  browser: string;
}

const parseDeviceInfo = (ua?: string): ParsedDevice => {
  if (!ua) {
    return { category: 'desktop', label: 'Неизвестно', browser: '—' };
  }
  const lower = ua.toLowerCase();

  // Bot detection (mirrors backend SQLite rules)
  const isBot =
    /bot|crawl|spider|slurp|curl|wget|python|headless|yandex|googlebot|bingpreview|lighthouse/.test(
      lower
    );
  if (isBot) {
    let botName = 'Crawler / Bot';
    if (lower.includes('googlebot')) botName = 'Googlebot';
    else if (lower.includes('yandex')) botName = 'YandexBot';
    else if (lower.includes('bing')) botName = 'BingBot';
    else if (lower.includes('telegram')) botName = 'TelegramBot';
    else if (lower.includes('facebook') || lower.includes('meta-external')) botName = 'Meta / FB Bot';
    else if (lower.includes('ahrefs') || lower.includes('semrush')) botName = 'SEO Bot';
    else if (lower.includes('curl') || lower.includes('wget') || lower.includes('python'))
      botName = 'CLI / Script';
    return { category: 'bot', label: botName, browser: 'Автоматический запрос' };
  }

  // Browser detection
  let browser = 'Browser';
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('yabrowser')) browser = 'Yandex';
  else if (lower.includes('samsungbrowser')) browser = 'Samsung';
  else if (lower.includes('firefox') || lower.includes('fxios')) browser = 'Firefox';
  else if (lower.includes('chrome') || lower.includes('crios')) browser = 'Chrome';
  else if (lower.includes('safari')) browser = 'Safari';

  // OS / Device detection
  if (lower.includes('iphone')) return { category: 'mobile', label: 'iPhone', browser };
  if (lower.includes('ipad')) return { category: 'mobile', label: 'iPad', browser };
  if (lower.includes('android')) return { category: 'mobile', label: 'Android', browser };
  if (lower.includes('mobile')) return { category: 'mobile', label: 'Mobile', browser };
  if (lower.includes('macintosh') || lower.includes('mac os'))
    return { category: 'desktop', label: 'macOS', browser };
  if (lower.includes('windows')) return { category: 'desktop', label: 'Windows', browser };
  if (lower.includes('linux')) return { category: 'desktop', label: 'Linux', browser };

  return { category: 'desktop', label: 'Desktop', browser };
};

const formatDateTime = (iso: string): { date: string; time: string; relative: string } => {
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return { date: iso, time: '', relative: '' };

    const date = d.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const time = d.toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    let relative = '';
    if (diffSec < 60 && diffSec >= 0) relative = 'только что';
    else if (diffSec < 3600 && diffSec > 0) relative = `${Math.floor(diffSec / 60)} мин назад`;
    else if (diffSec < 86400 && diffSec > 0) relative = `${Math.floor(diffSec / 3600)} ч назад`;
    else if (diffSec >= 86400 && diffSec < 86400 * 7)
      relative = `${Math.floor(diffSec / 86400)} дн назад`;

    return { date, time, relative };
  } catch {
    return { date: iso, time: '', relative: '' };
  }
};

const getPageNumbers = (current: number, total: number): Array<number | 'ellipsis'> => {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis');
  for (let i = left; i <= right; i++) {
    pages.push(i);
  }
  if (right < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
};

const escapeCsv = (val: string | number | undefined | null): string => {
  const s = String(val ?? '');
  if (/[",\n\r;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

export const VisitorLiveLogsView: React.FC<VisitorLiveLogsViewProps> = ({ token }) => {
  // Server-paginated grid state
  const [pageData, setPageData] = useState<AdminVisitorLogsPage>({
    logs: [],
    total: 0,
    page: 1,
    pageSize: 25,
    totalPages: 1,
    uniqueIps: 0,
    todayVisits: 0,
    botVisits: 0,
  });
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Query parameters
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [country, setCountry] = useState<string>('all');
  const [device, setDevice] = useState<DeviceFilter>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortField>('visited_at');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  // UI controls
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [compactMode, setCompactMode] = useState<boolean>(false);
  const [copiedIp, setCopiedIp] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AdminVisitorLog | null>(null);
  const [pageJumpInput, setPageJumpInput] = useState<string>('1');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);

  const hasLoadedOnce = useRef(false);

  // Debounce search input (300ms) and reset to page 1
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== searchInput.trim()) {
          setPage(1);
        }
        return searchInput.trim();
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Keep pageJumpInput synced with actual page
  useEffect(() => {
    setPageJumpInput(String(page));
  }, [page]);

  const fetchData = useCallback(
    async (silent = false) => {
      if (!silent && !hasLoadedOnce.current) {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
      }
      setErrorMsg(null);

      try {
        const [paged, statsData] = await Promise.all([
          adminService.getVisitorLogsPaged(token, {
            page,
            pageSize,
            country,
            device,
            q: debouncedSearch,
            dateFrom,
            dateTo,
            sortBy,
            sortDir,
          }),
          adminService.getDashboardStats(token),
        ]);

        setPageData(paged);
        if (paged.page !== page) {
          setPage(paged.page);
        }
        setStats(statsData || null);
        setLastUpdatedAt(new Date());
        hasLoadedOnce.current = true;
      } catch (err) {
        console.error('Failed to load visitor logs:', err);
        setErrorMsg(err instanceof Error ? err.message : 'Ошибка загрузки журнала посетителей');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [token, page, pageSize, country, device, debouncedSearch, dateFrom, dateTo, sortBy, sortDir]
  );

  // Fetch when filters/page/sort change
  useEffect(() => {
    fetchData(hasLoadedOnce.current);
  }, [fetchData]);

  // Live auto-refresh every 15s (only when enabled)
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchData(true);
    }, 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchData]);

  // Close inspector modal on Escape
  useEffect(() => {
    if (!selectedLog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedLog(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedLog]);

  const hasActiveFilters =
    country !== 'all' ||
    device !== 'all' ||
    debouncedSearch !== '' ||
    dateFrom !== '' ||
    dateTo !== '';

  const resetAllFilters = () => {
    setCountry('all');
    setDevice('all');
    setSearchInput('');
    setDebouncedSearch('');
    setDateFrom('');
    setDateTo('');
    setSortBy('visited_at');
    setSortDir('desc');
    setPage(1);
  };

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'visited_at' ? 'desc' : 'asc');
    }
    setPage(1);
  };

  const handleCopyIp = (ip: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!ip) return;
    navigator.clipboard?.writeText(ip).catch(() => {});
    setCopiedIp(ip);
    setTimeout(() => setCopiedIp((prev) => (prev === ip ? null : prev)), 1500);
  };

  const handleFilterByIp = (ip: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSearchInput(ip);
    setDebouncedSearch(ip);
    setPage(1);
    setSelectedLog(null);
  };

  const handlePageJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseInt(pageJumpInput, 10);
    if (!isNaN(target)) {
      const clamped = Math.max(1, Math.min(pageData.totalPages, target));
      setPage(clamped);
      setPageJumpInput(String(clamped));
    }
  };

  const handleExportCsv = async () => {
    setIsExporting(true);
    try {
      // Export up to 500 filtered rows from server
      const exportData = await adminService.getVisitorLogsPaged(token, {
        page: 1,
        pageSize: 500,
        country,
        device,
        q: debouncedSearch,
        dateFrom,
        dateTo,
        sortBy,
        sortDir,
      });

      const headers = [
        'ID',
        'Время визита',
        'IP-адрес',
        'Код страны',
        'Страна',
        'Город',
        'Тип устройства',
        'Устройство',
        'Браузер',
        'Страница',
        'User-Agent',
      ];

      const rows = exportData.logs.map((log) => {
        const dev = parseDeviceInfo(log.userAgent);
        const dt = formatDateTime(log.visitedAt);
        return [
          log.id,
          `${dt.date} ${dt.time}`.trim(),
          log.ip,
          log.countryCode,
          log.countryName,
          log.city,
          dev.category,
          dev.label,
          dev.browser,
          log.path || '/',
          log.userAgent,
        ]
          .map(escapeCsv)
          .join(';');
      });

      // UTF-8 BOM + semicolon separator for seamless Excel opening in RU locale
      const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mk-visitors-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('CSV export failed:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const pageNumbers = useMemo(
    () => getPageNumbers(pageData.page, pageData.totalPages),
    [pageData.page, pageData.totalPages]
  );

  const rangeStart = pageData.total === 0 ? 0 : (pageData.page - 1) * pageData.pageSize + 1;
  const rangeEnd = Math.min(pageData.page * pageData.pageSize, pageData.total);

  const renderSortIcon = (field: SortField) => {
    if (sortBy !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-neutral-600 group-hover/th:text-neutral-400" />;
    }
    return sortDir === 'asc' ? (
      <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
    ) : (
      <ChevronDown className="w-3.5 h-3.5 text-amber-400" />
    );
  };

  const cellPad = compactMode ? 'py-2 px-3' : 'py-3 px-4';

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-amber-500/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center border border-amber-500/20 shadow-sm shrink-0">
            <Globe2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2.5 flex-wrap">
              <span>Журнал посетителей</span>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  autoRefresh
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                    : 'bg-neutral-800 text-neutral-400 border-white/10'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    autoRefresh ? 'bg-emerald-400 animate-pulse' : 'bg-neutral-500'
                  }`}
                />
                {autoRefresh ? 'LIVE · 15с' : 'ПАУЗА'}
              </span>
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Реальные IP-адреса, геолокация, устройства, страницы и серверная пагинация SQLite
              {lastUpdatedAt && (
                <span className="text-neutral-500 ml-2">
                  · обновлено {lastUpdatedAt.toLocaleTimeString('ru-RU')}
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setAutoRefresh((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
              autoRefresh
                ? 'bg-emerald-950/30 hover:bg-emerald-950/50 border-emerald-500/30 text-emerald-300'
                : 'bg-[#1C1A18] hover:bg-[#25221F] border-amber-500/20 text-neutral-300'
            }`}
            title={autoRefresh ? 'Поставить автообновление на паузу' : 'Включить автообновление каждые 15 сек'}
          >
            {autoRefresh ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{autoRefresh ? 'Пауза' : 'Авто'}</span>
          </button>

          <button
            onClick={() => setCompactMode((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
              compactMode
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-[#1C1A18] hover:bg-[#25221F] border-amber-500/20 text-neutral-300'
            }`}
            title="Переключить плотность строк таблицы"
          >
            <Rows3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{compactMode ? 'Компактно' : 'Плотность'}</span>
          </button>

          <button
            onClick={handleExportCsv}
            disabled={isExporting || pageData.total === 0}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-500/30 text-emerald-400 text-xs font-semibold transition-all disabled:opacity-40"
            title="Скачать до 500 отфильтрованных записей в CSV (Excel)"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExporting ? 'Экспорт...' : 'CSV'}</span>
          </button>

          <button
            onClick={() => fetchData(true)}
            disabled={isRefreshing || isLoading}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1C1A18] hover:bg-[#25221F] border border-amber-500/20 text-xs font-semibold text-neutral-200 hover:text-white transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Обновить</span>
          </button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#1C1A18] border border-amber-500/15 flex items-center justify-between shadow-sm">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              {hasActiveFilters ? 'Найдено визитов' : 'Всего визитов'}
            </div>
            <div className="text-2xl font-black text-amber-400 font-mono mt-0.5">
              {(hasActiveFilters ? pageData.total : stats?.totalVisits || pageData.total).toLocaleString(
                'ru-RU'
              )}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5 truncate">
              {hasActiveFilters
                ? `Всего в базе: ${(stats?.totalVisits || pageData.total).toLocaleString('ru-RU')}`
                : `Стр. ${pageData.page} из ${pageData.totalPages}`}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center border border-amber-500/20 shrink-0">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#1C1A18] border border-amber-500/15 flex items-center justify-between shadow-sm">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Уникальных IP
            </div>
            <div className="text-2xl font-black text-sky-400 font-mono mt-0.5">
              {pageData.uniqueIps.toLocaleString('ru-RU')}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5 truncate">
              {hasActiveFilters ? 'По активному фильтру' : 'Уникальных посетителей'}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-400 flex items-center justify-center border border-sky-500/20 shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#1C1A18] border border-amber-500/15 flex items-center justify-between shadow-sm">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              За сегодня
            </div>
            <div className="text-2xl font-black text-emerald-400 font-mono mt-0.5">
              {pageData.todayVisits.toLocaleString('ru-RU')}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5 truncate">Текущие сутки (UTC)</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/20 shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#1C1A18] border border-amber-500/15 flex items-center justify-between shadow-sm">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              География / Боты
            </div>
            <div className="text-2xl font-black text-purple-400 font-mono mt-0.5 flex items-baseline gap-2">
              <span>{(stats?.countries?.length || 0).toLocaleString('ru-RU')}</span>
              <span className="text-xs font-semibold text-neutral-400">стран</span>
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5 truncate">
              Ботов в выборке: <span className="text-purple-300 font-mono">{pageData.botVisits}</span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center border border-purple-500/20 shrink-0">
            <Compass className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Country Quick Filter Pills */}
      {stats?.countries && stats.countries.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-[#1C1A18] border border-amber-500/15 space-y-2.5">
          <div className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider flex items-center justify-between">
            <span>Фильтр по странам</span>
            <span className="text-neutral-500 font-normal lowercase">
              нажмите на страну для отбора записей
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => {
                setCountry('all');
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                country === 'all'
                  ? 'bg-amber-500 text-black font-bold shadow-sm'
                  : 'bg-[#25221F] text-neutral-300 hover:text-white border border-white/5'
              }`}
            >
              🌐 Все ({stats.totalVisits.toLocaleString('ru-RU')})
            </button>
            {stats.countries.map((c) => (
              <button
                key={c.code}
                onClick={() => {
                  setCountry(country === c.code ? 'all' : c.code);
                  setPage(1);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  country === c.code
                    ? 'bg-amber-500 text-black font-bold shadow-sm'
                    : 'bg-[#25221F] text-neutral-300 hover:text-white border border-white/5'
                }`}
              >
                <span>{c.flag}</span>
                <span>{c.nameRu || c.code}</span>
                <span className="font-mono text-[11px] opacity-80">({c.visits})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Enterprise Data Grid Container */}
      <div className="bg-[#12110F] border border-amber-500/20 rounded-2xl overflow-hidden shadow-2xl">
        {/* Grid Toolbar */}
        <div className="p-4 border-b border-amber-500/10 bg-gradient-to-r from-[#181614] via-[#141311] to-[#181614] space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[240px] max-w-lg">
              <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Поиск по IP, городу, стране, URL или User-Agent..."
                className="w-full h-10 pl-10 pr-9 bg-[#1C1A18] border border-amber-500/20 rounded-xl text-xs sm:text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/40 transition-all"
              />
              {searchInput && (
                <button
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedSearch('');
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white rounded-md"
                  title="Очистить поиск"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Device Segmented Filter + Dates */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Device pills */}
              <div className="inline-flex items-center p-1 rounded-xl bg-[#1C1A18] border border-amber-500/15">
                {(
                  [
                    { key: 'all', label: 'Все' },
                    { key: 'mobile', label: 'Мобильные' },
                    { key: 'desktop', label: 'ПК' },
                    { key: 'bot', label: 'Боты' },
                  ] as Array<{ key: DeviceFilter; label: string }>
                ).map((item) => (
                  <button
                    key={item.key}
                    onClick={() => {
                      setDevice(item.key);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                      device === item.key
                        ? 'bg-amber-500 text-black shadow-sm'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Date From / To */}
              <div className="flex items-center gap-1.5 text-xs">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Дата с"
                  title="Дата с"
                  className="h-9 px-2.5 bg-[#1C1A18] border border-amber-500/20 rounded-xl text-xs text-neutral-200 focus:outline-none focus:border-amber-400"
                />
                <span className="text-neutral-600">—</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Дата по"
                  title="Дата по"
                  className="h-9 px-2.5 bg-[#1C1A18] border border-amber-500/20 rounded-xl text-xs text-neutral-200 focus:outline-none focus:border-amber-400"
                />
              </div>

              {hasActiveFilters && (
                <button
                  onClick={resetAllFilters}
                  className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 text-xs font-semibold transition-all"
                  title="Сбросить все фильтры"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Сбросить</span>
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="px-3.5 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center justify-between">
              <span>{errorMsg}</span>
              <button onClick={() => fetchData(true)} className="underline hover:text-white">
                Повторить
              </button>
            </div>
          )}
        </div>

        {/* Grid Table */}
        <div className="overflow-x-auto relative">
          {/* Subtle top loading bar on page transitions */}
          {isRefreshing && !isLoading && (
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-amber-500/20 overflow-hidden z-10">
              <div className="h-full w-1/3 bg-amber-400 animate-pulse" />
            </div>
          )}

          <table className="w-full min-w-[860px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-amber-500/15 bg-[#171513] text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                <th className="py-3.5 px-3 w-16 text-neutral-500">ID</th>

                <th
                  onClick={() => handleSort('visited_at')}
                  className="py-3.5 px-4 w-44 cursor-pointer select-none hover:text-amber-300 transition-colors group/th"
                >
                  <div className="inline-flex items-center gap-1.5">
                    <span>Время визита</span>
                    {renderSortIcon('visited_at')}
                  </div>
                </th>

                <th
                  onClick={() => handleSort('ip')}
                  className="py-3.5 px-4 w-48 cursor-pointer select-none hover:text-amber-300 transition-colors group/th"
                >
                  <div className="inline-flex items-center gap-1.5">
                    <span>IP-адрес</span>
                    {renderSortIcon('ip')}
                  </div>
                </th>

                <th
                  onClick={() => handleSort('country_code')}
                  className="py-3.5 px-4 w-52 cursor-pointer select-none hover:text-amber-300 transition-colors group/th"
                >
                  <div className="inline-flex items-center gap-1.5">
                    <span>Страна и город</span>
                    {renderSortIcon('country_code')}
                  </div>
                </th>

                <th className="py-3.5 px-4">Устройство / Браузер</th>

                <th
                  onClick={() => handleSort('path')}
                  className="py-3.5 px-4 w-56 cursor-pointer select-none hover:text-amber-300 transition-colors group/th"
                >
                  <div className="inline-flex items-center gap-1.5">
                    <span>Страница</span>
                    {renderSortIcon('path')}
                  </div>
                </th>

                <th className="py-3.5 px-3 w-12 text-center">Инфо</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-amber-500/[0.06] text-neutral-300">
              {isLoading ? (
                Array.from({ length: Math.min(pageSize, 8) }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse bg-[#141210]/50">
                    <td className={cellPad}><div className="h-4 w-10 bg-neutral-800 rounded" /></td>
                    <td className={cellPad}><div className="h-4 w-32 bg-neutral-800 rounded" /></td>
                    <td className={cellPad}><div className="h-5 w-28 bg-neutral-800 rounded" /></td>
                    <td className={cellPad}><div className="h-4 w-36 bg-neutral-800 rounded" /></td>
                    <td className={cellPad}><div className="h-4 w-44 bg-neutral-800 rounded" /></td>
                    <td className={cellPad}><div className="h-5 w-32 bg-neutral-800 rounded" /></td>
                    <td className={cellPad}><div className="h-4 w-6 bg-neutral-800 rounded mx-auto" /></td>
                  </tr>
                ))
              ) : pageData.logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 px-4 text-center">
                    <div className="flex flex-col items-center justify-center gap-2.5">
                      <Globe2 className="w-10 h-10 text-neutral-700" />
                      <div className="text-sm font-semibold text-neutral-300">
                        Записей не найдено
                      </div>
                      <p className="text-xs text-neutral-500 max-w-sm">
                        {hasActiveFilters
                          ? 'По выбранным фильтрам в журнале нет записей. Попробуйте изменить условия поиска.'
                          : 'Пока еще нет зафиксированных визитов.'}
                      </p>
                      {hasActiveFilters && (
                        <button
                          onClick={resetAllFilters}
                          className="mt-1 px-3.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-all"
                        >
                          Сбросить все фильтры
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                pageData.logs.map((log, rowIdx) => {
                  const dev = parseDeviceInfo(log.userAgent);
                  const dt = formatDateTime(log.visitedAt);
                  const isCopied = copiedIp === log.ip;

                  return (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className={`group cursor-pointer transition-colors hover:bg-amber-500/[0.06] ${
                        rowIdx % 2 === 1 ? 'bg-[#151311]' : 'bg-[#12110F]'
                      }`}
                    >
                      {/* ID */}
                      <td className={`${cellPad} font-mono text-[11px] text-neutral-500 whitespace-nowrap`}>
                        #{log.id}
                      </td>

                      {/* Time */}
                      <td className={`${cellPad} whitespace-nowrap`}>
                        <div className="flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                          <div>
                            <div className="font-mono text-neutral-100 font-medium leading-tight">
                              {dt.date}{' '}
                              <span className="text-amber-300/90">{dt.time}</span>
                            </div>
                            {dt.relative && !compactMode && (
                              <div className="text-[10px] text-neutral-500 mt-0.5">{dt.relative}</div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* IP Address with Copy & Quick-filter */}
                      <td className={`${cellPad} whitespace-nowrap`}>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={(e) => handleFilterByIp(log.ip, e)}
                            title="Показать все визиты этого IP"
                            className="font-mono font-bold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1 rounded-lg border border-amber-500/20 transition-colors"
                          >
                            {log.ip || 'Неизвестен'}
                          </button>
                          {log.ip && (
                            <button
                              onClick={(e) => handleCopyIp(log.ip, e)}
                              title="Скопировать IP"
                              className="p-1.5 rounded-lg text-neutral-500 hover:text-amber-300 hover:bg-white/5 opacity-60 group-hover:opacity-100 transition-all"
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Country & City */}
                      <td className={cellPad}>
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg leading-none shrink-0">{log.flag || '🌐'}</span>
                          <div className="min-w-0">
                            <div className="font-semibold text-white flex items-center gap-1.5 truncate">
                              <span className="truncate">
                                {log.countryName || log.countryCode || 'Не определено'}
                              </span>
                              {log.countryCode && (
                                <span className="text-[10px] text-neutral-500 font-mono shrink-0">
                                  {log.countryCode}
                                </span>
                              )}
                            </div>
                            {log.city ? (
                              <div className="text-[11px] text-emerald-400 flex items-center gap-1 mt-0.5 truncate">
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span className="truncate">{log.city}</span>
                              </div>
                            ) : (
                              !compactMode && (
                                <div className="text-[10px] text-neutral-600 mt-0.5">Город не указан</div>
                              )
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Device / Browser / UA */}
                      <td className={`${cellPad} max-w-[260px]`}>
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[11px] font-semibold border shrink-0 ${
                              dev.category === 'bot'
                                ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                                : dev.category === 'mobile'
                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/25'
                                : 'bg-white/5 text-neutral-200 border-white/10'
                            }`}
                          >
                            {dev.category === 'bot' ? (
                              <Bot className="w-3.5 h-3.5" />
                            ) : dev.category === 'mobile' ? (
                              <Smartphone className="w-3.5 h-3.5" />
                            ) : (
                              <Laptop className="w-3.5 h-3.5" />
                            )}
                            <span>{dev.label}</span>
                          </span>
                          <span className="text-[11px] text-neutral-400 truncate">{dev.browser}</span>
                        </div>
                        {!compactMode && log.userAgent && (
                          <div
                            className="text-[10px] text-neutral-500 truncate mt-1 font-mono"
                            title={log.userAgent}
                          >
                            {log.userAgent}
                          </div>
                        )}
                      </td>

                      {/* Path */}
                      <td className={`${cellPad} max-w-[220px]`}>
                        <a
                          href={log.path || '/'}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title={log.path || '/'}
                          className="inline-flex items-center gap-1.5 max-w-full font-mono text-[11px] text-amber-200/90 hover:text-amber-300 bg-[#1C1A18] hover:bg-[#26221E] px-2.5 py-1 rounded-lg border border-white/10 transition-colors"
                        >
                          <span className="truncate">{log.path || '/'}</span>
                          <ArrowUpRight className="w-3 h-3 shrink-0 text-neutral-500" />
                        </a>
                      </td>

                      {/* Details Trigger */}
                      <td className={`${cellPad} text-center`}>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLog(log);
                          }}
                          className="p-1.5 rounded-lg text-neutral-500 hover:text-amber-400 hover:bg-amber-500/10 transition-colors"
                          title="Подробности визита"
                        >
                          <Info className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer ("Другие листы") */}
        <div className="p-4 border-t border-amber-500/15 bg-[#161412] flex flex-col lg:flex-row items-center justify-between gap-4 text-xs text-neutral-400">
          {/* Left: Range & Page Size */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
            <span>
              Показано{' '}
              <strong className="text-white font-mono">
                {rangeStart.toLocaleString('ru-RU')}–{rangeEnd.toLocaleString('ru-RU')}
              </strong>{' '}
              из <strong className="text-amber-400 font-mono">{pageData.total.toLocaleString('ru-RU')}</strong>
            </span>

            <div className="flex items-center gap-1.5 border-l border-neutral-800 pl-3">
              <span className="text-neutral-500">На листе:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="bg-[#1C1A18] border border-amber-500/20 text-neutral-200 rounded-lg px-2 py-1 font-mono focus:outline-none focus:border-amber-400"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={200}>200</option>
              </select>
            </div>
          </div>

          {/* Center/Right: Page Buttons + Quick Jump */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <button
              onClick={() => setPage(1)}
              disabled={pageData.page <= 1}
              className="p-1.5 rounded-lg bg-[#1C1A18] hover:bg-[#25221F] border border-amber-500/15 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
              title="Первый лист"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={pageData.page <= 1}
              className="p-1.5 rounded-lg bg-[#1C1A18] hover:bg-[#25221F] border border-amber-500/15 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
              title="Предыдущий лист"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Numbered Page Buttons */}
            <div className="flex items-center gap-1 mx-0.5">
              {pageNumbers.map((item, idx) =>
                item === 'ellipsis' ? (
                  <span key={`e-${idx}`} className="px-1.5 text-neutral-600 select-none">
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    onClick={() => setPage(item)}
                    className={`min-w-[32px] h-8 px-2 rounded-lg font-mono text-xs font-semibold transition-all ${
                      pageData.page === item
                        ? 'bg-amber-500 text-black font-bold shadow-sm'
                        : 'bg-[#1C1A18] hover:bg-[#25221F] border border-white/5 text-neutral-300 hover:text-white'
                    }`}
                  >
                    {item}
                  </button>
                )
              )}
            </div>

            <button
              onClick={() => setPage((p) => Math.min(pageData.totalPages, p + 1))}
              disabled={pageData.page >= pageData.totalPages}
              className="p-1.5 rounded-lg bg-[#1C1A18] hover:bg-[#25221F] border border-amber-500/15 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
              title="Следующий лист"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPage(pageData.totalPages)}
              disabled={pageData.page >= pageData.totalPages}
              className="p-1.5 rounded-lg bg-[#1C1A18] hover:bg-[#25221F] border border-amber-500/15 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
              title="Последний лист"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>

            {/* Direct Page Jump */}
            {pageData.totalPages > 1 && (
              <form
                onSubmit={handlePageJumpSubmit}
                className="flex items-center gap-1.5 ml-2 pl-2.5 border-l border-neutral-800"
              >
                <span className="text-neutral-500">Лист:</span>
                <input
                  type="number"
                  min={1}
                  max={pageData.totalPages}
                  value={pageJumpInput}
                  onChange={(e) => setPageJumpInput(e.target.value)}
                  className="w-14 h-8 px-2 bg-[#1C1A18] border border-amber-500/20 rounded-lg text-center font-mono text-xs text-white focus:outline-none focus:border-amber-400"
                />
                <span className="text-neutral-500 font-mono">/ {pageData.totalPages}</span>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Row Details Inspector Modal */}
      {selectedLog && (() => {
        const dev = parseDeviceInfo(selectedLog.userAgent);
        const dt = formatDateTime(selectedLog.visitedAt);
        return (
          <div
            onClick={() => setSelectedLog(null)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl bg-[#181614] border border-amber-500/25 shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-amber-500/15 flex items-center justify-between bg-[#141210]">
                <div className="flex items-center gap-2.5">
                  <span className="text-xl">{selectedLog.flag || '🌐'}</span>
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Детали визита <span className="font-mono text-amber-400">#{selectedLog.id}</span>
                    </h3>
                    <p className="text-[11px] text-neutral-400">
                      {dt.date} {dt.time} {dt.relative ? `(${dt.relative})` : ''}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedLog(null)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-[#12110F] border border-white/5">
                    <div className="text-[10px] uppercase tracking-wider text-neutral-500 font-bold">
                      IP-адрес
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-amber-300 text-sm">
                        {selectedLog.ip || 'Неизвестен'}
                      </span>
                      {selectedLog.ip && (
                        <button
                          onClick={(e) => handleCopyIp(selectedLog.ip, e)}
                          className="p-1 rounded bg-white/5 hover:bg-white/10 text-neutral-300"
                          title="Скопировать IP"
                        >
                          {copiedIp === selectedLog.ip ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#12110F] border border-white/5">
                    <div className="text-[10px] uppercase tracking-wider text-neutral-500 font-bold">
                      Геолокация
                    </div>
                    <div className="mt-1 font-semibold text-white">
                      {selectedLog.countryName || selectedLog.countryCode || 'Не определено'}
                      {selectedLog.countryCode ? ` (${selectedLog.countryCode})` : ''}
                    </div>
                    <div className="text-[11px] text-emerald-400 mt-0.5">
                      {selectedLog.city || 'Город не определён'}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#12110F] border border-white/5 space-y-1.5">
                  <div className="text-[10px] uppercase tracking-wider text-neutral-500 font-bold">
                    Страница входа
                  </div>
                  <a
                    href={selectedLog.path || '/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-mono text-amber-300 hover:underline break-all"
                  >
                    <span>{selectedLog.path || '/'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </div>

                <div className="p-3 rounded-xl bg-[#12110F] border border-white/5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-wider text-neutral-500 font-bold">
                      Устройство и User-Agent
                    </span>
                    <span className="text-[11px] font-semibold text-neutral-300">
                      {dev.label} · {dev.browser}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-neutral-300 bg-black/40 p-2.5 rounded-lg border border-white/5 break-all leading-relaxed">
                    {selectedLog.userAgent || 'Пустой User-Agent'}
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-amber-500/15 bg-[#141210] flex items-center justify-between gap-2">
                {selectedLog.ip ? (
                  <button
                    onClick={() => handleFilterByIp(selectedLog.ip)}
                    className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-all"
                  >
                    Показать все визиты с {selectedLog.ip}
                  </button>
                ) : (
                  <span />
                )}
                <button
                  onClick={() => setSelectedLog(null)}
                  className="px-4 py-2 rounded-xl bg-[#25221F] hover:bg-[#302B27] text-white text-xs font-semibold transition-colors"
                >
                  Закрыть
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
