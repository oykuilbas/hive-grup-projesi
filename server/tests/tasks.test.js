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
    .send({
      email: DEMO_USERS[user].email,
      password: DEMO_PASSWORD
    });

  expect(response.status).toBe(200);
  return response.body.token;
}

// A valid task body (FR-M4-01, FR-M4-03); tests override single fields.
function taskBody(overrides = {}) {
  return {
    title: 'Practice task',
    description: 'Test description',
    development_area: 'Language',
    due_date: '2026-11-20',
    ...overrides
  };
}

describe('HIVE-80 – Task endpoints', () => {
  test('Parent can list tasks for their child', async () => {
    const token = await tokenFor('parent');

    const response = await request(app)
      .get(`/api/children/${ids.childId}/tasks`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
  });
 test('Parent can create a task for their child', async () => {
  const token = await tokenFor('parent');

  const response = await request(app)
    .post(`/api/children/${ids.childId}/tasks`)
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: 'Reading practice',
      description: 'Read for 20 minutes',
      development_area: 'Language',
      due_date: '2026-11-20'
    });

  expect(response.status).toBe(201);
  expect(response.body.title).toBe('Reading practice');
  expect(response.body.status).toBe('Pending');
  expect(response.body.child_id).toBe(ids.childId)});
test('Unauthenticated users cannot access tasks', async () => {
  const response = await request(app)
    .get(`/api/children/${ids.childId}/tasks`);

  expect(response.status).toBe(401);
});
test('Cannot create a task without a title', async () => {
  const token = await tokenFor('parent');

  const response = await request(app)
    .post(`/api/children/${ids.childId}/tasks`)
    .set('Authorization', `Bearer ${token}`)
    .send({ description: 'Task without title' });

  expect(response.status).toBe(400);
});
test('Child cannot create a task', async () => {
  const token = await tokenFor('child');

  const response = await request(app)
    .post(`/api/children/${ids.childId}/tasks`)
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: 'Unauthorized task'
    });

  expect(response.status).toBe(403);
});
test('Child can complete their own task', async () => {
  const parentToken = await tokenFor('parent');

  const created = await request(app)
    .post(`/api/children/${ids.childId}/tasks`)
    .set('Authorization', `Bearer ${parentToken}`)
    .send(taskBody({ title: 'Complete homework' }));

  expect(created.status).toBe(201);

  const childToken = await tokenFor('child');

  const response = await request(app)
    .patch(`/api/tasks/${created.body.id}/complete`)
    .set('Authorization', `Bearer ${childToken}`);

  expect(response.status).toBe(200);
  expect(response.body.status).toBe('Completed');
  expect(response.body.completed_at).not.toBeNull();
});

test('Parent cannot complete a task', async () => {
  const parentToken = await tokenFor('parent');

  const created = await request(app)
    .post(`/api/children/${ids.childId}/tasks`)
    .set('Authorization', `Bearer ${parentToken}`)
    .send(taskBody({ title: 'Test task' }));

  const response = await request(app)
    .patch(`/api/tasks/${created.body.id}/complete`)
    .set('Authorization', `Bearer ${parentToken}`);

  expect(response.status).toBe(403);
});

test('Linked specialist can create a task', async () => {
  const token = await tokenFor('linkedSpecialist');

  const response = await request(app)
    .post(`/api/children/${ids.childId}/tasks`)
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: 'Speech practice',
      description: 'Practice speaking',
      development_area: 'Language',
      due_date: '2026-11-21'
    });

  expect(response.status).toBe(201);
  expect(response.body.title).toBe('Speech practice');
});

test('Child can view their own tasks', async () => {
  const token = await tokenFor('child');

  const response = await request(app)
    .get(`/api/children/${ids.childId}/tasks`)
    .set('Authorization', `Bearer ${token}`);

  expect(response.status).toBe(200);
  expect(Array.isArray(response.body)).toBe(true);
});

test('Unlinked specialist cannot view tasks', async () => {
  const token = await tokenFor('unlinkedSpecialist');

  const response = await request(app)
    .get(`/api/children/${ids.childId}/tasks`)
    .set('Authorization', `Bearer ${token}`);

  expect(response.status).toBe(403);
});

test('Unlinked specialist cannot create tasks', async () => {
  const token = await tokenFor('unlinkedSpecialist');

  const response = await request(app)
    .post(`/api/children/${ids.childId}/tasks`)
    .set('Authorization', `Bearer ${token}`)
    .send({ title: 'Unauthorized task' });

  expect(response.status).toBe(403);
});

});

describe('Task validation (FR-M4-02, FR-M4-03)', () => {
  test.each([
    ['without a development area', { development_area: undefined }],
    ['with an area outside the fixed list', { development_area: 'Music' }],
    ['without a due date', { due_date: undefined }],
    ['with an invalid due date', { due_date: '2026-02-30' }],
  ])('Cannot create a task %s', async (_name, overrides) => {
    const token = await tokenFor('parent');

    const response = await request(app)
      .post(`/api/children/${ids.childId}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send(taskBody(overrides));

    expect(response.status).toBe(400);
    expect(response.body.error).toBeTruthy();
  });

  test('Every area in the fixed list is accepted', async () => {
    const token = await tokenFor('parent');

    for (const area of ['Language', 'Motor', 'Cognitive', 'Social-Emotional', 'Self-Care']) {
      const response = await request(app)
        .post(`/api/children/${ids.childId}/tasks`)
        .set('Authorization', `Bearer ${token}`)
        .send(taskBody({ development_area: area }));

      expect(response.status).toBe(201);
      expect(response.body.development_area).toBe(area);
    }
  });
});

describe('Removed walking-skeleton endpoint', () => {
  test('GET /api/tasks no longer returns tasks of every child', async () => {
    for (const user of ['child', 'unlinkedSpecialist', 'parent']) {
      const token = await tokenFor(user);

      const response = await request(app)
        .get('/api/tasks')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(404);
      expect(Array.isArray(response.body)).toBe(false);
    }
  });
});