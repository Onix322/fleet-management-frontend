/**
 * Fleet plugin SDK.
 *
 * Everything a plugin needs comes from this barrel: the plugin contract,
 * capabilities, the event bus, the runtime context, theming primitives and
 * the generic UI components.
 *
 * The SDK is domain-free: it never imports the application models. Plugins map
 * their own data to the small, local interfaces exported here (for example
 * `RowCell` and `ExpandableRowModel`) and the SDK only renders it.
 *
 * Plugin code should not import from anywhere else in the application, except
 * the domain models it owns.
 */

export * from './plugin.models';
export * from './provide-plugins';
export * from './plugin-registry.service';
export * from './plugin-settings.service';
export * from './theme.service';
export * from './lazy-data-store';

// Cross-plugin contracts
export * from './capability';
export * from './capability-registry.service';
export * from './summary';
export * from './damage-feed';
export * from './platform-bus';
export * from './plugin-context';
export * from './plugin-runtime.service';
export * from './sdk-version';

// Generic UI models
export * from './components/hero/hero.models';
export * from './components/row/row.models';
export * from './components/expandable-row/expandable-row.models';
export * from './components/image/image.models';
export * from './components/form/form.models';

// Generic UI components
export { AnimatedNumberComponent } from './components/animated-number/animated-number.component';
export { AnimateOnChangeDirective } from './directives/animate-on-change.directive';
export { CapsuleComponent } from './components/capsule/capsule.component';
export { PillComponent } from './components/pill/pill.component';
export { NavButtonComponent } from './components/nav-button/nav-button.component';
export { InputFieldComponent } from './components/input-field/input-field.component';
export { SelectFieldComponent } from './components/select-field/select-field.component';
export { FileFieldComponent } from './components/file-field/file-field.component';
export { HeroComponent } from './components/hero/hero.component';
export { SectionHeaderComponent } from './components/section-header/section-header.component';
export { StatItemComponent } from './components/stat-item/stat-item.component';
export { RowComponent } from './components/row/row.component';
export { ExpandableRowComponent } from './components/expandable-row/expandable-row.component';

export { ImageComponent } from './components/image/image.component';
export { MediaCarouselComponent } from './components/media-carousel/media-carousel.component';
export { PageHeaderComponent } from './components/page-header/page-header.component';
export { SkeletonComponent } from './components/skeleton/skeleton.component';
export { SkeletonRowComponent } from './components/skeleton-row/skeleton-row.component';
export { LoadingComponent } from './components/loading/loading.component';
export { ConfirmDialogComponent } from './components/confirm-dialog/confirm-dialog.component';
export { WidgetCardComponent } from './components/widget-card/widget-card.component';
export { WidgetStatComponent } from './components/widget-stat/widget-stat.component';
export { PluginWidgetGridComponent } from './components/widget-grid/widget-grid.component';
export { PluginSummaryCardComponent } from './components/summary-card/summary-card.component';
export { PluginSummaryGridComponent } from './components/summary-grid/summary-grid.component';
export { PluginDashboardComponent } from './components/plugin-dashboard/plugin-dashboard.component';
export { PluginSettingsPanelComponent } from './components/settings-panel/settings-panel.component';
