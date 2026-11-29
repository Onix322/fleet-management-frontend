import { TestBed } from '@angular/core/testing';
import { AnimatedNumberComponent } from './animated-number.component';

function render(value: number, decimals: number): string {
  // Each call gets a clean TestBed so one test can check several values.
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ imports: [AnimatedNumberComponent] });
  const fixture = TestBed.createComponent(AnimatedNumberComponent);
  fixture.componentRef.setInput('value', value);
  fixture.componentRef.setInput('decimals', decimals);
  // Skip the tween so the test does not depend on requestAnimationFrame.
  fixture.componentRef.setInput('duration', 0);
  fixture.detectChanges();
  return (fixture.nativeElement as HTMLElement).textContent?.trim() ?? '';
}

describe('AnimatedNumberComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('formats whole numbers without decimals', () => {
    expect(render(38, 0)).toBe('38');
  });

  it('respects the requested decimals', () => {
    expect(render(7.5, 1)).toBe('7.5');
    expect(render(7.56, 2)).toBe('7.56');
  });
});
