import { NgComponentOutlet } from '@angular/common';
import { Component, input } from '@angular/core';
import { PluginDashboardWidget } from '../../plugin.models';

/** SDK slot that renders plugin widgets on the main dashboard. */
@Component({
  selector: 'app-plugin-widget-grid',
  imports: [NgComponentOutlet],
  templateUrl: './widget-grid.component.html',
  styleUrl: './widget-grid.component.css',
})
export class PluginWidgetGridComponent {
  readonly widgets = input.required<readonly PluginDashboardWidget[]>();
}
