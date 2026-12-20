import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import { ErpSandboxState } from './erpSeedData';

interface ErpChartsProps {
  state: ErpSandboxState;
}

export const ErpCharts: React.FC<ErpChartsProps> = ({ state }) => {
  const revRef = useRef<HTMLDivElement>(null);
  const brandRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const instances: echarts.ECharts[] = [];
    const activeSales = state.sales.filter((s) => s.status !== 'cancelled');

    // 1. Revenue vs Cost & Net Profit by Document Date
    if (revRef.current) {
      const byDate = new Map<string, { rev: number; profit: number }>();
      activeSales
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .forEach((s) => {
          const cur = byDate.get(s.date) || { rev: 0, profit: 0 };
          cur.rev += s.totalKrw;
          cur.profit += s.totalKrw - s.costTotalKrw;
          byDate.set(s.date, cur);
        });

      const dates = Array.from(byDate.keys());
      const revs = dates.map((d) => Math.round((byDate.get(d)?.rev || 0) / 1000));
      const profits = dates.map((d) => Math.round((byDate.get(d)?.profit || 0) / 1000));

      const chart = echarts.init(revRef.current);
      chart.setOption({
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          valueFormatter: (v: number) => `${(v * 1000).toLocaleString('ru-RU')} ₩`,
        },
        legend: {
          bottom: 0,
          textStyle: { fontSize: 11, color: '#475569' },
        },
        grid: { top: 18, left: 52, right: 16, bottom: 34 },
        xAxis: {
          type: 'category',
          data: dates.map((d) => d.slice(5)),
          axisLine: { lineStyle: { color: '#E2E8F0' } },
          axisLabel: { color: '#64748B', fontSize: 11 },
        },
        yAxis: {
          type: 'value',
          axisLabel: {
            color: '#64748B',
            fontSize: 11,
            formatter: (v: number) => `${v}k`,
          },
          splitLine: { lineStyle: { color: '#F1F5F9' } },
        },
        series: [
          {
            name: 'Выручка (₩)',
            type: 'bar',
            data: revs,
            barMaxWidth: 34,
            itemStyle: { color: '#0F172A', borderRadius: [6, 6, 0, 0] },
          },
          {
            name: 'Валовая прибыль (₩)',
            type: 'bar',
            data: profits,
            barMaxWidth: 34,
            itemStyle: { color: '#059669', borderRadius: [6, 6, 0, 0] },
          },
        ],
      });
      instances.push(chart);
    }

    // 2. Revenue Share by Brand
    if (brandRef.current) {
      const brandMap = new Map<string, number>();
      activeSales.forEach((s) => {
        s.lines.forEach((l) => {
          const prod = state.products.find((p) => p.id === l.productId);
          const b = prod?.brand || 'K-Beauty';
          brandMap.set(b, (brandMap.get(b) || 0) + l.qty * l.unitPriceKrw);
        });
      });
      const data = Array.from(brandMap.entries())
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6);

      const chart = echarts.init(brandRef.current);
      chart.setOption({
        tooltip: {
          trigger: 'item',
          formatter: (p: any) =>
            `<b>${p.name}</b><br/>${Number(p.value).toLocaleString('ru-RU')} ₩ (${p.percent}%)`,
        },
        legend: {
          bottom: 0,
          icon: 'circle',
          itemWidth: 8,
          itemHeight: 8,
          textStyle: { fontSize: 10.5, color: '#475569' },
        },
        color: ['#0F172A', '#B48557', '#059669', '#2563EB', '#7C3AED', '#D97706'],
        series: [
          {
            type: 'pie',
            radius: ['46%', '72%'],
            center: ['50%', '44%'],
            avoidLabelOverlap: true,
            itemStyle: { borderColor: '#fff', borderWidth: 2 },
            label: { show: false },
            data: data.length > 0 ? data : [{ name: 'Нет данных', value: 1 }],
          },
        ],
      });
      instances.push(chart);
    }

    // 3. Sales by Channel (Horizontal Bar)
    if (channelRef.current) {
      const channels = ['WhatsApp', 'Telegram', 'Instagram', 'Склад Кванджу'];
      const vals = channels.map((ch) =>
        Math.round(
          activeSales
            .filter((s) => s.channel === ch)
            .reduce((sum, s) => sum + s.totalKrw, 0) / 1000
        )
      );
      const chart = echarts.init(channelRef.current);
      chart.setOption({
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          valueFormatter: (v: number) => `${(v * 1000).toLocaleString('ru-RU')} ₩`,
        },
        grid: { top: 8, left: 104, right: 24, bottom: 16 },
        xAxis: {
          type: 'value',
          axisLabel: { color: '#64748B', fontSize: 10, formatter: (v: number) => `${v}k` },
          splitLine: { lineStyle: { color: '#F1F5F9' } },
        },
        yAxis: {
          type: 'category',
          data: channels,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: '#334155', fontSize: 11, fontWeight: 600 },
        },
        series: [
          {
            type: 'bar',
            data: vals.map((v, idx) => ({
              value: v,
              itemStyle: {
                color: ['#059669', '#0284C7', '#E11D48', '#B48557'][idx],
                borderRadius: [0, 5, 5, 0],
              },
            })),
            barMaxWidth: 18,
          },
        ],
      });
      instances.push(chart);
    }

    const onResize = () => instances.forEach((i) => i.resize());
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      instances.forEach((i) => i.dispose());
    };
  }, [state.sales, state.products]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Выручка и Прибыль по датам
          </h3>
          <span className="text-[11px] text-slate-400">KRW (₩)</span>
        </div>
        <div ref={revRef} className="w-full h-56" />
      </div>

      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Доля брендов в продажах
          </h3>
          <span className="text-[11px] text-slate-400">Топ-6</span>
        </div>
        <div ref={brandRef} className="w-full h-56" />
      </div>

      <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Каналы заказов
          </h3>
          <span className="text-[11px] text-slate-400">Live</span>
        </div>
        <div ref={channelRef} className="w-full h-56" />
      </div>
    </div>
  );
};
