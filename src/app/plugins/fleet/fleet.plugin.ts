import { definePlugin, DAMAGE_FEED_CAPABILITY, SDK_VERSION } from '../../plugin-sdk';
import { FleetPageComponent } from './fleet-page/fleet-page.component';
import { FleetVehiclePageComponent } from './vehicle-page/fleet-vehicle-page.component';
import { FleetDashboardSectionComponent } from './components/fleet-dashboard-section.component';
import { fleetSummaryContribution } from './fleet-summary.provider';

export const fleetPlugin = definePlugin({
  id: 'fleet',
  name: 'Fleet',
  version: '1.0.0',
  sdk: SDK_VERSION,
  description: 'Vehicles, their status, mileage and ownership.',
  dashboardSummary: 'custom',
  pages: [
    {
      id: 'overview',
      title: 'Fleet Overview',
      component: FleetPageComponent,
      nav: {
        label: 'Fleet',
        icon: 'assets/img/car.png',
        order: 30,
      },
    },
    {
      id: 'vehicle',
      title: 'Vehicle',
      component: FleetVehiclePageComponent,
      buildInputs: (detailId) => ({ vehicleId: detailId ?? '' }),
    },
  ],
  requires: [DAMAGE_FEED_CAPABILITY],
  provides: [fleetSummaryContribution],
  dashboard: [
    {
      id: 'fleet-dashboard-section',
      order: 30,
      component: FleetDashboardSectionComponent,
    },
  ],
  activate: (context) => {
    // Other plugins ask the fleet to open a vehicle; only this plugin knows
    // the fleet routes, and the sender never imports it.
    context.bus.on('fleet:open-vehicle', ({ vehicleId }) => {
      void context.navigate(`/plugins/fleet/vehicle/${vehicleId}`);
    });
  },
  settings: {
    title: 'Fleet',
    description: 'Adjust how fleet values are shown.',
    fields: [
      {
        key: 'distanceUnit',
        label: 'Distance unit',
        type: 'select',
        defaultValue: 'km',
        options: [
          { label: 'Kilometres', value: 'km' },
          { label: 'Miles', value: 'mi' },
        ],
      },
      {
        key: 'workshopThreshold',
        label: 'Workshop warning after (days)',
        type: 'text',
        defaultValue: '14',
      },
    ],
  },
});
