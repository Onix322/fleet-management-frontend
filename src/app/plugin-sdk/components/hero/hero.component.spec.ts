import { TestBed } from '@angular/core/testing';
import { HeroComponent } from './hero.component';
import type { KpiItem } from './hero.models';

const KPIS: readonly KpiItem[] = [
  { label: 'Fleet Total', value: 38, unit: 'Vehicles' },
  { label: 'Fleet Active Vehicles', value: 30, unit: 'Vehicles' },
  { label: 'Total Damages', value: 7, unit: 'Damages' },
  { label: 'Open Reports', value: 2, unit: 'Reports' },
];

function render(kpis: readonly KpiItem[], loading = false): HTMLElement {
  TestBed.configureTestingModule({ imports: [HeroComponent] });
  const fixture = TestBed.createComponent(HeroComponent);
  fixture.componentRef.setInput('kpis', kpis);
  fixture.componentRef.setInput('loading', loading);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('HeroComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders one stat per KPI and wraps beyond three', () => {
    const element = render(KPIS);

    expect(element.querySelector('h1')?.textContent.trim()).toBe('Main Dashboard');
    expect(element.querySelectorAll('app-stat-item')).toHaveLength(4);
    expect(element.querySelectorAll('.stat-skeleton')).toHaveLength(0);
  });

  it('shows a skeleton per KPI while loading', () => {
    const element = render(KPIS, true);

    expect(element.querySelectorAll('app-stat-item')).toHaveLength(0);
    expect(element.querySelectorAll('.stat-skeleton')).toHaveLength(4);
  });

  it('uses the provided title', () => {
    TestBed.configureTestingModule({ imports: [HeroComponent] });
    const fixture = TestBed.createComponent(HeroComponent);
    fixture.componentRef.setInput('kpis', KPIS);
    fixture.componentRef.setInput('title', 'Overview');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent.trim()).toBe(
      'Overview',
    );
  });
});
