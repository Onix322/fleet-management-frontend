import { Component, computed, inject, signal } from '@angular/core';
import {
  AnimateOnChangeDirective,
  ExpandableRowComponent,
  PageHeaderComponent,
  SectionHeaderComponent,
  SkeletonComponent,
  SkeletonRowComponent,
  StatItemComponent,
} from '../../plugin-sdk';
import type { ReportDamage } from '../../models/models';
import { toDamageItem } from './damage-feed.mapper';
import { toDamageExpandableRow } from './components/damage-row.mapper';
import { DamageReportsDataService } from './damage-reports-data.service';

/**
 * Fleet-wide damage queue. Uses the generic SDK expandable row with the shared
 * damage mapper; the fleet plugin keeps its own wrapper for the vehicle page
 * because plugins cannot import each other.
 */
@Component({
  selector: 'app-damage-reports-page',
  imports: [
    PageHeaderComponent,
    SectionHeaderComponent,
    StatItemComponent,
    ExpandableRowComponent,
    SkeletonComponent,
    SkeletonRowComponent,
    AnimateOnChangeDirective,
  ],
  templateUrl: './damage-reports-page.component.html',
  styleUrl: './damage-reports-page.component.css',
})
export class DamageReportsPageComponent {
  private readonly data = inject(DamageReportsDataService);

  readonly loading = this.data.loading;
  readonly dataVersion = this.data.version;
  readonly total = this.data.totalDamages;
  readonly newCount = this.data.newCount;
  readonly repaired = this.data.repaired;
  readonly statSkeletons = [1, 2, 3];
  readonly skeletonRows = [1, 2, 3, 4];
  readonly expandedDamageId = signal<string | null>(null);

  readonly entries = computed(() =>
    this.data.damages().map((damage) => ({
      damage,
      row: toDamageExpandableRow(
        toDamageItem(damage, this.data.photos(damage)),
        'vehicle',
      ),
    })),
  );

  constructor() {
    this.data.ensureLoaded();
  }

  toggle(damage: ReportDamage): void {
    this.expandedDamageId.update((id) => (id === damage.id ? null : damage.id));
  }
}
