import { definePlugin, SDK_VERSION } from '../../plugin-sdk';
import { ReportsPageComponent } from './inspection-report/reports-page.component';
import { DamageReportsPageComponent } from './damage-report/damage-reports-page.component';
import { ReportsDashboardSectionComponent } from './components/reports-dashboard-section.component';
import { reportsSummaryContribution } from './reports-summary.provider';

export const reportsPlugin = definePlugin({
  id: 'reports',
  name: 'Reports',
  version: '1.0.0',
  sdk: SDK_VERSION,
  description: 'Inspection reports, damage reports and report frequency.',
  dashboardSummary: 'custom',
  navGroup: {
    label: 'Reports',
    icon: 'assets/img/graph-report.png',
    order: 10,
  },
  pages: [
    {
      id: 'inspections',
      title: 'Inspection Reports',
      component: ReportsPageComponent,
      nav: {
        label: 'Inspections',
        icon: 'assets/img/inspection.svg',
        order: 10,
      },
    },
    {
      id: 'damages',
      title: 'Damage Reports',
      component: DamageReportsPageComponent,
      nav: {
        label: 'Damages',
        icon: 'assets/img/damage.svg',
        order: 11,
      },
    },
  ],
  requires: [],
  provides: [reportsSummaryContribution],
  dashboard: [
    {
      id: 'reports-dashboard-section',
      order: 20,
      component: ReportsDashboardSectionComponent,
    },
  ],
  settings: {
    title: 'Reports',
    description: 'Configure how reports are grouped and displayed.',
    fields: [
      {
        key: 'defaultFrequency',
        label: 'Default frequency',
        type: 'select',
        defaultValue: 'weekly',
        options: [
          { label: 'Daily', value: 'daily' },
          { label: 'Weekly', value: 'weekly' },
          { label: 'Monthly', value: 'monthly' },
        ],
      },
      {
        key: 'expandLatest',
        label: 'Expand the latest report automatically',
        type: 'toggle',
        defaultValue: true,
      },
    ],
  },
});
