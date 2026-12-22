import { Directive, DestroyRef, ElementRef, inject, type OnInit } from '@angular/core';
import { focusModal, trapModalFocus } from '@smartfront/ui';
@Directive({ selector: '[smartfrontModalFocus]', standalone: true, host: { '(keydown)': 'trap($event)' } })
export class ModalFocus implements OnInit {
  private element = inject<ElementRef<HTMLElement>>(ElementRef);
  private owner = inject(DestroyRef);
  ngOnInit(): void { if (typeof document !== 'undefined') this.owner.onDestroy(focusModal(this.element.nativeElement)); }
  trap(event: KeyboardEvent): void { trapModalFocus(event); }
}
