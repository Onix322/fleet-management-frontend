import { definePlugin, SDK_VERSION } from '../../plugin-sdk';
import { DamageReportsPageComponent } from './damage-reports-page.component';
import { DamagesDashboardSectionComponent } from './components/damages-dashboard-section.component';
import { damageFeedContribution } from './damage-feed.provider';
import { damagesSummaryContribution } from './damages-summary.provider';

/**
 * Full plugin that owns the fleet-wide damage feed.
 *
 * Its only visual particularity is the nav placement: the page lives inside
 * the Reports submenu (`nav.group`), so the shell does not grow a sibling
 * top-level icon. Everything else — page, summary, dashboard section,
 * settings and the published damage feed — is a normal plugin contract.
 */
export const damagesPlugin = definePlugin({
  id: 'damages',
  name: 'Damages',
  version: '1.0.0',
  sdk: SDK_VERSION,
  description: 'Every damage reported across the fleet, with its photos and state.',
  dashboardSummary: 'custom',
  pages: [
    {
      id: 'overview',
      title: 'Damage Reports',
      component: DamageReportsPageComponent,
      nav: {
        label: 'Damages',
        icon: 'assets/img/damage.svg',
        order: 11,
        group: 'reports',
      },
    },
  ],
  requires: [],
  provides: [damagesSummaryContribution, damageFeedContribution],
  dashboard: [
    {
      id: 'damages-dashboard-section',
      order: 21,
      component: DamagesDashboardSectionComponent,
    },
  ],
  settings: {
    title: 'Damages',
    description: 'Configure the damage queue and its dashboard section.',
    fields: [
      {
        key: 'expandLatest',
        label: 'Expand the latest damage automatically',
        type: 'toggle',
        defaultValue: true,
      },
      {
        key: 'defaultStatus',
        label: 'Default status filter',
        type: 'select',
        defaultValue: 'all',
        options: [
          { label: 'All damages', value: 'all' },
          { label: 'New', value: 'NEW' },
          { label: 'Repaired', value: 'REPAIRED' },
        ],
      },
    ],
  },
});
