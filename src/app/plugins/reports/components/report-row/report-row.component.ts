import { Component, computed, input, output } from '@angular/core';
import { ExpandableRowComponent } from '../../../../plugin-sdk';
import type { ReportInspection } from '../../../../models/models';
import { toReportExpandableRow } from '../../../../models/report-row.mapper';

/**
 * Reports domain row. The layout and the animation come from the generic SDK
 * expandable row; only the projection from {@link ReportInspection} lives here.
 */
@Component({
  selector: 'app-report-row',
  imports: [ExpandableRowComponent],
  template: `
    <app-expandable-row
      [row]="row()"
      [expanded]="expanded()"
      (rowClick)="rowClick.emit(report())"
    />
  `,
})
export class ReportRowComponent {
  readonly report = input.required<ReportInspection>();
  readonly expanded = input(false);
  /** Choose the first collapsed cell: vehicle details or the report period. */
  readonly primary = input<'vehicle' | 'period'>('vehicle');
  readonly rowClick = output<ReportInspection>();

  protected readonly row = computed(() => toReportExpandableRow(this.report(), this.primary()));
}
