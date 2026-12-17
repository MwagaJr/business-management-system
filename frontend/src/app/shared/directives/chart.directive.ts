import { DestroyRef, Directive, ElementRef, effect, inject, input } from '@angular/core';
import { ThemeService } from '@core/services/theme.service';
import type { EChartsCoreOption, EChartsType } from 'echarts/core';

type EChartsModule = typeof import('echarts/core');
let echartsLoader: Promise<EChartsModule> | undefined;

/** Load ECharts on first use, with only the chart types and components we need (tree-shaken). */
function loadECharts(): Promise<EChartsModule> {
  echartsLoader ??= Promise.all([
    import('echarts/core'),
    import('echarts/charts'),
    import('echarts/components'),
    import('echarts/renderers'),
  ]).then(([core, charts, components, renderers]) => {
    core.use([
      charts.BarChart,
      charts.LineChart,
      charts.PieChart,
      components.GridComponent,
      components.TooltipComponent,
      components.LegendComponent,
      components.DatasetComponent,
      renderers.SVGRenderer,
    ]);
    return core;
  });
  return echartsLoader;
}

/**
 * Small in-house ECharts binding: `<div [appChart]="options"></div>`.
 * Re-renders when options or the colour scheme change, resizes with its container,
 * and disposes the instance with the host component.
 */
@Directive({ selector: '[appChart]', host: { class: 'app-chart' } })
export class ChartDirective {
  readonly appChart = input.required<EChartsCoreOption | null>();

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly theme = inject(ThemeService);
  private chart?: EChartsType;
  private observer?: ResizeObserver;
  private currentMode?: string;

  constructor() {
    effect(() => {
      const options = this.appChart();
      const mode = this.theme.mode();
      if (options) void this.render(options, mode);
    });

    inject(DestroyRef).onDestroy(() => {
      this.observer?.disconnect();
      this.chart?.dispose();
    });
  }

  private async render(options: EChartsCoreOption, mode: string): Promise<void> {
    const echarts = await loadECharts();
    const element = this.host.nativeElement as HTMLElement;

    if (this.chart && this.currentMode !== mode) {
      this.chart.dispose();
      this.chart = undefined;
    }

    if (!this.chart) {
      this.chart = echarts.init(element, mode === 'dark' ? 'dark' : undefined, { renderer: 'svg' });
      this.currentMode = mode;
      this.observer ??= new ResizeObserver(() => this.chart?.resize());
      this.observer.observe(element);
    }

    this.chart.setOption({ backgroundColor: 'transparent', ...options }, { notMerge: true });
  }
}
