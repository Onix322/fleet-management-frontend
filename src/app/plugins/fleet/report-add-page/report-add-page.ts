import { Component, computed, input, signal } from '@angular/core';
import { PageHeaderComponent } from '../../../plugin-sdk';
import { ReportFormComponent } from '../components/report-form/report-form.component';
import type { ReportDraftKind } from '../report-drafts/report-drafts-data.service';

@Component({
  imports: [PageHeaderComponent, ReportFormComponent],
  selector: 'app-report-add-page',
  templateUrl: './report-add-page.html',
})
export class ReportAddPage {
  readonly kind = input<ReportDraftKind>('damage');
  readonly entryId = input<string>('');
  readonly mode = signal<'add' | 'draft' | 'report'>('add');

  readonly pageTitle = computed(() => {
    if (this.mode() === 'report') {
      return this.kind() === 'damage' ? 'Edit damage report' : 'Edit inspection report';
    }
    return this.kind() === 'damage' ? 'Add damage report' : 'Add inspection report';
  });
  readonly pageSubtitle = computed(() =>
    this.mode() === 'report'
      ? 'Update the report details and save the changes.'
      : 'Complete the report and finish it to attach it to the vehicle. Fields marked * are required.',
  );
}
