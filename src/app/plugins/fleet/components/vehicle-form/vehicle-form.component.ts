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
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, Subscription, debounceTime, delay, firstValueFrom, tap } from 'rxjs';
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
  InspectionPerimeter,
  VanDraftDto,
  VanDraftUpdateDto,
  VanUpdateDto,
  VanPageDto,
} from '../../../../models/models';
import { FleetDataService } from '../../fleet-data.service';
import { formatFileSize } from '../../utils/format-file-size';

type VehicleFormControls = {
  vin: FormControl<string>;
  lastPTI: FormControl<string>;
  licensePlate: FormControl<string>;
  brand: FormControl<string>;
  model: FormControl<string>;
  constructionYear: FormControl<string>;
  ownType: FormControl<string>;
  registrationDate: FormControl<string>;
  totalMileage: FormControl<string>;
  operationalStatus: FormControl<string>;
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
  run: () => void;
};

/**
 * Draft-based vehicle form shared by the add and edit pages.
 *
 * Create mode always starts from `POST /draft/create`, builds the van through
 * autosaved `PATCH /draft/{id}` calls and photos uploaded as multipart files,
 * then promotes it with `POST /vehicle/van/from-draft/{id}`. Edit mode loads an
 * existing van and autosaves the same fields with `PUT /vehicle/van/{id}`.
 */
@Component({
  selector: 'app-vehicle-form',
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
  templateUrl: './vehicle-form.component.html',
  styleUrl: './vehicle-form.component.css',
})
export class VehicleFormComponent implements OnInit, OnDestroy {
  readonly entryId = input<string>('');
  readonly mode = signal<'create' | 'edit'>('create');
  readonly modeChange = output<'create' | 'edit'>();

  private readonly data = inject(FleetDataService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly form: FormGroup<VehicleFormControls> = this.fb.group({
    vin: this.fb.control('', { nonNullable: true, validators: [Validators.required] }),
    lastPTI: this.fb.control('', { nonNullable: true }),
    licensePlate: this.fb.control('', { nonNullable: true, validators: [Validators.required] }),
    brand: this.fb.control('', { nonNullable: true, validators: [Validators.required] }),
    model: this.fb.control('', { nonNullable: true }),
    constructionYear: this.fb.control('', { nonNullable: true }),
    ownType: this.fb.control('', { nonNullable: true, validators: [Validators.required] }),
    registrationDate: this.fb.control('', { nonNullable: true }),
    totalMileage: this.fb.control('', { nonNullable: true }),
    operationalStatus: this.fb.control('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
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
  private readonly vehicleData = signal<VanPageDto | null>(null);

  protected readonly vehiclePhotos = computed(() => {
    const vehicle = this.vehicleData();
    if (!vehicle) {
      return [];
    }
    return (vehicle.profileImages ?? []).map((image) => ({
      id: image.id,
      label: this.perimeterLabel(image.inspectionPerimeter),
      src: this.data.profileImageUrl(image.id),
      meta: this.vehiclePhotoMeta(image.id),
    }));
  });

  private vehiclePhotoMeta(imageId: string): string {
    const size = this.data.profileImageSize(imageId);
    return size == null ? 'Vehicle photo' : `Vehicle photo · ${formatFileSize(size)}`;
  }

  readonly ownershipOptions: readonly SelectOption[] = [
    { value: 'OWNED', label: 'Owned' },
    { value: 'RENTED', label: 'Rented' },
    { value: 'FINANCED', label: 'Financed' },
    { value: 'LEASED', label: 'Leased' },
  ];

  readonly statusOptions: readonly SelectOption[] = [
    { value: 'ACTIVE', label: 'Active' },
    { value: 'INACTIVE', label: 'Inactive' },
    { value: 'STANDBY', label: 'Standby' },
    { value: 'WORKSHOP', label: 'Workshop' },
  ];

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
  private autosaveSub: Subscription | null = null;
  private autosaveChain: Promise<void> = Promise.resolve();
  private readonly photoSubs = new Map<FormGroup<PhotoFormControls>, Subscription>();
  private readonly photoStates = new Map<FormGroup<PhotoFormControls>, PhotoState>();
  private readonly photoPreviewKeys = new Map<FormGroup<PhotoFormControls>, string>();

  ngOnInit(): void {
    if (this.entryId()) {
      void this.initEntry();
    } else {
      void this.initCreate();
    }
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
    if (!this.form.valid) {
      return false;
    }
    if (this.mode() === 'create') {
      return this.photosComplete();
    }
    return true;
  }

  protected draftImageUrl(imageId: string | null): string | null {
    if (!imageId || !this.draftId) {
      return null;
    }
    this.data.loadedDraftImages();
    return this.data.draftImageUrl(this.draftId, imageId);
  }

  protected draftImageSize(imageId: string | null): string | null {
    if (!imageId || !this.draftId) {
      return null;
    }
    this.data.loadedDraftImageSizes();
    const bytes = this.data.draftImageSize(this.draftId, imageId);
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
      void firstValueFrom(this.data.deleteDraftImage(this.draftId, imageId)).catch(() => {
        this.saveState.set('error');
      });
    }
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) {
      this.form.markAllAsTouched();
      if (this.mode() === 'create') {
        if (this.photos.length === 0) {
          this.errorMessage.set('Add at least one photo before saving.');
        } else if (!this.photosComplete()) {
          this.errorMessage.set(
            'Wait for all photos to finish uploading and assign a perimeter.',
          );
        }
      }
      return;
    }

    this.saving.set(true);
    this.errorMessage.set(null);

    try {
      await this.autosaveChain;
      const patch = this.collectPatch();

      if (this.mode() === 'create') {
        if (!this.draftId) {
          throw new Error('Draft is not ready yet.');
        }
        await firstValueFrom(this.data.updateDraft(this.draftId, patch));
        const vehicle = await firstValueFrom(this.data.createFromDraft(this.draftId));
        await this.router.navigate(['/plugins', 'fleet', 'vehicle', vehicle.id]);
      } else {
        const id = this.entryId();
        if (!id) {
          throw new Error('Vehicle id is missing.');
        }
        await firstValueFrom(this.data.updateVan(id, patch));
        await this.router.navigate(['/plugins', 'fleet', 'vehicle', id]);
      }
    } catch (error) {
      this.saveState.set('error');
      this.errorMessage.set(this.errorText(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected deleteDraft(): void {
    if (this.mode() !== 'create') {
      void this.router.navigate(['/plugins', 'fleet']);
      return;
    }

    const draftId = this.draftId;
    if (!draftId) {
      void this.router.navigate(['/plugins', 'fleet', 'drafts']);
      return;
    }

    this.deletingDraft.set(true);
    this.errorMessage.set(null);
    this.autosaveSub?.unsubscribe();
    this.data.deleteDraft(draftId).subscribe({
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

  protected requestDeleteDraft(): void {
    const plate = this.form.controls.licensePlate.value.trim();
    this.pendingDelete.set({ item: plate || null, run: () => this.deleteDraft() });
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

  private async initEntry(): Promise<void> {
    const entryId = this.entryId();
    this.loading.set(true);
    try {
      try {
        const draft = await firstValueFrom(this.data.getDraft(entryId));
        this.draftId = draft.id;
        this.patchDraftForm(draft);
        this.loadDraftPhotos(draft);
        this.subscribeAutosave();
      } catch (error) {
        if (!(error instanceof HttpErrorResponse) || error.status !== 404) {
          throw error;
        }
        await this.initEdit(entryId);
      }
    } catch (error) {
      this.saveState.set('error');
      this.errorMessage.set(this.errorText(error));
    } finally {
      this.loading.set(false);
    }
  }

  private initCreate(): void {
    this.loading.set(true);
    this.creatingDraft.set(true);
    const finish = () => {
      this.creatingDraft.set(false);
      this.loading.set(false);
    };
    this.data.createDraft().pipe(delay(1000)).subscribe({
      next: (draft) => {
        this.draftId = draft.id;
        this.subscribeAutosave();
        this.queueAutosave();
        this.syncAllPhotos();
      },
      error: (error) => {
        this.saveState.set('error');
        this.errorMessage.set(this.errorText(error));
        finish();
      },
      complete: finish,
    });
  }

  private async initEdit(id: string): Promise<void> {
    const vehicle = await firstValueFrom(this.data.getVanPage(id));
    this.mode.set('edit');
    this.modeChange.emit('edit');
    this.vehicleData.set(vehicle);
    for (const image of vehicle.profileImages ?? []) {
      this.data.ensureLoadedProfileImages(image);
    }
    this.patchForm(vehicle);
    this.form.controls.operationalStatus.disable({ emitEvent: false });
    this.subscribeAutosave();
  }

  private patchForm(vehicle: VanPageDto): void {
    this.form.patchValue(
      {
        vin: vehicle.vin,
        lastPTI: toDateInput(vehicle.lastPTI),
        licensePlate: vehicle.licensePlate,
        brand: vehicle.brand,
        model: vehicle.model ?? '',
        constructionYear: toDateInput(vehicle.constructionYear),
        ownType: vehicle.ownType,
        registrationDate: toDateInput(vehicle.registrationDate),
        totalMileage: vehicle.totalMileage == null ? '' : String(vehicle.totalMileage),
        operationalStatus: vehicle.status,
      },
      { emitEvent: false },
    );
  }

  private patchDraftForm(draft: VanDraftDto): void {
    this.form.patchValue(
      {
        vin: draft.vin ?? '',
        lastPTI: toDateInput(draft.lastPTI ?? null),
        licensePlate: draft.licensePlate ?? '',
        brand: draft.brand ?? '',
        model: draft.model ?? '',
        constructionYear: toDateInput(draft.constructionYear ?? null),
        ownType: draft.ownType ?? '',
        registrationDate: toDateInput(draft.registrationDate ?? null),
        totalMileage: draft.totalMileage == null ? '' : String(draft.totalMileage),
        operationalStatus: draft.operationalStatus ?? '',
      },
      { emitEvent: false },
    );
  }

  private loadDraftPhotos(draft: VanDraftDto): void {
    for (const image of draft.images ?? []) {
      const photo = this.fb.group<PhotoFormControls>({
        file: this.fb.control<File | null>(null),
        inspectionPerimeter: this.fb.control(image.inspectionPerimeter, { nonNullable: true }),
        imageId: this.fb.control<string | null>(image.id),
        imageName: this.fb.control(image.name ?? 'Existing photo', { nonNullable: true }),
      });
      this.photos.push(photo);
      this.photoRevision.update((revision) => revision + 1);
      this.data.ensureLoadedDraftImage(draft.id, image.id);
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
      .subscribe(() => this.queueAutosave());
  }

  private photosComplete(): boolean {
    return (
      this.photos.length > 0 &&
      this.photos.controls.every(
        (photo) =>
          Boolean(photo.controls.imageId.value) &&
          Boolean(photo.controls.inspectionPerimeter.value) &&
          this.photoProgress(photo) === null,
      )
    );
  }

  private queueAutosave(): void {
    this.autosaveChain = this.autosaveChain.then(() => this.autosave());
  }

  private async autosave(): Promise<void> {
    const patch = this.collectPatch();

    if (this.mode() === 'create') {
      if (!this.draftId || Object.keys(patch).length === 0) {
        return;
      }
      await this.persist(() => this.data.updateDraft(this.draftId as string, patch));
      return;
    }

    const id = this.entryId();
    if (!id || Object.keys(patch).length === 0) {
      return;
    }
    await this.persist(() => this.data.updateVan(id, patch as VanUpdateDto));
  }

  private async persist(request: () => Observable<unknown>): Promise<void> {
    this.saveState.set('saving');
    try {
      await firstValueFrom(request());
      this.saveState.set('saved');
    } catch (error) {
      this.saveState.set('error');
      this.errorMessage.set(this.errorText(error));
    }
  }

  private collectPatch(): VanDraftUpdateDto {
    const value = this.form.getRawValue();
    const patch: VanDraftUpdateDto = {};

    if (value.vin.trim()) patch.vin = value.vin.trim();
    if (value.lastPTI) patch.lastPTI = value.lastPTI;
    if (value.licensePlate.trim()) patch.licensePlate = value.licensePlate.trim();
    if (value.brand.trim()) patch.brand = value.brand.trim();
    if (value.model.trim()) patch.model = value.model.trim();
    if (value.constructionYear) patch.constructionYear = value.constructionYear;
    if (value.ownType) patch.ownType = value.ownType as VanDraftUpdateDto['ownType'];
    if (value.registrationDate) patch.registrationDate = value.registrationDate;
    if (value.totalMileage.trim() !== '') {
      const mileage = Number(value.totalMileage);
      if (!Number.isNaN(mileage)) {
        patch.totalMileage = mileage;
      }
    }
    if (value.operationalStatus && this.mode() === 'create') {
      patch.operationalStatus = value.operationalStatus as VanDraftUpdateDto['operationalStatus'];
    }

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
        await firstValueFrom(this.data.deleteDraftImage(this.draftId, previousId));
      }

      const image = await firstValueFrom(
        this.data.uploadDraftImage(
          this.draftId,
          file,
          perimeter as InspectionPerimeter,
          (percent) => this.setPhotoProgress(photo, percent),
        ),
      );
      photo.controls.imageId.setValue(image.id, { emitEvent: false });
      photo.controls.imageName.setValue(image.name ?? file.name, { emitEvent: false });
      this.data.ensureLoadedDraftImage(this.draftId, image.id);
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

  private perimeterLabel(perimeter: string): string {
    return this.perimeterOptions.find((option) => option.value === perimeter)?.label ?? perimeter;
  }
}

/** `java.sql.Date` (epoch millis) → value accepted by `<input type="date">`. */
function toDateInput(value: number | string | null): string {
  if (value == null) {
    return '';
  }
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

