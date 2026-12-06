// M8 API tests for creating an AI summary (HIVE-104). The AI runs in mock mode.
process.env.DB_PATH = ':memory:';
process.env.AI_MODE = 'mock';

const request = require('supertest');
const db = require('../db');
const app = require('../app');
const { seedDatabase, dayOfCurrentWeek, DEMO_USERS, DEMO_PASSWORD } = require('../seed');

let ids;

beforeEach(() => {
  ids = seedDatabase();
});

afterAll(() => db.close());

async function tokenFor(user) {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email: DEMO_USERS[user].email, password: DEMO_PASSWORD });

  expect(response.status).toBe(200);
  return response.body.token;
}

function createSummary(token, weekStart = dayOfCurrentWeek(0)) {
  return request(app)
    .post(`/api/children/${ids.childId}/ai-summaries`)
    .set('Authorization', `Bearer ${token}`)
    .send({ weekStart });
}

describe('HIVE-104 – AI summary endpoint', () => {
  test('Parent gets a labelled summary of the seeded week with its source records (FR-M8-01, FR-M8-05, FR-M8-06)', async () => {
    const token = await tokenFor('parent');

    const response = await createSummary(token);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      id: expect.any(Number),
      createdAt: expect.any(String),
      childId: ids.childId,
      weekStart: dayOfCurrentWeek(0),
      weekEnd: dayOfCurrentWeek(6),
      audience: 'parent',
      label: 'AI-generated',
      mode: 'mock',
    });
    expect(response.body.summary).toContain('3 of 5 tasks were completed (60%)');
    expect(response.body.summary).toContain('2 specialist observations were recorded');

    const sources = response.body.sources;
    expect(sources.filter((source) => source.type === 'task')).toHaveLength(5);
    expect(sources.filter((source) => source.type === 'observation')).toHaveLength(2);
    expect(sources[0]).toEqual(expect.objectContaining({ id: expect.any(Number), label: expect.any(String) }));
  });

  test('Linked specialist gets the specialist version (FR-M8-02)', async () => {
    const token = await tokenFor('linkedSpecialist');

    const response = await createSummary(token);

    expect(response.status).toBe(201);
    expect(response.body.audience).toBe('specialist');
    expect(response.body.summary).toContain('Task completion: 3/5 (60%)');
  });

  test('weekStart must be a Monday', async () => {
    const token = await tokenFor('parent');

    const response = await createSummary(token, '2026-12-02');

    expect(response.status).toBe(400);
  });
});

describe('HIVE-105 – Saved summaries and feedback', () => {
  function sendFeedback(token, summaryId, rating) {
    return request(app)
      .post(`/api/ai-summaries/${summaryId}/feedback`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating });
  }

  test('The summary is saved with the type and id of its source records', async () => {
    const token = await tokenFor('parent');
    const response = await createSummary(token);

    const row = db.prepare('SELECT * FROM ai_summaries WHERE id = ?').get(response.body.id);

    expect(row).toMatchObject({
      child_id: ids.childId,
      requested_by: ids.userIds.parent,
      week_start: dayOfCurrentWeek(0),
      audience: 'parent',
      summary_text: response.body.summary,
    });
    expect(JSON.parse(row.source_records)).toEqual(
      response.body.sources.map(({ type, id }) => ({ type, id }))
    );
  });

  test('Feedback is saved, and a new one from the same user replaces it (FR-M8-07)', async () => {
    const token = await tokenFor('parent');
    const summary = await createSummary(token);

    const helpful = await sendFeedback(token, summary.body.id, 'helpful');
    expect(helpful.status).toBe(200);
    expect(helpful.body).toEqual({ summaryId: summary.body.id, rating: 'helpful' });

    const incorrect = await sendFeedback(token, summary.body.id, 'incorrect');
    expect(incorrect.status).toBe(200);

    const rows = db.prepare('SELECT user_id, rating FROM ai_feedback WHERE summary_id = ?').all(summary.body.id);
    expect(rows).toEqual([{ user_id: ids.userIds.parent, rating: 'incorrect' }]);
  });

  test('A linked specialist can rate a summary the parent asked for', async () => {
    const parent = await tokenFor('parent');
    const summary = await createSummary(parent);

    const specialist = await tokenFor('linkedSpecialist');
    const response = await sendFeedback(specialist, summary.body.id, 'helpful');

    expect(response.status).toBe(200);
  });

  test('Invalid ratings and unknown summaries are rejected', async () => {
    const token = await tokenFor('parent');
    const summary = await createSummary(token);

    expect((await sendFeedback(token, summary.body.id, 'great')).status).toBe(400);
    expect((await sendFeedback(token, 99999, 'helpful')).status).toBe(404);
    expect((await sendFeedback(token, 'abc', 'helpful')).status).toBe(400);
  });
});

describe('HIVE-107 – AI service unavailable', () => {
  afterEach(() => {
    process.env.AI_MODE = 'mock';
  });

  test('A clear error is returned, nothing is saved, and other features keep working (FR-M8-08)', async () => {
    process.env.AI_MODE = 'unavailable';
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const token = await tokenFor('parent');

    const response = await createSummary(token);

    expect(response.status).toBe(503);
    expect(response.body.error).toMatch(/AI service is not available right now/);
    expect(db.prepare('SELECT COUNT(*) AS count FROM ai_summaries').get().count).toBe(0);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();

    const stats = await request(app)
      .get(`/api/children/${ids.childId}/stats?weekStart=${dayOfCurrentWeek(0)}`)
      .set('Authorization', `Bearer ${token}`);
    expect(stats.status).toBe(200);

    const tasks = await request(app)
      .get(`/api/children/${ids.childId}/tasks`)
      .set('Authorization', `Bearer ${token}`);
    expect(tasks.status).toBe(200);
  });

  test('Gemini mode without a key is reported in the same way', async () => {
    process.env.AI_MODE = 'gemini';
    const savedKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const token = await tokenFor('linkedSpecialist');

    const response = await createSummary(token);

    expect(response.status).toBe(503);
    warn.mockRestore();
    if (savedKey !== undefined) process.env.GEMINI_API_KEY = savedKey;
  });
});
