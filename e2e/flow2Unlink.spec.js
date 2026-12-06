const { test, expect } = require('@playwright/test');

// HIVE-66 – Flow 2 (SRS Section 4): an unlinked specialist loses access.
// Given a linked specialist who is logged in with a valid token,
// When the parent unlinks the specialist and the specialist then requests the child's tasks,
// Then the API returns 403 Forbidden and no child data is returned (FR-M2-04, FR-M2-07).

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

test('HIVE-66 - Flow 2: an unlinked specialist loses access to the child', async ({ browser, request }) => {
  // Make sure the teacher is linked: a local rerun may have left the link removed.
  const parentToken = await apiLogin(request, PARENT);
  const children = await (await request.get('/api/children', { headers: bearer(parentToken) })).json();
  const child = children[0];
  const link = await request.post(`/api/children/${child.id}/links`, {
    headers: bearer(parentToken),
    data: { email: TEACHER, specialist_type: 'teacher' },
  });
  expect([201, 409]).toContain(link.status());

  const specialistContext = await browser.newContext();
  const parentContext = await browser.newContext();
  const specialistPage = await specialistContext.newPage();
  const parentPage = await parentContext.newPage();

  try {
    // Given: the specialist is logged in and can see the child
    await uiLogin(specialistPage, TEACHER);
    await specialistPage.getByRole('link', { name: 'My children' }).click();
    await expect(specialistPage.getByRole('heading', { name: child.name })).toBeVisible();

    const specialistToken = await specialistPage.evaluate(() => localStorage.getItem('hive_token'));
    expect(specialistToken).toBeTruthy();
    const before = await request.get(`/api/children/${child.id}/tasks`, { headers: bearer(specialistToken) });
    expect(before.status()).toBe(200);

    // When: the parent unlinks the specialist after the confirmation step
    await uiLogin(parentPage, PARENT);
    await parentPage.getByRole('link', { name: 'Linked specialists' }).click();
    const specialistRow = parentPage.locator('li').filter({ hasText: TEACHER });
    await expect(specialistRow).toBeVisible();

    parentPage.once('dialog', (dialog) => dialog.accept());
    await specialistRow.getByRole('button', { name: 'Unlink' }).click();
    await expect(parentPage.locator('li').filter({ hasText: TEACHER })).toHaveCount(0);

    // Then: the same, still valid token gets 403 and no child data
    const after = await request.get(`/api/children/${child.id}/tasks`, { headers: bearer(specialistToken) });
    expect(after.status()).toBe(403);
    const body = await after.json();
    expect(Array.isArray(body)).toBe(false);
    expect(Object.keys(body)).toEqual(['error']);

    // and the specialist's screen no longer lists the child
    await specialistPage.reload();
    await expect(specialistPage.getByText('No children are linked to your account yet.')).toBeVisible();
  } finally {
    // Put the link back, so the other tests and the demo start from the seed state.
    await request.post(`/api/children/${child.id}/links`, {
      headers: bearer(parentToken),
      data: { email: TEACHER, specialist_type: 'teacher' },
    });
    await specialistContext.close();
    await parentContext.close();
  }
});
