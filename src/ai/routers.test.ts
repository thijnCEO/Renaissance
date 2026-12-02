import { describe, it, expect, vi, afterEach } from 'vitest';
import { askAI, describeError } from './assistant';
import { emptyProject } from '../core/model';
import type { AISettings } from './providers';

const settings: AISettings = { provider: 'openrouter', keys: { openrouter: 'sk-or-test' }, models: { openrouter: 'some/model' }, customBaseUrl: '' };
const plan = { reply: 'Added a box.', operations: [] };
const ok = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }), { status: 200 });
const bad = (status: number, message: string) => new Response(JSON.stringify({ error: { message } }), { status });
const ask = () => askAI({ project: emptyProject(), parts: {}, history: [], text: 'add a box', images: [], settings });

afterEach(() => vi.unstubAllGlobals());

describe('OpenAI-compatible routers', () => {
  it('sends a strict JSON schema to /chat/completions with the bearer key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok(JSON.stringify(plan)));
    vi.stubGlobal('fetch', fetchMock);
    expect(await ask()).toEqual(plan);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer sk-or-test');
    const body = JSON.parse(init.body);
    expect(body.model).toBe('some/model');
    expect(body.response_format.type).toBe('json_schema');
    const schema = body.response_format.json_schema.schema;
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toEqual(['reply', 'operations']);
  });

  it('falls back to JSON mode when the router rejects schemas, and strips code fences', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(bad(400, 'response_format json_schema not supported'))
      .mockResolvedValueOnce(ok('```json\n' + JSON.stringify(plan) + '\n```'));
    vi.stubGlobal('fetch', fetchMock);
    expect(await ask()).toEqual(plan);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).response_format.type).toBe('json_object');
  });

  it('repairs an invalid reply once using the validation errors', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(ok('{"reply": 42}'))
      .mockResolvedValueOnce(ok(JSON.stringify(plan)));
    vi.stubGlobal('fetch', fetchMock);
    expect(await ask()).toEqual(plan);
    const repairMsgs = JSON.parse(fetchMock.mock.calls[1][1].body).messages;
    expect(repairMsgs.at(-1).content).toContain('did not match');
  });

  it('turns auth failures into a friendly message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(bad(401, 'invalid key')));
    await expect(ask()).rejects.toSatisfy((e: unknown) => describeError(e).includes('rejected'));
  });

  it('works with a keyless local server (Ollama-style)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok(JSON.stringify(plan)));
    vi.stubGlobal('fetch', fetchMock);
    await askAI({
      project: emptyProject(), parts: {}, history: [], text: 'hi', images: [],
      settings: { provider: 'custom', keys: {}, models: { custom: 'llama3.2-vision' }, customBaseUrl: 'http://localhost:11434/v1/' },
    });
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:11434/v1/chat/completions');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });
});
