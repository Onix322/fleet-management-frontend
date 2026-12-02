import { formatNumber } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { RowComponent } from '../../../../plugin-sdk';
import type { RowCell } from '../../../../plugin-sdk';
import type {VanGetAllDto} from '../../../../models/models';

/**
 * Fleet domain row. Formats a {@link VanGetAllDto} into the generic SDK row, so
 * a change in the API contract stays inside the plugin.
 */
@Component({
  selector: 'app-vehicle-row',
  imports: [RowComponent],
  templateUrl: './vehicle-row.component.html',
})
export class VehicleRowComponent {
  readonly vehicle = input.required<VanGetAllDto>();
  readonly interactive = input(false);
  readonly rowClick = output<VanGetAllDto>();

  protected readonly cells = computed<RowCell[]>(() => {
    const vehicle = this.vehicle();
    return [
      { primary: vehicle.licensePlate, secondary: vehicle.vin },
      { primary: vehicle.operationalStatus },
      {
        primary:
          vehicle.totalMileage == null
            ? '—'
            : `${formatNumber(vehicle.totalMileage, 'en-US')} km`,
      },
      { primary: vehicle.ownershipType, align: 'end' },
    ];
  });
}
