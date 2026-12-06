const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/authMiddleware');
const canAccessChild = require('../middleware/canAccessChild');
const { parseId } = canAccessChild;
const { isValidDate } = require('../utils/dates');

// M5 – Specialist observations (SDD Section 4).
// The child is never given access: canAccessChild is used without allowChild,
// so a child account gets 403 for every observation request (FR-M5-06).
const router = express.Router();

const MAX_TEXT_LENGTH = 2000;

// The author's name comes from users; the specialist type from the current link.
const SELECT_OBSERVATION = `
  SELECT o.id, o.child_id, o.specialist_id, u.name AS author_name,
         l.specialist_type, o.entry_date, o.text, o.is_edited,
         o.created_at, o.updated_at
  FROM observations o
  JOIN users u ON u.id = o.specialist_id
  LEFT JOIN links l ON l.child_id = o.child_id AND l.specialist_id = o.specialist_id
`;

function toObservation(row) {
  return { ...row, is_edited: Boolean(row.is_edited) };
}

// Returns an error message, or null when the body is valid (FR-M5-02).
function validateObservation(body) {
  const { entry_date: entryDate, text } = body || {};
  if (!isValidDate(entryDate)) {
    return 'Date is required (YYYY-MM-DD).';
  }
  if (typeof text !== 'string' || !text.trim()) {
    return 'Observation text is required.';
  }
  if (text.trim().length > MAX_TEXT_LENGTH) {
    return `Observation text can be at most ${MAX_TEXT_LENGTH} characters.`;
  }
  return null;
}

// M5 – List a child's observations, newest first (FR-M5-03).
// Parent and linked specialists only.
router.get('/children/:childId/observations', requireAuth, canAccessChild, (req, res) => {
  try {
    const rows = db.prepare(`
      ${SELECT_OBSERVATION}
      WHERE o.child_id = ?
      ORDER BY o.entry_date DESC, o.id DESC
    `).all(Number(req.params.childId));

    res.json(rows.map(toObservation));
  } catch (err) {
    console.error('Could not list observations:', err.message);
    res.status(500).json({ error: 'Could not list observations' });
  }
});

// M5 – Add a dated observation (FR-M5-01). Only a linked specialist may add one;
// canAccessChild has already checked the current link.
router.post('/children/:childId/observations', requireAuth, canAccessChild, (req, res) => {
  if (req.user.role !== 'specialist') {
    return res.status(403).json({ error: 'Only linked specialists can add observations.' });
  }

  const error = validateObservation(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const result = db.prepare(`
      INSERT INTO observations (child_id, specialist_id, entry_date, text)
      VALUES (?, ?, ?, ?)
    `).run(Number(req.params.childId), req.user.id, req.body.entry_date, req.body.text.trim());

    const row = db.prepare(`${SELECT_OBSERVATION} WHERE o.id = ?`).get(result.lastInsertRowid);
    res.status(201).json(toObservation(row));
  } catch (err) {
    console.error('Could not add observation:', err.message);
    res.status(500).json({ error: 'Could not add observation' });
  }
});

// Finds the observation of :observationId and sets req.params.childId, so that
// canAccessChild checks the parent / current link exactly as for :childId routes.
function loadObservation(req, res, next) {
  const id = parseId(req.params.observationId);
  if (!id) {
    return res.status(400).json({ error: 'Invalid observation ID' });
  }

  try {
    const observation = db.prepare(
      'SELECT id, child_id, specialist_id FROM observations WHERE id = ?'
    ).get(id);
    if (!observation) {
      return res.status(404).json({ error: 'Observation not found' });
    }

    req.observation = observation;
    req.params.childId = String(observation.child_id);
    next();
  } catch (err) {
    console.error('Could not load observation:', err.message);
    res.status(500).json({ error: 'Could not load observation' });
  }
}

// M5 – Edit an observation (FR-M5-04, FR-M5-05). Only its author may edit it,
// and only while still linked to the child. The entry is marked as edited.
router.patch('/observations/:observationId', requireAuth, loadObservation, canAccessChild, (req, res) => {
  if (req.user.role !== 'specialist' || req.observation.specialist_id !== req.user.id) {
    return res.status(403).json({ error: 'Only the specialist who wrote this observation can edit it.' });
  }

  const error = validateObservation(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    db.prepare(`
      UPDATE observations
      SET entry_date = ?, text = ?, is_edited = 1, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(req.body.entry_date, req.body.text.trim(), req.observation.id);

    const row = db.prepare(`${SELECT_OBSERVATION} WHERE o.id = ?`).get(req.observation.id);
    res.json(toObservation(row));
  } catch (err) {
    console.error('Could not edit observation:', err.message);
    res.status(500).json({ error: 'Could not edit observation' });
  }
});

module.exports = router;
