import { Component, effect, ElementRef, input, OnDestroy, output, signal, viewChild } from '@angular/core';
import type { editor } from 'monaco-editor';

interface AmdLoader {
  (modules: string[], loaded: () => void, failed: () => void): void;
  config(options: { paths: { vs: string } }): void;
}
type MonacoWindow = Window & { require?: AmdLoader; monaco?: { editor: typeof editor } };
let loading: Promise<typeof editor> | undefined;

function loadMonaco() {
  loading ??= new Promise<typeof editor>((resolve, reject) => {
    const scope = window as MonacoWindow;
    const script = document.createElement('script');
    const vs = new URL('monaco/vs/', document.baseURI).href.replace(/\/$/, '');
    script.src = vs + '/loader.js';
    script.onerror = () => { script.remove(); reject(); };
    script.onload = () => {
      if (!scope.require) { reject(); return; }
      scope.require.config({ paths: { vs } });
      scope.require(['vs/editor/editor.main'], () => {
        if (scope.monaco) resolve(scope.monaco.editor);
        else reject();
      }, reject);
    };
    document.head.append(script);
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}

@Component({
  selector: 'sf-monaco',
  template: `
    <div #host class="monaco-host" [class.monaco-hidden]="!ready()"></div>
    @if (!ready()) {
      <textarea [attr.aria-label]="label()" [value]="value()" (input)="changed.emit($any($event.target).value)"></textarea>
      @if (failed()) { <span role="status" class="editor-fallback">{{ fallback() }}</span> }
    }
  `,
  styles: ':host{display:block;position:relative;height:100%;min-height:0}.monaco-host,textarea{width:100%;height:100%}.monaco-hidden{position:absolute;visibility:hidden}textarea{border:0;padding:12px;font-family:var(--mono);resize:none}.editor-fallback{position:absolute;bottom:4px;right:12px;background:var(--panel);padding:4px}',
})
export class Monaco implements OnDestroy {
  readonly value = input.required<string>();
  readonly theme = input.required<string>();
  readonly label = input.required<string>();
  readonly fallback = input.required<string>();
  readonly changed = output<string>();
  readonly ready = signal(false);
  readonly failed = signal(false);
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private instance?: editor.IStandaloneCodeEditor;
  private api?: typeof editor;
  private destroyed = false;

  constructor() {
    effect(() => {
      const host = this.host()?.nativeElement;
      if (host && !this.instance) {
        void loadMonaco().then(api => {
          if (this.destroyed || this.instance) return;
          this.api = api;
          this.instance = api.create(host, {
            value: this.value(), language: 'sql', theme: this.theme() === 'dark' ? 'vs-dark' : 'vs',
            automaticLayout: true, minimap: { enabled: false }, fontFamily: 'JetBrains Mono',
            fontSize: 12, scrollBeyondLastLine: false, ariaLabel: this.label(),
            wordBasedSuggestions: 'currentDocument',
          });
          this.instance.onDidChangeModelContent(() => this.changed.emit(this.instance!.getValue()));
          this.ready.set(true);
        }).catch(() => { if (!this.destroyed) this.failed.set(true); });
      }
    });
    effect(() => {
      const theme = this.theme();
      const label = this.label();
      if (!this.ready()) return;
      this.api?.setTheme(theme === 'dark' ? 'vs-dark' : 'vs');
      this.instance?.updateOptions({ ariaLabel: label });
    });
  }

  ngOnDestroy() {
    this.destroyed = true;
    const model = this.instance?.getModel();
    this.instance?.dispose();
    model?.dispose();
  }
}
