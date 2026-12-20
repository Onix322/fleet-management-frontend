import { Component, computed, input } from '@angular/core';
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
  readonly draftId = input<string>('');

  readonly pageTitle = computed(() =>
    this.kind() === 'damage' ? 'Add damage report' : 'Add inspection report',
  );
  readonly pageSubtitle = computed(
    () =>
      'Complete the report and finish it to attach it to the vehicle. Fields marked * are required.',
  );
}
