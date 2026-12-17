import type { EChartsCoreOption } from 'echarts/core';

/** Read a design token, so charts follow the current light/dark palette. */
export function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Categorical palette used when a series has no colour of its own. */
export const PALETTE = ['#2448c8', '#0b875b', '#e0803a', '#7c5cd6', '#0ea5b7', '#d1452f', '#b8a200', '#64748b'];

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export function compactNumber(value: number): string {
  return compact.format(value);
}

/** Shared base: fonts, tooltip and grid styled with our tokens. */
export function baseChart(): EChartsCoreOption {
  const text2 = token('--mb-text-2');
  return {
    color: PALETTE,
    textStyle: { fontFamily: 'Inter Variable, Inter, system-ui, sans-serif', color: text2 },
    animationDuration: 500,
    tooltip: {
      backgroundColor: token('--mb-surface'),
      borderColor: token('--mb-border'),
      textStyle: { color: token('--mb-text'), fontSize: 12 },
      extraCssText: 'box-shadow: 0 8px 24px rgba(16,24,40,.14); border-radius: 8px;',
    },
    grid: { left: 8, right: 12, top: 36, bottom: 4, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: text2 } },
  };
}

export function categoryAxis(data: string[]): object {
  return {
    type: 'category',
    data,
    axisTick: { show: false },
    axisLine: { lineStyle: { color: token('--mb-border') } },
    axisLabel: { color: token('--mb-text-3') },
  };
}

export function valueAxis(format: (v: number) => string = compactNumber): object {
  return {
    type: 'value',
    splitLine: { lineStyle: { color: token('--mb-border'), type: 'dashed' } },
    axisLabel: { color: token('--mb-text-3'), formatter: format },
  };
}

/** "2026-03-01" → "Mar" (or "Mar 26" when the series crosses a year). */
export function monthLabel(isoDate: string, withYear = false): string {
  const date = new Date(`${isoDate}T00:00:00`);
  return date.toLocaleString('en-US', withYear ? { month: 'short', year: '2-digit' } : { month: 'short' });
}

/** Donut chart for category shares. */
export function donut(
  items: { name: string; value: number; color?: string }[],
  formatValue: (v: number) => string,
): EChartsCoreOption {
  return {
    ...baseChart(),
    legend: { show: false },
    tooltip: {
      ...(baseChart()['tooltip'] as object),
      trigger: 'item',
      formatter: (p: { name: string; value: number; percent: number }) =>
        `${p.name}<br/><b>${formatValue(p.value)}</b> · ${p.percent.toFixed(1)}%`,
    },
    series: [
      {
        type: 'pie',
        radius: ['58%', '86%'],
        padAngle: 1.5,
        itemStyle: { borderRadius: 4 },
        label: { show: false },
        data: items.map((item, i) => ({
          name: item.name,
          value: item.value,
          itemStyle: { color: item.color ?? PALETTE[i % PALETTE.length] },
        })),
      },
    ],
  };
}
