const path = require('path');

// Reads settings from server/.env if the file exists (it is not committed to Git).
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

// Local development works without a .env file (NFR-05): a fixed development
// secret is used. Set your own JWT_SECRET in server/.env if you prefer.
const JWT_SECRET = process.env.JWT_SECRET || 'hive-local-development-secret';

// Login tokens expire after 1 hour (NFR-02).
const JWT_EXPIRES_IN = '1h';

// M6 – uploaded documents are stored in this folder. It is ignored by Git.
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');

// FR-M6-02 – files larger than 10 MB are rejected.
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

module.exports = { JWT_SECRET, JWT_EXPIRES_IN, UPLOAD_DIR, MAX_UPLOAD_BYTES };
