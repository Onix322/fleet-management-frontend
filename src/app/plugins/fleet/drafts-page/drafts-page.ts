import { Component, computed, effect, inject, signal } from '@angular/core';
import {
  AnimateOnChangeDirective,
  CapsuleComponent,
  ConfirmDialogComponent,
  ImageComponent,
  NavButtonComponent,
  PageHeaderComponent,
  PillComponent,
  SectionHeaderComponent,
  SkeletonRowComponent,
} from '../../../plugin-sdk';
import type { VanDraftDto } from '../../../models/models';
import { FleetDataService } from '../fleet-data.service';

@Component({
  selector: 'app-drafts-page',
  imports: [
    AnimateOnChangeDirective,
    CapsuleComponent,
    ConfirmDialogComponent,
    ImageComponent,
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

  readonly loading = this.data.loadingDrafts;
  readonly drafts = computed(() => {
    const isFinalized = (draft: VanDraftDto) =>
      draft.draftStatus === 'FINALIZED' ? 1 : 0;

    return [...this.data.drafts()].sort(
      (first, second) => isFinalized(first) - isFinalized(second),
    );
  });
  readonly skeletonRows = [1, 2, 3];
  readonly columns = ['Draft', 'VIN', 'Brand / model', 'Photos', 'Status', ''];
  private readonly deletingIds = signal<ReadonlySet<string>>(new Set());
  private readonly pendingDelete = signal<VanDraftDto | null>(null);

  private readonly loadDraftImages = effect(() => {
    for (const draft of this.drafts()) {
      for (const image of draft.images ?? []) {
        this.data.ensureLoadedDraftImage(draft.id, image.id);
      }
    }
  });

  constructor() {
    this.data.ensureLoadedDrafts();
  }

  protected draftImageUrl(draftId: string, imageId: string): string | null {
    // Read the signal so the template updates when the blob URL arrives.
    this.data.loadedDraftImages();
    return this.data.draftImageUrl(draftId, imageId);
  }

  protected refresh(): void {
    this.data.refreshDrafts();
  }

  protected isDeleting(id: string): boolean {
    return this.deletingIds().has(id);
  }

  protected deleteDraft(id: string): void {
    this.deletingIds.update((current) => new Set(current).add(id));
    this.data.deleteDraft(id).subscribe({
      next: () => this.finishDeleting(id),
      error: () => this.finishDeleting(id),
    });
  }

  protected requestDeleteDraft(draft: VanDraftDto): void {
    this.pendingDelete.set(draft);
  }

  protected confirmDelete(): void {
    const draft = this.pendingDelete();
    this.pendingDelete.set(null);
    if (draft) {
      this.deleteDraft(draft.id);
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

  protected title(draft: VanDraftDto): string {
    return draft.licensePlate || 'Untitled draft';
  }

  protected continueLink(draft: VanDraftDto): string {
    return `/plugins/fleet/vehicle-add/${draft.id}`;
  }

  protected isInProgress(draft: VanDraftDto): boolean {
    return draft.draftStatus === 'IN_PROGRESS';
  }
}
