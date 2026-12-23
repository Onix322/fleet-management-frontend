import { DecimalPipe } from '@angular/common';
import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  AnimateOnChangeDirective,
  CapabilityRegistryService,
  CapsuleComponent,
  ConfirmDialogComponent,
  DAMAGE_FEED_CAPABILITY,
  ExpandableRowComponent,
  ImageComponent,
  MediaCarouselComponent,
  NavButtonComponent,
  PillComponent,
  PageHeaderComponent,
  SectionHeaderComponent,
  SkeletonComponent,
  SkeletonRowComponent,
} from '../../../plugin-sdk';
import type { DamageItem } from '../../../plugin-sdk';
import { FleetDataService } from '../fleet-data.service';
import { DamageRowComponent } from '../components/damage-row/damage-row.component';
import {
  INSPECTION_REPORT_FEED_CAPABILITY,
  ProcessedInspectionReport,
} from '../../../models/inspection-feed';
import { toReportExpandableRow } from '../../../models/report-row.mapper';
import type { ExpandableRowModel } from '../../../plugin-sdk';

@Component({
  selector: 'app-fleet-vehicle-page',
  imports: [
    DecimalPipe,
    RouterLink,
    CapsuleComponent,
    ConfirmDialogComponent,
    DamageRowComponent,
    ImageComponent,
    MediaCarouselComponent,
    NavButtonComponent,
    PillComponent,
    PageHeaderComponent,
    SectionHeaderComponent,
    SkeletonComponent,
    SkeletonRowComponent,
    AnimateOnChangeDirective,
    ExpandableRowComponent,
  ],
  templateUrl: './fleet-vehicle-page.component.html',
  styleUrl: './fleet-vehicle-page.component.css',
})
export class FleetVehiclePageComponent {
  readonly vehicleId = input.required<string>();

  private readonly data = inject(FleetDataService);
  private readonly capabilities = inject(CapabilityRegistryService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly deleting = signal(false);
  readonly confirmingDelete = signal(false);

  // VEHICLE
  readonly loading = this.data.loadingVanPage;

  readonly vehicle = this.data.loadedVehicle;
  readonly profileImages = this.data.loadedProfileImages;

  private readonly loadVehicle = effect(() => {
    const id = this.vehicleId();
    if (id) {
      this.data.ensureLoadedVanPage(id);
    }
  });

  private readonly loadImages = effect(() => {
    this.vehicle()?.profileImages.forEach((image) => this.data.ensureLoadedProfileImages(image));
  });

  readonly photos = computed(() => {
    return this.profileImages().filter((src): src is string => Boolean(src));
  });

  readonly mainImageProfile = computed(() => this.data.mainImageProfileBlob());
  readonly mainImageProfileState = this.data.mainImageProfileState;

  // DAMAGES
  private readonly damageFeed = this.capabilities.consume(DAMAGE_FEED_CAPABILITY);

  private readonly loadDamages = effect(() => {
    if (this.vehicleId()) {
      this.damageFeed?.ensureLoaded();
    }
  });

  readonly damages = computed<readonly DamageItem[]>(() => {
    const vehicleId = this.vehicleId();
    if (!vehicleId) {
      return [];
    }

    return (this.damageFeed?.damages() ?? []).filter((damage) => damage.vehicleId === vehicleId);
  });
  readonly damagesLoading = computed(() => this.damageFeed?.loading() ?? false);
  readonly damageExpendedId = signal<string | null>(null);
  readonly activeHistory = signal<'inspections' | 'damages'>('inspections');
  readonly historyMinHeight = signal(0);
  private readonly historyBody = viewChild<ElementRef<HTMLElement>>('historyBody');
  private lastHistoryVehicleId = '';

  // INSPECTIONS
  private readonly inspectionFeed = this.capabilities.consume(INSPECTION_REPORT_FEED_CAPABILITY);

  private readonly loadInspections = effect(() => {
    if (this.vehicleId()) {
      this.inspectionFeed?.ensureLoaded();
    }
  });

  readonly inspections = computed<readonly ProcessedInspectionReport[]>(() => {
    const vehicleId = this.vehicleId();
    if (!vehicleId) {
      return [];
    }
    return (this.inspectionFeed?.reports() ?? []).filter(
      (inspection: ProcessedInspectionReport) => inspection.report.vehicle?.vehicleId === vehicleId,
    );
  });

  readonly inspectionsLoading = computed(() => this.inspectionFeed?.loading() ?? false);
  readonly inspectionExpendedId = signal<string | null>(null);

  // skeleton
  readonly skeletonTiles = [1, 2, 3, 4, 5];
  readonly skeletonFacts = [1, 2, 3, 4, 5, 6, 7, 8];
  readonly skeletonRows = [1, 2];

  private readonly resetHistoryHeight = effect(() => {
    const id = this.vehicleId();
    if (id !== this.lastHistoryVehicleId) {
      this.lastHistoryVehicleId = id;
      this.historyMinHeight.set(0);
    }
  });

  constructor() {
    const history = this.route.snapshot.queryParamMap.get('history');
    if (history === 'damages' || history === 'inspections') {
      this.activeHistory.set(history);
    }
  }

  // data version
  readonly dataVersion = computed(
    () =>
      this.data.version() +
      (this.damageFeed?.version() ?? 0) +
      (this.inspectionFeed?.version() ?? 0),
  );

  protected selectHistory(tab: 'inspections' | 'damages'): void {
    if (this.activeHistory() === tab) {
      return;
    }

    const body = this.historyBody()?.nativeElement;
    const previousHeight = body?.offsetHeight ?? 0;
    const previousScroll = window.scrollY;
    this.historyMinHeight.update((height) => Math.max(height, previousHeight));
    this.activeHistory.set(tab);

    requestAnimationFrame(() => {
      const nextHeight = this.historyBody()?.nativeElement.offsetHeight ?? 0;
      this.historyMinHeight.update((height) => Math.max(height, nextHeight));
      window.scrollTo({ top: previousScroll });
    });
  }

  toggleDamage(damage: DamageItem): void {
    this.damageExpendedId.update((id) => (id === damage.id ? null : damage.id));
  }

  protected inspectionRow(inspection: ProcessedInspectionReport): ExpandableRowModel {
    return toReportExpandableRow(inspection);
  }

  toggleInspection(inspection: ProcessedInspectionReport): void {
    this.inspectionExpendedId.update((id) =>
      id === inspection.report.id ? null : inspection.report.id,
    );
  }

  requestDelete(): void {
    if (!this.deleting()) {
      this.confirmingDelete.set(true);
    }
  }

  confirmDelete(): void {
    this.confirmingDelete.set(false);
    this.deleteVehicle();
  }

  cancelDelete(): void {
    this.confirmingDelete.set(false);
  }

  deleteVehicle(): void {
    const id = this.vehicleId();
    if (!id || this.deleting()) {
      return;
    }

    this.deleting.set(true);
    this.data.deleteVan(id).subscribe({
      next: () => void this.router.navigate(['/plugins', 'fleet']),
      error: () => this.deleting.set(false),
    });
  }

  parseDate(date: number | null): string {
    if (date == null) {
      return '—';
    }

    return new Date(date).toLocaleDateString('en-US', { formatMatcher: 'basic' });
  }
}
