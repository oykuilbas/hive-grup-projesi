const { test, expect } = require('@playwright/test');

// HIVE-92 – M5 end-to-end test: add and edit an observation.
// Given the teacher who is linked to the child in the seed,
// When the teacher adds a dated observation on the child's profile and then edits it,
// Then the observation is listed with its date, author and specialist type, the edited
//   text has an "edited" label, and an empty text is rejected
//   (FR-M5-01, FR-M5-02, FR-M5-04, FR-M5-05);
// and the parent sees the edited observation but cannot edit it (FR-M5-03, FR-M5-04).

const PASSWORD = 'Hive2026!';
const PARENT = 'parent@hive.test';
const TEACHER = 'teacher@hive.test';

async function apiLogin(request, email) {
  const response = await request.post('/api/auth/login', { data: { email, password: PASSWORD } });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).token;
}

async function uiLogin(page, email) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
}

function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

test('HIVE-92 - M5: a linked specialist adds and edits an observation', async ({ browser, request }) => {
  // Make sure the teacher is linked: a failed local run of Flow 2 may have left the link removed.
  const parentToken = await apiLogin(request, PARENT);
  const children = await (await request.get('/api/children', { headers: bearer(parentToken) })).json();
  const child = children[0];
  const link = await request.post(`/api/children/${child.id}/links`, {
    headers: bearer(parentToken),
    data: { email: TEACHER, specialist_type: 'teacher' },
  });
  expect([201, 409]).toContain(link.status());

  // The text is unique on every run, so reruns on the same database do not mix up.
  const runId = Date.now();
  const firstText = `Built a tower of six blocks without help (${runId}).`;
  const editedText = `Built a tower of eight blocks without help (${runId}).`;

  const teacherContext = await browser.newContext();
  const parentContext = await browser.newContext();
  const teacherPage = await teacherContext.newPage();
  const parentPage = await parentContext.newPage();

  try {
    // Given: the teacher opens the child's profile
    await uiLogin(teacherPage, TEACHER);
    await teacherPage.getByRole('link', { name: 'My children' }).click();
    await teacherPage.getByRole('link', { name: 'Open child profile' }).first().click();
    await expect(teacherPage.getByRole('heading', { name: child.name })).toBeVisible();

    const observations = teacherPage.getByRole('region', { name: 'Specialist observations' });
    await expect(observations.getByRole('heading', { name: 'Add an observation' })).toBeVisible();

    // When: the observation text is empty, it is rejected (FR-M5-02)
    await observations.getByRole('button', { name: 'Save observation' }).click();
    await expect(observations.getByRole('alert')).toHaveText('Write the observation text.');

    // When: the teacher writes a dated observation (FR-M5-01)
    const entryDate = await observations.getByLabel('Date *').inputValue();
    expect(entryDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await observations.getByLabel('Observation *').fill(firstText);
    await observations.getByRole('button', { name: 'Save observation' }).click();

    // Then: it is listed with the date, the author and the specialist type, not yet edited
    await expect(observations.getByRole('status')).toHaveText('Observation saved.');
    const entry = observations.locator('li.record-item').filter({ hasText: firstText });
    await expect(entry).toBeVisible();
    await expect(entry).toContainText(`${entryDate} · Zeynep Kaya (teacher)`);
    await expect(entry.getByText('edited', { exact: true })).toHaveCount(0);

    // Its id is used to find it again after the text changes.
    const entryId = await entry.getAttribute('id');
    expect(entryId).toMatch(/^observation-\d+$/);
    const sameEntry = teacherPage.locator(`#${entryId}`);

    // When: the author edits the observation (FR-M5-04)
    await sameEntry.getByRole('button', { name: 'Edit' }).click();
    await sameEntry.getByLabel('Observation *').fill(editedText);
    await sameEntry.getByRole('button', { name: 'Save changes' }).click();

    // Then: the new text is shown with the "edited" label (FR-M5-05)
    await expect(observations.getByRole('status')).toHaveText('Observation updated.');
    await expect(sameEntry).toContainText(editedText);
    await expect(sameEntry).not.toContainText(firstText);
    await expect(sameEntry.getByText('edited', { exact: true })).toBeVisible();

    // When: the parent opens the child's weekly dashboard
    await uiLogin(parentPage, PARENT);
    await parentPage.getByRole('link', { name: 'Weekly dashboard' }).click();

    // Then: the parent sees the edited observation with its author, but no Edit button (FR-M5-03)
    const parentEntry = parentPage.locator(`#${entryId}`);
    await expect(parentEntry).toContainText(editedText);
    await expect(parentEntry).toContainText('Zeynep Kaya (teacher)');
    await expect(parentEntry.getByText('edited', { exact: true })).toBeVisible();
    await expect(parentEntry.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await expect(
      parentPage.getByRole('region', { name: 'Specialist observations' }).getByRole('heading', { name: 'Add an observation' })
    ).toHaveCount(0);
  } finally {
    await teacherContext.close();
    await parentContext.close();
  }
});
