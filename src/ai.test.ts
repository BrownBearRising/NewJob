import { describe, expect, it, vi } from 'vitest';

const created: { opts: any; req: any }[] = [];
let reply: any;
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    opts: any;
    constructor(opts: any) {
      this.opts = opts;
    }
    beta = { messages: { create: async (req: any) => (created.push({ opts: this.opts, req }), reply) } };
  },
}));

const { testAi } = await import('./ai');

describe('testAi', () => {
  it('ruft Claude aus dem Browser mit eigenem Key und gewähltem Modell auf', async () => {
    reply = { content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'Verbunden' }], stop_reason: 'end_turn' };
    expect(await testAi({ key: 'sk-ant-test', model: 'claude-sonnet-5-5' })).toBe('Verbunden');
    expect(created[0].opts).toMatchObject({ apiKey: 'sk-ant-test', dangerouslyAllowBrowser: true });
    expect(created[0].req.model).toBe('claude-sonnet-5-5');
  });

  it('meldet den Abbruchgrund, wenn kein Text kommt', async () => {
    reply = { content: [], stop_reason: 'refusal' };
    expect(await testAi({ key: 'k', model: 'claude-opus-5-5' })).toContain('refusal');
  });
});
