import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NavPillComponent } from '../nav-pill/nav-pill.component';
import { PluginRegistryService, ShellNavItem } from '../../../plugin-sdk';

const CORE_NAV: readonly ShellNavItem[] = [
  {
    id: 'settings',
    label: 'Settings',
    icon: 'assets/img/settings.png',
    link: '/settings',
    order: 1000,
  },
];

@Component({
  selector: 'app-sidebar',
  imports: [NavPillComponent, RouterLink, RouterLinkActive],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
})
export class SidebarComponent {
  private readonly registry = inject(PluginRegistryService);

  /** Every plugin page that opted into the nav, then Settings. */
  readonly navItems = computed<ShellNavItem[]>(() =>
    [...this.registry.navItems(), ...CORE_NAV].sort((a, b) => a.order - b.order),
  );
}
