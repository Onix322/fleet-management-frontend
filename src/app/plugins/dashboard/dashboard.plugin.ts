import { definePlugin, SDK_VERSION, SUMMARY_CAPABILITY } from '../../plugin-sdk';
import { DashboardPageComponent } from './dashboard-page.component';

export const dashboardPlugin = definePlugin({
  id: 'dashboard',
  name: 'Dashboard',
  version: '1.0.0',
  sdk: SDK_VERSION,
  description:
    'Main overview. Reads summaries published by the installed plugins through the platform summary capability.',
  dashboardSummary: 'none',
  pages: [
    {
      id: 'overview',
      title: 'Main Dashboard',
      component: DashboardPageComponent,
      nav: {
        label: 'Dashboard',
        icon: 'assets/img/dashboard-layout.png',
        order: 0,
      },
    },
  ],
  requires: [SUMMARY_CAPABILITY],
});
