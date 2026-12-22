import { useEffect, useState, type ReactNode } from 'react';

/* Diagnostics UI for `<SmartChat showDebug />`: a clickable summary line under each reply and a
   modal showing exactly what was sent to / received from the router (Jev) and the LLM. */

interface Exchange { request?: unknown; response?: unknown; ms: number; cost?: number; error?: string }
interface Direct { operation: string; complete: boolean; form?: boolean; reason?: string; guesses?: Record<string, { value: unknown; p: number }> }
interface Router extends Partial<Exchange> { by?: string; top?: [string, number][]; scores?: [string, number][]; multi?: number; model?: string; intent?: string; confidence?: number; params?: Exchange; direct?: Direct }
interface LlmCall { ms: number; retryReason?: string; request?: { model?: string; messages?: { role: string; content: string }[] }; response?: { model?: string; provider?: string; choices?: { finish_reason?: string; message?: { content?: string; reasoning?: string; reasoning_content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number; completion_tokens_details?: { reasoning_tokens?: number } } } }
interface Round { totalMs?: number; router?: Router; llm?: { ms: number; model: string; calls: LlmCall[] }; response?: unknown; shortlisted?: string[]; others?: string[]; contexts?: { sent: string[]; omitted: string[]; all: boolean } }
export type DebugTab = 'router' | 'llm' | 'response';

export interface InspectTarget {
  rounds: Round[];
  round: number;
  tab: DebugTab;
}

/** Clickable summary of router choices, confidence, timing and model diagnostics. */
export function DebugLine({ rounds, onOpen }: { rounds: Round[]; onOpen: (target: InspectTarget) => void }) {
  return (
    <div className="sf-debug">
      {rounds.map((d, i) => {
        const r = d.router ?? {};
        const [top, p] = r.top?.[0] ?? [];
        const open = (tab: DebugTab) => onOpen({ rounds, round: i, tab });
        return (
          <div key={i}>
            {rounds.length > 1 && <span className="sf-debug-round">#{i + 1} </span>}
            <button type="button" onClick={() => open('router')} title="Router request & response">
              {r.by ?? 'router'}
              {top ? ` → ${cleanOption(top)} ${Number(p).toFixed(2)}` : ''} ({routerDuration(r)})
            </button>
            {r.params && (
              <>
                {' · '}
                <button type="button" onClick={() => open('router')} title="Jev parameter call">
                  params {r.params.ms}ms
                </button>
              </>
            )}
            {!d.llm && (
              <>
                {' · '}
                <button type="button" onClick={() => open('response')} title="Ran without the LLM">
                  no llm
                </button>
              </>
            )}
            {d.llm && (
              <>
                {' · '}
                <button type="button" onClick={() => open('llm')} title="LLM request & response">
                  llm {d.llm.ms}ms{d.llm.calls.length > 1 ? ` ×${d.llm.calls.length}` : ''}
                </button>
                {' · '}
                <button type="button" onClick={() => open('response')} title="Final response sent to the browser">
                  {d.llm.model}
                </button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function DebugModal({ target, onClose }: { target: InspectTarget; onClose: () => void }) {
  const [round, setRound] = useState(target.round);
  const [tab, setTab] = useState<DebugTab>(target.tab);
  const d = target.rounds[round] ?? {};

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const tabs: { id: DebugTab; label: string }[] = [
    { id: 'router', label: `Router · ${d.router?.by ?? '?'} · ${d.router?.ms ?? '?'}ms` },
    { id: 'llm', label: d.llm ? `LLM · ${d.llm.ms}ms` : 'LLM · skipped' },
    { id: 'response', label: 'Response' },
  ];

  return (
    <div className="sf-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sf-modal" role="dialog" aria-label="Request inspector">
        <header className="sf-modal-header">
          <div>
            <strong>Request inspector</strong>
            <span className="sf-muted"> · total {d.totalMs ?? '?'}ms</span>
          </div>
          {target.rounds.length > 1 && (
            <div className="sf-seg">
              {target.rounds.map((_, i) => (
                <button key={i} type="button" className={i === round ? 'active' : ''} onClick={() => setRound(i)}>
                  Round {i + 1}
                </button>
              ))}
            </div>
          )}
          <button type="button" className="sf-link" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <nav className="sf-tabs">
          {tabs.map((t) => (
            <button key={t.id} type="button" className={t.id === tab ? 'active' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="sf-modal-body">
          {tab === 'router' && <RouterView d={d} />}
          {tab === 'llm' && <LlmView d={d} />}
          {tab === 'response' && <Section title="Response sent to the browser" copy={d.response}><Json value={d.response} /></Section>}
        </div>
      </div>
    </div>
  );
}

function RouterView({ d }: { d: Round }) {
  const r = d.router ?? {};
  const scores: [string, number][] = r.scores ?? [];
  return (
    <>
      <RouterFacts r={r} />
      {r.error && <div className="sf-alert">Router failed: {r.error}</div>}
      {scores.length > 0 && (
        <Section title="Probabilities">
          <div className="sf-bars">
            {scores.map(([name, p]) => (
              <div key={name} className="sf-bar">
                <span className="sf-bar-label">{cleanOption(name)}</span>
                <span className="sf-bar-track">
                  <span className="sf-bar-fill" style={{ width: `${Math.max(p * 100, 0.5)}%` }} />
                </span>
                <span className="sf-bar-value">{p.toFixed(3)}</span>
              </div>
            ))}
          </div>
        </Section>
      )}
      {r.direct && <DirectView r={r} />}
      <ContextFacts d={d} />
      {r.request ? (
        <Section title={r.params ? 'Request (call 1: operation)' : 'Request'} copy={r.request}>
          <Json value={r.request} />
        </Section>
      ) : (
        <p className="sf-small sf-muted">This router runs locally; there is no network request.</p>
      )}
      {r.response !== undefined && (
        <Section title={r.params ? 'Response (call 1: operation)' : 'Response'} copy={r.response}>
          <Json value={r.response} />
        </Section>
      )}
      <ParameterExchange r={r} />
    </>
  );
}

function ParameterExchange({ r }: { r: Router }) { return <>
      {r.params?.request !== undefined && (
        <Section title="Request (call 2: parameters)" copy={r.params.request}>
          <Json value={r.params.request} />
        </Section>
      )}
      {r.params?.response !== undefined && (
        <Section title="Response (call 2: parameters)" copy={r.params.response}>
          <Json value={r.params.response} />
        </Section>
      )}
</>; }
function routerDuration(r: Router): string {
  return r.params ? `${(r.ms ?? 0) - r.params.ms}ms` : `${r.ms ?? '?'}ms`;
}
function RouterFacts({ r }: { r: Router }) { return (
      <Facts
        items={[
          ['Router', r.by],
          ['Several things?', r.multi !== undefined ? Number(r.multi).toFixed(3) : undefined],
          ['Time', r.ms !== undefined ? `${r.ms}ms` : undefined],
          ['Model', r.model],
          ['Intent', r.intent],
          ['Confidence', r.confidence !== undefined ? Number(r.confidence).toFixed(3) : undefined],
          ['Cost', r.cost !== undefined ? `$${Number(r.cost).toFixed(8)}` : undefined],
        ]}
      />
); }
function ContextFacts({ d }: { d: Round }) { return (
      <Section title="Operations and contexts sent to the LLM">
        <p className="sf-small">
          <strong>Full schema:</strong> {d.shortlisted?.length ? d.shortlisted.join(', ') : 'none'}
          <br />
          <strong>Name only:</strong> {d.others?.length ? d.others.join(', ') : 'none'}
          {d.contexts && (
            <>
              <br />
              <strong>Contexts sent:</strong> {d.contexts.sent.length ? d.contexts.sent.join(', ') : 'none'}
              {d.contexts.all ? ' (all: questions get every context)' : ''}
              <br />
              <strong>Contexts left out:</strong> {d.contexts.omitted.length ? d.contexts.omitted.join(', ') : 'none'}
            </>
          )}
        </p>
      </Section>
); }

/** What the router decided about running the action without the LLM. */
function directLabel(direct: Direct): string {
  if (direct.form) return 'local parameter form';
  return direct.complete ? 'ran without the LLM' : 'handed to the LLM';
}
function DirectView({ r }: { r: Router }) {
  const direct = r.direct!;
  const guesses = Object.entries<{ value: unknown; p: number }>(direct.guesses ?? {});
  return (
    <Section title={`Parameters by Jev: ${directLabel(direct)}`}>
      <p className="sf-small">
        <strong>{direct.operation}</strong>
        {direct.reason ? ` · ${direct.reason}` : ''}
        {r.params?.ms !== undefined ? ` · ${r.params.ms}ms` : ''}
        {r.params?.cost !== undefined ? ` · $${Number(r.params.cost).toFixed(8)}` : ''}
      </p>
      {r.params?.error && <div className="sf-alert">Parameter call failed: {r.params.error}</div>}
      {guesses.length > 0 && (
        <div className="sf-bars" style={{ marginTop: 8 }}>
          {guesses.map(([name, g]) => (
            <div key={name} className="sf-bar">
              <span className="sf-bar-label" title={name}>
                {name} = {typeof g.value === 'string' ? g.value : JSON.stringify(g.value)}
              </span>
              <span className="sf-bar-track">
                <span className="sf-bar-fill" style={{ width: `${Math.max(g.p * 100, 0.5)}%` }} />
              </span>
              <span className="sf-bar-value">{g.p.toFixed(3)}</span>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

function LlmView({ d }: { d: Round }) {
  const calls: LlmCall[] = d.llm?.calls ?? [];
  if (!calls.length) return <p className="sf-muted">No LLM call: the operation is handled locally, with a parameter form when needed.</p>;
  return (
    <>
      {calls.map((call, i) => {
        const { messages, params, choice, reasoning } = llmCallData(call);
        return (
          <div key={i} className="sf-call">
            <h3>
              Attempt {i + 1} <span className="sf-muted">· {call.ms}ms</span>
            </h3>
            <LlmFacts call={call} />
            {call.retryReason && <div className="sf-alert">Retried: {call.retryReason}</div>}
            <Section title={`Messages sent (${messages.length})`} copy={call.request}>
              {messages.map((m, j: number) => (
                <details key={j} className="sf-msg" open={m.role !== 'system'}>
                  <summary>
                    <span className={`sf-role sf-role-${m.role}`}>{m.role}</span>
                    <span className="sf-muted"> {String(m.content).length.toLocaleString()} chars</span>
                  </summary>
                  <pre>{prettyIfJson(m.content)}</pre>
                </details>
              ))}
              <Json value={params} />
            </Section>
            {reasoning && (
              <Section title="Reasoning">
                <pre className="sf-pre">{String(reasoning)}</pre>
              </Section>
            )}
            <Section title="Answer" copy={choice?.message?.content}>
              <pre className="sf-pre">{prettyIfJson(choice?.message?.content ?? '')}</pre>
            </Section>
            <Section title="Raw response" copy={call.response} collapsed>
              <Json value={call.response} />
            </Section>
          </div>
        );
      })}
    </>
  );
}

function llmCallData(call: LlmCall) {
  const { messages = [], ...params } = call.request ?? {};
  const choice = call.response?.choices?.[0];
  const reasoning = choice?.message?.reasoning ?? choice?.message?.reasoning_content;
  return { messages, params, choice, reasoning };
}
function LlmFacts({ call }: { call: LlmCall }) {
  const response = call.response ?? {}; const choice = response.choices?.[0];
  const usage = response.usage ?? {}; const params = call.request ?? {};
  return <Facts items={[
    ['Model', response.model ?? params.model], ['Provider', response.provider],
    ['Prompt tokens', usage.prompt_tokens], ['Completion tokens', usage.completion_tokens],
    ['Reasoning tokens', usage.completion_tokens_details?.reasoning_tokens],
    ['Cost', usage.cost !== undefined ? `$${Number(usage.cost).toFixed(6)}` : undefined],
    ['Finish', choice?.finish_reason],
  ]} />;
}

function Section({ title, copy, collapsed, children }: { title: string; copy?: unknown; collapsed?: boolean; children: ReactNode }) {
  return (
    <details className="sf-section" open={!collapsed}>
      <summary>
        <span>{title}</span>
        {copy !== undefined && <CopyButton value={copy} />}
      </summary>
      {children}
    </details>
  );
}

function CopyButton({ value }: { value: unknown }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="sf-copy"
      onClick={(e) => {
        e.preventDefault();
        const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        });
      }}
    >
      {done ? 'Copied' : 'Copy'}
    </button>
  );
}

function Facts({ items }: { items: [string, unknown][] }) {
  const shown = items.filter(([, v]) => v !== undefined && v !== null && v !== '');
  return (
    <dl className="sf-facts">
      {shown.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Json({ value }: { value: unknown }) {
  return <pre className="sf-pre">{JSON.stringify(value, null, 2)}</pre>;
}

function prettyIfJson(text: string): string {
  const t = String(text ?? '').trim();
  if (!/^[[{]/.test(t)) return t;
  try {
    return JSON.stringify(JSON.parse(t), null, 2);
  } catch {
    return t;
  }
}

function cleanOption(name: string): string {
  return String(name).replace(/^__/, '');
}
