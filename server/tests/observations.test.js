// M5 API tests: adding and listing observations (HIVE-88).
process.env.DB_PATH = ':memory:';

const request = require('supertest');
const db = require('../db');
const app = require('../app');
const { seedDatabase, DEMO_USERS, DEMO_PASSWORD } = require('../seed');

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

function observationsPath() {
  return `/api/children/${ids.childId}/observations`;
}

describe('HIVE-88 – Observation endpoints', () => {
  test('Linked specialist adds a dated observation (FR-M5-01)', async () => {
    const token = await tokenFor('linkedSpecialist');

    const response = await request(app)
      .post(observationsPath())
      .set('Authorization', `Bearer ${token}`)
      .send({ entry_date: '2026-11-18', text: '  Counted to twenty without help.  ' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      child_id: ids.childId,
      specialist_id: ids.userIds.linkedSpecialist,
      author_name: DEMO_USERS.linkedSpecialist.name,
      specialist_type: 'teacher',
      entry_date: '2026-11-18',
      text: 'Counted to twenty without help.',
      is_edited: false,
    });
  });

  test('Parent sees observations newest first with author and type (FR-M5-03)', async () => {
    const specialist = await tokenFor('linkedSpecialist');
    for (const [date, text] of [['2026-11-10', 'Older entry'], ['2026-11-12', 'Newer entry']]) {
      const created = await request(app)
        .post(observationsPath())
        .set('Authorization', `Bearer ${specialist}`)
        .send({ entry_date: date, text });
      expect(created.status).toBe(201);
    }

    const parent = await tokenFor('parent');
    const response = await request(app)
      .get(observationsPath())
      .set('Authorization', `Bearer ${parent}`);

    expect(response.status).toBe(200);
    const dates = response.body.map((observation) => observation.entry_date);
    expect(dates).toEqual([...dates].sort().reverse());

    const older = response.body.findIndex((observation) => observation.text === 'Older entry');
    const newer = response.body.findIndex((observation) => observation.text === 'Newer entry');
    expect(newer).toBeLessThan(older);
    expect(response.body[newer]).toMatchObject({
      author_name: DEMO_USERS.linkedSpecialist.name,
      specialist_type: 'teacher',
    });
  });

  test('Linked specialist can list the observations', async () => {
    const token = await tokenFor('linkedSpecialist');

    const response = await request(app)
      .get(observationsPath())
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.length).toBeGreaterThan(0);
  });

  test.each([
    ['a missing date', { text: 'No date' }],
    ['an invalid date', { entry_date: '2026-13-01', text: 'Bad date' }],
    ['empty text', { entry_date: '2026-11-18', text: '   ' }],
    ['missing text', { entry_date: '2026-11-18' }],
    ['text that is too long', { entry_date: '2026-11-18', text: 'a'.repeat(2001) }],
  ])('Observation with %s is rejected (FR-M5-02)', async (_name, body) => {
    const token = await tokenFor('linkedSpecialist');

    const response = await request(app)
      .post(observationsPath())
      .set('Authorization', `Bearer ${token}`)
      .send(body);

    expect(response.status).toBe(400);
    expect(response.body.error).toBeTruthy();
  });

  test('Parent cannot add an observation', async () => {
    const token = await tokenFor('parent');

    const response = await request(app)
      .post(observationsPath())
      .set('Authorization', `Bearer ${token}`)
      .send({ entry_date: '2026-11-18', text: 'Parent note' });

    expect(response.status).toBe(403);
  });
});

describe('HIVE-89 – Editing an observation', () => {
  async function createObservation(token) {
    const response = await request(app)
      .post(observationsPath())
      .set('Authorization', `Bearer ${token}`)
      .send({ entry_date: '2026-11-18', text: 'First version' });
    expect(response.status).toBe(201);
    return response.body;
  }

  test('Author edits the observation and it is marked as edited (FR-M5-04, FR-M5-05)', async () => {
    const token = await tokenFor('linkedSpecialist');
    const observation = await createObservation(token);

    const response = await request(app)
      .patch(`/api/observations/${observation.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ entry_date: '2026-11-19', text: 'Corrected version' });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: observation.id,
      entry_date: '2026-11-19',
      text: 'Corrected version',
      is_edited: true,
    });

    const parent = await tokenFor('parent');
    const list = await request(app)
      .get(observationsPath())
      .set('Authorization', `Bearer ${parent}`);
    const listed = list.body.find((item) => item.id === observation.id);
    expect(listed.is_edited).toBe(true);
    expect(listed.text).toBe('Corrected version');
  });

  test('Edited text is validated like a new observation', async () => {
    const token = await tokenFor('linkedSpecialist');
    const observation = await createObservation(token);

    const response = await request(app)
      .patch(`/api/observations/${observation.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ entry_date: '2026-11-19', text: '' });

    expect(response.status).toBe(400);
  });

  test('Unknown and invalid observation IDs are rejected', async () => {
    const token = await tokenFor('linkedSpecialist');
    const body = { entry_date: '2026-11-19', text: 'Text' };

    const missing = await request(app)
      .patch('/api/observations/99999')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
    expect(missing.status).toBe(404);

    const invalid = await request(app)
      .patch('/api/observations/abc')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
    expect(invalid.status).toBe(400);
  });
});
