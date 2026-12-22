export const debugRounds: Record<string, unknown>[] = [
  { totalMs: 920, router: { by: 'jev', model: 'typesafe/jev-1.13', ms: 120, intent: 'action', confidence: 0.93, top: [['findTasks', 0.93]], scores: [['findTasks', 0.93], ['__question', 0.07]], multi: 0.02, cost: 0.00001,
    request: { model: 'typesafe/jev-1.13', state: { message: 'Find login then move it', conversation: ['user: hello'] }, questions: { route: { type: 'choice' } } }, response: { answers: { route: { choice: 'findTasks' } } },
    direct: { operation: 'findTasks', complete: false, reason: 'text needs a free-text value' } },
    shortlisted: ['findTasks'], others: ['moveTask'], contexts: { sent: ['app', 'board'], omitted: ['privateView'], all: false },
    llm: { model: 'deepseek/test', ms: 800, usage: { prompt_tokens: 240, completion_tokens: 30, cost: 0.001 }, calls: [
      { ms: 300, retryReason: 'Validation failed: unknown task ID', request: { model: 'deepseek/test', messages: [{ role: 'system', content: 'SYSTEM schema: board title [hidden free text]' }, { role: 'user', content: 'Find login then move it' }] }, response: { model: 'deepseek/test', provider: 'test-provider', choices: [{ finish_reason: 'stop', message: { reasoning: 'Find the task first', content: '{"reply":"<img src=x onerror=alert(1)>"}' } }], usage: { prompt_tokens: 100, completion_tokens: 10, cost: 0.0004 } } },
      { ms: 500, request: { model: 'deepseek/test', messages: [{ role: 'user', content: '[validation] task must exist' }] }, response: { choices: [{ message: { content: '{"actions":[{"operation":"findTasks","args":{"text":"login"}}]}' } }] } },
    ] }, response: { protocolVersion: 1, actions: [{ operation: 'findTasks', args: { text: 'login' } }], reply: '' } },
  { totalMs: 180, router: { by: 'jev', ms: 180, top: [['moveTask', 0.99]], scores: [['moveTask', 0.99]], intent: 'action',
    request: { state: { conversation: ['app: findTasks done'], message: 'Find login then move it' } }, response: { answers: { route: { choice: 'moveTask' } } },
    params: { ms: 60, request: { questions: { column: { type: 'choice' } }, state: { results: ['T-4'] } }, response: { answers: { column: { choice: 'done' } } } },
    direct: { operation: 'moveTask', complete: true, reason: 'closed-set arguments', guesses: { taskId: { value: 'T-4', p: 0.99 }, column: { value: 'done', p: 0.98 } } } },
    shortlisted: ['moveTask'], others: [], contexts: { sent: ['board'], omitted: [], all: false }, llm: null,
    response: { protocolVersion: 1, actions: [{ operation: 'moveTask', args: { taskId: 'T-4', column: 'done' } }], reply: '' } },
];
