import { NgTemplateOutlet } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { CapsuleComponent } from '../capsule/capsule.component';
import { ImageComponent } from '../image/image.component';
import type { RowCell } from './row.models';

/**
 * Generic themed row: a capsule with N data cells.
 *
 * Consumers map their own domain objects to {@link RowCell} values, so a
 * change in an API contract never requires touching the SDK.
 */
@Component({
  selector: 'app-row',
  imports: [CapsuleComponent, ImageComponent, NgTemplateOutlet],
  templateUrl: './row.component.html',
  styleUrl: './row.component.css',
  host: {
    '[class.interactive]': 'interactive()',
    '[attr.role]': 'interactive() ? "button" : null',
    '[attr.tabindex]': 'interactive() ? "0" : null',
    '(click)': 'select()',
    '(keydown.enter)': 'select()',
    '(keydown.space)': 'select($event)',
  },
})
export class RowComponent {
  readonly cells = input.required<readonly RowCell[]>();
  /** Optional leading image, rendered before the cells (for example a damage
   *  thumbnail). The SDK image component owns the preview behaviour. */
  readonly media = input<string | null>(null);
  readonly mediaAlt = input('');
  /** Fixed capsule height, expressed in design units. */
  readonly height = input<number>();
  /** Renders the capsule wrapper. Off when the row is composed inside one. */
  readonly capsule = input(true);
  readonly interactive = input(false);
  readonly rowClick = output<void>();

  select(event?: Event): void {
    if (!this.interactive()) {
      return;
    }

    event?.preventDefault();
    this.rowClick.emit();
  }
}
