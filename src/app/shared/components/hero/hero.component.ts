import { Component, computed, input } from '@angular/core';
import { SkeletonComponent } from '../../../plugin-sdk/components/skeleton/skeleton.component';
import { StatItemComponent } from '../stat-item/stat-item.component';
import type { KpiItem } from './hero.models';

@Component({
  selector: 'app-hero',
  imports: [StatItemComponent, SkeletonComponent],
  templateUrl: './hero.component.html',
  styleUrl: './hero.component.css',
})
export class HeroComponent {
  readonly title = input('Main Dashboard');
  readonly kpis = input.required<readonly KpiItem[]>();
  readonly loading = input(false);

  protected readonly skeletonItems = computed(() => {
    const count = this.kpis().length;
    return Array.from({ length: count > 0 ? count : 3 }, (_, index) => index);
  });
}
