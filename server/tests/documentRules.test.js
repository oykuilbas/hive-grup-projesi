// M6 API tests: file rules and child access (HIVE-96).
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hive-document-rules-'));

const request = require('supertest');
const db = require('../db');
const app = require('../app');
const { seedDatabase, DEMO_USERS, DEMO_PASSWORD } = require('../seed');

const TEN_MB = 10 * 1024 * 1024;
const PDF = Buffer.from('%PDF-1.4\n% synthetic test file\n');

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

function storedFiles() {
  return fs.readdirSync(process.env.UPLOAD_DIR).length;
}

function documentCount() {
  return db.prepare('SELECT COUNT(*) AS count FROM documents').get().count;
}

describe('HIVE-96 – File type and size rules (FR-M6-02)', () => {
  test.each([
    ['a text file', 'notes.txt', 'text/plain'],
    ['a GIF image', 'animation.gif', 'image/gif'],
    ['a program sent as an image', 'setup.exe', 'image/png'],
    ['a PDF with a PNG name', 'scan.png', 'application/pdf'],
  ])('%s is rejected and nothing is stored', async (_name, filename, contentType) => {
    const token = await tokenFor('parent');
    const filesBefore = storedFiles();

    const response = await upload(token, Buffer.from('content'), filename, contentType);

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Only PDF, JPG and PNG files can be uploaded.');
    expect(storedFiles()).toBe(filesBefore);
    expect(documentCount()).toBe(0);
  });

  test('A JPG photo is accepted', async () => {
    const token = await tokenFor('parent');

    const response = await upload(token, Buffer.from('ffd8ffe000104a464946', 'hex'), 'photo.JPEG', 'image/jpeg');

    expect(response.status).toBe(201);
    expect(response.body.file_type).toBe('jpg');
  });

  test('A file of exactly 10 MB is accepted', async () => {
    const token = await tokenFor('parent');

    const response = await upload(token, Buffer.alloc(TEN_MB, 1), 'big.pdf', 'application/pdf');

    expect(response.status).toBe(201);
    expect(response.body.size_bytes).toBe(TEN_MB);
  });

  test('A file larger than 10 MB is rejected and nothing is stored', async () => {
    const token = await tokenFor('parent');
    const filesBefore = storedFiles();

    const response = await upload(token, Buffer.alloc(TEN_MB + 1, 1), 'too-big.pdf', 'application/pdf');

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('The file is larger than 10 MB.');
    expect(storedFiles()).toBe(filesBefore);
    expect(documentCount()).toBe(0);
  });

  test('A request without a file, or with the wrong field name, is rejected', async () => {
    const token = await tokenFor('parent');

    const empty = await request(app)
      .post(`/api/children/${ids.childId}/documents`)
      .set('Authorization', `Bearer ${token}`);
    expect(empty.status).toBe(400);

    const wrongField = await request(app)
      .post(`/api/children/${ids.childId}/documents`)
      .set('Authorization', `Bearer ${token}`)
      .attach('document', PDF, { filename: 'report.pdf', contentType: 'application/pdf' });
    expect(wrongField.status).toBe(400);
  });
});

describe('HIVE-96 – The child and unlinked specialists have no access (FR-M6-05, FR-M2-07)', () => {
  async function uploadedDocumentId() {
    const parent = await tokenFor('parent');
    const response = await upload(parent, PDF, 'report.pdf', 'application/pdf');
    expect(response.status).toBe(201);
    return response.body.id;
  }

  test.each(['child', 'unlinkedSpecialist'])('%s gets 403 for list, upload, view and download', async (user) => {
    const documentId = await uploadedDocumentId();
    const token = await tokenFor(user);
    const filesBefore = storedFiles();

    const list = await request(app).get(`/api/children/${ids.childId}/documents`).set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(403);
    expect(Array.isArray(list.body)).toBe(false);

    expect((await upload(token, PDF, 'report.pdf', 'application/pdf')).status).toBe(403);
    expect(storedFiles()).toBe(filesBefore);

    for (const action of ['view', 'download']) {
      const response = await request(app)
        .get(`/api/documents/${documentId}/${action}`)
        .set('Authorization', `Bearer ${token}`);
      expect(response.status).toBe(403);
    }
  });

  test('A specialist loses access to documents as soon as they are unlinked', async () => {
    const documentId = await uploadedDocumentId();
    const specialist = await tokenFor('linkedSpecialist');
    const download = () => request(app)
      .get(`/api/documents/${documentId}/download`)
      .set('Authorization', `Bearer ${specialist}`);
    expect((await download()).status).toBe(200);

    const parent = await tokenFor('parent');
    await request(app)
      .delete(`/api/children/${ids.childId}/links/${ids.userIds.linkedSpecialist}`)
      .set('Authorization', `Bearer ${parent}`)
      .expect(204);

    expect((await download()).status).toBe(403);
  });

  test('Unknown or invalid document IDs and missing tokens are rejected', async () => {
    const token = await tokenFor('parent');

    expect((await request(app).get('/api/documents/99999/view').set('Authorization', `Bearer ${token}`)).status).toBe(404);
    expect((await request(app).get('/api/documents/abc/download').set('Authorization', `Bearer ${token}`)).status).toBe(400);
    expect((await request(app).get(`/api/children/${ids.childId}/documents`)).status).toBe(401);
  });
});
