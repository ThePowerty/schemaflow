import { afterNextRender, Component, ElementRef, input, output, viewChild } from '@angular/core';
import { Icon } from './icon.ts';

@Component({
  selector: 'sf-dialog',
  imports: [Icon],
  template: `
    <dialog #dialog aria-labelledby="dialog-title" (cancel)="$event.preventDefault(); closed.emit()">
      <div class="dialog-title"><h2 id="dialog-title">{{ title() }}</h2><button class="icon-button" type="button" [attr.aria-label]="closeLabel()" (click)="closed.emit()"><sf-icon name="x" /></button></div>
      <ng-content />
    </dialog>
  `,
})
export class Dialog {
  readonly title = input.required<string>();
  readonly closeLabel = input.required<string>();
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    const previous = document.activeElement;
    afterNextRender({ write: () => this.dialog().nativeElement.showModal() });
    this.restore = () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }

  private readonly restore: () => void;
  ngOnDestroy() { this.restore(); }
}
