import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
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
import { firstValueFrom } from 'rxjs';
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
import { DamageReportsDataService } from '../feeds/damage-reports-data.service';
import { InspectionReportsDataService } from '../feeds/inspection-reports-data.service';
import { ReportDraftsDataService } from '../report-drafts/report-drafts-data.service';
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
  private readonly damageReports = inject(DamageReportsDataService);
  private readonly drafts = inject(ReportDraftsDataService);
  private readonly inspectionReports = inject(InspectionReportsDataService);
  private readonly capabilities = inject(CapabilityRegistryService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly deleting = signal(false);
  readonly confirmingDelete = signal(false);
  readonly creatingInspection = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly deletingInspectionId = signal<string | null>(null);
  readonly pendingInspectionDelete = signal<ProcessedInspectionReport | null>(null);
  readonly deletingDamageId = signal<string | null>(null);
  readonly pendingDamageDelete = signal<DamageItem | null>(null);
  readonly historyError = signal<string | null>(null);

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
  private qrRequest = 0;
  private qrComposeRequest = 0;
  private qrLoadedFor = '';
  private qrRaw: string | null = null;
  readonly qrImage = signal<string | null>(null);
  readonly qrAutoOpen = signal(false);
  readonly qrShowPlate = signal(false);
  readonly qrShowVin = signal(false);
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

  protected requestDeleteInspection(inspection: ProcessedInspectionReport): void {
    if (this.deletingInspectionId()) {
      return;
    }
    this.pendingInspectionDelete.set(inspection);
  }

  protected cancelDeleteInspection(): void {
    this.pendingInspectionDelete.set(null);
  }

  protected confirmDeleteInspection(): void {
    const inspection = this.pendingInspectionDelete();
    this.pendingInspectionDelete.set(null);
    if (!inspection) {
      return;
    }
    const id = inspection.report.id;
    this.deletingInspectionId.set(id);
    this.historyError.set(null);
    this.inspectionReports.deleteReport(id).subscribe({
      next: () => {
        this.deletingInspectionId.set(null);
        if (this.inspectionExpendedId() === id) {
          this.inspectionExpendedId.set(null);
        }
      },
      error: (error) => {
        this.deletingInspectionId.set(null);
        this.historyError.set(this.errorText(error));
      },
    });
  }

  protected requestDeleteDamage(damage: DamageItem): void {
    if (this.deletingDamageId()) {
      return;
    }
    this.pendingDamageDelete.set(damage);
  }

  protected cancelDeleteDamage(): void {
    this.pendingDamageDelete.set(null);
  }

  protected confirmDeleteDamage(): void {
    const damage = this.pendingDamageDelete();
    this.pendingDamageDelete.set(null);
    if (!damage) {
      return;
    }
    this.deletingDamageId.set(damage.id);
    this.historyError.set(null);
    this.damageReports.deleteDamage(damage.id).subscribe({
      next: () => {
        this.deletingDamageId.set(null);
        if (this.damageExpendedId() === damage.id) {
          this.damageExpendedId.set(null);
        }
      },
      error: (error) => {
        this.deletingDamageId.set(null);
        this.historyError.set(this.errorText(error));
      },
    });
  }

  confirmDelete(): void {
    this.confirmingDelete.set(false);
    this.deleteVehicle();
  }

  cancelDelete(): void {
    this.confirmingDelete.set(false);
  }

  protected async addInspection(): Promise<void> {
    if (this.creatingInspection()) {
      return;
    }
    this.creatingInspection.set(true);
    this.actionError.set(null);
    try {
      const draft = await firstValueFrom(
        this.drafts.createDraft('inspection', {
          vehicleId: this.vehicleId(),
          status: 'InProgress',
        }),
      );
      await this.router.navigate(['/plugins/fleet/inspection-add', draft.id]);
    } catch (error) {
      this.actionError.set(this.errorText(error));
    } finally {
      this.creatingInspection.set(false);
    }
  }

  protected async showQr(): Promise<void> {
    const vin = this.vehicle()?.vin?.trim();
    if (!vin) {
      return;
    }

    if (this.qrImage() && this.qrLoadedFor === vin) {
      this.qrAutoOpen.set(true);
      return;
    }

    const request = ++this.qrRequest;
    try {
      const QRCode = (await import('qrcode')).default;
      const raw = await QRCode.toDataURL(vin, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 320,
      });
      if (request !== this.qrRequest) {
        return;
      }
      this.qrRaw = raw;
      this.qrLoadedFor = vin;
      const composed = await this.composedQr(raw);
      if (request !== this.qrRequest) {
        return;
      }
      this.qrImage.set(composed);
      this.qrAutoOpen.set(true);
    } catch {
      // Leave the page unchanged if QR generation fails.
    }
  }

  protected downloadQr(): void {
    const vin = this.vehicle()?.vin?.trim();
    const raw = this.qrRaw;
    if (!vin || !raw) {
      return;
    }

    void this.composedQr(raw).then((src) => {
      if (!src) {
        return;
      }
      const link = document.createElement('a');
      link.href = src;
      link.download = `qr-${vin}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    });
  }

  protected toggleQrPlate(event: Event): void {
    this.qrShowPlate.set((event.target as HTMLInputElement).checked);
    void this.refreshQr();
  }

  protected toggleQrVin(event: Event): void {
    this.qrShowVin.set((event.target as HTMLInputElement).checked);
    void this.refreshQr();
  }

  private async refreshQr(): Promise<void> {
    const raw = this.qrRaw;
    if (!raw) {
      return;
    }

    const request = ++this.qrComposeRequest;
    const composed = await this.composedQr(raw);
    if (request === this.qrComposeRequest) {
      this.qrImage.set(composed);
    }
  }

  private async composedQr(source: string): Promise<string> {
    const styles = getComputedStyle(document.documentElement);
    const paper = styles.getPropertyValue('--color-camera-on-image').trim();
    const ink = styles.getPropertyValue('--color-camera-control-ink').trim();
    if (!paper || !ink) {
      return source;
    }

    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('QR image failed to load'));
      element.src = source;
    });

    const captions = [
      ...(this.qrShowPlate()
        ? [
            {
              text: this.vehicle()?.licensePlate?.trim() ?? '',
              font: '700 22px sans-serif',
              line: 32,
            },
          ]
        : []),
      ...(this.qrShowVin()
        ? [
            {
              text: this.vehicle()?.vin?.trim() ?? '',
              font: '400 16px sans-serif',
              line: 26,
            },
          ]
        : []),
    ].filter((caption) => caption.text);

    const padding = 24;
    const gap = 12;
    const radius = 16;
    const frameRadius = 24;
    const qrWidth = image.naturalWidth || 320;
    const qrHeight = image.naturalHeight || 320;
    const captionHeight = captions.reduce((total, caption) => total + caption.line, 0);
    const captionTop = padding + qrHeight + gap;
    const canvas = document.createElement('canvas');
    canvas.width = qrWidth + padding * 2;
    canvas.height = captions.length
      ? captionTop + captionHeight + padding
      : qrHeight + padding * 2;
    const context = canvas.getContext('2d');
    if (!context) {
      return source;
    }

    context.beginPath();
    context.roundRect(0, 0, canvas.width, canvas.height, frameRadius);
    context.clip();
    context.fillStyle = ink;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.save();
    context.beginPath();
    context.roundRect(padding, padding, qrWidth, qrHeight, radius);
    context.clip();
    context.drawImage(image, padding, padding, qrWidth, qrHeight);
    context.restore();
    context.fillStyle = paper;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    let y = captionTop;
    for (const caption of captions) {
      context.font = caption.font;
      context.fillText(caption.text, canvas.width / 2, y + caption.line / 2);
      y += caption.line;
    }

    return canvas.toDataURL('image/png');
  }

  protected printQr(): void {
    const src = this.qrImage();
    if (!src) {
      return;
    }
    this.openPrintDialog(src);
  }

  private openPrintDialog(src: string): void {
    const root = document.createElement('div');
    root.className = 'qr-print-root';
    root.setAttribute('aria-hidden', 'true');
    const image = document.createElement('img');
    image.alt = '';
    image.src = src;
    root.appendChild(image);
    document.body.appendChild(root);
    document.body.classList.add('qr-printing');

    let timer = 0;
    const cleanup = (): void => {
      document.body.classList.remove('qr-printing');
      root.remove();
      window.removeEventListener('afterprint', cleanup);
      window.clearTimeout(timer);
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    timer = window.setTimeout(cleanup, 30_000);

    void image
      .decode()
      .catch(() => undefined)
      .then(() => window.print());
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

  private errorText(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = (error.error as { message?: unknown } | null)?.message;
      if (typeof message === 'string' && message.trim()) {
        return message;
      }
      return error.message;
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'The request failed. Check that the backend is running.';
  }

  parseDate(date: number | null): string {
    if (date == null) {
      return '—';
    }

    return new Date(date).toLocaleDateString('en-US', { formatMatcher: 'basic' });
  }
}
