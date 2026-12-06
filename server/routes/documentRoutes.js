const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const multer = require('multer');
const db = require('../db');
const { requireAuth } = require('../middleware/authMiddleware');
const canAccessChild = require('../middleware/canAccessChild');
const { UPLOAD_DIR, MAX_UPLOAD_BYTES } = require('../config');

// M6 – Documents (SDD Section 4). Parent and linked specialists only:
// canAccessChild is used without allowChild, so a child gets 403 (FR-M6-05).
const router = express.Router();

// FR-M6-01, FR-M6-02 – only PDF, JPG and PNG. Both the MIME type sent by the
// browser and the file extension must match, so "photo.exe" sent as image/png
// is rejected.
const ALLOWED_FILES = {
  'application/pdf': { fileType: 'pdf', extensions: ['.pdf'] },
  'image/jpeg': { fileType: 'jpg', extensions: ['.jpg', '.jpeg'] },
  'image/png': { fileType: 'png', extensions: ['.png'] },
};

function fileTypeOf(file) {
  const allowed = ALLOWED_FILES[file.mimetype];
  const extension = path.extname(file.originalname || '').toLowerCase();
  return allowed && allowed.extensions.includes(extension) ? allowed.fileType : null;
}

// Files are saved under a random name; the original name is kept only in the
// database, so a file name sent by the user is never used as a path.
const storage = multer.diskStorage({
  destination(req, file, callback) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    callback(null, UPLOAD_DIR);
  },
  filename(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  // Keeps Turkish characters in file names (for example "Gelişim raporu.pdf").
  defParamCharset: 'utf8',
  fileFilter(req, file, callback) {
    if (fileTypeOf(file)) return callback(null, true);
    const error = new Error('Only PDF, JPG and PNG files can be uploaded.');
    error.code = 'INVALID_FILE_TYPE';
    return callback(error);
  },
});

// Runs multer and turns its errors into 400 responses with a clear message.
// multer deletes a partly saved file itself when the size limit is exceeded.
function receiveFile(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'The file is larger than 10 MB.' });
    }
    if (err.code === 'INVALID_FILE_TYPE') {
      return res.status(400).json({ error: err.message });
    }
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: 'Send exactly one file in the "file" field.' });
    }
    console.error('Could not receive file:', err.message);
    return res.status(500).json({ error: 'Could not upload the file' });
  });
}

const SELECT_DOCUMENT = `
  SELECT d.id, d.child_id, d.original_name, d.file_type, d.size_bytes,
         d.uploaded_by, u.name AS uploader_name, d.uploaded_at
  FROM documents d
  JOIN users u ON u.id = d.uploaded_by
`;

// M6 – Upload a document (FR-M6-01, FR-M6-02). The access check runs before
// multer, so a file from a user without access is never written to disk.
router.post('/children/:childId/documents', requireAuth, canAccessChild, receiveFile, (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Choose a PDF, JPG or PNG file to upload.' });
  }

  try {
    const result = db.prepare(`
      INSERT INTO documents (child_id, uploaded_by, original_name, file_type, size_bytes, stored_path)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      Number(req.params.childId),
      req.user.id,
      req.file.originalname,
      fileTypeOf(req.file),
      req.file.size,
      req.file.filename
    );

    const document = db.prepare(`${SELECT_DOCUMENT} WHERE d.id = ?`).get(result.lastInsertRowid);
    res.status(201).json(document);
  } catch (err) {
    fs.unlink(req.file.path, () => {});
    console.error('Could not save document:', err.message);
    res.status(500).json({ error: 'Could not save the document' });
  }
});

module.exports = router;
