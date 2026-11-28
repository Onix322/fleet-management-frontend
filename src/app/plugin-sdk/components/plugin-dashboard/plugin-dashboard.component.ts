import { NgComponentOutlet } from '@angular/common';
import { Component, input } from '@angular/core';
import type { DashboardSummary, RegisteredDashboardWidget } from '../../plugin-registry.service';
import { PluginSummaryGridComponent } from '../summary-grid/summary-grid.component';

/**
 * Places plugin-contributed dashboard content in the workspace.
 *
 * Plugins either contribute their own section component (the Figma dashboard
 * composition) or rely on the SDK summary cards as a fallback. The dashboard
 * never imports a plugin.
 */
@Component({
  selector: 'app-plugin-dashboard',
  imports: [NgComponentOutlet, PluginSummaryGridComponent],
  templateUrl: './plugin-dashboard.component.html',
  styleUrl: './plugin-dashboard.component.css',
})
export class PluginDashboardComponent {
  readonly sections = input.required<readonly RegisteredDashboardWidget[]>();
  /** Plugins that participate but have no custom section. */
  readonly summaries = input<readonly DashboardSummary[]>([]);
}
