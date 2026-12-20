import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DraftsPage } from './drafts-page';

describe('DraftsPage', () => {
  let component: DraftsPage;
  let fixture: ComponentFixture<DraftsPage>;
  let http: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [DraftsPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DraftsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();

    http.expectOne('/api/draft/all').flush([
      {
        id: 'draft-2',
        draftStatus: 'FINALIZED',
        licensePlate: 'B-202-FLT',
        vin: 'WVWZZZ1JZXW000202',
        brand: 'Ford',
        model: 'Transit',
        images: [],
      },
      {
        id: 'draft-1',
        draftStatus: 'IN_PROGRESS',
        licensePlate: 'B-101-FLT',
        vin: 'WVWZZZ1JZXW000101',
        brand: 'Mercedes-Benz',
        model: 'Sprinter',
        images: [],
      },
    ]);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('lists the drafts', () => {
    expect(fixture.nativeElement.textContent).toContain('B-101-FLT');
  });

  it('hides actions for finalized drafts', () => {
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll(
      'app-capsule.draft-row',
    );
    const finalized = [...rows].find((row) => row.textContent?.includes('B-202-FLT'));

    expect(finalized?.querySelector('button[aria-label^="Delete draft"]')).toBeNull();
    expect(finalized?.querySelector('button[aria-label="Continue"]')).toBeNull();
  });

  it('keeps finalized drafts last', () => {
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll(
      'app-capsule.draft-row',
    );

    expect(rows[0].textContent).toContain('B-101-FLT');
    expect(rows[rows.length - 1].textContent).toContain('B-202-FLT');
  });

  it('deletes a draft from the list', () => {
    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-label^="Delete draft"]',
    ) as HTMLButtonElement;
    button.click();
    fixture.detectChanges();

    http.expectNone({ method: 'DELETE', url: '/api/draft/draft-1' });
    const confirm = (fixture.nativeElement as HTMLElement).querySelector(
      'app-confirm-dialog button[aria-label="Delete"]',
    ) as HTMLButtonElement;
    confirm.click();
    fixture.detectChanges();

    http.expectOne({ method: 'DELETE', url: '/api/draft/draft-1' }).flush(null, {
      status: 204,
      statusText: 'No Content',
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('B-101-FLT');
  });
});
