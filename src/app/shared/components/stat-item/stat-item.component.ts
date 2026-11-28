import { Component, computed, input } from '@angular/core';
import { AnimatedNumberComponent } from '../animated-number/animated-number.component';

@Component({
  selector: 'app-stat-item',
  imports: [AnimatedNumberComponent],
  templateUrl: './stat-item.component.html',
  styleUrl: './stat-item.component.css',
})
export class StatItemComponent {
  readonly label = input.required<string>();
  readonly value = input.required<number | string>();
  readonly unit = input('');
  readonly decimals = input(0);

  protected readonly numericValue = computed<number | null>(() => {
    const value = this.value();
    return typeof value === 'number' ? value : null;
  });
}
