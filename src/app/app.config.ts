import { ImageLoaderConfig, IMAGE_LOADER } from '@angular/common';
import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, withHashLocation } from '@angular/router';

import { routes } from './app.routes';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { authInterceptor } from '@auth/interceptors/auth.interceptor';
import { authErrorInterceptor } from '@auth/interceptors/auth-error.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withHashLocation()), // Para el despliegue.
    // Identity loader for NgOptimizedImage: the API is not an image CDN, so no URL rewriting.
    { provide: IMAGE_LOADER, useValue: (config: ImageLoaderConfig) => config.src },
    provideHttpClient(  // permite realizar peticiones asyncronas hacia el servidor.
      withFetch(),
      withInterceptors([
        authInterceptor,      // Inyecta JWT solo en peticiones a nuestra API
        authErrorInterceptor, // 401 en la API -> logout + redirect a /auth/login
      ])
    ),
  ]
};
