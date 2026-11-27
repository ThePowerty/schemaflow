import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withHashLocation } from '@angular/router';
import { App } from './app/app.ts';

void bootstrapApplication(App, {
  providers: [provideZonelessChangeDetection(), provideRouter([
    { path: '', pathMatch: 'full', loadComponent: () => import('./app/features/designer.ts').then(module => module.Designer) },
    { path: 'projects', loadComponent: () => import('./app/features/dashboard.ts').then(module => module.Dashboard) },
    { path: 'project/:id', loadComponent: () => import('./app/features/designer.ts').then(module => module.Designer) },
    { path: '**', redirectTo: 'projects' },
  ], withHashLocation())],
});
