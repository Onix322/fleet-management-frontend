import { Component, computed, input } from '@angular/core';
import { CapsuleComponent } from '../capsule/capsule.component';
import { SkeletonComponent } from '../skeleton/skeleton.component';

/** Capsule-shaped row placeholder matching the themed list rows. */
@Component({
  selector: 'app-skeleton-row',
  imports: [CapsuleComponent, SkeletonComponent],
  templateUrl: './skeleton-row.component.html',
  styleUrl: './skeleton-row.component.css',
  host: {
    '[attr.aria-hidden]': 'true',
  },
})
export class SkeletonRowComponent {
  /** Number of placeholder cells. Matches the row it stands in for. */
  readonly cells = input(4);

  protected readonly cellList = computed(() =>
    Array.from({ length: Math.max(1, this.cells()) }, (_, index) => index),
  );
}
