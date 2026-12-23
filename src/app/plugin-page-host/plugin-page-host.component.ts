import { NgComponentOutlet } from '@angular/common';
import { Component, Type, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { LoadingComponent, PluginRegistryService } from '../plugin-sdk';

/**
 * Resolves the plugin and page from the URL and renders the plugin's page
 * component inside the standard workspace shell.
 */
@Component({
  selector: 'app-plugin-page-host',
  imports: [NgComponentOutlet, LoadingComponent],
  templateUrl: './plugin-page-host.component.html',
  styleUrl: './plugin-page-host.component.css',
})
export class PluginPageHostComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly registry = inject(PluginRegistryService);
  private readonly params = toSignal(this.route.paramMap);

  readonly page = computed(() => {
    const params = this.params();
    return this.registry.getPage(params?.get('pluginId') ?? '', params?.get('pageId'));
  });

  readonly component = signal<Type<unknown> | null>(null);
  readonly loading = signal(false);

  constructor() {
    effect((onCleanup) => {
      const page = this.page();
      if (!page) {
        this.loading.set(false);
        this.component.set(null);
        return;
      }
      if (page.component) {
        this.loading.set(false);
        this.component.set(page.component);
        return;
      }
      const loader = page.loadComponent;
      if (!loader) {
        this.loading.set(false);
        this.component.set(null);
        return;
      }

      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      this.component.set(null);
      this.loading.set(true);
      void loader().then(
        (component) => {
          if (!cancelled) {
            this.component.set(component);
            this.loading.set(false);
          }
        },
        (error: unknown) => {
          if (!cancelled) {
            this.loading.set(false);
            this.component.set(null);
            console.error('[plugin-page-host] Failed to load page component', error);
          }
        },
      );
    });
  }

  readonly inputs = computed<Record<string, unknown>>(() => {
    const page = this.page();
    if (!page) {
      return {};
    }

    const detailId = this.params()?.get('detailId') ?? null;
    return {
      ...(page.inputs ?? {}),
      ...(page.buildInputs?.(detailId) ?? {}),
    };
  });
}
