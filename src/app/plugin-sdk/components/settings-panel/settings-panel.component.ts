import { Component, inject, input } from '@angular/core';
import { PluginSettingField, PluginSettingsContribution } from '../../plugin.models';
import { PluginSettingsService } from '../../plugin-settings.service';

/** Themed settings block contributed by a plugin. */
@Component({
  selector: 'app-plugin-settings-panel',
  templateUrl: './settings-panel.component.html',
  styleUrl: './settings-panel.component.css',
})
export class PluginSettingsPanelComponent {
  readonly pluginId = input.required<string>();
  readonly section = input.required<PluginSettingsContribution>();

  private readonly settings = inject(PluginSettingsService);

  checked(field: PluginSettingField): boolean {
    const fallback = field.defaultValue === true;
    return this.settings.get(this.pluginId(), field.key, fallback);
  }

  stringValue(field: PluginSettingField): string {
    const fallback = typeof field.defaultValue === 'string' ? field.defaultValue : '';
    return this.settings.get(this.pluginId(), field.key, fallback);
  }

  setChecked(field: PluginSettingField, event: Event): void {
    const input = event.target as HTMLInputElement;
    this.settings.set(this.pluginId(), field.key, input.checked);
  }

  setValue(field: PluginSettingField, event: Event): void {
    const input = event.target as HTMLInputElement | HTMLSelectElement;
    this.settings.set(this.pluginId(), field.key, input.value);
  }
}
