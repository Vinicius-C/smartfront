// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { SmartClient, type ChatResponse } from '../packages/core/src';
import { SmartChatPanel, SmartfrontProvider } from '../packages/react/src';
import { SmartChatPanel as VueChat, Smartfront } from '../packages/vue/src';
import { answer } from './helpers';

afterEach(cleanup);
function fixture() {
  let resolve!: (response: ChatResponse) => void;
  const client = new SmartClient({ endpoint: '/', contextWarningTokens: 50, transport: () => new Promise((done) => { resolve = done; }) });
  client.registerContext('catalog', () => ({ records: 'x'.repeat(1000) }));
  const complete = () => resolve({ ...answer(), usage: {
    llmCalls: 1, inputTokens: 123, outputTokens: 12, cost: 0.001, routerCost: 0.0001,
    context: { sent: ['catalog'], omitted: [], truncated: true },
  } });
  return { client, complete };
}
it('React shows context before send, spins during requests and shows reported costs without debug', async () => {
  const { client, complete } = fixture();
  const view = render(<SmartfrontProvider client={client}><SmartChatPanel /></SmartfrontProvider>);
  act(() => client.previewContext());
  expect(screen.getByText(/Context estimate: ~/)).toBeTruthy(); expect(screen.getByText(/Large context can increase/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'hello' } }); fireEvent.focus(screen.getByLabelText('Message'));
  expect(client.getState().contextEstimate!.messageCount).toBe(1); expect(client.getState().items).toEqual([]);
  let turn!: Promise<void>; await act(async () => { turn = client.send('hello'); });
  expect(screen.getByText('Waiting for response')).toBeTruthy(); expect(view.container.querySelector('.sf-thinking-spinner')).toBeTruthy();
  await act(async () => { complete(); await turn; });
  expect(view.container.querySelector('.sf-thinking-spinner')).toBeNull(); expect(screen.getByText(/123 input \/ 12 output/)).toBeTruthy();
  expect(screen.getByText(/Model cost 0.001000 credits/)).toBeTruthy(); expect(screen.getByText(/was truncated/)).toBeTruthy();
  expect(screen.getByText(/App data sent to language model: catalog/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'New chat' })); expect(screen.queryByText(/Last turn:/)).toBeNull();
  view.unmount(); client.destroy();
});
it('Vue provides the same context, spinner, cancellation and accounting feedback', async () => {
  const { client, complete } = fixture(); const view = mount(VueChat, { global: { plugins: [[Smartfront, { client }]] } });
  client.previewContext(); await nextTick(); expect(view.text()).toContain('Large context can increase');
  const turn = client.send('hello'); await nextTick(); expect(view.find('.sf-thinking-spinner').exists()).toBe(true);
  expect(view.text()).toContain('Waiting for response'); complete(); await turn; await nextTick();
  expect(view.find('.sf-thinking-spinner').exists()).toBe(false); expect(view.text()).toContain('Model cost 0.001000 credits');
  expect(view.text()).toContain('was truncated');
  const pending = client.send('again'); await nextTick(); await view.findAll('button').find((button) => button.text() === 'Stop')!.trigger('click');
  expect(view.find('.sf-thinking-spinner').exists()).toBe(false); complete(); await pending; view.unmount(); client.destroy();
});
