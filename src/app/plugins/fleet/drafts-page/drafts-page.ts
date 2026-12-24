import { Component, computed, effect, inject, signal } from '@angular/core';
import {
  AnimateOnChangeDirective,
  CapsuleComponent,
  ConfirmDialogComponent,
  MediaCarouselComponent,
  NavButtonComponent,
  PageHeaderComponent,
  PillComponent,
  SectionHeaderComponent,
  SkeletonRowComponent,
} from '../../../plugin-sdk';
import type { DraftReportGetDto, VanDraftDto } from '../../../models/models';
import { FleetDataService } from '../fleet-data.service';
import {
  ReportDraftsDataService,
  type ReportDraftKind,
} from '../report-drafts/report-drafts-data.service';

type DraftsTab = 'vehicles' | ReportDraftKind;

type PendingDelete = {
  id: string;
  label: string | null;
  kind: DraftsTab;
};

@Component({
  selector: 'app-drafts-page',
  imports: [
    AnimateOnChangeDirective,
    CapsuleComponent,
    ConfirmDialogComponent,
    MediaCarouselComponent,
    NavButtonComponent,
    PageHeaderComponent,
    PillComponent,
    SectionHeaderComponent,
    SkeletonRowComponent,
  ],
  templateUrl: './drafts-page.html',
  styleUrl: './drafts-page.css',
})
export class DraftsPage {
  private readonly data = inject(FleetDataService);
  private readonly reportData = inject(ReportDraftsDataService);

  readonly activeTab = signal<DraftsTab>('vehicles');
  readonly tabs: readonly { id: DraftsTab; label: string }[] = [
    { id: 'vehicles', label: 'Vehicles' },
    { id: 'damage', label: 'Damages' },
    { id: 'inspection', label: 'Inspections' },
  ];
  readonly loading = this.data.loadingDrafts;
  readonly drafts = computed(() => {
    const isFinalized = (draft: VanDraftDto) =>
      draft.draftStatus === 'FINALIZED' ? 1 : 0;

    return [...this.data.drafts()].sort(
      (first, second) => isFinalized(first) - isFinalized(second),
    );
  });
  readonly damageDrafts = computed(() => this.sortedReportDrafts(this.reportData.damageDrafts()));
  readonly inspectionDrafts = computed(() =>
    this.sortedReportDrafts(this.reportData.inspectionDrafts()),
  );
  readonly reportDrafts = computed<readonly DraftReportGetDto[]>(() => {
    if (this.activeTab() === 'damage') return this.damageDrafts();
    if (this.activeTab() === 'inspection') return this.inspectionDrafts();
    return [];
  });
  readonly reportLoading = computed(() => {
    if (this.activeTab() === 'damage') return this.reportData.loadingDamage();
    if (this.activeTab() === 'inspection') return this.reportData.loadingInspection();
    return false;
  });
  readonly skeletonRows = [1, 2, 3];
  readonly columns = ['Plate number / VIN', 'Brand', 'Model', 'Photos', 'Status', ''];
  readonly reportColumns = ['Title', 'Vehicle', 'Report status', 'Photos', 'Draft status', ''];
  private readonly deletingIds = signal<ReadonlySet<string>>(new Set());
  private readonly pendingDelete = signal<PendingDelete | null>(null);

  private readonly loadDraftImages = effect(() => {
    for (const draft of this.drafts()) {
      for (const image of draft.images ?? []) {
        this.data.ensureLoadedDraftImage(draft.id, image.id);
      }
    }
    const tab = this.activeTab();
    if (tab !== 'vehicles') {
      for (const draft of this.reportDrafts()) {
        for (const image of draft.images ?? []) {
          this.reportData.ensureLoadedDraftImage(tab, draft.id, image.id);
        }
      }
    }
  });

  constructor() {
    this.data.ensureLoadedDrafts();
  }

  protected selectTab(tab: DraftsTab): void {
    this.activeTab.set(tab);
    if (tab === 'vehicles') {
      this.data.ensureLoadedDrafts();
      return;
    }
    this.data.ensureLoadedSummaryVans();
    this.reportData.ensureLoaded(tab);
  }

  protected addLink(): string {
    switch (this.activeTab()) {
      case 'damage':
        return '/plugins/fleet/damage-add';
      case 'inspection':
        return '/plugins/fleet/inspection-add';
      default:
        return '/plugins/fleet/vehicle-add';
    }
  }

  protected addLabel(): string {
    switch (this.activeTab()) {
      case 'damage':
        return 'Add damage';
      case 'inspection':
        return 'Add inspection';
      default:
        return 'Add vehicle';
    }
  }

  protected draftPhotos(draft: VanDraftDto): readonly string[] {
    // Read the signal so the template updates when blob URLs arrive.
    this.data.loadedDraftImages();
    return (draft.images ?? [])
      .map((image) => this.data.draftImageUrl(draft.id, image.id))
      .filter((url): url is string => Boolean(url));
  }

  protected reportDraftPhotos(draft: DraftReportGetDto): readonly string[] {
    const tab = this.activeTab();
    if (tab === 'vehicles') {
      return [];
    }
    this.reportData.loadedDraftImages();
    return (draft.images ?? [])
      .map((image) => this.reportData.draftImageUrl(tab, draft.id, image.id))
      .filter((url): url is string => Boolean(url));
  }

  protected isDeleting(id: string): boolean {
    return this.deletingIds().has(id);
  }

  protected deleteVehicleDraft(id: string): void {
    this.deletingIds.update((current) => new Set(current).add(id));
    this.data.deleteDraft(id).subscribe({
      next: () => this.finishDeleting(id),
      error: () => this.finishDeleting(id),
    });
  }

  protected deleteReportDraft(kind: ReportDraftKind, id: string): void {
    this.deletingIds.update((current) => new Set(current).add(id));
    this.reportData.deleteDraft(kind, id).subscribe({
      next: () => this.finishDeleting(id),
      error: () => this.finishDeleting(id),
    });
  }

  protected requestDeleteDraft(draft: VanDraftDto): void {
    this.pendingDelete.set({ id: draft.id, label: this.title(draft), kind: 'vehicles' });
  }

  protected requestDeleteReportDraft(draft: DraftReportGetDto): void {
    const kind = this.activeTab();
    if (kind === 'vehicles') {
      return;
    }
    this.pendingDelete.set({ id: draft.id, label: this.reportTitle(draft), kind });
  }

  protected confirmDelete(): void {
    const pending = this.pendingDelete();
    this.pendingDelete.set(null);
    if (!pending) {
      return;
    }
    if (pending.kind === 'vehicles') {
      this.deleteVehicleDraft(pending.id);
    } else {
      this.deleteReportDraft(pending.kind, pending.id);
    }
  }

  protected cancelDelete(): void {
    this.pendingDelete.set(null);
  }

  private finishDeleting(id: string): void {
    this.deletingIds.update((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });
  }

  private sortedReportDrafts(items: readonly DraftReportGetDto[]): readonly DraftReportGetDto[] {
    const isFinalized = (draft: DraftReportGetDto) =>
      draft.draftStatus === 'FINALIZED' ? 1 : 0;

    return [...items].sort((first, second) => isFinalized(first) - isFinalized(second));
  }

  protected title(draft: VanDraftDto): string {
    return draft.licensePlate || 'Untitled draft';
  }

  protected reportTitle(draft: DraftReportGetDto): string {
    return draft.title || 'Untitled draft';
  }

  protected draftCell(value: string | null | undefined): string {
    return value || '—';
  }

  protected vehicleLabel(vehicleId: string | null): string {
    if (!vehicleId) {
      return '—';
    }
    const vehicle = this.data.vehicles().find((item) => item.id === vehicleId);
    if (!vehicle) {
      return '—';
    }
    return `${vehicle.licensePlate} · ${vehicle.vin}`;
  }

  protected continueLink(draft: VanDraftDto): string {
    return `/plugins/fleet/vehicle-add/${draft.id}`;
  }

  protected continueReportLink(draft: DraftReportGetDto): string {
    if (this.activeTab() === 'inspection') {
      return `/plugins/fleet/inspection-session/${draft.id}`;
    }
    return `/plugins/fleet/damage-add/${draft.id}`;
  }

  protected isInProgress(draft: { draftStatus: string }): boolean {
    return draft.draftStatus === 'IN_PROGRESS';
  }

  protected pendingLabel(): string | null {
    return this.pendingDelete()?.label ?? null;
  }
}
