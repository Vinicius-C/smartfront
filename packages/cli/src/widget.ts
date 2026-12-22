import type { Framework, PlannedFile } from './scaffold';
import { WIDGET_CSS } from './widgetStyles';

const settings = `// Customize the generated assistant here; edit smartfront.css for its appearance.
export const chatUi = {
  title: 'Smartfront assistant',
  launcherLabel: 'Ask Smartfront',
  theme: 'auto' as 'auto' | 'light' | 'dark',
};
`;

const react = `import { useEffect, useId, useRef, useState, type PropsWithChildren } from 'react';
import { SmartfrontProvider, SmartChatPanel } from '@smartfront/react';
import config from './smartfront.config';
import { chatUi } from './smartfront.ui';
import './smartfront.css';

export function Smartfront({ children }: PropsWithChildren) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const panel = useRef<HTMLElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLTextAreaElement>('textarea')?.focus();
  }, [open]);
  function close() { setOpen(false); launcher.current?.focus(); }
  return <SmartfrontProvider config={config}>
    {children}
    <aside className="smartfront-widget" data-theme={chatUi.theme}>
      <section id={panelId} ref={panel} className="smartfront-widget-window"
        hidden={!open} aria-label={chatUi.title}
        onKeyDown={(event) => {
          if (event.key === 'Escape' &&
            !(event.target as HTMLElement).closest('[aria-modal="true"]')) close();
        }}>
        <button type="button" className="smartfront-widget-close"
          aria-label="Close assistant" onClick={close}>
          <span aria-hidden="true">×</span>
        </button>
        <SmartChatPanel title={chatUi.title} theme={chatUi.theme} position="inline" />
        <p className="smartfront-widget-hint">Enter to send · Shift + Enter for a new line</p>
      </section>
      <button type="button" ref={launcher} className="smartfront-widget-launcher"
        aria-expanded={open} aria-controls={panelId}
        onClick={() => open ? close() : setOpen(true)}>
        <span className="smartfront-widget-mark" aria-hidden="true">✦</span>
        {chatUi.launcherLabel}
      </button>
    </aside>
  </SmartfrontProvider>;
}
`;

const vue = `import { defineComponent, h, nextTick, ref, useId, watch } from 'vue';
import { SmartChatPanel } from '@smartfront/vue';
import { chatUi } from './smartfront.ui';

export default defineComponent({
  name: 'SmartfrontChat',
  setup() {
    const open = ref(false);
    const panelId = useId();
    const panel = ref<HTMLElement>();
    const launcher = ref<HTMLButtonElement>();
    watch(open, async (visible) => {
      if (!visible) return;
      await nextTick();
      panel.value?.querySelector<HTMLTextAreaElement>('textarea')?.focus();
    });
    function close() { open.value = false; launcher.value?.focus(); }
    return () => h('aside', { class: 'smartfront-widget', 'data-theme': chatUi.theme }, [
      h('section', {
        id: panelId, ref: panel, class: 'smartfront-widget-window',
        hidden: !open.value, 'aria-label': chatUi.title,
        onKeydown: (event: KeyboardEvent) => {
          if (event.key === 'Escape' &&
            !(event.target as HTMLElement).closest('[aria-modal="true"]')) close();
        },
      }, [
        h('button', { type: 'button', class: 'smartfront-widget-close',
          'aria-label': 'Close assistant', onClick: close },
          h('span', { 'aria-hidden': 'true' }, '×')),
        h(SmartChatPanel, { title: chatUi.title, theme: chatUi.theme, position: 'inline' }),
        h('p', { class: 'smartfront-widget-hint' },
          'Enter to send · Shift + Enter for a new line'),
      ]),
      h('button', { type: 'button', ref: launcher, class: 'smartfront-widget-launcher',
        'aria-expanded': open.value, 'aria-controls': panelId,
        onClick: () => open.value ? close() : open.value = true }, [
        h('span', { class: 'smartfront-widget-mark', 'aria-hidden': 'true' }, '✦'),
        chatUi.launcherLabel,
      ]),
    ]);
  },
});
`;

const angular = `import {
  Component, ElementRef, Injector, ViewChild, ViewEncapsulation,
  afterNextRender, inject, signal,
} from '@angular/core';
import { SmartChatPanel } from '@smartfront/angular';
import { chatUi } from './smartfront.ui';

@Component({
  selector: 'smartfront-integration', standalone: true, imports: [SmartChatPanel],
  encapsulation: ViewEncapsulation.None, styleUrls: ['./smartfront.css'],
  template: \`
    <aside class="smartfront-widget" [attr.data-theme]="ui.theme">
      <section #panel id="smartfront-chat" class="smartfront-widget-window"
        [hidden]="!open()" [attr.aria-label]="ui.title" (keydown)="key($event)">
        <button type="button" class="smartfront-widget-close"
          aria-label="Close assistant" (click)="close()">
          <span aria-hidden="true">×</span>
        </button>
        <smart-chat-panel [title]="ui.title" [theme]="ui.theme" position="inline" />
        <p class="smartfront-widget-hint">Enter to send · Shift + Enter for a new line</p>
      </section>
      <button #launcher type="button" class="smartfront-widget-launcher"
        [attr.aria-expanded]="open()" aria-controls="smartfront-chat" (click)="toggle()">
        <span class="smartfront-widget-mark" aria-hidden="true">✦</span>
        {{ ui.launcherLabel }}
      </button>
    </aside>
  \`,
})
export class SmartfrontIntegration {
  readonly ui = chatUi;
  readonly open = signal(false);
  private readonly injector = inject(Injector);
  @ViewChild('panel') panel?: ElementRef<HTMLElement>;
  @ViewChild('launcher') launcher?: ElementRef<HTMLButtonElement>;
  close(): void { this.open.set(false); this.launcher?.nativeElement.focus(); }
  toggle(): void {
    if (this.open()) { this.close(); return; }
    this.open.set(true);
    afterNextRender(() =>
      this.panel?.nativeElement.querySelector<HTMLTextAreaElement>('textarea')?.focus(),
      { injector: this.injector });
  }
  key(event: KeyboardEvent): void {
    if (event.key === 'Escape' &&
      !(event.target as HTMLElement).closest('[aria-modal="true"]')) this.close();
  }
}
`;

export function widgetFiles(framework: Framework): PlannedFile[] {
  const integrations: Record<Framework, [string, string]> = {
    react: ['Smartfront.tsx', react],
    vue: ['SmartfrontChat.vue', `<script lang="ts">\n${vue}</script>\n<style src="./smartfront.css"></style>\n`],
    angular: ['smartfront.component.ts', angular],
  };
  const [name, content] = integrations[framework];
  return [
    { path: `src/smartfront/${name}`, content },
    { path: 'src/smartfront/smartfront.ui.ts', content: settings },
    { path: 'src/smartfront/smartfront.css', content: WIDGET_CSS },
  ];
}
