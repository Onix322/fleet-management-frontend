import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FlowRunnerComponent } from '../../../plugin-sdk';
import { createInspectionFlow } from '../flows/inspection.flow';
import { FleetDataService } from '../fleet-data.service';
import { ReportDraftsDataService } from '../report-drafts/report-drafts-data.service';

/**
 * Inspection session page: thin host for the reusable SDK flow runner.
 * The steps, persistence and success actions live in `inspection.flow.ts`.
 */
@Component({
  selector: 'app-inspection-session-page',
  imports: [FlowRunnerComponent],
  templateUrl: './inspection-session.page.html',
  styleUrl: './inspection-session.page.css',
})
export class InspectionSessionPage {
  private readonly fleet = inject(FleetDataService);
  private readonly drafts = inject(ReportDraftsDataService);
  private readonly router = inject(Router);

  readonly flow = createInspectionFlow({
    fleet: this.fleet,
    drafts: this.drafts,
    router: this.router,
  });
}
