import { Injectable, effect, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class Preferences {
  readonly language = signal<'es' | 'en'>(this.get('language') === 'en' ? 'en' : 'es');
  readonly theme = signal<'dark' | 'light'>(this.get('theme') === 'light' ? 'light' : 'dark');

  constructor() {
    effect(() => {
      document.documentElement.lang = this.language();
      document.documentElement.dataset['theme'] = this.theme();
      try {
        localStorage.setItem('schemaflow.language', this.language());
        localStorage.setItem('schemaflow.theme', this.theme());
      } catch {
        // Session preferences remain available when localStorage is disabled.
      }
    });
  }

  text = (es: string, en: string) => this.language() === 'es' ? es : en;

  private get(key: string) {
    try {
      return localStorage.getItem('schemaflow.' + key);
    } catch {
      return null;
    }
  }
}
