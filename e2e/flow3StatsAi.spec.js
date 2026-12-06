const { test, expect } = require('@playwright/test');

// HIVE-109 – Flow 3 (SRS Section 4): the parent views weekly statistics and the AI summary.
// Given a week with 5 tasks due (2 Language tasks, both completed; 3 Motor tasks, 1 completed)
//   and the AI service in mock mode (set in playwright.config.js),
// When the parent opens the weekly dashboard and requests the AI summary,
// Then the total completion rate is 60%, Language 100% and Motor 33%, and the summary
//   is labelled "AI-generated" with links to its source records (FR-M7-01, FR-M7-02,
//   FR-M8-01, FR-M8-05, FR-M8-06, FR-M8-09).

const PASSWORD = 'Hive2026!';

async function apiLogin(request, email) {
  const response = await request.post('/api/auth/login', { data: { email, password: PASSWORD } });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).token;
}

function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

// A Monday in the future that changes on every run, so that reruns on the same
// database and the tasks of other tests never fall into this week.
function uniqueMonday() {
  const monday = new Date(Date.UTC(2031, 0, 6)); // Monday, 6 January 2031
  monday.setUTCDate(monday.getUTCDate() + 7 * (Date.now() % 2000));
  return monday.toISOString().slice(0, 10);
}

function dayOf(weekStart, offset) {
  const date = new Date(`${weekStart}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

test('HIVE-109 - Flow 3: parent views weekly statistics and the AI summary', async ({ page, request }) => {
  // Given: the week's tasks are created by the parent and three are completed by the child
  const weekStart = uniqueMonday();
  const parentToken = await apiLogin(request, 'parent@hive.test');
  const childToken = await apiLogin(request, 'child@hive.test');
  const children = await (await request.get('/api/children', { headers: bearer(parentToken) })).json();
  const childId = children[0].id;

  const plan = [
    ['Flow 3 – read a story', 'Language', 0, true],
    ['Flow 3 – name the colours', 'Language', 2, true],
    ['Flow 3 – hop on one foot', 'Motor', 1, true],
    ['Flow 3 – throw a ball', 'Motor', 3, false],
    ['Flow 3 – draw a circle', 'Motor', 4, false],
  ];
  const taskIds = [];
  for (const [title, area, day, completed] of plan) {
    const created = await request.post(`/api/children/${childId}/tasks`, {
      headers: bearer(parentToken),
      data: { title, development_area: area, due_date: dayOf(weekStart, day) },
    });
    expect(created.status()).toBe(201);
    const task = await created.json();
    taskIds.push(task.id);

    if (completed) {
      const done = await request.patch(`/api/tasks/${task.id}/complete`, { headers: bearer(childToken) });
      expect(done.status()).toBe(200);
    }
  }

  // When: the parent logs in and opens the weekly dashboard of that week
  await page.goto('/');
  await page.getByLabel('Email').fill('parent@hive.test');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
  await page.goto(`/parent/children/${childId}?week=${weekStart}`);

  // Then: the statistics of the week
  await expect(page.getByText('Completion rate: 60%')).toBeVisible();
  await expect(page.getByRole('row', { name: /Language/ })).toContainText('100%');
  await expect(page.getByRole('row', { name: /Motor/ })).toContainText('33%');

  // When: the parent requests the AI summary
  await page.getByRole('button', { name: 'Create AI summary' }).click();

  // Then: it is labelled and links to its five source records
  const summary = page.getByRole('article', { name: 'AI-generated summary' });
  await expect(summary.getByText('AI-generated', { exact: true })).toBeVisible();
  await expect(summary).toContainText('3 of 5 tasks were completed (60%)');

  const links = summary.getByRole('link');
  await expect(links).toHaveCount(5);
  const hrefs = await links.evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute('href')));
  expect(hrefs.sort()).toEqual(taskIds.map((id) => `#task-${id}`).sort());

  // and a source link opens the record on the page
  await links.first().click();
  const target = await links.first().getAttribute('href');
  await expect(page).toHaveURL(new RegExp(`${target}$`));
  await expect(page.locator(target)).toBeInViewport();
});
