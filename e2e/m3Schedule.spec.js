const { test, expect } = require('@playwright/test');

// HIVE-73 – M3 end-to-end test: add an event and see it in the weekly view.
// Given the parent and the child from the seed,
// When the parent opens the weekly schedule, moves to the next week and adds two
//   events on the same day (the later one first),
// Then both events are listed under that day, ordered by start time, and an end
//   time before the start time is rejected (FR-M3-01 … FR-M3-04);
// and the child sees the same events in their own weekly view, without the form
//   to add events (FR-M3-05).

const PASSWORD = 'Hive2026!';

async function uiLogin(page, email) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
}

// The <section> of one day in the weekly view, found by its heading ("Wednesday — 2026-12-16").
function daySection(page, heading) {
  return page.locator('section').filter({ has: page.getByRole('heading', { name: heading, exact: true }) });
}

async function addEvent(page, { title, date, start, end }) {
  await page.getByLabel('Event title').fill(title);
  await page.getByLabel('Event date').fill(date);
  await page.getByLabel('Start time').fill(start);
  await page.getByLabel('End time').fill(end);
  await page.getByRole('button', { name: 'Add Event' }).click();
}

test('HIVE-73 - M3: the parent adds events and the child sees them in the weekly view', async ({ browser }) => {
  // Titles are unique on every run, so reruns on the same database do not mix up.
  const runId = Date.now();
  const later = `Swimming lesson ${runId}`;
  const earlier = `Speech therapy ${runId}`;

  const parentContext = await browser.newContext();
  const childContext = await browser.newContext();
  const parentPage = await parentContext.newPage();
  const childPage = await childContext.newPage();

  try {
    // Given: the parent opens the child's weekly schedule from the dashboard
    await uiLogin(parentPage, 'parent@hive.test');
    await parentPage.getByRole('link', { name: 'Weekly dashboard' }).click();
    await parentPage.getByRole('link', { name: 'Weekly schedule' }).click();
    await expect(parentPage.getByRole('heading', { name: 'Weekly Schedule' })).toBeVisible();

    // and moves to the next week (FR-M3-04)
    await parentPage.getByRole('button', { name: 'Next Week' }).click();
    const wednesday = parentPage.getByRole('heading', { name: /^Wednesday — \d{4}-\d{2}-\d{2}$/ });
    await expect(wednesday).toBeVisible();
    const wednesdayHeading = await wednesday.textContent();
    const date = wednesdayHeading.slice(-10);

    // When: an end time before the start time is entered, it is rejected (FR-M3-02)
    await addEvent(parentPage, { title: later, date, start: '15:00', end: '14:00' });
    await expect(parentPage.getByRole('alert')).toHaveText('End time must be after start time.');

    // When: the parent adds two events on Wednesday, the later one first (FR-M3-01)
    await addEvent(parentPage, { title: later, date, start: '15:00', end: '16:00' });
    await expect(daySection(parentPage, wednesdayHeading).getByText(later)).toBeVisible();
    await addEvent(parentPage, { title: earlier, date, start: '09:30', end: '10:15' });

    // Then: both are listed under Wednesday, ordered by start time (FR-M3-03)
    const parentEvents = daySection(parentPage, wednesdayHeading)
      .getByRole('listitem')
      .filter({ hasText: String(runId) });
    await expect(parentEvents).toHaveText([
      `09:30 - 10:15 — ${earlier}`,
      `15:00 - 16:00 — ${later}`,
    ]);

    // When: the child opens their own weekly schedule and moves to the same week
    await uiLogin(childPage, 'child@hive.test');
    await childPage.getByRole('link', { name: 'My weekly schedule' }).click();
    await expect(childPage.getByRole('heading', { name: 'Weekly Schedule' })).toBeVisible();
    await childPage.getByRole('button', { name: 'Next Week' }).click();

    // Then: the child sees the same events in the same order (FR-M3-05)
    const childEvents = daySection(childPage, wednesdayHeading)
      .getByRole('listitem')
      .filter({ hasText: String(runId) });
    await expect(childEvents).toHaveText([
      `09:30 - 10:15 — ${earlier}`,
      `15:00 - 16:00 — ${later}`,
    ]);

    // but has no form to add or change events
    await expect(childPage.getByRole('heading', { name: 'Add Event' })).toHaveCount(0);
    await expect(childPage.getByRole('button', { name: 'Add Event' })).toHaveCount(0);
  } finally {
    await parentContext.close();
    await childContext.close();
  }
});
