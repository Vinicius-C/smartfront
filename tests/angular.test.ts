// @vitest-environment jsdom
import 'zone.js';
import '@angular/compiler';
import { Component, Injectable, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrowserDynamicTestingModule, platformBrowserDynamicTesting } from '@angular/platform-browser-dynamic/testing';
import { afterEach, expect, it, vi } from 'vitest';
import { SmartClient, defineSmartModule } from '../packages/core/src';
import { provideSmartfront, SmartfrontService, SmartChat, SmartChatPanel } from '@smartfront/angular';
import { action, answer, until } from './helpers';
import { formModule, formResponse } from './form-fixture';
import { debugRounds } from './diagnostics';
import { BoardView } from '../demo/kanban-angular/src/BoardView';
import { TaskEditor } from '../demo/kanban-angular/src/TaskEditor';
import { seedBoard } from '../demo/demo-shared/board';
import { App as KanbanApp } from '../demo/kanban-angular/src/App';
TestBed.initTestEnvironment(BrowserDynamicTestingModule, platformBrowserDynamicTesting());
afterEach(() => TestBed.resetTestingModule());
@Component({ standalone: true, imports: [SmartChatPanel], template: '<smart-chat-panel />' })
class ConversationApp {
  constructor() {
    inject(SmartfrontService).operation('inspect', (_args, _from, execution) => {
      execution?.chat.appendAnswer('From Angular', { data: { count: 3 } }); execution?.chat.provideData('selected', { count: 3 });
    }, { description: 'Inspect', params: {} });
  }
}
it('lets Angular operations append visible answers/data without another request', async () => {
  const transport = vi.fn(async () => ({ ...answer([action('inspect')]), local: true })); const client = new SmartClient({ endpoint: '/', transport });
  TestBed.configureTestingModule({ imports: [ConversationApp], providers: [provideSmartfront({ client })] });
  const fixture = TestBed.createComponent(ConversationApp); fixture.detectChanges(); await client.send('inspect'); fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('From Angular'); expect(fixture.nativeElement.textContent).toContain('"count": 3');
  expect(client.getState().conversationData.selected).toEqual({ count: 3 }); expect(transport).toHaveBeenCalledTimes(1); fixture.destroy(); client.destroy();
});
it('renders SmartChat as an unstyled customizable input and emits value, send and behavior events', async () => {
  let resolve!: (response: ReturnType<typeof answer>) => void;
  const transport = vi.fn(() => new Promise<ReturnType<typeof answer>>((done) => { resolve = done; }));
  const client = new SmartClient({ endpoint: '/', transport }); TestBed.configureTestingModule({ imports: [SmartChat] });
  const fixture = TestBed.createComponent(SmartChat); fixture.componentRef.setInput('client', client);
  fixture.componentRef.setInput('value', 'hello'); fixture.componentRef.setInput('inputClass', 'my-input');
  fixture.componentRef.setInput('inputStyle', { color: 'red' }); fixture.detectChanges();
  const input = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
  expect(fixture.nativeElement.children).toHaveLength(1); expect(input.className).toBe('my-input'); expect(input.style.color).toBe('red');
  const sent = vi.fn(); const changed = vi.fn(); const events = vi.fn(); fixture.componentInstance.sent.subscribe(sent);
  fixture.componentInstance.valueChange.subscribe(changed); fixture.componentInstance.chatEvent.subscribe(events);
  input.dispatchEvent(new FocusEvent('focus')); expect(client.getState().contextEstimate).not.toBeNull();
  input.value = 'custom'; input.dispatchEvent(new Event('input')); expect(changed).toHaveBeenCalledWith('custom');
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true })); expect(transport).not.toHaveBeenCalled();
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); fixture.detectChanges();
  expect(sent).toHaveBeenCalledExactlyOnceWith('custom'); expect(input.disabled).toBe(true); expect(events).toHaveBeenCalled();
  resolve(answer()); await until(() => !client.getState().busy); fixture.detectChanges(); expect(input.disabled).toBe(false); expect(input.value).toBe('');
  fixture.destroy(); client.destroy();
});
@Component({ standalone: true, template: '<input #prompt aria-label="Own input" /><button (click)="smart.chat.send(prompt.value)">My send</button><output>{{ smart.state().items.length }}</output>' })
class CustomChatApp { readonly smart = inject(SmartfrontService); }
it('exposes all headless commands through the Angular service for fully developer-owned UI', async () => {
  const client = new SmartClient({ endpoint: '/', transport: async () => answer() });
  TestBed.configureTestingModule({ imports: [CustomChatApp], providers: [provideSmartfront({ client })] });
  const fixture = TestBed.createComponent(CustomChatApp); fixture.detectChanges();
  fixture.nativeElement.querySelector('input').value = 'hello'; fixture.nativeElement.querySelector('button').click();
  await until(() => !client.getState().busy); fixture.detectChanges(); expect(fixture.nativeElement.querySelector('output').textContent).toBe('2');
  expect(typeof fixture.componentInstance.smart.chat.submitParameters).toBe('function'); fixture.destroy(); client.destroy();
});
it('shows context size, request progress and provider accounting without enabling debug', async () => {
  let resolve!: (response: ReturnType<typeof answer>) => void;
  const client = new SmartClient({ endpoint: '/', contextWarningTokens: 50, transport: () => new Promise((done) => { resolve = done; }) });
  client.registerContext('catalog', () => ({ records: 'x'.repeat(1000) }));
  TestBed.configureTestingModule({ imports: [SmartChatPanel], providers: [provideSmartfront({ client })] });
  const fixture = TestBed.createComponent(SmartChatPanel); fixture.detectChanges(); client.previewContext(); fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('Large context can increase');
  const turn = client.send('hello'); fixture.detectChanges(); expect(fixture.nativeElement.querySelector('.sf-thinking-spinner')).toBeTruthy();
  expect(fixture.nativeElement.textContent).toContain('Waiting for response');
  resolve({ ...answer(), usage: { llmCalls: 1, inputTokens: 123, outputTokens: 12, cost: 0.001, context: { sent: ['catalog'], omitted: [], truncated: false } } });
  await turn; fixture.detectChanges(); expect(fixture.nativeElement.querySelector('.sf-thinking-spinner')).toBeNull();
  expect(fixture.nativeElement.textContent).toContain('Model cost 0.001000 credits');
  fixture.destroy(); client.destroy();
});
@Component({ standalone: true, template: '' })
class OriginApp {
  readonly received: Array<{ count: number; calledBySmartFront: boolean }> = [];
  constructor() {
    inject(SmartfrontService).operation('origin', ({ count }, calledBySmartFront = false) => {
      this.received.push({ count, calledBySmartFront });
    }, { description: 'Origin', params: { count: { type: 'integer' } } });
  }
}
it('passes calledBySmartFront through Angular service registration', async () => {
  const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([action('origin', { count: 4 })]), local: true }) });
  TestBed.configureTestingModule({ imports: [OriginApp], providers: [provideSmartfront({ client })] });
  const fixture = TestBed.createComponent(OriginApp); await client.send('origin');
  expect(fixture.componentInstance.received).toEqual([{ count: 4, calledBySmartFront: true }]); fixture.destroy(); client.destroy();
});
it('renders standalone typed parameter controls and submits locally through the shared executor', async () => {
  const run = vi.fn(() => ({ saved: true })); const transport = vi.fn(async () => formResponse());
  const client = new SmartClient({ endpoint: '/', modules: [formModule(run)], transport });
  TestBed.configureTestingModule({ imports: [SmartChatPanel], providers: [provideSmartfront({ client })] });
  const fixture = TestBed.createComponent(SmartChatPanel); fixture.detectChanges(); await client.send('create'); fixture.detectChanges();
  const form = fixture.nativeElement.querySelector('form[aria-label="Parameters for create"]') as HTMLFormElement;
  const control = (name: string) => form.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  expect(control('title').required).toBe(true); expect(control('count').step).toBe('1'); expect(control('cost').required).toBe(false);
  expect(control('date').type).toBe('date'); expect(control('notes').tagName).toBe('TEXTAREA');
  const enter = (name: string, value: string, event = 'input') => { control(name).value = value; control(name).dispatchEvent(new Event(event)); };
  enter('title', 'From Angular'); enter('count', '5'); enter('approved', 'false', 'change'); enter('tags', 'a,b');
  control('enabled').checked = true; control('enabled').dispatchEvent(new Event('change'));
  const ids = form.querySelector<HTMLSelectElement>('[name="ids"]')!; ids.options[0].selected = true; ids.dispatchEvent(new Event('change'));
  form.dispatchEvent(new Event('submit', { cancelable: true })); await until(() => !client.getState().busy); fixture.detectChanges();
  expect(run).toHaveBeenCalledWith({ title: 'From Angular', count: 5, column: 'todo', approved: false, tags: ['a', 'b'], enabled: true, ids: ['A'] }, true, expect.objectContaining({ chat: expect.any(Object) }));
  expect(transport).toHaveBeenCalledTimes(1); expect(fixture.nativeElement.textContent).toContain('"saved": true'); fixture.destroy(); client.destroy();
});
it('runs the declarative module through the actual Angular Kanban component bridge', async () => {
  const client = new SmartClient({ endpoint: '/', transport: async () => answer([action('moveTask', { taskId: 'T-4', column: 'done' })]) });
  TestBed.configureTestingModule({ imports: [KanbanApp], providers: [provideSmartfront({ client })] });
  const fixture = TestBed.createComponent(KanbanApp); fixture.componentInstance.board.set(seedBoard()); fixture.detectChanges();
  await client.send('Move T-4 to done'); fixture.detectChanges(); expect(fixture.componentInstance.tasks().find((task) => task.id === 'T-4')?.column).toBe('done');
  expect(fixture.nativeElement.querySelector('[aria-label="Move T-4"]').value).toBe('done'); fixture.destroy();
  expect(client.registry.getAvailableOperations()).toEqual([]); client.destroy();
});
@Injectable()
class CounterService {
  readonly count = signal(0);
  async increment(): Promise<void> { this.count.update((value) => value + 1); }
}
it('resolves module factories in DI, reuses services/signals and cleans modules with DestroyRef', async () => {
  const client = new SmartClient({ endpoint: '/', transport: async () => answer([action('increment')]) });
  TestBed.configureTestingModule({ imports: [SmartChatPanel], providers: [CounterService, provideSmartfront(() => ({ client, modules: [() => {
    const counter = inject(CounterService);
    return defineSmartModule({ name: 'counter', actions: { increment: { description: 'Increment', execute: () => counter.increment() } }, contexts: { counter: { get: () => ({ count: counter.count() }) } } });
  }] }))] });
  const fixture = TestBed.createComponent(SmartChatPanel); fixture.detectChanges(); const counter = TestBed.inject(CounterService);
  await client.send('increment'); expect(counter.count()).toBe(1); expect(client.registry.snapshotContext()).toEqual({ counter: { count: 1 } });
  TestBed.resetTestingModule(); expect(client.registry.getAvailableOperations()).toEqual([]); expect(client.registry.snapshotContext()).toEqual({});
  await client.send('alive'); client.destroy();
});
@Component({ standalone: true, imports: [SmartChatPanel], template: '<span>{{ count() }}</span><smart-chat-panel [voice]="true" />' })
class TestApp {
  readonly count = signal(1); readonly smart = inject(SmartfrontService);
  constructor() { this.smart.context('count', () => this.count()); this.smart.operation('increment', () => this.count.update((value) => value + 1), { description: 'Increment' }); }
}
it('injects the service and synchronizes Angular Signals with core state', async () => {
  const client = new SmartClient({ endpoint: '/chat', transport: async () => answer([action('increment')]) });
  TestBed.configureTestingModule({ imports: [TestApp], providers: [provideSmartfront({ client })] }); const fixture = TestBed.createComponent(TestApp); fixture.detectChanges();
  await client.send('increment'); fixture.detectChanges(); expect(fixture.componentInstance.count()).toBe(2); expect(client.registry.snapshotContext()).toEqual({ count: 2 });
  expect(fixture.nativeElement.textContent).toContain('Done'); expect(fixture.nativeElement.querySelector('[aria-label="Voice input"]').disabled).toBe(true);
  fixture.destroy(); expect(client.registry.getAvailableOperations()).toEqual([]); expect(client.registry.snapshotContext()).toEqual({}); client.destroy();
});
it('keeps external clients alive and destroys clients owned by the injector', async () => {
  TestBed.configureTestingModule({ providers: [provideSmartfront({ endpoint: '/chat', transport: async () => answer() })] });
  const service = TestBed.inject(SmartfrontService); await service.client.send('hello'); expect(service.state().busy).toBe(false);
  TestBed.resetTestingModule(); await expect(service.client.send('later')).rejects.toThrow('destroyed');
});
it('renders dangerous previews and requires typed confirmation', async () => {
  const client = new SmartClient({ endpoint: '/chat', transport: async () => answer([action('delete')]) }); const run = vi.fn();
  client.registerOperation('delete', run, { description: 'Delete', danger: { wait: 0, word: 'delete' }, preview: () => 'Delete T-1' });
  TestBed.configureTestingModule({ imports: [SmartChatPanel], providers: [provideSmartfront({ client })] }); const fixture = TestBed.createComponent(SmartChatPanel); fixture.detectChanges();
  const pending = client.send('delete'); await Promise.resolve(); await Promise.resolve(); fixture.detectChanges();
  const dialog = fixture.nativeElement.querySelector('[role="alertdialog"]'); expect(dialog.textContent).toContain('Delete T-1'); expect(run).not.toHaveBeenCalled();
  fixture.componentInstance.typed.set('delete'); fixture.componentInstance.approve(new Event('submit'), fixture.componentInstance.risky()!); await pending;
  expect(run).toHaveBeenCalledTimes(1); fixture.destroy(); client.destroy();
});
it('inspects router calls, LLM history, retries and direct responses across rounds', async () => {
  const transport = vi.fn().mockResolvedValueOnce({ ...answer([action('query')], ''), debug: debugRounds[0] }).mockResolvedValue({ ...answer([action('move', {}, 'a2')], ''), debug: debugRounds[1] });
  const client = new SmartClient({ endpoint: '/chat', transport }); client.registerOperation('query', () => ({ id: 'T-4' }), { description: 'Query' }); client.registerOperation('move', () => {}, { description: 'Move' });
  TestBed.configureTestingModule({ imports: [SmartChatPanel], providers: [provideSmartfront({ client })] }); const fixture = TestBed.createComponent(SmartChatPanel); fixture.componentInstance.showDebug = true; fixture.detectChanges();
  await client.send('find and move'); fixture.detectChanges(); const root = fixture.nativeElement as HTMLElement;
  root.querySelector<HTMLButtonElement>('button[title="Router request & response"]')!.click(); fixture.detectChanges();
  const dialog = () => root.querySelector<HTMLElement>('[aria-label="Request inspector"]')!;
  const click = (label: string) => { [...dialog().querySelectorAll('button')].find((button) => button.textContent!.trim() === label)!.click(); fixture.detectChanges(); };
  expect(dialog().textContent).toContain('user: hello'); click('LLM'); expect(dialog().textContent).toContain('SYSTEM schema'); expect(dialog().textContent).toContain('Validation failed'); expect(dialog().querySelector('img')).toBeNull();
  click('Round 2'); expect(dialog().textContent).toContain('No LLM call'); click('Router · Jev'); expect(dialog().textContent).toContain('Jev parameter request'); click('Response'); expect(dialog().textContent).toContain('T-4');
  dialog().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); fixture.detectChanges(); expect(dialog()).toBeNull(); fixture.destroy(); client.destroy();
});
it('hides diagnostic data when the debug input is off', async () => {
  const client = new SmartClient({ endpoint: '/chat', transport: async () => ({ ...answer(), debug: debugRounds[0] }) });
  TestBed.configureTestingModule({ imports: [SmartChatPanel], providers: [provideSmartfront({ client })] }); const fixture = TestBed.createComponent(SmartChatPanel); await client.send('hello'); fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('.sf-debug')).toBeNull(); fixture.destroy(); client.destroy();
});
it('renders actual task columns and emits accessible board controls', () => {
  TestBed.configureTestingModule({ imports: [BoardView] }); const fixture = TestBed.createComponent(BoardView);
  fixture.componentRef.setInput('tasks', seedBoard().tasks); fixture.detectChanges(); const root = fixture.nativeElement as HTMLElement;
  const select = root.querySelector<HTMLSelectElement>('[aria-label="Move T-1"]')!; expect(select.value).toBe('doing');
  expect(root.querySelector<HTMLSelectElement>('[aria-label="Move T-5"]')!.value).toBe('done');
  const move = vi.fn(); fixture.componentInstance.move.subscribe(move); select.value = 'done'; select.dispatchEvent(new Event('change')); expect(move).toHaveBeenCalledWith({ id: 'T-1', column: 'done' });
  fixture.componentRef.setInput('search', 'login'); fixture.detectChanges(); expect(root.querySelectorAll('.card')).toHaveLength(1); expect(root.textContent).toContain('T-4'); fixture.destroy();
});
it('keeps an edited draft when displaying a validation error', () => {
  TestBed.configureTestingModule({ imports: [TaskEditor] }); const fixture = TestBed.createComponent(TaskEditor);
  fixture.componentRef.setInput('task', seedBoard().tasks[0]); fixture.detectChanges(); const root = fixture.nativeElement as HTMLElement;
  expect(root.querySelector<HTMLSelectElement>('select')!.value).toBe('doing'); const title = root.querySelector<HTMLInputElement>('input')!;
  title.value = 'Updated title'; title.dispatchEvent(new Event('input')); fixture.componentRef.setInput('error', 'Please review'); fixture.detectChanges();
  expect(title.value).toBe('Updated title'); expect(root.querySelector('[role="alert"]')!.textContent).toBe('Please review');
  const save = vi.fn(); fixture.componentInstance.save.subscribe(save); root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true })); expect(save).toHaveBeenCalledWith(expect.objectContaining({ title: 'Updated title', column: 'doing' })); fixture.destroy();
});
