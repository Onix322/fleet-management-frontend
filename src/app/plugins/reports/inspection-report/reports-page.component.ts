import { Component, inject, signal } from '@angular/core';
import {
  AnimateOnChangeDirective,
  PageHeaderComponent,
  SectionHeaderComponent,
  SkeletonComponent,
  SkeletonRowComponent,
  StatItemComponent,
} from '../../../plugin-sdk';
import type { ReportInspection } from '../../../models/models';
import { ReportRowComponent } from '../components/report-row/report-row.component';
import { ReportsDataService } from './reports-data.service';

@Component({
  selector: 'app-reports-page',
  imports: [
    PageHeaderComponent,
    SectionHeaderComponent,
    StatItemComponent,
    ReportRowComponent,
    SkeletonComponent,
    SkeletonRowComponent,
    AnimateOnChangeDirective,
  ],
  templateUrl: './reports-page.component.html',
  styleUrl: './reports-page.component.css',
})
export class ReportsPageComponent {
  private readonly data = inject(ReportsDataService);

  readonly loading = this.data.loading;
  readonly dataVersion = this.data.version;
  readonly reports = this.data.reports;
  readonly damageTotal = this.data.totalDamages;
  readonly inProgress = this.data.inProgress;
  readonly statSkeletons = [1, 2, 3];
  readonly skeletonRows = [1, 2, 3, 4];
  readonly expandedReportId = signal<string | null>('r1');

  constructor() {
    this.data.ensureLoaded();
  }

  toggle(report: ReportInspection): void {
    this.expandedReportId.update((id) => (id === report.id ? null : report.id));
  }
}
