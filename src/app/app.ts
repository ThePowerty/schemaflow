import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Preferences } from './core/preferences.ts';

@Component({ selector: 'sf-root', imports: [RouterOutlet], template: '<router-outlet />' })
export class App {
  constructor() { inject(Preferences); }
}
