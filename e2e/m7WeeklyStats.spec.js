const { test, expect } = require('@playwright/test');

// HIVE-101 – M7 end-to-end test: weekly statistics on the dashboard.
// Given a week with 3 tasks due (2 Cognitive tasks, both completed; 1 Self-Care task, not completed),
// When the linked teacher opens the child's weekly dashboard for that week,
// Then the completion rate is 67% (2 of 3, rounded to the nearest whole number),
//   Cognitive 100%, Self-Care 0% and Language "No tasks" (FR-M7-01 … FR-M7-04);
// When the teacher assigns one more task due in that week,
// Then the statistics are updated at once to 50% (2 of 4);
// and a week without tasks shows "No tasks" instead of a rate (FR-M7-03).

const PASSWORD = 'Hive2026!';
const PARENT = 'parent@hive.test';
const TEACHER = 'teacher@hive.test';

async function apiLogin(request, email) {
  const response = await request.post('/api/auth/login', { data: { email, password: PASSWORD } });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).token;
}

function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

// A Monday far in the future that changes on every run, so that reruns on the same
// database never fall into this week. It starts in 2071, after the weeks used by the
// Flow 3 test (2031 … 2069), so the two tests never share a week.
function uniqueMonday() {
  const monday = new Date(Date.UTC(2071, 0, 5)); // Monday, 5 January 2071
  monday.setUTCDate(monday.getUTCDate() + 7 * (Date.now() % 2000));
  return monday.toISOString().slice(0, 10);
}

function dayOf(weekStart, offset) {
  const date = new Date(`${weekStart}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

// One row of the statistics table, found by its development area.
function areaRow(page, area) {
  return page.getByRole('row', { name: new RegExp(`^${area}\\b`) });
}

test('HIVE-101 - M7: the linked teacher sees the weekly statistics, which update when a task is added', async ({ page, request }) => {
  // Make sure the teacher is linked: a failed local run of Flow 2 may have left the link removed.
  const parentToken = await apiLogin(request, PARENT);
  const childToken = await apiLogin(request, 'child@hive.test');
  const children = await (await request.get('/api/children', { headers: bearer(parentToken) })).json();
  const childId = children[0].id;
  const link = await request.post(`/api/children/${childId}/links`, {
    headers: bearer(parentToken),
    data: { email: TEACHER, specialist_type: 'teacher' },
  });
  expect([201, 409]).toContain(link.status());

  // Given: the week's tasks are created by the parent and two are completed by the child
  const weekStart = uniqueMonday();
  const plan = [
    ['M7 – sort the shapes', 'Cognitive', 0, true],
    ['M7 – count to twenty', 'Cognitive', 2, true],
    ['M7 – brush teeth alone', 'Self-Care', 4, false],
  ];
  for (const [title, area, day, completed] of plan) {
    const created = await request.post(`/api/children/${childId}/tasks`, {
      headers: bearer(parentToken),
      data: { title, development_area: area, due_date: dayOf(weekStart, day) },
    });
    expect(created.status()).toBe(201);

    if (completed) {
      const task = await created.json();
      const done = await request.patch(`/api/tasks/${task.id}/complete`, { headers: bearer(childToken) });
      expect(done.status()).toBe(200);
    }
  }

  // When: the linked teacher logs in and opens the child's dashboard for that week (FR-M7-04)
  await page.goto('/');
  await page.getByLabel('Email').fill(TEACHER);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
  await page.goto(`/specialist/children/${childId}?week=${weekStart}`);
  await expect(page.getByText(`Week of ${weekStart} – ${dayOf(weekStart, 6)}`)).toBeVisible();

  // Then: the total and the rate of each area (FR-M7-01, FR-M7-02, FR-M7-03)
  const total = page.locator('.stats-total');
  await expect(total).toHaveText('Completion rate: 67% (2 of 3 tasks completed)');
  await expect(areaRow(page, 'Cognitive').locator('td')).toHaveText(['2 of 2', '100%']);
  await expect(areaRow(page, 'Self-Care').locator('td')).toHaveText(['0 of 1', '0%']);
  await expect(areaRow(page, 'Language').locator('td')).toHaveText(['–', 'No tasks']);

  // When: the teacher assigns a Language task due in the same week
  await page.getByLabel('Title *').fill('M7 – name ten fruits');
  await page.getByLabel('Development Area').selectOption('Language');
  await page.getByLabel('Due Date').fill(dayOf(weekStart, 3));
  await page.getByRole('button', { name: 'Create Task' }).click();
  await expect(page.getByText('Task created successfully.')).toBeVisible();

  // Then: the statistics are updated without reloading the page
  await expect(total).toHaveText('Completion rate: 50% (2 of 4 tasks completed)');
  await expect(areaRow(page, 'Language').locator('td')).toHaveText(['0 of 1', '0%']);

  // When: the teacher moves to the next week, which has no tasks
  await page.getByRole('button', { name: 'Next Week' }).click();
  await expect(page.getByText(`Week of ${dayOf(weekStart, 7)} – ${dayOf(weekStart, 13)}`)).toBeVisible();

  // Then: "No tasks" is shown instead of a rate (FR-M7-03)
  await expect(total).toHaveText('Completion rate: No tasks');
  await expect(areaRow(page, 'Cognitive').locator('td')).toHaveText(['–', 'No tasks']);
});
