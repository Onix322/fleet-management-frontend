import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PluginSummary } from '../../summary';
import { AnimateOnChangeDirective } from '../../directives/animate-on-change.directive';
import { WidgetStatComponent } from '../widget-stat/widget-stat.component';

/**
 * SDK-owned card that renders any plugin summary.
 *
 * A plugin supplies data through the summary capability; it never supplies
 * markup here, so every plugin looks the same on the dashboard.
 */
@Component({
  selector: 'app-plugin-summary-card',
  imports: [RouterLink, WidgetStatComponent, AnimateOnChangeDirective],
  templateUrl: './summary-card.component.html',
  styleUrl: './summary-card.component.css',
})
export class PluginSummaryCardComponent {
  readonly summary = input.required<PluginSummary>();
  /** Bumped by the provider on every data change; replays the update animation. */
  readonly version = input(0);
}
