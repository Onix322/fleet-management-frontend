import { Component, computed, input, output } from '@angular/core';
import { RowComponent } from '../../../../plugin-sdk';
import type { RowCell } from '../../../../plugin-sdk';
import { Alert } from '../../../../models/fleet.models';

/**
 * Fleet domain row. Maps an {@link Alert} to the generic SDK row, so the SDK
 * never has to know the API contract.
 */
@Component({
  selector: 'app-alert-row',
  imports: [RowComponent],
  template: `
    <app-row
      [cells]="cells()"
      [height]="85"
      [interactive]="interactive()"
      (rowClick)="rowClick.emit(alert())"
    />
  `,
})
export class AlertRowComponent {
  readonly alert = input.required<Alert>();
  readonly interactive = input(false);
  readonly rowClick = output<Alert>();

  protected readonly cells = computed<RowCell[]>(() => {
    const alert = this.alert();
    return [
      { primary: alert.licensePlate, secondary: alert.vin },
      { primary: 'Alert', secondary: alert.message },
    ];
  });
}
