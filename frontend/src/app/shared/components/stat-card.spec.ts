import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { of } from 'rxjs';
import { StatCard } from './stat-card';

describe('StatCard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      // Icons come from an SVG sprite at runtime; tests only need an empty icon.
      providers: [{ provide: MatIconRegistry, useValue: { getNamedSvgIcon: () => of(document.createElementNS('http://www.w3.org/2000/svg', 'svg')), getDefaultFontSetClass: () => [], classNameForFontAlias: (a: string) => a } }],
    });
  });

  function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(StatCard);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    return {
      value: el.querySelector('.value')?.textContent?.trim(),
      change: el.querySelector('.change')?.textContent?.trim(),
      tone: ['good', 'bad', 'flat'].find((t) => el.querySelector('.change')?.classList.contains(t)),
      hint: el.querySelector('.hint')?.textContent?.trim(),
      loading: !!el.querySelector('.skeleton'),
    };
  }

  it('shows the value, a signed change and the hint', () => {
    const card = render({ label: 'Revenue', value: '$417,102.89', change: '29.1', hint: 'vs $167.3K' });
    expect(card.value).toBe('$417,102.89');
    expect(card.change).toBe('+29.1%');
    expect(card.tone).toBe('good');
    expect(card.hint).toBe('vs $167.3K');
  });

  it('marks a fall as bad, and flips that for inverse metrics like expenses', () => {
    expect(render({ label: 'Revenue', value: '1', change: '-21.4' }).tone).toBe('bad');
    expect(render({ label: 'Expenses', value: '1', change: '-44.6', inverse: true })).toMatchObject({ change: '-44.6%', tone: 'good' });
    expect(render({ label: 'Expenses', value: '1', change: '12', inverse: true }).tone).toBe('bad');
  });

  it('shows margin changes in percentage points', () => {
    expect(render({ label: 'Margin', value: '51.8%', change: '20.3', unit: 'pts' }).change).toBe('+20.3 pts');
  });

  it('treats no change as neutral and hides the badge without a comparison', () => {
    expect(render({ label: 'Net', value: '1', change: '0' }).tone).toBe('flat');
    expect(render({ label: 'Net', value: '1', change: null }).change).toBeUndefined();
  });

  it('shows a skeleton while loading', () => {
    const card = render({ label: 'Revenue', value: '1', loading: true });
    expect(card.loading).toBe(true);
    expect(card.value).toBeUndefined();
  });
});
