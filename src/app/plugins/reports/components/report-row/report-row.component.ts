import { Component, computed, input, output } from '@angular/core';
import { ExpandableRowComponent } from '../../../../plugin-sdk';
import { toReportExpandableRow } from './report-row.mapper';
import {ProcessedInspectionReport} from '../../models';

/**
 * Reports domain row. The layout and the animation come from the generic SDK
 * expandable row; only the report-to-row projection lives here.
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
  readonly report = input.required<ProcessedInspectionReport>();
  readonly expanded = input(false);
  /** Choose the first collapsed cell: vehicle details or the report period. */
  readonly primary = input<'vehicle' | 'period'>('vehicle');
  readonly rowClick = output<ProcessedInspectionReport>();

  protected readonly row = computed(() => toReportExpandableRow(this.report(), this.primary()));
}
