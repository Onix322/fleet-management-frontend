import { Component, input, output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Vehicle } from '../../../models/fleet.models';
import { CapsuleComponent } from '../capsule/capsule.component';

@Component({
  selector: 'app-fleet-row',
  imports: [DecimalPipe, CapsuleComponent],
  templateUrl: './fleet-row.component.html',
  styleUrl: './fleet-row.component.css',
  host: {
    '[class.interactive]': 'interactive()',
    '[attr.role]': 'interactive() ? "button" : null',
    '[attr.tabindex]': 'interactive() ? "0" : null',
    '(click)': 'select()',
    '(keydown.enter)': 'select()',
    '(keydown.space)': 'select($event)',
  },
})
export class FleetRowComponent {
  readonly vehicle = input.required<Vehicle>();
  readonly interactive = input(false);
  readonly rowClick = output<Vehicle>();

  select(event?: Event): void {
    if (!this.interactive()) {
      return;
    }

    event?.preventDefault();
    this.rowClick.emit(this.vehicle());
  }
}
