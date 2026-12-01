import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import {
  NavButtonComponent,
  NavPillComponent,
  PluginRegistryService,
  ShellNavItem,
} from '../../../plugin-sdk';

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
  imports: [NgTemplateOutlet, NavButtonComponent, NavPillComponent],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
})
export class SidebarComponent {
  private readonly registry = inject(PluginRegistryService);
  private readonly router = inject(Router);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => this.router.url.split('?')[0]),
      startWith(this.router.url.split('?')[0]),
    ),
    { initialValue: this.router.url.split('?')[0] },
  );

  /** Every plugin page that opted into the nav, then Settings. */
  readonly navItems = computed<ShellNavItem[]>(() =>
    [...this.registry.navItems(), ...CORE_NAV].sort((a, b) => a.order - b.order),
  );

  /** Open group on the desktop rail and on the phone sub-pill. */
  readonly expandedGroupId = signal<string | null>(null);

  readonly expandedGroup = computed<ShellNavItem | null>(() => {
    const id = this.expandedGroupId();
    if (!id) {
      return null;
    }

    return this.navItems().find((item) => item.id === id && (item.children?.length ?? 0) > 0) ?? null;
  });

  constructor() {
    // Entering a grouped route opens its submenu, so the active child is
    // visible even when the user arrived from a link instead of the nav.
    effect(() => {
      const url = this.url();
      const group = this.navItems().find((item) =>
        item.children?.some((child) => this.matches(url, child.link)),
      );

      // Open the group of the current route and close any other, so the
      // phone sub-pill never floats over an unrelated page.
      this.expandedGroupId.set(group?.id ?? null);
    });
  }

  isExpanded(item: ShellNavItem): boolean {
    return this.expandedGroupId() === item.id;
  }

  isGroupActive(item: ShellNavItem): boolean {
    const url = this.url();
    return item.children?.some((child) => this.matches(url, child.link)) ?? false;
  }

  toggleGroup(item: ShellNavItem): void {
    this.expandedGroupId.update((id) => (id === item.id ? null : item.id));
  }

  private matches(url: string, link: string): boolean {
    return url === link || url.startsWith(`${link}/`);
  }
}
