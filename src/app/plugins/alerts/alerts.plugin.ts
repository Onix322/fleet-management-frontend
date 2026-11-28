import { definePlugin, SDK_VERSION } from '../../plugin-sdk';
import { AlertsPageComponent } from './alerts-page.component';
import { AlertsDashboardSectionComponent } from './components/alerts-dashboard-section.component';
import { alertsSummaryContribution } from './alerts-summary.provider';

export const alertsPlugin = definePlugin({
  id: 'alerts',
  name: 'Alerts',
  version: '1.0.0',
  sdk: SDK_VERSION,
  description: 'Vehicle alerts such as expiring TUV and new damages.',
  dashboardSummary: 'custom',
  pages: [
    {
      id: 'overview',
      title: 'Alerts',
      component: AlertsPageComponent,
      nav: {
        label: 'Alerts',
        icon: 'assets/img/notifications.png',
        order: 20,
      },
    },
  ],
  requires: [],
  provides: [alertsSummaryContribution],
  dashboard: [
    {
      id: 'alerts-dashboard-section',
      order: 10,
      component: AlertsDashboardSectionComponent,
    },
  ],
  settings: {
    title: 'Alerts',
    description: 'Choose which alerts the dashboard should surface.',
    fields: [
      {
        key: 'enableNotifications',
        label: 'Enable alert notifications',
        type: 'toggle',
        defaultValue: true,
      },
      {
        key: 'severity',
        label: 'Minimum severity',
        type: 'select',
        defaultValue: 'all',
        options: [
          { label: 'All alerts', value: 'all' },
          { label: 'Damages only', value: 'damage' },
          { label: 'Expiring TUV only', value: 'tuv' },
        ],
      },
    ],
  },
});
