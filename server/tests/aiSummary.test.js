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

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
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

    expect(response.status).toBe(200);
    expect(response.body.audience).toBe('specialist');
    expect(response.body.summary).toContain('Task completion: 3/5 (60%)');
  });

  test('weekStart must be a Monday', async () => {
    const token = await tokenFor('parent');

    const response = await createSummary(token, '2026-12-02');

    expect(response.status).toBe(400);
  });
});
