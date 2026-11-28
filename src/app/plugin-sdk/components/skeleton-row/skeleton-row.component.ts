import { Component } from '@angular/core';
import { CapsuleComponent } from '../../../shared/components/capsule/capsule.component';
import { SkeletonComponent } from '../skeleton/skeleton.component';

/** Capsule-shaped row placeholder matching the list rows used by plugins. */
@Component({
  selector: 'app-skeleton-row',
  imports: [CapsuleComponent, SkeletonComponent],
  templateUrl: './skeleton-row.component.html',
  styleUrl: './skeleton-row.component.css',
  host: {
    '[attr.aria-hidden]': 'true',
  },
})
export class SkeletonRowComponent {}
