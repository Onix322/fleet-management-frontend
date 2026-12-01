import { Component, computed, input, output } from '@angular/core';
import { ExpandableRowComponent } from '../../../../plugin-sdk';
import type { DamageReport } from '../../../../models/damage.models';
import { toDamageExpandableRow } from '../../../../models/damage-row.mapper';

/**
 * Damages domain row.
 *
 * Reuses the SDK expandable row for the layout, the height animation and the
 * photo gallery; only the damage-to-row projection lives here. Kept separate
 * from the reports row because a damage and an inspection are different
 * entities with different lifecycles.
 */
@Component({
  selector: 'app-damage-row',
  imports: [ExpandableRowComponent],
  templateUrl: './damage-row.component.html',
  styleUrl: './damage-row.component.css',
})
export class DamageRowComponent {
  readonly damage = input.required<DamageReport>();
  readonly expanded = input(false);
  /** Choose the first collapsed cell: the damage side or the vehicle. */
  readonly primary = input<'side' | 'vehicle'>('side');
  readonly rowClick = output<DamageReport>();

  protected readonly row = computed(() =>
    toDamageExpandableRow(this.damage(), this.primary()),
  );
}
