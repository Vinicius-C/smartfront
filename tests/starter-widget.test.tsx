// @vitest-environment jsdom
import 'zone.js';
import '@angular/compiler';
import { type ComponentType, type PropsWithChildren } from 'react';
import { render, fireEvent, act } from '@testing-library/react';
import { createVNode, nextTick, type Component } from 'vue';
import { mount } from '@vue/test-utils';
import { type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrowserDynamicTestingModule, platformBrowserDynamicTesting } from '@angular/platform-browser-dynamic/testing';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Smartfront as VuePlugin } from '@smartfront/vue';
import { provideSmartfront } from '@smartfront/angular';
import type { SmartfrontConfig } from '@smartfront/core';
import { starterFixture } from './starter-fixture';
import type { Framework } from '../packages/cli/src/scaffold';

TestBed.initTestEnvironment(BrowserDynamicTestingModule, platformBrowserDynamicTesting());
const fixtures = new Map<Framework, string>();
const load = (path: string): Promise<Record<string, unknown>> => import(pathToFileURL(path).href);
beforeAll(() => {
  for (const framework of ['react', 'vue', 'angular'] as const) fixtures.set(framework, starterFixture(framework));
}, 30_000);
afterEach(() => { vi.unstubAllGlobals(); TestBed.resetTestingModule(); });

async function mountStarter(framework: Framework) {
  const dir = fixtures.get(framework)!;
  const base = resolve(dir, framework === 'angular' ? 'compiled' : 'src/smartfront');
  const { default: config } = await load(resolve(base, 'smartfront.config.js')) as { default: SmartfrontConfig };
  if (framework === 'react') {
    const { Smartfront } = await load(resolve(base, 'Smartfront.js')) as { Smartfront: ComponentType<PropsWithChildren> };
    const view = render(<Smartfront><p>Application stays visible</p></Smartfront>);
    return { root: view.container, flush: async () => { await act(async () => {}); }, dispose: () => view.unmount() };
  }
  if (framework === 'vue') {
    const { default: widget } = await load(resolve(base, 'SmartfrontChat.js')) as { default: Component };
    const view = mount(createVNode(widget), { attachTo: document.body, global: { plugins: [[VuePlugin, config]] } });
    return { root: view.element as HTMLElement, flush: async () => { await nextTick(); }, dispose: () => view.unmount() };
  }
  const { SmartfrontIntegration } = await load(resolve(base, 'smartfront.component.js')) as { SmartfrontIntegration: Type<unknown> };
  TestBed.configureTestingModule({ imports: [SmartfrontIntegration], providers: [provideSmartfront(config)] });
  const view = TestBed.createComponent(SmartfrontIntegration); view.detectChanges();
  return { root: view.nativeElement as HTMLElement, flush: async () => { view.detectChanges(); await Promise.resolve(); view.detectChanges(); }, dispose: () => view.destroy() };
}

it.each(['react', 'vue', 'angular'] as const)('opens, preserves a draft and sends with the generated %s starter', async (framework) => {
  const request = vi.fn(async () => new Response(JSON.stringify({
    protocolVersion: 1, intent: 'question', reply: 'You are ready to go.', actions: [], pending: null,
  }), { headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', request);
  const view = await mountStarter(framework);
  try {
    const launcher = view.root.querySelector<HTMLButtonElement>('.smartfront-widget-launcher')!;
    const panel = view.root.querySelector<HTMLElement>('.smartfront-widget-window')!;
    expect(panel.hidden).toBe(true); expect(launcher.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(launcher); await view.flush();
    expect(panel.hidden).toBe(false);
    const input = panel.querySelector<HTMLTextAreaElement>('textarea')!;
    expect(document.activeElement).toBe(input);
    expect(panel.textContent).toContain('What time is it?');
    fireEvent.input(input, { target: { value: 'Keep this draft' } });
    fireEvent.change(input, { target: { value: 'Keep this draft' } }); await view.flush();
    fireEvent.keyDown(input, { key: 'Escape' }); await view.flush();
    expect(panel.hidden).toBe(true); expect(document.activeElement).toBe(launcher);
    fireEvent.click(launcher); await view.flush();
    expect(input.value).toBe('Keep this draft');
    fireEvent.submit(input.closest('form')!);
    await vi.waitFor(async () => { await view.flush(); expect(panel.textContent).toContain('You are ready to go.'); });
    expect(request).toHaveBeenCalledOnce();
    fireEvent.click(panel.querySelector<HTMLButtonElement>('[aria-label="Close assistant"]')!); await view.flush();
    fireEvent.click(launcher); await view.flush();
    expect(panel.textContent).toContain('You are ready to go.');
  } finally { view.dispose(); }
});
