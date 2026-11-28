import { Component, input } from '@angular/core';
import { SectionHeaderComponent } from '../../../shared/components/section-header/section-header.component';

/**
 * Themed card plugins use as the root of a dashboard widget.
 * It keeps the plugin inside the host theme without exposing raw styling.
 */
@Component({
  selector: 'app-widget-card',
  imports: [SectionHeaderComponent],
  templateUrl: './widget-card.component.html',
  styleUrl: './widget-card.component.css',
})
export class WidgetCardComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly linkText = input<string>();
  readonly linkHref = input<string>();
}
