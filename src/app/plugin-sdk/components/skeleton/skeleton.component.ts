import { Component, input } from '@angular/core';

/** Themed placeholder block used while plugin data is loading. */
@Component({
  selector: 'app-skeleton',
  templateUrl: './skeleton.component.html',
  styleUrl: './skeleton.component.css',
  host: {
    '[attr.aria-hidden]': 'true',
    '[style.width]': 'width()',
    '[style.height]': 'height()',
  },
})
export class SkeletonComponent {
  readonly width = input('100%');
  readonly height = input('14px');
  readonly radius = input('var(--radius-thumb)');
}
