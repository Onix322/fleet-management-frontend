import { Component, input, output } from '@angular/core';
import { Alert } from '../../../models/fleet.models';
import { CapsuleComponent } from '../capsule/capsule.component';

@Component({
  selector: 'app-alert-row',
  imports: [CapsuleComponent],
  templateUrl: './alert-row.component.html',
  styleUrl: './alert-row.component.css',
  host: {
    '[class.interactive]': 'interactive()',
    '[attr.role]': 'interactive() ? "button" : null',
    '[attr.tabindex]': 'interactive() ? "0" : null',
    '(click)': 'select()',
    '(keydown.enter)': 'select()',
    '(keydown.space)': 'select($event)',
  },
})
export class AlertRowComponent {
  readonly alert = input.required<Alert>();
  readonly interactive = input(false);
  readonly rowClick = output<Alert>();

  select(event?: Event): void {
    if (!this.interactive()) {
      return;
    }

    event?.preventDefault();
    this.rowClick.emit(this.alert());
  }
}
