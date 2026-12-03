import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideFleetPlugins } from './plugin-sdk';
import { alertsPlugin } from './plugins/alerts/alerts.plugin';
import { damagesPlugin } from './plugins/damages/damages.plugin';
import { dashboardPlugin } from './plugins/dashboard/dashboard.plugin';
import { fleetPlugin } from './plugins/fleet/fleet.plugin';
import { reportsPlugin } from './plugins/reports/reports.plugin';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideFleetPlugins([dashboardPlugin, reportsPlugin, damagesPlugin, alertsPlugin, fleetPlugin]),
  ],
};
