import { Component, computed, input } from '@angular/core';
import type { SummaryTone } from '../../summary';
import { AnimatedNumberComponent } from '../../../shared/components/animated-number/animated-number.component';

/** Compact label/value row for dashboard widgets. */
@Component({
  selector: 'app-widget-stat',
  imports: [AnimatedNumberComponent],
  templateUrl: './widget-stat.component.html',
  styleUrl: './widget-stat.component.css',
  host: {
    '[attr.data-tone]': 'tone()',
  },
})
export class WidgetStatComponent {
  readonly label = input.required<string>();
  readonly value = input.required<number | string>();
  readonly unit = input.required<string>();
  readonly tone = input<SummaryTone>('neutral');

  protected readonly numericValue = computed<number | null>(() => {
    const value = this.value();
    return typeof value === 'number' ? value : null;
  });
}
