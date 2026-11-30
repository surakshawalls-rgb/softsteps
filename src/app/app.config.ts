import { CatalogTitleStrategy } from './core/services/catalog-title-strategy';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, TitleStrategy } from '@angular/router';

import { routes } from './app.routes';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: TitleStrategy, useClass: CatalogTitleStrategy },
    provideRouter(routes), provideClientHydration(withEventReplay())
  ]
};
