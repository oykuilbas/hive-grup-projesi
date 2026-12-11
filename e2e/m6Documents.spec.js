const fs = require('fs');
const { test, expect } = require('@playwright/test');

// HIVE-97 – M6 end-to-end test: upload and download a document.
// Given the parent and the teacher who is linked to the child in the seed,
// When the parent uploads a PDF on the child's documents page,
// Then a file of another type is rejected with an error message, and the PDF is
//   listed with its name, type and uploader (FR-M6-01, FR-M6-02, FR-M6-03);
// and the linked teacher sees the same document and can view and download it,
//   receiving exactly the uploaded file (FR-M6-03, FR-M6-04).

const PASSWORD = 'Hive2026!';
const PARENT = 'parent@hive.test';
const TEACHER = 'teacher@hive.test';

// A very small one-page PDF. The file is created in memory, so the test needs no fixture file.
const PDF_CONTENT = Buffer.from(
  '%PDF-1.4\n' +
  '1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj\n' +
  '2 0 obj <</Type /Pages /Kids [3 0 R] /Count 1>> endobj\n' +
  '3 0 obj <</Type /Page /Parent 2 0 R /MediaBox [0 0 200 200]>> endobj\n' +
  'trailer <</Root 1 0 R>>\n' +
  '%%EOF\n'
);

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

test('HIVE-97 - M6: the parent uploads a PDF and the linked teacher downloads it', async ({ browser, request }) => {
  // Make sure the teacher is linked: a failed local run of Flow 2 may have left the link removed.
  const parentToken = await apiLogin(request, PARENT);
  const children = await (await request.get('/api/children', { headers: bearer(parentToken) })).json();
  const child = children[0];
  const link = await request.post(`/api/children/${child.id}/links`, {
    headers: bearer(parentToken),
    data: { email: TEACHER, specialist_type: 'teacher' },
  });
  expect([201, 409]).toContain(link.status());

  // The file name is unique on every run, so reruns on the same database do not mix up.
  const fileName = `progress-report-${Date.now()}.pdf`;

  const parentContext = await browser.newContext();
  const teacherContext = await browser.newContext();
  const parentPage = await parentContext.newPage();
  const teacherPage = await teacherContext.newPage();

  try {
    // Given: the parent opens the child's documents page from the dashboard
    await uiLogin(parentPage, PARENT);
    await parentPage.getByRole('link', { name: 'Weekly dashboard' }).click();
    await parentPage.getByRole('link', { name: 'Documents' }).click();
    await expect(parentPage.getByRole('heading', { name: 'Documents', level: 1 })).toBeVisible();

    const fileInput = parentPage.getByLabel('File (PDF, JPG or PNG, at most 10 MB)');

    // When: a text file is chosen, it is rejected (FR-M6-02)
    await fileInput.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await parentPage.getByRole('button', { name: 'Upload' }).click();
    await expect(parentPage.getByRole('alert')).toHaveText('Only PDF, JPG and PNG files can be uploaded.');

    // When: the parent uploads a PDF (FR-M6-01)
    await fileInput.setInputFiles({ name: fileName, mimeType: 'application/pdf', buffer: PDF_CONTENT });
    await parentPage.getByRole('button', { name: 'Upload' }).click();

    // Then: it is listed with its name, type and uploader (FR-M6-03)
    await expect(parentPage.getByRole('status')).toHaveText(`"${fileName}" was uploaded.`);
    const parentRow = parentPage.locator('tbody tr').filter({ hasText: fileName });
    await expect(parentRow).toHaveCount(1);
    await expect(parentRow.locator('td').nth(1)).toHaveText('PDF');
    await expect(parentRow.locator('td').nth(3)).toHaveText('Ayşe Yılmaz');

    // When: the linked teacher opens the documents of the same child
    await uiLogin(teacherPage, TEACHER);
    await teacherPage.getByRole('link', { name: 'My children' }).click();
    await teacherPage.getByRole('link', { name: 'Open child profile' }).first().click();
    await teacherPage.getByRole('link', { name: 'Documents' }).click();

    // Then: the teacher sees the document uploaded by the parent
    const teacherRow = teacherPage.locator('tbody tr').filter({ hasText: fileName });
    await expect(teacherRow).toHaveCount(1);
    await expect(teacherRow.locator('td').nth(3)).toHaveText('Ayşe Yılmaz');

    // and can view it on the page (FR-M6-04)
    await teacherRow.getByRole('button', { name: 'View' }).click();
    await expect(teacherPage.getByRole('heading', { name: fileName, level: 2 })).toBeVisible();
    await expect(teacherPage.getByTitle(`Preview of ${fileName}`)).toBeVisible();

    // and download it: the downloaded file is exactly the uploaded one (FR-M6-04)
    const downloadPromise = teacherPage.waitForEvent('download');
    await teacherRow.getByRole('button', { name: 'Download' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(fileName);
    const downloaded = fs.readFileSync(await download.path());
    expect(downloaded.equals(PDF_CONTENT)).toBe(true);
  } finally {
    await parentContext.close();
    await teacherContext.close();
  }
});
