import {definePlugin, SDK_VERSION} from '../../plugin-sdk';
import {FleetPageComponent} from './fleet-page/fleet-page.component';
import {FleetDashboardSectionComponent} from './components/fleet-dashboard/fleet-dashboard-section.component';
import {fleetSummaryContribution} from './fleet-summary.provider';
import {damageFeedContribution} from './feeds/damage-feed.provider';
import {inspectionReportFeedContribution} from './feeds/inspection-report-feed.provider';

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
      loadComponent: () =>
        import('./vehicle-page/fleet-vehicle-page.component').then(
          (module) => module.FleetVehiclePageComponent,
        ),
      buildInputs: (detailId) => ({vehicleId: detailId ?? ''}),
    },
    {
      id: 'vehicle-add',
      title: 'Vehicle Add',
      loadComponent: () =>
        import('./vehicle-add-page/vehicle-add-page').then((module) => module.VehicleAddPage),
      buildInputs: (detailId) => ({draftId: detailId ?? ''}),
    },
    {
      id: 'drafts',
      title: 'Drafts',
      loadComponent: () =>
        import('./drafts-page/drafts-page').then((module) => module.DraftsPage),
      nav: {
        label: 'Drafts',
        icon: 'assets/img/edit.png',
        order: 25,
      },
    },
    {
      id: 'damage-add',
      title: 'Damage Report',
      loadComponent: () =>
        import('./report-add-page/report-add-page').then((module) => module.ReportAddPage),
      inputs: {kind: 'damage'},
      buildInputs: (detailId) => ({draftId: detailId ?? ''}),
    },
    {
      id: 'inspection-add',
      title: 'Inspection Report',
      loadComponent: () =>
        import('./report-add-page/report-add-page').then((module) => module.ReportAddPage),
      inputs: {kind: 'inspection'},
      buildInputs: (detailId) => ({draftId: detailId ?? ''}),
    },
    {
      id: 'inspection-session',
      title: 'Inspection Session',
      loadComponent: () =>
        import('./inspection-session/inspection-session.page').then(
          (module) => module.InspectionSessionPage,
        ),
      buildInputs: (detailId) => ({draftId: detailId ?? ''}),
    },
    {
      id: 'vehicle-edit',
      title: 'Vehicle Edit',
      loadComponent: () =>
        import('./vehicle-edit-page/vehicle-edit-page').then((module) => module.VehicleEditPage),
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
