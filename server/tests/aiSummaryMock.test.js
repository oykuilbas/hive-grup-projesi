// M8 API tests in mock mode (HIVE-108): what reaches the AI, who may ask,
// and that the mock answer is fixed. No request ever leaves the computer.
process.env.DB_PATH = ':memory:';
process.env.AI_MODE = 'mock';

const request = require('supertest');
const db = require('../db');
const app = require('../app');
const aiService = require('../services/ai/aiService');
const { seedDatabase, dayOfCurrentWeek, DEMO_USERS, DEMO_PASSWORD } = require('../seed');

const WEEK = '2026-11-02';

let ids;
let generateSpy;

beforeEach(() => {
  ids = seedDatabase();
  generateSpy = jest.spyOn(aiService, 'generateSummary');
});

afterEach(() => {
  generateSpy.mockRestore();
});

afterAll(() => db.close());

async function tokenFor(user) {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email: DEMO_USERS[user].email, password: DEMO_PASSWORD });

  expect(response.status).toBe(200);
  return response.body.token;
}

function createSummary(token, weekStart = WEEK, childId = ids.childId) {
  return request(app)
    .post(`/api/children/${childId}/ai-summaries`)
    .set('Authorization', `Bearer ${token}`)
    .send({ weekStart });
}

function insertTask(childId, title, dueDate, status = 'Pending') {
  return db.prepare(`
    INSERT INTO tasks (child_id, title, development_area, due_date, status, assigned_by)
    VALUES (?, ?, 'Language', ?, ?, ?)
  `).run(childId, title, dueDate, status, ids.userIds.parent).lastInsertRowid;
}

// A second family whose records must never reach the AI for our child.
function insertOtherChild() {
  const parentId = db.prepare(`
    INSERT INTO users (name, email, password_hash, role) VALUES ('Other Parent', 'other@hive.test', 'x', 'parent')
  `).run().lastInsertRowid;
  return db.prepare('INSERT INTO children (name, parent_id) VALUES (?, ?)').run('Other Child', parentId).lastInsertRowid;
}

describe('HIVE-108 – Only allowed records reach the AI (FR-M8-03)', () => {
  test('Only this child\'s records of the selected week are sent and listed as sources', async () => {
    const inWeek = insertTask(ids.childId, 'Week task', '2026-11-04', 'Completed');
    const nextWeek = insertTask(ids.childId, 'Next week task', '2026-11-09');
    const otherChild = insertOtherChild();
    const otherTask = insertTask(otherChild, 'Other child task', '2026-11-04');
    const observation = db.prepare(`
      INSERT INTO observations (child_id, specialist_id, entry_date, text) VALUES (?, ?, '2026-11-05', 'Week observation')
    `).run(ids.childId, ids.userIds.linkedSpecialist).lastInsertRowid;

    const token = await tokenFor('parent');
    const response = await createSummary(token);

    expect(response.status).toBe(201);
    expect(response.body.sources.map(({ type, id }) => `${type}-${id}`))
      .toEqual([`task-${inWeek}`, `observation-${observation}`]);

    const { prompt } = generateSpy.mock.calls[0][0];
    expect(prompt).toContain(`[task ${inWeek}] Week task`);
    expect(prompt).toContain(`[observation ${observation}]`);
    expect(prompt).not.toContain(`[task ${nextWeek}]`);
    expect(prompt).not.toContain(`[task ${otherTask}]`);
    expect(prompt).not.toContain('Other child task');
  });

  test('No names or e-mail addresses are sent to the AI', async () => {
    const token = await tokenFor('parent');

    await createSummary(token, dayOfCurrentWeek(0));

    const { prompt, systemInstruction } = generateSpy.mock.calls[0][0];
    const sent = `${systemInstruction}\n${prompt}`;
    for (const user of Object.values(DEMO_USERS)) {
      expect(sent).not.toContain(user.name);
      expect(sent).not.toContain(user.email);
    }
  });
});

describe('HIVE-108 – Prompts and labels', () => {
  test('Parents get the parent prompt and specialists the specialist prompt (FR-M8-02)', async () => {
    await createSummary(await tokenFor('parent'));
    await createSummary(await tokenFor('linkedSpecialist'));

    const [parentCall, specialistCall] = generateSpy.mock.calls.map(([input]) => input);
    expect(parentCall.audience).toBe('parent');
    expect(parentCall.systemInstruction).toContain('for a parent');
    expect(specialistCall.audience).toBe('specialist');
    expect(specialistCall.systemInstruction).toContain('for a specialist');
  });

  test('The safety rules are always sent (FR-M8-04)', async () => {
    await createSummary(await tokenFor('linkedSpecialist'));

    const { systemInstruction } = generateSpy.mock.calls[0][0];
    expect(systemInstruction).toMatch(/use only the records/i);
    expect(systemInstruction).toMatch(/information is missing/i);
    expect(systemInstruction).toMatch(/do not diagnose/i);
    expect(systemInstruction).toMatch(/do not suggest treatment/i);
  });

  test('Mock mode gives the same labelled summary for the same week (FR-M8-05, FR-M8-09)', async () => {
    const token = await tokenFor('parent');

    const first = await createSummary(token, dayOfCurrentWeek(0));
    const second = await createSummary(token, dayOfCurrentWeek(0));

    expect(first.body.label).toBe('AI-generated');
    expect(first.body.mode).toBe('mock');
    expect(second.body.summary).toBe(first.body.summary);
    expect(second.body.id).not.toBe(first.body.id);
  });

  test('A week without records says that information is missing', async () => {
    const response = await createSummary(await tokenFor('parent'), '2026-01-05');

    expect(response.status).toBe(201);
    expect(response.body.sources).toEqual([]);
    expect(response.body.summary).toContain('No tasks were due this week.');
    expect(response.body.summary).toContain('No specialist observations were recorded this week.');
  });
});

describe('HIVE-108 – Who may ask for a summary or give feedback', () => {
  test.each(['child', 'unlinkedSpecialist'])('%s gets 403 and the AI is never called', async (user) => {
    const response = await createSummary(await tokenFor(user));

    expect(response.status).toBe(403);
    expect(generateSpy).not.toHaveBeenCalled();
  });

  test('Without a token the request is rejected with 401', async () => {
    const response = await request(app)
      .post(`/api/children/${ids.childId}/ai-summaries`)
      .send({ weekStart: WEEK });

    expect(response.status).toBe(401);
    expect(generateSpy).not.toHaveBeenCalled();
  });

  test('The child and unlinked specialists cannot give feedback', async () => {
    const summary = await createSummary(await tokenFor('parent'));

    for (const user of ['child', 'unlinkedSpecialist']) {
      const response = await request(app)
        .post(`/api/ai-summaries/${summary.body.id}/feedback`)
        .set('Authorization', `Bearer ${await tokenFor(user)}`)
        .send({ rating: 'helpful' });
      expect(response.status).toBe(403);
    }
    expect(db.prepare('SELECT COUNT(*) AS count FROM ai_feedback').get().count).toBe(0);
  });

  test('A specialist who is unlinked can no longer ask for summaries', async () => {
    const specialist = await tokenFor('linkedSpecialist');
    expect((await createSummary(specialist)).status).toBe(201);

    await request(app)
      .delete(`/api/children/${ids.childId}/links/${ids.userIds.linkedSpecialist}`)
      .set('Authorization', `Bearer ${await tokenFor('parent')}`)
      .expect(204);

    expect((await createSummary(specialist)).status).toBe(403);
  });
});
