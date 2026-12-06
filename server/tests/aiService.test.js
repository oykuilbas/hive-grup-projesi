// M8 unit tests for the AI module (HIVE-102). No real AI request is ever sent:
// the Gemini client is tested with a fake fetch function.
const { generateSummary, getAiMode, AiUnavailableError } = require('../services/ai/aiService');
const { createGeminiClient } = require('../services/ai/geminiClient');

const FACTS = { total: 5, completed: 3, rate: 60, observationCount: 2 };
const INPUT = { audience: 'parent', systemInstruction: 'Rules', prompt: 'Records', facts: FACTS };

const savedEnv = { ...process.env };
afterEach(() => {
  process.env = { ...savedEnv };
});

function fakeResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe('HIVE-102 – AI module and mock mode', () => {
  test('Mock mode is the default and returns a fixed sample summary (FR-M8-09)', async () => {
    delete process.env.AI_MODE;

    const first = await generateSummary(INPUT);
    const second = await generateSummary(INPUT);

    expect(getAiMode()).toBe('mock');
    expect(first.mode).toBe('mock');
    expect(first.text).toContain('3 of 5 tasks were completed (60%)');
    expect(first.text).toContain('2 specialist observations were recorded');
    expect(second.text).toBe(first.text);
  });

  test('Mock mode words the summary differently for parents and specialists', async () => {
    const parent = await generateSummary(INPUT);
    const specialist = await generateSummary({ ...INPUT, audience: 'specialist' });

    expect(specialist.text).toContain('Task completion: 3/5 (60%)');
    expect(specialist.text).not.toBe(parent.text);
  });

  test('Mock mode says when there are no tasks or observations', async () => {
    const { text } = await generateSummary({ ...INPUT, facts: { total: 0, completed: 0, rate: null, observationCount: 0 } });

    expect(text).toContain('No tasks were due this week.');
    expect(text).toContain('No specialist observations were recorded this week.');
  });

  test('An unknown AI_MODE falls back to mock', async () => {
    process.env.AI_MODE = 'something-else';

    expect(getAiMode()).toBe('mock');
    expect((await generateSummary(INPUT)).mode).toBe('mock');
  });

  test('AI_MODE=unavailable simulates an outage', async () => {
    process.env.AI_MODE = 'unavailable';

    await expect(generateSummary(INPUT)).rejects.toBeInstanceOf(AiUnavailableError);
  });

  test('AI_MODE=gemini without a key is reported as unavailable', async () => {
    process.env.AI_MODE = 'gemini';
    delete process.env.GEMINI_API_KEY;

    await expect(generateSummary(INPUT)).rejects.toThrow('GEMINI_API_KEY is not set');
  });
});

describe('HIVE-102 – Gemini client', () => {
  test('Sends the instruction and records, with the key in a header, and returns the text', async () => {
    const fetchFn = jest.fn(async () => fakeResponse(200, {
      candidates: [{ content: { parts: [{ text: 'Real ' }, { text: 'summary.' }] } }],
    }));
    const client = createGeminiClient({ apiKey: 'test-key', model: 'test-model', fetchFn });

    const text = await client.generate({ systemInstruction: 'Rules', prompt: 'Records' });

    expect(text).toBe('Real summary.');
    const [url, options] = fetchFn.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent');
    expect(url).not.toContain('test-key');
    expect(options.headers['x-goog-api-key']).toBe('test-key');
    const body = JSON.parse(options.body);
    expect(body.systemInstruction.parts[0].text).toBe('Rules');
    expect(body.contents[0].parts[0].text).toBe('Records');
  });

  test.each([
    ['an error status', async () => fakeResponse(503, {})],
    ['an empty answer', async () => fakeResponse(200, { candidates: [] })],
    ['a network error', async () => { throw new TypeError('fetch failed'); }],
  ])('Reports %s as unavailable', async (_name, fetchImpl) => {
    const client = createGeminiClient({ apiKey: 'test-key', fetchFn: jest.fn(fetchImpl) });

    await expect(client.generate({ systemInstruction: 'Rules', prompt: 'Records' }))
      .rejects.toBeInstanceOf(AiUnavailableError);
  });

  test('Gives up when the API does not answer in time', async () => {
    const fetchFn = (url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    });
    const client = createGeminiClient({ apiKey: 'test-key', fetchFn, timeoutMs: 20 });

    await expect(client.generate({ systemInstruction: 'Rules', prompt: 'Records' }))
      .rejects.toThrow('did not answer in time');
  });
});
