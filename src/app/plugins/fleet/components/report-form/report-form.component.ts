import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription, debounceTime, firstValueFrom, tap } from 'rxjs';
import {
  CapsuleComponent,
  ConfirmDialogComponent,
  FileFieldComponent,
  InputFieldComponent,
  LoadingComponent,
  NavButtonComponent,
  PillComponent,
  SectionHeaderComponent,
  SelectFieldComponent,
  type SelectOption,
} from '../../../../plugin-sdk';
import type {
  DraftReportDto,
  DraftReportGetDto,
  InspectionPerimeter,
  ReportDamage,
  ReportInspection,
  ReportUpdateDto,
} from '../../../../models/models';
import { FleetDataService } from '../../fleet-data.service';
import {
  ReportDraftsDataService,
  type ReportDraftKind,
} from '../../report-drafts/report-drafts-data.service';
import { injectIsPhone } from '../../phone-viewport';
import { InspectionReportsDataService } from '../../feeds/inspection-reports-data.service';
import { DamageReportsDataService } from '../../feeds/damage-reports-data.service';
import { formatFileSize } from '../../utils/format-file-size';

type ReportFormControls = {
  title: FormControl<string>;
  description: FormControl<string>;
  status: FormControl<string>;
  vehicleId: FormControl<string>;
};

type PhotoFormControls = {
  file: FormControl<File | null>;
  inspectionPerimeter: FormControl<string>;
  imageId: FormControl<string | null>;
  imageName: FormControl<string>;
};

type PhotoState = {
  key: string;
  running: boolean;
  pending: boolean;
};

type PendingDelete = {
  item: string | null;
  title?: string;
  confirmLabel?: string;
  run: () => void;
};

/**
 * Draft-based damage/inspection report form.
 *
 * Starts from `POST /draft/report/{kind}/create` (or resumes an existing draft),
 * autosaves fields with `PATCH /draft/report/{kind}/{id}`, uploads photos with
 * `inspectionPerimeter`, then finalizes via `POST /report[/damage]/from-draft/{id}`.
 */
@Component({
  selector: 'app-report-form',
  imports: [
    ReactiveFormsModule,
    CapsuleComponent,
    ConfirmDialogComponent,
    LoadingComponent,
    SectionHeaderComponent,
    PillComponent,
    NavButtonComponent,
    InputFieldComponent,
    SelectFieldComponent,
    FileFieldComponent,
  ],
  templateUrl: './report-form.component.html',
  styleUrl: '../vehicle-form/vehicle-form.component.css',
})
export class ReportFormComponent implements OnInit, OnDestroy {
  readonly kind = input.required<ReportDraftKind>();
  readonly entryId = input<string>('');
  readonly mode = signal<'add' | 'draft' | 'report'>('add');
  readonly modeChange = output<'add' | 'draft' | 'report'>();

  private readonly drafts = inject(ReportDraftsDataService);
  private readonly inspectionReports = inject(InspectionReportsDataService);
  private readonly damageReports = inject(DamageReportsDataService);
  private readonly fleet = inject(FleetDataService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  protected readonly isPhone = injectIsPhone();

  readonly form: FormGroup<ReportFormControls> = this.fb.group({
    title: this.fb.control('', { nonNullable: true, validators: [Validators.required] }),
    description: this.fb.control('', { nonNullable: true }),
    status: this.fb.control('', { nonNullable: true }),
    vehicleId: this.fb.control('', { nonNullable: true, validators: [Validators.required] }),
  });

  readonly photos = this.fb.array<FormGroup<PhotoFormControls>>([]);

  readonly loading = signal(false);
  readonly creatingDraft = signal(false);
  readonly deletingDraft = signal(false);
  readonly formRevision = signal(0);
  readonly saving = signal(false);
  readonly uploadProgress = signal<ReadonlyMap<FormGroup<PhotoFormControls>, number>>(new Map());
  readonly photoPreviewUrls = signal<ReadonlyMap<FormGroup<PhotoFormControls>, string>>(new Map());
  readonly photoRevision = signal(0);
  readonly saveState = signal<'idle' | 'saving' | 'saved' | 'error'>('idle');
  readonly errorMessage = signal<string | null>(null);
  protected readonly pendingDelete = signal<PendingDelete | null>(null);
  private readonly reportData = signal<ReportInspection | ReportDamage | null>(null);

  protected readonly reportVehicleLabel = computed(() => {
    const vehicle = this.reportData()?.vehicle;
    const label = [vehicle?.licensePlate, vehicle?.vin]
      .filter((value): value is string => Boolean(value))
      .join(' · ');
    return label || '—';
  });

  protected readonly reportPhotos = computed(() => {
    const report = this.reportData();
    if (!report) {
      return [];
    }
    return (report.images ?? []).map((image) => ({
      perimeter: image.inspectionPerimeter,
      src:
        this.kind() === 'inspection'
          ? (this.inspectionReports.photoUrl(image.id) ?? image.path)
          : (this.damageReports.photoUrl(image.id) ?? image.path),
      meta: this.reportPhotoMeta(image.id),
    }));
  });

  private reportPhotoMeta(imageId: string): string {
    const size =
      this.kind() === 'inspection'
        ? this.inspectionReports.photoSize(imageId)
        : this.damageReports.photoSize(imageId);
    return size == null ? 'Report photo' : `Report photo · ${formatFileSize(size)}`;
  }

  readonly statusOptions = computed<readonly SelectOption[]>(() =>
    this.kind() === 'damage'
      ? [
          { value: 'NEW', label: 'New' },
          { value: 'ACKNOWLEDGED', label: 'Acknowledged' },
          { value: 'REPAIRED', label: 'Repaired' },
          { value: 'CHARGED', label: 'Charged' },
        ]
      : [
          { value: 'InProgress', label: 'In Progress' },
          { value: 'Completed', label: 'Completed' },
          { value: 'Cancelled', label: 'Cancelled' },
        ],
  );

  readonly vehicleOptions = computed<readonly SelectOption[]>(() =>
    this.fleet.vehicles().map((vehicle) => ({
      value: vehicle.id,
      label: `${vehicle.licensePlate} · ${vehicle.vin}`,
    })),
  );

  readonly perimeterOptions: readonly SelectOption[] = [
    { value: 'FRONT', label: 'Front' },
    { value: 'FRONT_LEFT', label: 'Front left' },
    { value: 'FRONT_RIGHT', label: 'Front right' },
    { value: 'LEFT', label: 'Left' },
    { value: 'RIGHT', label: 'Right' },
    { value: 'REAR', label: 'Rear' },
    { value: 'REAR_LEFT', label: 'Rear left' },
    { value: 'REAR_RIGHT', label: 'Rear right' },
  ];

  private draftId: string | null = null;
  private draftCreation: Promise<string | null> | null = null;
  private autosaveSub: Subscription | null = null;
  private autosaveChain: Promise<void> = Promise.resolve();
  private readonly photoSubs = new Map<FormGroup<PhotoFormControls>, Subscription>();
  private readonly photoStates = new Map<FormGroup<PhotoFormControls>, PhotoState>();
  private readonly photoPreviewKeys = new Map<FormGroup<PhotoFormControls>, string>();

  ngOnInit(): void {
    if (this.kind() === 'inspection') {
      this.form.controls.status.setValue('InProgress', { emitEvent: false });
    }
    this.fleet.ensureLoadedSummaryVans();
    void this.initDraft();
  }

  ngOnDestroy(): void {
    this.autosaveSub?.unsubscribe();
    for (const sub of this.photoSubs.values()) {
      sub.unsubscribe();
    }
    this.photoSubs.clear();
    for (const url of this.photoPreviewUrls().values()) {
      URL.revokeObjectURL(url);
    }
  }

  protected kindLabel(): string {
    return this.kind() === 'damage' ? 'damage' : 'inspection';
  }

  protected photoProgress(photo: FormGroup<PhotoFormControls>): number | null {
    return this.uploadProgress().get(photo) ?? null;
  }

  protected canRemovePhoto(photo: FormGroup<PhotoFormControls>): boolean {
    return this.photoProgress(photo) === null;
  }

  protected canSave(): boolean {
    this.formRevision();
    this.photoRevision();
    this.uploadProgress();
    return this.form.valid && this.photosComplete() && !this.deletingDraft();
  }

  protected hasDraft(): boolean {
    return this.draftId !== null;
  }

  protected openFlow(): void {
    if (!this.draftId) {
      return;
    }
    void this.router.navigate(['/plugins/fleet/inspection-session', this.draftId]);
  }

  protected draftImageUrl(imageId: string | null): string | null {
    if (!imageId || !this.draftId) {
      return null;
    }
    this.drafts.loadedDraftImages();
    return this.drafts.draftImageUrl(this.kind(), this.draftId, imageId);
  }

  protected draftImageSize(imageId: string | null): string | null {
    if (!imageId || !this.draftId) {
      return null;
    }
    this.drafts.loadedDraftImageSizes();
    const bytes = this.drafts.draftImageSize(this.kind(), this.draftId, imageId);
    return bytes == null ? null : formatFileSize(bytes);
  }

  protected photoPreviewVisible(photo: FormGroup<PhotoFormControls>): boolean {
    return Boolean(photo.controls.file.value || photo.controls.imageId.value);
  }

  protected photoPreviewUrl(photo: FormGroup<PhotoFormControls>): string | null {
    return (
      this.photoPreviewUrls().get(photo) ?? this.draftImageUrl(photo.controls.imageId.value)
    );
  }

  protected photoPreviewName(photo: FormGroup<PhotoFormControls>): string {
    return photo.controls.imageName.value || photo.controls.file.value?.name || 'Photo';
  }

  protected photoPreviewMeta(photo: FormGroup<PhotoFormControls>): string | null {
    const progress = this.photoProgress(photo);
    if (progress != null) {
      return `Uploading… ${progress}%`;
    }
    const size = this.draftImageSize(photo.controls.imageId.value);
    if (size) {
      return size;
    }
    const file = photo.controls.file.value;
    return file ? formatFileSize(file.size) : null;
  }

  protected photoPreviewUploading(photo: FormGroup<PhotoFormControls>): boolean {
    return (
      this.photoProgress(photo) !== null ||
      (Boolean(photo.controls.file.value) && !photo.controls.imageId.value)
    );
  }

  protected addPhoto(): void {
    const photo = this.fb.group<PhotoFormControls>({
      file: this.fb.control<File | null>(null),
      inspectionPerimeter: this.fb.control('', { nonNullable: true }),
      imageId: this.fb.control<string | null>(null),
      imageName: this.fb.control('', { nonNullable: true }),
    });

    this.photos.push(photo);
    this.photoRevision.update((revision) => revision + 1);
    this.photoStates.set(photo, { key: '', running: false, pending: false });
    this.photoSubs.set(
      photo,
      photo.valueChanges.subscribe(() => {
        this.photoRevision.update((revision) => revision + 1);
        void this.syncPhoto(photo);
      }),
    );
  }

  protected removePhoto(photo: FormGroup<PhotoFormControls>): void {
    const index = this.photos.controls.indexOf(photo);
    if (index < 0) {
      return;
    }

    this.photoSubs.get(photo)?.unsubscribe();
    this.photoSubs.delete(photo);
    this.photoStates.delete(photo);
    this.photoPreviewKeys.delete(photo);
    const previewUrl = this.photoPreviewUrls().get(photo);
    this.photoPreviewUrls.update((current) => {
      const next = new Map(current);
      next.delete(photo);
      return next;
    });
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    this.setPhotoProgress(photo, null);
    this.photos.removeAt(index);
    this.photoRevision.update((revision) => revision + 1);

    const imageId = photo.controls.imageId.value;
    if (imageId && this.draftId) {
      void firstValueFrom(
        this.drafts.deleteDraftImage(this.kind(), this.draftId, imageId),
      ).catch(() => {
        this.saveState.set('error');
      });
    }
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) {
      this.form.markAllAsTouched();
      if (!this.photosComplete()) {
        this.errorMessage.set('Wait for all photos to finish uploading and assign a perimeter.');
      }
      return;
    }

    if (this.mode() === 'report') {
      await this.saveReport();
      return;
    }

    this.saving.set(true);
    this.errorMessage.set(null);

    try {
      await this.autosaveChain;
      let id = this.draftId;
      if (!id) {
        id = await this.ensureDraft();
      }
      if (!id) {
        if (!this.errorMessage()) {
          this.errorMessage.set('Select a vehicle to start the draft.');
        }
        return;
      }
      const patch = this.collectPatch();
      await firstValueFrom(this.drafts.updateDraft(this.kind(), id, patch));
      await firstValueFrom(this.drafts.createFromDraft(this.kind(), id));
      await this.router.navigate(['/plugins', 'fleet', 'vehicle', patch.vehicleId], {
        queryParams: {
          history: this.kind() === 'damage' ? 'damages' : 'inspections',
        },
      });
    } catch (error) {
      this.saveState.set('error');
      this.errorMessage.set(this.errorText(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected deleteDraft(): void {
    const draftId = this.draftId;
    if (!draftId) {
      void this.router.navigate(['/plugins', 'fleet', 'drafts']);
      return;
    }

    this.deletingDraft.set(true);
    this.errorMessage.set(null);
    this.autosaveSub?.unsubscribe();
    this.drafts.deleteDraft(this.kind(), draftId).subscribe({
      next: () => {
        void this.router.navigate(['/plugins', 'fleet', 'drafts']);
      },
      error: (error) => {
        this.deletingDraft.set(false);
        this.saveState.set('error');
        this.errorMessage.set(this.errorText(error));
        this.subscribeAutosave();
      },
    });
  }

  protected deleteReport(): void {
    const report = this.reportData();
    if (!report || this.deletingDraft()) {
      return;
    }

    this.deletingDraft.set(true);
    this.errorMessage.set(null);
    const request =
      this.kind() === 'inspection'
        ? this.inspectionReports.deleteReport(report.id)
        : this.damageReports.deleteDamage(report.id);
    request.subscribe({
      next: () => {
        this.deletingDraft.set(false);
        this.goBack(report.vehicle?.vehicleId ?? null);
      },
      error: (error) => {
        this.deletingDraft.set(false);
        this.saveState.set('error');
        this.errorMessage.set(this.errorText(error));
      },
    });
  }

  protected requestDelete(): void {
    const title = this.form.controls.title.value.trim();
    if (this.mode() === 'report') {
      const reportKind = this.kind() === 'damage' ? 'damage' : 'inspection';
      this.pendingDelete.set({
        item: title || null,
        title: `Delete ${reportKind} report`,
        confirmLabel: 'Delete report',
        run: () => this.deleteReport(),
      });
      return;
    }
    this.pendingDelete.set({ item: title || null, run: () => this.deleteDraft() });
  }

  protected requestRemovePhoto(photo: FormGroup<PhotoFormControls>): void {
    this.pendingDelete.set({
      item: this.photoPreviewName(photo),
      run: () => this.removePhoto(photo),
    });
  }

  protected confirmPendingDelete(): void {
    const pending = this.pendingDelete();
    this.pendingDelete.set(null);
    pending?.run();
  }

  protected cancelPendingDelete(): void {
    this.pendingDelete.set(null);
  }

  private async initDraft(): Promise<void> {
    this.loading.set(true);
    const entryId = this.entryId();
    if (entryId) {
      try {
        try {
          const draft = await firstValueFrom(this.drafts.getDraft(this.kind(), entryId));
          this.mode.set('draft');
          this.modeChange.emit('draft');
          this.draftId = draft.id;
          this.patchDraftForm(draft);
          this.loadDraftPhotos(draft);
          this.subscribeAutosave();
        } catch (error) {
          if (!(error instanceof HttpErrorResponse) || error.status !== 404) {
            throw error;
          }
          await this.loadReport(entryId);
        }
      } catch (error) {
        this.saveState.set('error');
        this.errorMessage.set(this.errorText(error));
      } finally {
        this.loading.set(false);
      }
      return;
    }

    this.subscribeAutosave();
    this.loading.set(false);
  }

  private async saveReport(): Promise<void> {
    const report = this.reportData();
    if (!report) {
      return;
    }

    this.saving.set(true);
    this.errorMessage.set(null);
    this.saveState.set('saving');

    const value = this.form.getRawValue();
    const patch: ReportUpdateDto = {
      title: value.title.trim(),
      description: value.description.trim(),
      status: value.status,
    };

    try {
      await firstValueFrom(
        this.kind() === 'inspection'
          ? this.inspectionReports.updateReport(report.id, patch)
          : this.damageReports.updateDamage(report.id, patch),
      );
      this.saveState.set('saved');
      this.goBack(report.vehicle?.vehicleId ?? null);
    } catch (error) {
      this.saveState.set('error');
      this.errorMessage.set(this.errorText(error));
    } finally {
      this.saving.set(false);
    }
  }

  private async loadReport(id: string): Promise<void> {
    const report =
      this.kind() === 'inspection'
        ? await firstValueFrom(this.inspectionReports.getReport(id))
        : await firstValueFrom(this.damageReports.getReport(id));
    this.reportData.set(report);
    this.mode.set('report');
    this.modeChange.emit('report');
    this.patchReportForm(report);
    this.form.controls.vehicleId.disable();
  }

  private patchReportForm(report: ReportInspection | ReportDamage): void {
    this.form.patchValue(
      {
        title: report.title ?? '',
        description: report.description ?? '',
        status: report.status ?? '',
        vehicleId: report.vehicle?.vehicleId ?? '',
      },
      { emitEvent: false },
    );
  }

  private goBack(vehicleId: string | null): void {
    if (!vehicleId) {
      void this.router.navigate(['/plugins', 'fleet']);
      return;
    }
    void this.router.navigate(['/plugins', 'fleet', 'vehicle', vehicleId], {
      queryParams: {
        history: this.kind() === 'damage' ? 'damages' : 'inspections',
      },
    });
  }

  private ensureDraft(): Promise<string | null> {
    if (this.draftId) {
      return Promise.resolve(this.draftId);
    }
    if (this.draftCreation) {
      return this.draftCreation;
    }
    const patch = this.collectPatch();
    if (!patch.vehicleId) {
      return Promise.resolve(null);
    }

    this.creatingDraft.set(true);
    this.errorMessage.set(null);
    this.draftCreation = firstValueFrom(this.drafts.createDraft(this.kind(), patch))
      .then((draft) => {
        this.draftId = draft.id;
        this.saveState.set('saved');
        this.syncAllPhotos();
        return draft.id;
      })
      .catch((error) => {
        this.saveState.set('error');
        this.errorMessage.set(this.errorText(error));
        return null;
      })
      .finally(() => {
        this.creatingDraft.set(false);
        this.draftCreation = null;
      });
    return this.draftCreation;
  }

  private patchDraftForm(draft: DraftReportGetDto): void {
    this.form.patchValue(
      {
        title: draft.title ?? '',
        description: draft.description ?? '',
        status: draft.status ?? '',
        vehicleId: draft.vehicleId ?? '',
      },
      { emitEvent: false },
    );
  }

  private loadDraftPhotos(draft: DraftReportGetDto): void {
    for (const image of draft.images ?? []) {
      const photo = this.fb.group<PhotoFormControls>({
        file: this.fb.control<File | null>(null),
        inspectionPerimeter: this.fb.control(image.inspectionPerimeter, { nonNullable: true }),
        imageId: this.fb.control<string | null>(image.id),
        imageName: this.fb.control(image.name ?? 'Existing photo', { nonNullable: true }),
      });
      this.photos.push(photo);
      this.photoRevision.update((revision) => revision + 1);
      this.drafts.ensureLoadedDraftImage(this.kind(), draft.id, image.id);
      this.photoStates.set(photo, { key: `existing:${image.id}`, running: false, pending: false });
      this.photoSubs.set(
        photo,
        photo.valueChanges.subscribe(() => {
          this.photoRevision.update((revision) => revision + 1);
          void this.syncPhoto(photo);
        }),
      );
    }
  }

  private subscribeAutosave(): void {
    this.autosaveSub?.unsubscribe();
    this.autosaveSub = this.form.valueChanges
      .pipe(
        tap(() => this.formRevision.update((revision) => revision + 1)),
        debounceTime(700),
      )
      .subscribe(() => {
        if (!this.draftId) {
          if (this.form.controls.vehicleId.value) {
            void this.ensureDraft().then((id) => {
              if (id) {
                this.queueAutosave();
              }
            });
          }
          return;
        }
        this.queueAutosave();
      });
  }

  private photosComplete(): boolean {
    return this.photos.controls.every(
      (photo) =>
        Boolean(photo.controls.imageId.value) &&
        Boolean(photo.controls.inspectionPerimeter.value) &&
        this.photoProgress(photo) === null,
    );
  }

  private queueAutosave(): void {
    this.autosaveChain = this.autosaveChain.then(() => this.autosave());
  }

  private async autosave(): Promise<void> {
    if (!this.draftId) {
      return;
    }
    const patch = this.collectPatch();
    if (Object.keys(patch).length === 0) {
      return;
    }
    this.saveState.set('saving');
    try {
      await firstValueFrom(this.drafts.updateDraft(this.kind(), this.draftId, patch));
      this.saveState.set('saved');
    } catch (error) {
      this.saveState.set('error');
      this.errorMessage.set(this.errorText(error));
    }
  }

  private collectPatch(): DraftReportDto {
    const value = this.form.getRawValue();
    const patch: DraftReportDto = {};
    if (value.title.trim()) patch.title = value.title.trim();
    if (value.description.trim()) patch.description = value.description.trim();
    if (value.status) patch.status = value.status;
    if (value.vehicleId) patch.vehicleId = value.vehicleId;
    return patch;
  }

  private syncAllPhotos(): void {
    for (const photo of this.photos.controls) {
      void this.syncPhoto(photo);
    }
  }

  private async syncPhoto(photo: FormGroup<PhotoFormControls>): Promise<void> {
    if (!this.draftId) {
      return;
    }

    this.syncLocalPreview(photo);

    const file = photo.controls.file.value;
    const perimeter = photo.controls.inspectionPerimeter.value;
    if (!file || !perimeter) {
      return;
    }

    const state = this.photoStates.get(photo);
    if (!state) {
      return;
    }

    const duplicate = this.photos.controls.find(
      (other) =>
        other !== photo &&
        other.controls.inspectionPerimeter.value === perimeter &&
        Boolean(other.controls.imageId.value || other.controls.file.value),
    );
    if (duplicate) {
      this.saveState.set('error');
      this.errorMessage.set(
        `A photo for ${this.perimeterLabel(perimeter)} already exists. Remove it first or choose another perimeter.`,
      );
      return;
    }

    const key = `${file.name}:${file.size}:${file.lastModified}:${perimeter}`;
    if (state.key === key) {
      return;
    }

    state.key = key;
    if (state.running) {
      state.pending = true;
      return;
    }

    state.running = true;
    try {
      this.errorMessage.set(null);
      this.setPhotoProgress(photo, 0);
      const previousId = photo.controls.imageId.value;
      if (previousId) {
        await firstValueFrom(
          this.drafts.deleteDraftImage(this.kind(), this.draftId, previousId),
        );
      }

      const image = await firstValueFrom(
        this.drafts.uploadDraftImage(
          this.kind(),
          this.draftId,
          file,
          perimeter as InspectionPerimeter,
          (percent) => this.setPhotoProgress(photo, percent),
        ),
      );
      photo.controls.imageId.setValue(image.id, { emitEvent: false });
      photo.controls.imageName.setValue(image.name ?? file.name, { emitEvent: false });
      this.drafts.ensureLoadedDraftImage(this.kind(), this.draftId, image.id);
      this.saveState.set('saved');
    } catch (error) {
      state.key = '';
      this.saveState.set('error');
      this.errorMessage.set(this.errorText(error));
    } finally {
      this.setPhotoProgress(photo, null);
      state.running = false;
      if (state.pending) {
        state.pending = false;
        void this.syncPhoto(photo);
      }
    }
  }

  private setPhotoProgress(
    photo: FormGroup<PhotoFormControls>,
    percent: number | null,
  ): void {
    this.uploadProgress.update((current) => {
      const next = new Map(current);
      if (percent == null) {
        next.delete(photo);
      } else {
        next.set(photo, percent);
      }
      return next;
    });
  }

  private syncLocalPreview(photo: FormGroup<PhotoFormControls>): void {
    const file = photo.controls.file.value;
    const previousUrl = this.photoPreviewUrls().get(photo);
    if (!file) {
      if (previousUrl) {
        URL.revokeObjectURL(previousUrl);
        this.photoPreviewKeys.delete(photo);
        this.photoPreviewUrls.update((current) => {
          const next = new Map(current);
          next.delete(photo);
          return next;
        });
      }
      return;
    }

    const key = `${file.name}:${file.size}:${file.lastModified}`;
    if (previousUrl && this.photoPreviewKeys.get(photo) === key) {
      return;
    }
    if (previousUrl) {
      URL.revokeObjectURL(previousUrl);
    }
    const url = URL.createObjectURL(file);
    this.photoPreviewKeys.set(photo, key);
    this.photoPreviewUrls.update((current) => new Map(current).set(photo, url));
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

  protected perimeterLabel(perimeter: string | null): string {
    if (!perimeter) {
      return '—';
    }
    return this.perimeterOptions.find((option) => option.value === perimeter)?.label ?? perimeter;
  }
}

