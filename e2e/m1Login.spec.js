const { test, expect } = require('@playwright/test');

// HIVE-58 – M1 end-to-end test: each role logs in to its own screen.
// Given the three demo accounts from the seed (one per role),
// When each user logs in with email and password,
// Then they land on their own role's home screen, cannot open another role's
//   screen, and can log out again (FR-M1-01, FR-M1-03, FR-M1-05, FR-M1-07).
// A wrong password is rejected with an error message (FR-M1-02).

const PASSWORD = 'Hive2026!';

const ROLES = [
  {
    role: 'parent',
    email: 'parent@hive.test',
    name: 'Ayşe Yılmaz',
    label: 'Parent',
    home: '/parent',
    heading: 'Welcome, Ayşe Yılmaz',
    otherRolePage: '/specialist/children',
  },
  {
    role: 'specialist',
    email: 'teacher@hive.test',
    name: 'Zeynep Kaya',
    label: 'Specialist',
    home: '/specialist',
    heading: 'Welcome, Zeynep Kaya',
    otherRolePage: '/parent',
  },
  {
    role: 'child',
    email: 'child@hive.test',
    name: 'Deniz Yılmaz',
    label: 'Child',
    home: '/child',
    heading: 'Hi, Deniz Yılmaz',
    otherRolePage: '/parent',
  },
];

async function logIn(page, email, password) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

for (const account of ROLES) {
  test(`HIVE-58 - M1: the ${account.role} logs in to their own screen`, async ({ page }) => {
    // Not logged in: the app opens the login page, which has no role selector (FR-M1-03)
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
    await expect(page.getByRole('combobox')).toHaveCount(0);

    // When: the user logs in
    await logIn(page, account.email, PASSWORD);

    // Then: they see their own home screen, with their name and role in the top bar
    await expect(page).toHaveURL(new RegExp(`${account.home}$`));
    await expect(page.getByRole('heading', { name: account.heading })).toBeVisible();
    await expect(page.locator('.top-bar-user')).toContainText(`${account.name} · ${account.label}`);

    // and another role's screen sends them back to their own home (FR-M1-05)
    await page.goto(account.otherRolePage);
    await expect(page).toHaveURL(new RegExp(`${account.home}$`));
    await expect(page.getByRole('heading', { name: account.heading })).toBeVisible();

    // When: the user logs out (FR-M1-07)
    await page.getByRole('button', { name: 'Log out' }).click();

    // Then: the login page is shown and the home screen needs a new login
    await expect(page).toHaveURL(/\/login$/);
    await page.goto(account.home);
    await expect(page).toHaveURL(/\/login$/);
  });
}

test('HIVE-58 - M1: a wrong password is rejected with an error message', async ({ page }) => {
  await page.goto('/login');
  await logIn(page, 'parent@hive.test', 'wrong-password');

  await expect(page.getByRole('alert')).toHaveText(
    'Wrong email or password. Check your details and try again.'
  );
  await expect(page).toHaveURL(/\/login$/);
});
