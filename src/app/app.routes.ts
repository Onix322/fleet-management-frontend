import { Routes } from '@angular/router';
import { PluginPageHostComponent } from './plugin-page-host/plugin-page-host.component';

export const routes: Routes = [
  { path: '', redirectTo: '/plugins/dashboard', pathMatch: 'full' },
  { path: 'plugins/:pluginId', component: PluginPageHostComponent },
  { path: 'plugins/:pluginId/:pageId', component: PluginPageHostComponent },
  { path: 'plugins/:pluginId/:pageId/:detailId', component: PluginPageHostComponent },
  { path: '**', redirectTo: '/plugins/dashboard' },
];
