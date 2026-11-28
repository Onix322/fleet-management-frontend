import { NgComponentOutlet } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { PluginRegistryService } from '../plugin-sdk';

/**
 * Resolves the plugin and page from the URL and renders the plugin's page
 * component inside the standard workspace shell.
 */
@Component({
  selector: 'app-plugin-page-host',
  imports: [NgComponentOutlet],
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
