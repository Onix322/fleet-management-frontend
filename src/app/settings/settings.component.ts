import { Component, inject } from '@angular/core';
import {
  PageHeaderComponent,
  PluginRegistryService,
  PluginSettingsPanelComponent,
} from '../plugin-sdk';

@Component({
  selector: 'app-settings',
  imports: [PageHeaderComponent, PluginSettingsPanelComponent],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.css',
})
export class SettingsComponent {
  private readonly registry = inject(PluginRegistryService);
  readonly sections = this.registry.settingsSections;
}
