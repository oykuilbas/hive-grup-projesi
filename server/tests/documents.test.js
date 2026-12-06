// M6 API tests: uploading documents (HIVE-93).
// Files are written to a temporary folder, never to server/uploads.
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hive-documents-'));

const request = require('supertest');
const db = require('../db');
const app = require('../app');
const { seedDatabase, DEMO_USERS, DEMO_PASSWORD } = require('../seed');

const PDF = Buffer.from('%PDF-1.4\n% synthetic test file\n');
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

let ids;

beforeEach(() => {
  ids = seedDatabase();
});

afterAll(() => {
  db.close();
  fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true });
});

async function tokenFor(user) {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email: DEMO_USERS[user].email, password: DEMO_PASSWORD });

  expect(response.status).toBe(200);
  return response.body.token;
}

function upload(token, buffer, filename, contentType) {
  return request(app)
    .post(`/api/children/${ids.childId}/documents`)
    .set('Authorization', `Bearer ${token}`)
    .attach('file', buffer, { filename, contentType });
}

describe('HIVE-93 – Uploading documents', () => {
  test('Parent uploads a PDF (FR-M6-01)', async () => {
    const token = await tokenFor('parent');

    const response = await upload(token, PDF, 'Gelişim raporu.pdf', 'application/pdf');

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      child_id: ids.childId,
      original_name: 'Gelişim raporu.pdf',
      file_type: 'pdf',
      size_bytes: PDF.length,
      uploaded_by: ids.userIds.parent,
      uploader_name: DEMO_USERS.parent.name,
    });
    expect(response.body.stored_path).toBeUndefined();

    const stored = db.prepare('SELECT stored_path FROM documents WHERE id = ?').get(response.body.id);
    expect(fs.existsSync(path.join(process.env.UPLOAD_DIR, stored.stored_path))).toBe(true);
  });

  test('Linked specialist uploads a PNG image', async () => {
    const token = await tokenFor('linkedSpecialist');

    const response = await upload(token, PNG, 'drawing.png', 'image/png');

    expect(response.status).toBe(201);
    expect(response.body.file_type).toBe('png');
    expect(response.body.uploader_name).toBe(DEMO_USERS.linkedSpecialist.name);
  });

  test('A file of another type is rejected (FR-M6-02)', async () => {
    const token = await tokenFor('parent');

    const response = await upload(token, Buffer.from('hello'), 'notes.txt', 'text/plain');

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/PDF, JPG and PNG/);
  });
});

describe('HIVE-94 – Listing, viewing and downloading documents', () => {
  test('Parent and linked specialist see the list with name, type, uploader and date (FR-M6-03)', async () => {
    const specialist = await tokenFor('linkedSpecialist');
    const uploaded = await upload(specialist, PDF, 'report.pdf', 'application/pdf');
    expect(uploaded.status).toBe(201);

    for (const user of ['parent', 'linkedSpecialist']) {
      const token = await tokenFor(user);
      const response = await request(app)
        .get(`/api/children/${ids.childId}/documents`)
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual([
        expect.objectContaining({
          id: uploaded.body.id,
          original_name: 'report.pdf',
          file_type: 'pdf',
          uploader_name: DEMO_USERS.linkedSpecialist.name,
          uploaded_at: expect.any(String),
        }),
      ]);
    }
  });

  test('Parent views a document in the browser (FR-M6-04)', async () => {
    const token = await tokenFor('parent');
    const uploaded = await upload(token, PDF, 'report.pdf', 'application/pdf');

    const response = await request(app)
      .get(`/api/documents/${uploaded.body.id}/view`)
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/pdf/);
    expect(response.headers['content-disposition']).toMatch(/^inline/);
    expect(Buffer.compare(response.body, PDF)).toBe(0);
  });

  test('Linked specialist downloads a document with its original name (FR-M6-04)', async () => {
    const parent = await tokenFor('parent');
    const uploaded = await upload(parent, PNG, 'Çizim.png', 'image/png');

    const specialist = await tokenFor('linkedSpecialist');
    const response = await request(app)
      .get(`/api/documents/${uploaded.body.id}/download`)
      .set('Authorization', `Bearer ${specialist}`);

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/image\/png/);
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename*=UTF-8''${encodeURIComponent('Çizim.png')}`
    );
  });
});
