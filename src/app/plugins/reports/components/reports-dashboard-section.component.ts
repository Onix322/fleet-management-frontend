import { Component, effect, inject, signal } from '@angular/core';
import {
  AnimateOnChangeDirective,
  Report,
  ReportRowComponent,
  SectionHeaderComponent,
  SkeletonRowComponent,
} from '../../../plugin-sdk';
import { ReportsDataService } from '../reports-data.service';

/**
 * Dashboard section owned by the Reports plugin: the latest report starts
 * expanded, the rest stay collapsed until the user selects them.
 */
@Component({
  selector: 'app-reports-dashboard-section',
  imports: [
    SectionHeaderComponent,
    ReportRowComponent,
    SkeletonRowComponent,
    AnimateOnChangeDirective,
  ],
  templateUrl: './reports-dashboard-section.component.html',
  styleUrl: './reports-dashboard-section.component.css',
})
export class ReportsDashboardSectionComponent {
  private readonly data = inject(ReportsDataService);

  readonly loading = this.data.loading;
  readonly dataVersion = this.data.version;
  readonly reports = this.data.reports;
  readonly skeletonRows = [1, 2, 3, 4];
  readonly expandedReportId = signal<string | null>(null);

  constructor() {
    this.data.ensureLoaded();

    effect(() => {
      const reports = this.reports();
      if (
        reports.length > 0 &&
        !reports.some((report) => report.id === this.expandedReportId())
      ) {
        this.expandedReportId.set(reports[0].id);
      }
    });
  }

  toggle(report: Report): void {
    this.expandedReportId.update((id) => (id === report.id ? null : report.id));
  }
}
