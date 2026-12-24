import { computed, inject, OnDestroy, Service, signal } from '@angular/core';
import { HttpClient, HttpEventType, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, Subscribable, Unsubscribable, filter, firstValueFrom, map, tap } from 'rxjs';
import { LazyDataStore } from '../../../plugin-sdk';
import type {
  DraftReportDto,
  DraftReportGetDto,
  DraftReportImageDto,
  InspectionPerimeter,
  ReportSummaryDto,
} from '../../../models/models';
import { DamageReportsDataService } from '../feeds/damage-reports-data.service';
import { InspectionReportsDataService } from '../feeds/inspection-reports-data.service';

export type ReportDraftKind = 'damage' | 'inspection';

/** CRUD, photos and finalization for damage/inspection report drafts. */
@Service()
export class ReportDraftsDataService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly damageReports = inject(DamageReportsDataService);
  private readonly inspectionReports = inject(InspectionReportsDataService);

  private readonly storeDamage = new LazyDataStore<readonly DraftReportGetDto[]>(
    () => this.fetchDrafts('damage'),
    { cacheKey: 'fleet.plugin.report-drafts.damage' },
  );
  private readonly storeInspection = new LazyDataStore<readonly DraftReportGetDto[]>(
    () => this.fetchDrafts('inspection'),
    { cacheKey: 'fleet.plugin.report-drafts.inspection' },
  );

  readonly loadingDamage = this.storeDamage.initialLoading;
  readonly loadingInspection = this.storeInspection.initialLoading;
  readonly damageDrafts = computed(() => this.storeDamage.data() ?? []);
  readonly inspectionDrafts = computed(() => this.storeInspection.data() ?? []);

  private readonly draftImageUrls = signal<ReadonlyMap<string, string>>(new Map());
  private readonly draftImageSizes = signal<ReadonlyMap<string, number>>(new Map());
  private readonly draftImageRequests = new Map<string, Unsubscribable>();
  private readonly imageObjectUrls = new Map<string, string>();

  readonly loadedDraftImages = this.draftImageUrls.asReadonly();
  readonly loadedDraftImageSizes = this.draftImageSizes.asReadonly();

  loading(kind: ReportDraftKind) {
    return kind === 'damage' ? this.loadingDamage : this.loadingInspection;
  }

  drafts(kind: ReportDraftKind) {
    return kind === 'damage' ? this.damageDrafts : this.inspectionDrafts;
  }

  ensureLoaded(kind: ReportDraftKind): void {
    this.store(kind).ensureLoaded();
  }

  refresh(kind: ReportDraftKind): Unsubscribable {
    return this.store(kind).refresh();
  }

  createDraft(kind: ReportDraftKind, body: DraftReportDto = {}): Observable<DraftReportGetDto> {
    return this.http
      .post<DraftReportGetDto>(`/api/draft/report/${kind}/create`, body)
      .pipe(tap(() => this.store(kind).invalidate()));
  }

  getDraft(kind: ReportDraftKind, id: string): Observable<DraftReportGetDto> {
    return this.http.get<DraftReportGetDto>(`/api/draft/report/${kind}/${id}`);
  }

  updateDraft(
    kind: ReportDraftKind,
    id: string,
    patch: DraftReportDto,
  ): Observable<DraftReportGetDto> {
    return this.http
      .patch<DraftReportGetDto>(`/api/draft/report/${kind}/${id}`, patch)
      .pipe(tap(() => this.store(kind).invalidate()));
  }

  uploadDraftImage(
    kind: ReportDraftKind,
    draftId: string,
    file: File,
    inspectionPerimeter: InspectionPerimeter,
    onProgress?: (percent: number) => void,
  ): Observable<DraftReportImageDto> {
    const body = new FormData();
    body.append('file', file, file.name);
    body.append('inspectionPerimeter', inspectionPerimeter);
    const req = new HttpRequest(
      'POST',
      `/api/draft/report/${kind}/${draftId}/images`,
      body,
      { reportProgress: true },
    );
    return this.http.request<DraftReportImageDto>(req).pipe(
      tap((event) => {
        if (event.type === HttpEventType.UploadProgress) {
          const total = event.total ?? 0;
          onProgress?.(total ? Math.round((event.loaded / total) * 100) : 0);
        }
      }),
      filter(
        (event): event is HttpResponse<DraftReportImageDto> =>
          event.type === HttpEventType.Response,
      ),
      map((event) => event.body as DraftReportImageDto),
      tap(() => this.store(kind).invalidate()),
    );
  }

  deleteDraftImage(
    kind: ReportDraftKind,
    draftId: string,
    imageId: string,
  ): Observable<void> {
    return this.http
      .delete<void>(`/api/draft/report/${kind}/${draftId}/images/${imageId}`)
      .pipe(tap(() => this.store(kind).invalidate()));
  }

  deleteDraft(kind: ReportDraftKind, id: string): Observable<void> {
    return this.http.delete<void>(`/api/draft/report/${kind}/${id}`).pipe(
      tap(() => {
        const store = this.store(kind);
        const current = store.data();
        if (current) {
          store.set(current.filter((draft) => draft.id !== id));
        } else {
          store.invalidate();
        }
      }),
    );
  }

  /** Promotes a completed report draft to a real damage/inspection report. */
  createFromDraft(kind: ReportDraftKind, draftId: string): Observable<ReportSummaryDto> {
    const url =
      kind === 'damage'
        ? `/api/report/damage/from-draft/${draftId}`
        : `/api/report/from-draft/${draftId}`;
    return this.http.post<ReportSummaryDto>(url, null).pipe(
      tap(() => {
        this.store(kind).invalidate();
        if (kind === 'damage') {
          this.damageReports.invalidate();
        } else {
          this.inspectionReports.invalidate();
        }
      }),
    );
  }

  ensureLoadedDraftImage(kind: ReportDraftKind, draftId: string, imageId: string): void {
    const key = `${kind}:${draftId}:${imageId}`;
    if (this.draftImageUrls().has(key) || this.draftImageRequests.has(key)) {
      return;
    }

    const sub = this.getDraftImageBlob(kind, draftId, imageId).subscribe({
      next: (blob) => {
        const url = this.toObjectUrl(key, blob);
        this.draftImageUrls.update((current) => new Map(current).set(key, url));
        this.draftImageSizes.update((current) => new Map(current).set(key, blob.size));
      },
      error: () => {
        // A missing draft image should never break the list.
      },
      complete: () => this.draftImageRequests.delete(key),
    });
    this.draftImageRequests.set(key, sub);
  }

  draftImageUrl(kind: ReportDraftKind, draftId: string, imageId: string): string | null {
    return this.draftImageUrls().get(`${kind}:${draftId}:${imageId}`) ?? null;
  }

  async loadDraftImageUrl(
    kind: ReportDraftKind,
    draftId: string,
    imageId: string,
  ): Promise<string | null> {
    const key = `${kind}:${draftId}:${imageId}`;
    const existing = this.draftImageUrls().get(key);
    if (existing) {
      return existing;
    }
    try {
      const blob = await firstValueFrom(this.getDraftImageBlob(kind, draftId, imageId));
      const url = this.toObjectUrl(key, blob);
      this.draftImageUrls.update((current) => new Map(current).set(key, url));
      this.draftImageSizes.update((current) => new Map(current).set(key, blob.size));
      return url;
    } catch {
      return null;
    }
  }

  draftImageSize(kind: ReportDraftKind, draftId: string, imageId: string): number | null {
    return this.draftImageSizes().get(`${kind}:${draftId}:${imageId}`) ?? null;
  }

  ngOnDestroy(): void {
    for (const sub of this.draftImageRequests.values()) {
      sub.unsubscribe();
    }
    this.draftImageRequests.clear();
    for (const url of this.imageObjectUrls.values()) {
      URL.revokeObjectURL(url);
    }
    this.imageObjectUrls.clear();
  }

  private store(kind: ReportDraftKind) {
    return kind === 'damage' ? this.storeDamage : this.storeInspection;
  }

  private fetchDrafts(kind: ReportDraftKind): Subscribable<readonly DraftReportGetDto[]> {
    return this.http.get<DraftReportGetDto[]>(`/api/draft/report/${kind}/all`);
  }

  private getDraftImageBlob(
    kind: ReportDraftKind,
    draftId: string,
    imageId: string,
  ): Observable<Blob> {
    return this.http.get(`/api/draft/report/${kind}/${draftId}/images/${imageId}/raw`, {
      responseType: 'blob',
    });
  }

  private toObjectUrl(key: string, blob: Blob): string {
    const previous = this.imageObjectUrls.get(key);
    if (previous) {
      URL.revokeObjectURL(previous);
    }
    const url = URL.createObjectURL(blob);
    this.imageObjectUrls.set(key, url);
    return url;
  }
}
