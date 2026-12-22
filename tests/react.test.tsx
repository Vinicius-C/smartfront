// @vitest-environment jsdom
import { StrictMode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, act } from '@testing-library/react';
import { create } from 'zustand';
import { SmartClient, defineSmartModule, defineSmartfront } from '../packages/core/src';
import { renderToString } from 'react-dom/server';
import { SmartfrontProvider, SmartChatPanel, useSmartOperation, useSmartContext, useSmartfrontClient, useSmartfrontState } from '../packages/react/src';
import { answer, action, until } from './helpers';
import { formModule, formResponse } from './form-fixture';
afterEach(cleanup);
it('forwards execution chat through the latest React handler and renders appended answer data', async () => {
  const transport = vi.fn(async () => ({ ...answer([action('inspect')]), local: true })); const client = new SmartClient({ endpoint: '/', transport });
  function Probe({ prefix }: { prefix: string }) {
    useSmartOperation('inspect', (_args, _from, execution) => {
      execution?.chat.appendAnswer(prefix, { data: { count: 3 } }); execution?.chat.provideData('selected', { count: 3 });
    }, { description: 'Inspect', params: {} }); return <SmartChatPanel />;
  }
  const view = render(<StrictMode><SmartfrontProvider client={client}><Probe prefix="Old answer" /></SmartfrontProvider></StrictMode>);
  view.rerender(<StrictMode><SmartfrontProvider client={client}><Probe prefix="Current answer" /></SmartfrontProvider></StrictMode>);
  await act(() => client.send('inspect')); expect(screen.getByText('Current answer')).toBeTruthy(); expect(screen.getByText(/"count": 3/)).toBeTruthy();
  expect(client.getState().conversationData.selected).toEqual({ count: 3 }); expect(transport).toHaveBeenCalledTimes(1); view.unmount(); client.destroy();
});
it('forwards calledBySmartFront through the current React hook handler', async () => {
  const received = vi.fn(); const client = new SmartClient({ endpoint: '/', transport: async () => ({ ...answer([action('origin', { count: 2 })]), local: true }) });
  function Probe({ prefix }: { prefix: string }) {
    useSmartOperation('origin', ({ count }, calledBySmartFront = false) => received(prefix, count, calledBySmartFront), {
      description: 'Record origin', params: { count: { type: 'integer' } },
    }); return null;
  }
  const view = render(<StrictMode><SmartfrontProvider client={client}><Probe prefix="old" /></SmartfrontProvider></StrictMode>);
  view.rerender(<StrictMode><SmartfrontProvider client={client}><Probe prefix="current" /></SmartfrontProvider></StrictMode>);
  await act(() => client.send('origin')); expect(received).toHaveBeenCalledExactlyOnceWith('current', 2, true); view.unmount(); client.destroy();
});
it('renders a typed operation form with optional fields/overrides and executes locally', async () => {
  const run = vi.fn(() => ({ saved: true })); const transport = vi.fn(async () => formResponse());
  const client = new SmartClient({ endpoint: '/', modules: [formModule(run)], transport });
  const view = render(<StrictMode><SmartfrontProvider client={client}><SmartChatPanel /></SmartfrontProvider></StrictMode>);
  await act(() => client.send('create an entry'));
  const form = screen.getByRole('form', { name: 'Parameters for create' });
  const control = (name: string) => form.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  expect(control('title').type).toBe('text'); expect(control('title').required).toBe(true);
  expect(control('count').type).toBe('number'); expect(control('count').step).toBe('1');
  expect(control('cost').required).toBe(false); expect(control('date').type).toBe('date'); expect(control('notes').tagName).toBe('TEXTAREA');
  fireEvent.change(control('title'), { target: { value: 'From the form' } }); fireEvent.change(control('count'), { target: { value: '3' } });
  fireEvent.change(control('approved'), { target: { value: 'false' } }); fireEvent.change(control('tags'), { target: { value: 'a,b' } }); fireEvent.click(control('enabled'));
  const ids = form.querySelector<HTMLSelectElement>('[name="ids"]')!; ids.options[1].selected = true; fireEvent.change(ids);
  await act(async () => { fireEvent.submit(form); await until(() => !client.getState().busy); });
  expect(run).toHaveBeenCalledWith({ title: 'From the form', count: 3, column: 'todo', approved: false, tags: ['a', 'b'], enabled: true, ids: ['B'] }, true, expect.objectContaining({ chat: expect.any(Object) }));
  expect(transport).toHaveBeenCalledTimes(1); expect(screen.queryByRole('form', { name: 'Parameters for create' })).toBeNull();
  expect(screen.getByText(/"saved": true/)).toBeTruthy(); view.unmount(); client.destroy();
});
it('cancels the parameter form without executing or requesting model work', async () => {
  const run = vi.fn(); const transport = vi.fn(async () => formResponse());
  const client = new SmartClient({ endpoint: '/', modules: [formModule(run)], transport });
  render(<SmartfrontProvider client={client}><SmartChatPanel /></SmartfrontProvider>); await act(() => client.send('create'));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' })); expect(client.getState().parameterForm).toBeNull();
  expect(run).not.toHaveBeenCalled(); expect(transport).toHaveBeenCalledTimes(1); client.destroy();
});
it('registers isolated modules around an unchanged Zustand store in Strict Mode', async () => {
  const store = create<{ count: number; increment: () => Promise<void> }>((set) => ({ count: 0, increment: async () => { set((state) => ({ count: state.count + 1 })); } }));
  const subscribe = vi.spyOn(store, 'subscribe');
  const module = defineSmartModule({ name: 'zustand', actions: { increment: { description: 'Increment', execute: () => store.getState().increment() } },
    contexts: { counter: { get: () => ({ count: store.getState().count }) } } });
  let client!: SmartClient;
  function Probe() { client = useSmartfrontClient(); return <SmartChatPanel />; }
  const config = defineSmartfront({ endpoint: '/chat', modules: [module], transport: async () => answer([action('increment')]) });
  const view = render(<StrictMode><SmartfrontProvider config={config}><Probe /></SmartfrontProvider></StrictMode>);
  expect(client.registry.getAvailableOperations()).toHaveLength(1); await act(() => client.send('increment'));
  expect(store.getState().count).toBe(1); expect(client.registry.snapshotContext()).toEqual({ counter: { count: 1 } }); expect(subscribe).not.toHaveBeenCalled();
  view.rerender(<StrictMode><SmartfrontProvider config={config}><Probe /></SmartfrontProvider></StrictMode>);
  expect(client.registry.getAvailableOperations()).toHaveLength(1); view.unmount(); await Promise.resolve();
  expect(client.registry.getAvailableOperations()).toEqual([]);
});
it('cleans up configured modules on external clients without destroying the client', async () => {
  const client = new SmartClient({ endpoint: '/', transport: async () => answer() });
  const config = defineSmartfront({ endpoint: '/', modules: [defineSmartModule({ name: 'test', contexts: { x: { get: () => 1 } } })] });
  const view = render(<StrictMode><SmartfrontProvider client={client} config={config}><SmartChatPanel /></SmartfrontProvider></StrictMode>);
  expect(client.registry.snapshotContext()).toEqual({ x: 1 }); view.unmount(); expect(client.registry.snapshotContext()).toEqual({});
  await client.send('alive'); client.destroy();
});
it('renders modules during SSR without evaluating selected state or sharing clients', () => {
  const get = vi.fn(() => 1); const clients: SmartClient[] = [];
  const config = defineSmartfront({ endpoint: '/', modules: [defineSmartModule({ name: 'ssr', contexts: { x: { get } } })] });
  function Probe() { clients.push(useSmartfrontClient()); return <SmartChatPanel />; }
  const html = () => renderToString(<SmartfrontProvider config={config}><Probe /></SmartfrontProvider>);
  expect(html()).toContain('Conversation'); expect(html()).toContain('Conversation'); expect(clients[0]).not.toBe(clients[1]); expect(get).not.toHaveBeenCalled();
  clients.forEach((client) => client.destroy());
});
it('registers current local state and cleans up with React Strict Mode', async () => {
  const client = new SmartClient({ endpoint: '/chat', transport: async () => answer([action('save')]) }); const saved = vi.fn();
  function App({ value }: { value: string }) {
    useSmartOperation('save', () => { saved(value); }, { description: 'Save' }); useSmartContext('state', () => ({ value }));
    return <SmartChatPanel />;
  }
  const view = render(<StrictMode><SmartfrontProvider client={client}><App value="old" /></SmartfrontProvider></StrictMode>);
  view.rerender(<StrictMode><SmartfrontProvider client={client}><App value="new" /></SmartfrontProvider></StrictMode>);
  expect(client.registry.snapshotContext()).toEqual({ state: { value: 'new' } });
  await act(() => client.send('save')); expect(saved).toHaveBeenCalledWith('new');
  view.unmount(); expect(client.registry.getAvailableOperations()).toEqual([]); await client.send('still externally owned'); client.destroy();
});
it('destroys an owned Provider after a real unmount and survives effect replay', async () => {
  let client!: SmartClient;
  function Probe() { client = useSmartfrontClient(); return <span>{useSmartfrontState().busy ? 'busy' : 'idle'}</span>; }
  const view = render(<StrictMode><SmartfrontProvider endpoint="/chat" transport={async () => answer()}><Probe /></SmartfrontProvider></StrictMode>);
  await act(() => client.send('hello')); expect(screen.getByText('idle')).toBeTruthy();
  view.unmount(); await Promise.resolve(); await expect(client.send('after unmount')).rejects.toThrow('destroyed');
});
it('uses Zustand as the source of truth without subscribing or copying private fields', async () => {
  const store = create<{ count: number; secret: string; increment: () => void }>((set) => ({ count: 1, secret: 'private', increment: () => set((state) => ({ count: state.count + 1 })) }));
  const client = new SmartClient({ endpoint: '/chat', transport: async () => answer([action('increment')]) });
  function App() { useSmartContext('counter', () => ({ count: store.getState().count })); useSmartOperation('increment', () => store.getState().increment(), { description: 'Increment' }); return null; }
  const view = render(<SmartfrontProvider client={client}><App /></SmartfrontProvider>); await act(() => client.send('increment'));
  expect(store.getState().count).toBe(2); expect(client.registry.snapshotContext()).toEqual({ counter: { count: 2 } }); view.unmount(); client.destroy();
});
it('renders standalone SmartChatPanel and sends through its owned client', async () => {
  const transport = vi.fn(async () => answer([], 'Hello from standalone'));
  render(<SmartChatPanel endpoint="/chat" transport={transport} voice />);
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Hi' } }); fireEvent.click(screen.getByLabelText('Send'));
  expect(await screen.findByText('Hello from standalone')).toBeTruthy(); expect(screen.getByLabelText('Voice input').getAttribute('disabled')).toBe('');
});
it('keeps dangerous confirmation enforced when a custom UI tries to bypass it', async () => {
  const run = vi.fn(); const client = new SmartClient({ endpoint: '/chat', transport: async () => answer([action('delete')]) });
  client.registerOperation('delete', run, { description: 'Delete', danger: { word: 'delete', wait: 0 }, preview: () => 'Delete T-1' });
  const view = render(<SmartfrontProvider client={client}><SmartChatPanel /></SmartfrontProvider>);
  let pending!: Promise<void>;
  await act(async () => { pending = client.send('delete'); await until(() => client.getState().items.some((item) => item.kind === 'action')); });
  expect(screen.getByRole('alertdialog')).toBeTruthy(); expect(run).not.toHaveBeenCalled();
  const input = screen.getByRole('textbox', { name: /Type delete/ }); fireEvent.change(input, { target: { value: 'delete' } });
  await act(async () => { fireEvent.submit(screen.getByRole('alertdialog')); await pending; }); expect(run).toHaveBeenCalledTimes(1); view.unmount(); client.destroy();
});
