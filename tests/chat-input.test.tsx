// @vitest-environment jsdom
import { createRef, useEffect, useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { mount } from '@vue/test-utils';
import { defineComponent, h, nextTick } from 'vue';
import { SmartClient, type ChatEvent } from '../packages/core/src';
import { SmartChat, SmartfrontProvider, useSmartChat } from '../packages/react/src';
import { SmartChat as VueInput, Smartfront, useSmartChat as useVueChat } from '../packages/vue/src';
import { answer, until } from './helpers';

afterEach(cleanup);
it('React SmartChat is one unstyled input with controlled values, refs and lifecycle callbacks', async () => {
  const transport = vi.fn(async () => answer()); const client = new SmartClient({ endpoint: '/', transport });
  const sent = vi.fn(); const events = vi.fn(); const input = createRef<HTMLTextAreaElement>();
  function Controlled() {
    const [value, setValue] = useState('');
    return <SmartChat client={client} ref={input} value={value} onValueChange={setValue} onSend={sent} onEvent={events}
      className="my-input" style={{ color: 'red' }} placeholder="Ask here" aria-label="Custom message" data-testid="chat-input" />;
  }
  const view = render(<Controlled />);
  expect(view.container.children).toHaveLength(1); expect(input.current!.tagName).toBe('TEXTAREA'); expect(input.current!.className).toBe('my-input');
  expect(input.current!.style.color).toBe('red'); expect(document.getElementById('smartfront-styles')).toBeNull();
  fireEvent.change(input.current!, { target: { value: ' hello ' } }); fireEvent.focus(input.current!);
  expect(client.getState().contextEstimate!.messageCount).toBe(1);
  fireEvent.keyDown(input.current!, { key: 'Enter', shiftKey: true }); fireEvent.keyDown(input.current!, { key: 'Enter', isComposing: true });
  expect(transport).not.toHaveBeenCalled();
  await act(async () => { fireEvent.keyDown(input.current!, { key: 'Enter' }); await until(() => !client.getState().busy); });
  expect(sent).toHaveBeenCalledExactlyOnceWith('hello'); expect(input.current!.value).toBe(''); expect(events).toHaveBeenCalled();
  expect(view.container.querySelector('[role="log"]')).toBeNull(); view.unmount(); await client.send('still alive'); client.destroy();
});
it('React honors disabled/busy and keyboard overrides', async () => {
  let resolve!: (value: ReturnType<typeof answer>) => void;
  const transport = vi.fn(() => new Promise<ReturnType<typeof answer>>((done) => { resolve = done; }));
  const client = new SmartClient({ endpoint: '/', transport });
  const view = render(<SmartfrontProvider client={client}><SmartChat defaultValue="hello" submitOnEnter={false} /></SmartfrontProvider>);
  const input = screen.getByLabelText('Message'); fireEvent.keyDown(input, { key: 'Enter' }); expect(transport).not.toHaveBeenCalled();
  view.rerender(<SmartfrontProvider client={client}><SmartChat defaultValue="hello" onKeyDown={(event) => event.preventDefault()} /></SmartfrontProvider>);
  fireEvent.keyDown(input, { key: 'Enter' }); expect(transport).not.toHaveBeenCalled();
  view.rerender(<SmartfrontProvider client={client}><SmartChat defaultValue="hello" disabled /></SmartfrontProvider>);
  fireEvent.keyDown(input, { key: 'Enter' }); expect(transport).not.toHaveBeenCalled();
  view.rerender(<SmartfrontProvider client={client}><SmartChat defaultValue="hello" /></SmartfrontProvider>);
  await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); }); expect((input as HTMLTextAreaElement).disabled).toBe(true);
  await act(async () => { resolve(answer()); await until(() => !client.getState().busy); });
  expect((input as HTMLTextAreaElement).disabled).toBe(false); view.unmount(); client.destroy();
});
it('React useSmartChat supports developer-owned input, layout and event handling without SmartChat', async () => {
  const client = new SmartClient({ endpoint: '/', transport: async () => answer([], 'Custom reply') }); const events: ChatEvent[] = [];
  function OwnUI() {
    const chat = useSmartChat(); const [text, setText] = useState('');
    useEffect(() => chat.subscribeEvents((event) => events.push(event)), [chat.subscribeEvents]);
    return <main><input aria-label="Own input" value={text} onChange={(event) => setText(event.target.value)} />
      <button onClick={() => void chat.send(text)}>My send</button><output>{chat.items.filter((item) => item.kind === 'assistant').map((item) => item.text).join('')}</output></main>;
  }
  const view = render(<SmartfrontProvider client={client}><OwnUI /></SmartfrontProvider>);
  fireEvent.change(screen.getByLabelText('Own input'), { target: { value: 'hello' } });
  await act(async () => { fireEvent.click(screen.getByText('My send')); await until(() => !client.getState().busy); });
  expect(screen.getByText('Custom reply')).toBeTruthy(); expect(events.some((event) => event.type === 'message')).toBe(true);
  expect(document.getElementById('smartfront-styles')).toBeNull(); view.unmount(); client.destroy();
});
it('Vue SmartChat forwards native styling/attributes and emits model updates, sends and events', async () => {
  const transport = vi.fn(async () => answer()); const client = new SmartClient({ endpoint: '/', transport });
  const view = mount(VueInput, { props: { client }, attrs: { class: 'my-input', placeholder: 'Ask here', style: { color: 'red' }, 'aria-label': 'My message' } });
  expect(view.element.tagName).toBe('TEXTAREA'); expect(view.classes()).toContain('my-input'); expect(view.attributes('placeholder')).toBe('Ask here');
  expect(document.getElementById('smartfront-styles')).toBeNull(); await view.get('textarea').setValue('hello'); await view.trigger('focus');
  await view.trigger('keydown', { key: 'Enter', shiftKey: true }); await view.trigger('keydown', { key: 'Enter', isComposing: true }); expect(transport).not.toHaveBeenCalled();
  await view.trigger('keydown', { key: 'Enter' }); await until(() => !client.getState().busy); await nextTick();
  expect(view.emitted('send')).toEqual([['hello']]); expect(view.emitted('update:modelValue')!.at(-1)).toEqual(['']); expect(view.emitted('event')).toBeTruthy();
  expect((view.element as HTMLTextAreaElement).value).toBe(''); view.unmount(); await client.send('still alive'); client.destroy();
});
it('Vue exposes controlled input and fully custom UI behavior through the plugin', async () => {
  const client = new SmartClient({ endpoint: '/', transport: async () => answer([], 'Custom reply') });
  const view = mount(VueInput, { props: { modelValue: 'controlled', submitOnEnter: false }, global: { plugins: [[Smartfront, { client }]] } });
  expect((view.element as HTMLTextAreaElement).value).toBe('controlled'); await view.trigger('keydown', { key: 'Enter' }); expect(client.getState().items).toHaveLength(0);
  await view.setProps({ submitOnEnter: true, disabled: true }); await view.trigger('keydown', { key: 'Enter' }); expect(client.getState().items).toHaveLength(0);
  view.unmount();
  const OwnUI = defineComponent({ setup() { const chat = useVueChat(); return () => h('main', [h('button', { onClick: () => chat.send('hello') }, 'My send'),
    h('output', chat.state.value.items.filter((item) => item.kind === 'assistant').map((item) => item.text).join(''))]); } });
  const custom = mount(OwnUI, { global: { plugins: [[Smartfront, { client }]] } }); await custom.get('button').trigger('click');
  await until(() => !client.getState().busy); await nextTick(); expect(custom.text()).toContain('Custom reply');
  expect(document.getElementById('smartfront-styles')).toBeNull(); custom.unmount(); client.destroy();
});
