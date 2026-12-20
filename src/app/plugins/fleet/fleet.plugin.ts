import {definePlugin, SDK_VERSION} from '../../plugin-sdk';
import {FleetPageComponent} from './fleet-page/fleet-page.component';
import {FleetVehiclePageComponent} from './vehicle-page/fleet-vehicle-page.component';
import {FleetDashboardSectionComponent} from './components/fleet-dashboard/fleet-dashboard-section.component';
import {fleetSummaryContribution} from './fleet-summary.provider';
import {damageFeedContribution} from './feeds/damage-feed.provider';
import {inspectionReportFeedContribution} from './feeds/inspection-report-feed.provider';
import {VehicleAddPage} from './vehicle-add-page/vehicle-add-page';
import {VehicleEditPage} from './vehicle-edit-page/vehicle-edit-page';
import {DraftsPage} from './drafts-page/drafts-page';
import {ReportAddPage} from './report-add-page/report-add-page';

export const fleetPlugin = definePlugin({
  id: 'fleet',
  name: 'Fleet',
  version: '1.0.0',
  sdk: SDK_VERSION,
  description: 'Vehicles, their status, mileage and ownership.',
  dashboardSummary: 'custom',
  navGroup: {
    label: 'Fleet',
    icon: 'assets/img/car.png',
    order: 20,
  },
  pages: [
    {
      id: 'overview',
      title: 'Fleet Overview',
      component: FleetPageComponent,
      nav: {
        label: 'Fleet',
        icon: 'assets/img/car.png',
        order: 10,
      },
    },
    {
      id: 'vehicle',
      title: 'Vehicle',
      component: FleetVehiclePageComponent,
      buildInputs: (detailId) => ({vehicleId: detailId ?? ''}),
    },
    {
      id: 'vehicle-add',
      title: 'Vehicle Add',
      component: VehicleAddPage,
      buildInputs: (detailId) => ({draftId: detailId ?? ''}),
    },
    {
      id: 'drafts',
      title: 'Drafts',
      component: DraftsPage,
      nav: {
        label: 'Drafts',
        icon: 'assets/img/edit.png',
        order: 25,
      },
    },
    {
      id: 'damage-add',
      title: 'Damage Report',
      component: ReportAddPage,
      inputs: {kind: 'damage'},
      buildInputs: (detailId) => ({draftId: detailId ?? ''}),
    },
    {
      id: 'inspection-add',
      title: 'Inspection Report',
      component: ReportAddPage,
      inputs: {kind: 'inspection'},
      buildInputs: (detailId) => ({draftId: detailId ?? ''}),
    },
    {
      id: 'vehicle-edit',
      title: 'Vehicle Edit',
      component: VehicleEditPage,
      buildInputs: (detailId) => ({vehicleId: detailId ?? ''}),
    }
  ],
  requires: [],
  provides: [fleetSummaryContribution, damageFeedContribution, inspectionReportFeedContribution],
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
    context.bus.on('fleet:open-vehicle', ({vehicleId}) => {
      void context.navigate(`/plugins/fleet/vehicle/${vehicleId}`);
    });
  },
});
