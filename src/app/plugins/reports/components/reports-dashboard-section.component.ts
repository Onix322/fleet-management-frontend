import { Component, effect, inject, signal } from '@angular/core';
import {
  AnimateOnChangeDirective,
  SectionHeaderComponent,
  SkeletonRowComponent,
} from '../../../plugin-sdk';
import type { ReportInspection } from '../../../models/models';
import { ReportRowComponent } from './report-row/report-row.component';
import { ReportsDataService } from '../inspection-report/reports-data.service';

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
    const reports = this.reports();
    if (reports.length > 0) {
      this.expandedReportId.set(reports[0].id);
    }
  }

  toggle(report: ReportInspection): void {
    this.expandedReportId.update((id) => (id === report.id ? null : report.id));
  }
}
