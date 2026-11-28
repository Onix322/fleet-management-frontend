/**
 * Fleet plugin SDK.
 *
 * Everything a plugin needs comes from this barrel: the plugin contract,
 * capabilities, the event bus, the runtime context, theming primitives and
 * the shared domain models. Plugin code should not import from anywhere else
 * in the application.
 */

export * from './plugin.models';
export * from './provide-plugins';
export * from './plugin-registry.service';
export * from './plugin-settings.service';
export * from './lazy-data-store';

// Cross-plugin contracts
export * from './capability';
export * from './capability-registry.service';
export * from './summary';
export * from './platform-bus';
export * from './plugin-context';
export * from './plugin-runtime.service';
export * from './sdk-version';

export { AnimatedNumberComponent } from '../shared/components/animated-number/animated-number.component';
export { AnimateOnChangeDirective } from './directives/animate-on-change.directive';
export type { KpiItem } from '../shared/components/hero/hero.models';
export { CapsuleComponent } from '../shared/components/capsule/capsule.component';
export { NavPillComponent } from '../shared/components/nav-pill/nav-pill.component';
export { HeroComponent } from '../shared/components/hero/hero.component';
export { SectionHeaderComponent } from '../shared/components/section-header/section-header.component';
export { StatItemComponent } from '../shared/components/stat-item/stat-item.component';
export { AlertRowComponent } from '../shared/components/alert-row/alert-row.component';
export { FleetRowComponent } from '../shared/components/fleet-row/fleet-row.component';
export { ReportRowComponent } from '../shared/components/report-row/report-row.component';

export { MediaCarouselComponent } from './components/media-carousel/media-carousel.component';
export { PageHeaderComponent } from './components/page-header/page-header.component';
export { SkeletonComponent } from './components/skeleton/skeleton.component';
export { SkeletonRowComponent } from './components/skeleton-row/skeleton-row.component';
export { WidgetCardComponent } from './components/widget-card/widget-card.component';
export { WidgetStatComponent } from './components/widget-stat/widget-stat.component';
export { PluginWidgetGridComponent } from './components/widget-grid/widget-grid.component';
export { PluginSummaryCardComponent } from './components/summary-card/summary-card.component';
export { PluginSummaryGridComponent } from './components/summary-grid/summary-grid.component';
export { PluginDashboardComponent } from './components/plugin-dashboard/plugin-dashboard.component';
export { PluginSettingsPanelComponent } from './components/settings-panel/settings-panel.component';

export * from '../models/fleet.models';
