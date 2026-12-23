import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, HostListener, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import {
  NavButtonComponent,
  PillComponent,
  PluginRegistryService,
  ShellNavItem,
} from '../../../plugin-sdk';

@Component({
  selector: 'app-sidebar',
  imports: [NgTemplateOutlet, NavButtonComponent, PillComponent],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
})
export class SidebarComponent {
  private readonly registry = inject(PluginRegistryService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => this.router.url.split('?')[0]),
      startWith(this.router.url.split('?')[0]),
    ),
    { initialValue: this.router.url.split('?')[0] },
  );

  /** Every plugin page that opted into the nav. */
  readonly navItems = computed<ShellNavItem[]>(() =>
    [...this.registry.navItems()].sort((a, b) => a.order - b.order),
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
    // Route changes (including refresh) always start with the submenu closed.
    effect(() => {
      this.url();
      this.expandedGroupId.set(null);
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

  selectChild(): void {
    this.expandedGroupId.set(null);
  }

  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointerDown(event: PointerEvent): void {
    if (!this.expandedGroupId()) {
      return;
    }
    const target = event.target as Node | null;
    if (target && this.host.nativeElement.contains(target)) {
      return;
    }
    this.expandedGroupId.set(null);
  }

  private matches(url: string, link: string): boolean {
    return url === link || url.startsWith(`${link}/`);
  }
}
