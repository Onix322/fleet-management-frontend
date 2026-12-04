import { Component, computed, inject, signal } from '@angular/core';
import {
  AnimateOnChangeDirective,
  ExpandableRowComponent,
  SectionHeaderComponent,
  SkeletonRowComponent,
} from '../../../plugin-sdk';
import type { ReportDamage } from '../../../models/models';
import { toDamageItem } from '../damage-feed.mapper';
import { toDamageExpandableRow } from './damage-row.mapper';
import { DamageReportsDataService } from '../damage-reports-data.service';

/**
 * Dashboard section owned by the Damages plugin: the most recent damages,
 * each expandable to its description and photos. Uses the generic SDK
 * expandable row and the shared damage mapper.
 */
@Component({
  selector: 'app-damages-dashboard-section',
  imports: [
    AnimateOnChangeDirective,
    ExpandableRowComponent,
    SectionHeaderComponent,
    SkeletonRowComponent,
  ],
  templateUrl: './damages-dashboard-section.component.html',
  styleUrl: './damages-dashboard-section.component.css',
})
export class DamagesDashboardSectionComponent {
  private readonly data = inject(DamageReportsDataService);

  readonly loading = this.data.loading;
  readonly dataVersion = this.data.version;
  readonly skeletonRows = [1, 2, 3];
  readonly expandedDamageId = signal<string | null>(null);

  readonly entries = computed(() =>
    this.data
      .damages()
      .slice(0, 4)
      .map((damage) => ({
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
