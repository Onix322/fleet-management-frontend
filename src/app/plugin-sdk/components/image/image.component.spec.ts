import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ImageComponent } from './image.component';

const originalMatchMedia = window.matchMedia;

function render(
  src: string,
  alt = 'Vehicle photo',
  preview = true,
  load = true,
): ComponentFixture<ImageComponent> {
  TestBed.configureTestingModule({ imports: [ImageComponent] });
  const fixture = TestBed.createComponent(ImageComponent);
  fixture.componentRef.setInput('src', src);
  fixture.componentRef.setInput('alt', alt);
  fixture.componentRef.setInput('preview', preview);
  fixture.detectChanges();
  if (load) {
    const image = fixture.nativeElement.querySelector('.media') as HTMLImageElement;
    image.dispatchEvent(new Event('load'));
    fixture.detectChanges();
  }
  return fixture;
}

function openPreview(fixture: ComponentFixture<ImageComponent>): HTMLDialogElement {
  (fixture.nativeElement.querySelector('.trigger') as HTMLButtonElement).click();
  fixture.detectChanges();
  return fixture.nativeElement.querySelector('dialog.preview') as HTMLDialogElement;
}

function parseTransform(element: HTMLImageElement): { x: number; y: number; scale: number } {
  const match = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/.exec(
    element.style.transform,
  );
  if (!match) {
    throw new Error(`Unexpected transform: ${element.style.transform}`);
  }
  return { x: Number(match[1]), y: Number(match[2]), scale: Number(match[3]) };
}

describe('ImageComponent', () => {
  beforeEach(() => {
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    window.matchMedia = originalMatchMedia;
    TestBed.resetTestingModule();
  });

  it('renders the image from the given source', () => {
    const fixture = render('assets/img/van.png');
    const element = fixture.nativeElement as HTMLElement;

    const image = element.querySelector('.media') as HTMLImageElement | null;
    expect(image).not.toBeNull();
    expect(image?.getAttribute('src')).toBe('assets/img/van.png');
    expect(image?.getAttribute('alt')).toBe('Vehicle photo');
  });

  it('shows a skeleton until the image loads', () => {
    const fixture = render('assets/img/van.png', 'Vehicle photo', true, false);
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.state-loading app-skeleton')).not.toBeNull();
    expect(element.querySelector('.media')?.classList.contains('is-hidden')).toBe(true);

    (element.querySelector('.media') as HTMLImageElement).dispatchEvent(new Event('load'));
    fixture.detectChanges();

    expect(element.querySelector('.state-loading')).toBeNull();
    expect(element.querySelector('.media')?.classList.contains('is-hidden')).toBe(false);
  });

  it('shows a placeholder on error and blocks the preview', () => {
    const fixture = render('assets/img/missing.png', 'Vehicle photo', true, false);
    const element = fixture.nativeElement as HTMLElement;

    (element.querySelector('.media') as HTMLImageElement).dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(element.querySelector('.state-placeholder .placeholder-icon')).not.toBeNull();
    expect(element.querySelector('.state-loading')).toBeNull();

    (element.querySelector('.trigger') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      (element.querySelector('dialog.preview') as HTMLDialogElement).hasAttribute('open'),
    ).toBe(false);
  });

  it('shows a placeholder when the image load times out', () => {
    vi.useFakeTimers();
    const fixture = render('assets/img/hanging.png', 'Vehicle photo', true, false);
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.state-loading')).not.toBeNull();
    vi.advanceTimersByTime(15_000);
    fixture.detectChanges();

    expect(element.querySelector('.state-loading')).toBeNull();
    expect(element.querySelector('.state-placeholder')).not.toBeNull();
  });

  it('wraps the image in a preview trigger by default', () => {
    const fixture = render('assets/img/van.png');
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.trigger')).not.toBeNull();
    expect(element.querySelector('dialog.preview')).not.toBeNull();
  });

  it('does not render a trigger or a dialog when preview is disabled', () => {
    const fixture = render('assets/img/icon.svg', '', false);
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.trigger')).toBeNull();
    expect(element.querySelector('dialog.preview')).toBeNull();
    expect(element.querySelector('.media')).not.toBeNull();
  });

  it('closes with the fade, then removes the dialog from the top layer', () => {
    vi.useFakeTimers();
    const fixture = render('assets/img/van.png');
    const element = fixture.nativeElement as HTMLElement;
    const dialog = openPreview(fixture);
    expect(dialog.hasAttribute('open')).toBe(true);

    (element.querySelector('.preview-close') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(dialog.classList.contains('is-closing')).toBe(true);
    expect(dialog.hasAttribute('open')).toBe(true);

    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(dialog.classList.contains('is-closing')).toBe(false);
  });

  it('closes when clicking outside the image', () => {
    vi.useFakeTimers();
    const fixture = render('assets/img/van.png');
    const element = fixture.nativeElement as HTMLElement;
    const dialog = openPreview(fixture);

    (element.querySelector('.preview-figure') as HTMLElement).click();
    fixture.detectChanges();
    expect(dialog.classList.contains('is-closing')).toBe(true);
  });

  it('stays open when clicking the image itself', () => {
    vi.useFakeTimers();
    const fixture = render('assets/img/van.png');
    const element = fixture.nativeElement as HTMLElement;
    const dialog = openPreview(fixture);

    (element.querySelector('.preview-image') as HTMLImageElement).dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
    fixture.detectChanges();
    expect(dialog.classList.contains('is-closing')).toBe(false);
    expect(dialog.hasAttribute('open')).toBe(true);
  });

  it('locks the page behind the preview and restores it after closing', () => {
    vi.useFakeTimers();
    const fixture = render('assets/img/van.png');
    const element = fixture.nativeElement as HTMLElement;

    openPreview(fixture);
    expect(document.body.style.overflow).toBe('hidden');

    (element.querySelector('.preview-close') as HTMLButtonElement).click();
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(document.body.style.overflow).toBe('');
  });

  it('zooms the preview around the cursor on mouse devices', () => {
    vi.useFakeTimers();
    window.matchMedia = ((query: string) => ({
      matches: query === '(pointer: fine)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;

    const fixture = render('assets/img/van.png');
    const element = fixture.nativeElement as HTMLElement;
    openPreview(fixture);

    const image = element.querySelector('.preview-image') as HTMLImageElement;
    vi.spyOn(image, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    image.dispatchEvent(
      new WheelEvent('wheel', { deltaY: -100, clientX: 50, clientY: 25, bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();

    // The wheel step is tunable; assert the invariant instead of one scale:
    // the content point under the cursor stays put (50, 25 in this rect).
    const wheel = parseTransform(image);
    expect(wheel.scale).toBeGreaterThan(1);
    expect(wheel.x).toBeCloseTo(50 - wheel.scale * 50, 3);
    expect(wheel.y).toBeCloseTo(25 - wheel.scale * 25, 3);
  });

  it('pans a zoomed image with the mouse and resets on double click', () => {
    vi.useFakeTimers();
    window.matchMedia = ((query: string) => ({
      matches: query === '(pointer: fine)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;

    const fixture = render('assets/img/van.png');
    const element = fixture.nativeElement as HTMLElement;
    openPreview(fixture);

    const image = element.querySelector('.preview-image') as HTMLImageElement;
    vi.spyOn(image, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    image.dispatchEvent(
      new WheelEvent('wheel', { deltaY: -100, clientX: 50, clientY: 25, bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
    const beforeDrag = parseTransform(image);

    image.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        clientX: 50,
        clientY: 25,
        bubbles: true,
        cancelable: true,
      }),
    );
    image.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerId: 1,
        pointerType: 'mouse',
        clientX: 80,
        clientY: 45,
        bubbles: true,
        cancelable: true,
      }),
    );
    fixture.detectChanges();
    const afterDrag = parseTransform(image);
    expect(afterDrag.scale).toBe(beforeDrag.scale);
    expect(afterDrag.x).toBeCloseTo(beforeDrag.x + 30, 3);
    expect(afterDrag.y).toBeCloseTo(beforeDrag.y + 20, 3);

    image.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(image.style.transform).toBe('translate(0px, 0px) scale(1)');
  });

  it('double click zooms in around the cursor when at rest', () => {
    vi.useFakeTimers();
    window.matchMedia = ((query: string) => ({
      matches: query === '(pointer: fine)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;

    const fixture = render('assets/img/van.png');
    const element = fixture.nativeElement as HTMLElement;
    openPreview(fixture);

    const image = element.querySelector('.preview-image') as HTMLImageElement;
    vi.spyOn(image, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    image.dispatchEvent(
      new MouseEvent('dblclick', { clientX: 50, clientY: 25, bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
    expect(image.style.transform).toBe('translate(-50px, -25px) scale(2)');

    image.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(image.style.transform).toBe('translate(0px, 0px) scale(1)');
  });

  it('pinches to zoom and pans in both directions with one touch pointer', () => {
    const fixture = render('assets/img/van.png');
    const element = fixture.nativeElement as HTMLElement;
    openPreview(fixture);

    const image = element.querySelector('.preview-image') as HTMLImageElement;
    vi.spyOn(image, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const touch = (type: string, pointerId: number, clientX: number, clientY: number) =>
      image.dispatchEvent(
        new PointerEvent(type, {
          pointerId,
          pointerType: 'touch',
          clientX,
          clientY,
          bubbles: true,
          cancelable: true,
        }),
      );

    touch('pointerdown', 1, 80, 50);
    touch('pointerdown', 2, 120, 50);
    touch('pointermove', 2, 160, 50);
    fixture.detectChanges();

    const zoomed = parseTransform(image);
    expect(zoomed.scale).toBeCloseTo(2, 3);
    expect(zoomed.x).toBeCloseTo(-100, 3);
    expect(zoomed.y).toBeCloseTo(-50, 3);

    touch('pointerup', 2, 160, 50);
    touch('pointermove', 1, 100, 60);
    fixture.detectChanges();

    const afterMove = parseTransform(image);
    expect(afterMove.scale).toBeCloseTo(2, 3);
    expect(afterMove.x).toBeCloseTo(-80, 3);
    expect(afterMove.y).toBeCloseTo(-40, 3);
  });

  it('opens the preview automatically when autoOpen is set and the image loads', () => {
    TestBed.configureTestingModule({ imports: [ImageComponent] });
    const fixture = TestBed.createComponent(ImageComponent);
    fixture.componentRef.setInput('src', 'assets/img/van.png');
    fixture.componentRef.setInput('autoOpen', true);
    fixture.detectChanges();

    const image = fixture.nativeElement.querySelector('.media') as HTMLImageElement;
    image.dispatchEvent(new Event('load'));
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('dialog.preview') as HTMLDialogElement | null;
    expect(dialog?.hasAttribute('open')).toBe(true);
  });
});
