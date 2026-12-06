// M5 API tests: who may NOT read, add or edit observations (HIVE-91).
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

const BODY = { entry_date: '2026-11-18', text: 'Some observation' };

// The seed has two observations written by the linked teacher.
function teacherObservationId() {
  return db.prepare('SELECT id FROM observations WHERE specialist_id = ? ORDER BY id LIMIT 1')
    .get(ids.userIds.linkedSpecialist).id;
}

function edit(token, id) {
  return request(app)
    .patch(`/api/observations/${id}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ entry_date: '2026-11-19', text: 'Changed' });
}

describe('HIVE-91 – The child cannot see or add observations (FR-M5-06)', () => {
  test('Child gets 403 for the list, for adding and for editing', async () => {
    const token = await tokenFor('child');

    const list = await request(app).get(observationsPath()).set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(403);
    expect(Array.isArray(list.body)).toBe(false);

    const add = await request(app).post(observationsPath()).set('Authorization', `Bearer ${token}`).send(BODY);
    expect(add.status).toBe(403);

    expect((await edit(token, teacherObservationId())).status).toBe(403);
  });
});

describe('HIVE-91 – Only the author may edit (FR-M5-04)', () => {
  test('Another linked specialist can read but not edit the teacher\'s observation', async () => {
    const parent = await tokenFor('parent');
    const linked = await request(app)
      .post(`/api/children/${ids.childId}/links`)
      .set('Authorization', `Bearer ${parent}`)
      .send({ email: DEMO_USERS.unlinkedSpecialist.email, specialist_type: 'psychologist' });
    expect(linked.status).toBe(201);

    const psychologist = await tokenFor('unlinkedSpecialist');
    const list = await request(app).get(observationsPath()).set('Authorization', `Bearer ${psychologist}`);
    expect(list.status).toBe(200);

    const response = await edit(psychologist, teacherObservationId());
    expect(response.status).toBe(403);

    const unchanged = db.prepare('SELECT text, is_edited FROM observations WHERE id = ?').get(teacherObservationId());
    expect(unchanged.is_edited).toBe(0);
    expect(unchanged.text).not.toBe('Changed');
  });

  test('The parent cannot edit an observation', async () => {
    const parent = await tokenFor('parent');

    expect((await edit(parent, teacherObservationId())).status).toBe(403);
  });

  test('The author cannot edit any more after being unlinked (FR-M2-07)', async () => {
    const teacher = await tokenFor('linkedSpecialist');
    const parent = await tokenFor('parent');
    const unlinked = await request(app)
      .delete(`/api/children/${ids.childId}/links/${ids.userIds.linkedSpecialist}`)
      .set('Authorization', `Bearer ${parent}`);
    expect(unlinked.status).toBe(204);

    expect((await edit(teacher, teacherObservationId())).status).toBe(403);
    expect((await request(app).get(observationsPath()).set('Authorization', `Bearer ${teacher}`)).status).toBe(403);
  });
});

describe('HIVE-91 – Unlinked users and missing logins', () => {
  test('An unlinked specialist cannot read or add observations', async () => {
    const token = await tokenFor('unlinkedSpecialist');

    expect((await request(app).get(observationsPath()).set('Authorization', `Bearer ${token}`)).status).toBe(403);
    expect((await request(app).post(observationsPath()).set('Authorization', `Bearer ${token}`).send(BODY)).status).toBe(403);
  });

  test('Requests without a token are rejected with 401', async () => {
    expect((await request(app).get(observationsPath())).status).toBe(401);
    expect((await request(app).post(observationsPath()).send(BODY)).status).toBe(401);
    expect((await request(app).patch(`/api/observations/${teacherObservationId()}`).send(BODY)).status).toBe(401);
  });
});
