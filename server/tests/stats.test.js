// M7 API tests for the weekly statistics endpoint (HIVE-99).
process.env.DB_PATH = ':memory:';

const request = require('supertest');
const db = require('../db');
const app = require('../app');
const { seedDatabase, dayOfCurrentWeek, DEMO_USERS, DEMO_PASSWORD } = require('../seed');

const WEEK = '2026-11-02'; // a Monday without seed data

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

function getStats(token, weekStart) {
  return request(app)
    .get(`/api/children/${ids.childId}/stats?weekStart=${weekStart}`)
    .set('Authorization', `Bearer ${token}`);
}

describe('HIVE-99 – Weekly statistics endpoint', () => {
  test('Parent gets the rates of tasks created and completed through the API (FR-M7-01, FR-M7-02)', async () => {
    const parent = await tokenFor('parent');
    const child = await tokenFor('child');
    const plan = [
      ['Language', '2026-11-02', true],
      ['Language', '2026-11-04', true],
      ['Motor', '2026-11-03', true],
      ['Motor', '2026-11-05', false],
      ['Motor', '2026-11-08', false],
      ['Motor', '2026-11-09', true], // next week: not counted
    ];
    for (const [area, dueDate, done] of plan) {
      const created = await request(app)
        .post(`/api/children/${ids.childId}/tasks`)
        .set('Authorization', `Bearer ${parent}`)
        .send({ title: `${area} task`, development_area: area, due_date: dueDate });
      expect(created.status).toBe(201);
      if (done) {
        const completed = await request(app)
          .patch(`/api/tasks/${created.body.id}/complete`)
          .set('Authorization', `Bearer ${child}`);
        expect(completed.status).toBe(200);
      }
    }

    const response = await getStats(parent, WEEK);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ weekStart: WEEK, weekEnd: '2026-11-08', total: 5, completed: 3, rate: 60 });
    const rates = Object.fromEntries(response.body.byArea.map((row) => [row.area, row.rate]));
    expect(rates).toEqual({ Language: 100, Motor: 33, Cognitive: null, 'Social-Emotional': null, 'Self-Care': null });
  });

  test('Linked specialist sees the seeded current week (FR-M7-04)', async () => {
    const token = await tokenFor('linkedSpecialist');

    const response = await getStats(token, dayOfCurrentWeek(0));

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ total: 5, completed: 3, rate: 60 });
  });

  test('A week without tasks returns no rate', async () => {
    const token = await tokenFor('parent');

    const response = await getStats(token, WEEK);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ total: 0, rate: null });
  });

  test.each([['missing', ''], ['not a Monday', '2026-11-03'], ['not a date', '2026-11-35']])(
    'weekStart that is %s is rejected', async (_name, weekStart) => {
      const token = await tokenFor('parent');

      const response = await getStats(token, weekStart);

      expect(response.status).toBe(400);
    }
  );

  test.each([['child', 403], ['unlinkedSpecialist', 403]])('%s cannot see the statistics', async (user, status) => {
    const token = await tokenFor(user);

    const response = await getStats(token, WEEK);

    expect(response.status).toBe(status);
  });
});
