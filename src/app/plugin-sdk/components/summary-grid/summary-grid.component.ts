import { Component, computed, input } from '@angular/core';
import type { Provided } from '../../capability';
import type { PluginSummary, SummaryProvider } from '../../summary';
import { PluginSummaryCardComponent } from '../summary-card/summary-card.component';
import { SkeletonComponent } from '../skeleton/skeleton.component';

interface SummaryCardState {
  pluginId: string;
  summary: PluginSummary | null;
  version: number;
  loading: boolean;
}

/**
 * Renders one card per plugin summary provider.
 *
 * The dashboard only knows this capability; adding a plugin summary needs no
 * dashboard change at all.
 */
@Component({
  selector: 'app-plugin-summary-grid',
  imports: [PluginSummaryCardComponent, SkeletonComponent],
  templateUrl: './summary-grid.component.html',
  styleUrl: './summary-grid.component.css',
})
export class PluginSummaryGridComponent {
  readonly summaries = input.required<readonly Provided<SummaryProvider>[]>();

  protected readonly skeletonRows = [1, 2, 3];

  protected readonly cards = computed<SummaryCardState[]>(() =>
    this.summaries().map((provider) => {
      const summary = provider.value.summary();

      return {
        pluginId: provider.pluginId,
        summary,
        version: provider.value.version(),
        // Skeletons only while a plugin has never delivered a summary.
        loading: provider.value.loading() && summary === null,
      };
    }),
  );
}
