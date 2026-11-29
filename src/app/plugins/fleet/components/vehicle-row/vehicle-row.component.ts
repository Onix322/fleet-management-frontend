import { formatNumber } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { RowComponent } from '../../../../plugin-sdk';
import type { RowCell } from '../../../../plugin-sdk';
import {VanPageDto, VanSummary} from '../../../../models/fleet.models';

/**
 * Fleet domain row. Formats a {@link VanPageDto} into the generic SDK row, so a
 * change in the API contract stays inside the plugin.
 */
@Component({
  selector: 'app-vehicle-row',
  imports: [RowComponent],
  template: `
    <app-row
      [cells]="cells()"
      [height]="72"
      [interactive]="interactive()"
      (rowClick)="rowClick.emit(vehicle())"
    />
  `,
})
export class VehicleRowComponent {
  readonly vehicle = input.required<VanSummary>();
  readonly interactive = input(false);
  readonly rowClick = output<VanSummary>();

  protected readonly cells = computed<RowCell[]>(() => {
    const vehicle = this.vehicle();
    return [
      { primary: vehicle.licensePlate, secondary: vehicle.vin },
      { primary: vehicle.operationalStatus },
      { primary: `${formatNumber(vehicle.totalMileage, 'en-US')} km`},
      { primary: vehicle.ownershipType, align: 'end' },
    ];
  });
}
