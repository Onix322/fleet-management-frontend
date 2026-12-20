import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideFleetPlugins } from './plugin-sdk';
import { dashboardPlugin } from './plugins/dashboard/dashboard.plugin';
import { fleetPlugin } from './plugins/fleet/fleet.plugin';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    provideRouter(routes),
    provideFleetPlugins([dashboardPlugin, fleetPlugin]),
  ],
};
