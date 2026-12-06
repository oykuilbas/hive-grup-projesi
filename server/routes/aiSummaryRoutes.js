const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/authMiddleware');
const canAccessChild = require('../middleware/canAccessChild');
const { parseId } = canAccessChild;
const aiService = require('../services/ai/aiService');
const { buildSystemInstruction, buildPrompt, audienceForRole } = require('../services/ai/prompts');
const { calculateWeeklyStats } = require('../services/statsService');
const { isMonday, addDays } = require('../utils/dates');

// M8 – Role-based AI summary (SDD Section 4).
const router = express.Router();

// Every summary carries this label on the screen (FR-M8-05).
const AI_LABEL = 'AI-generated';

// FR-M8-07 – the two feedback values.
const RATINGS = ['helpful', 'incorrect'];

// FR-M8-08 – shown when the AI service cannot answer. Only this feature stops;
// the rest of the application keeps working.
const AI_UNAVAILABLE_MESSAGE =
  'The AI service is not available right now. Please try again later. All other features keep working.';

function excerpt(text, length = 80) {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

// The records of one child for one week (FR-M8-01). canAccessChild has already
// checked that the user is the parent or a currently linked specialist, and in
// the required scope both may see all of the child's records. Records of other
// children and other weeks are never selected, so they never reach the AI (FR-M8-03).
function collectWeekRecords(childId, weekStart) {
  const weekEnd = addDays(weekStart, 6);

  const tasks = db.prepare(`
    SELECT id, title, description, development_area, due_date, status
    FROM tasks
    WHERE child_id = ? AND due_date BETWEEN ? AND ?
    ORDER BY due_date, id
  `).all(childId, weekStart, weekEnd);

  const observations = db.prepare(`
    SELECT o.id, o.entry_date, o.text, l.specialist_type
    FROM observations o
    LEFT JOIN links l ON l.child_id = o.child_id AND l.specialist_id = o.specialist_id
    WHERE o.child_id = ? AND o.entry_date BETWEEN ? AND ?
    ORDER BY o.entry_date, o.id
  `).all(childId, weekStart, weekEnd);

  return { weekStart, weekEnd, tasks, observations, stats: calculateWeeklyStats(tasks, weekStart) };
}

// The source records shown under the summary (FR-M8-06). On the dashboard each
// one links to the record in the task or observation list (#task-15, #observation-7).
function describeSources(records) {
  return [
    ...records.tasks.map((task) => ({
      type: 'task',
      id: task.id,
      label: task.title,
      detail: `${task.development_area || 'No area'} · due ${task.due_date} · ${task.status}`,
    })),
    ...records.observations.map((observation) => ({
      type: 'observation',
      id: observation.id,
      label: `Observation of ${observation.entry_date}`,
      detail: excerpt(observation.text),
    })),
  ];
}

// M8 – Create an AI summary of a week for the parent or a linked specialist.
// Body: { "weekStart": "2026-11-30" } (a Monday). A child gets 403 from canAccessChild.
router.post('/children/:childId/ai-summaries', requireAuth, canAccessChild, async (req, res) => {
  const weekStart = req.body && req.body.weekStart;
  if (!isMonday(weekStart)) {
    return res.status(400).json({ error: 'weekStart must be a Monday (YYYY-MM-DD).' });
  }

  const childId = Number(req.params.childId);
  const audience = audienceForRole(req.user.role);

  try {
    const records = collectWeekRecords(childId, weekStart);
    const { text, mode } = await aiService.generateSummary({
      audience,
      systemInstruction: buildSystemInstruction(audience),
      prompt: buildPrompt(records),
      facts: {
        total: records.stats.total,
        completed: records.stats.completed,
        rate: records.stats.rate,
        observationCount: records.observations.length,
      },
    });

    const sources = describeSources(records);

    // The summary is saved with the type and id of each source record (HIVE-105).
    const saved = db.prepare(`
      INSERT INTO ai_summaries (child_id, requested_by, week_start, audience, summary_text, source_records)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      childId,
      req.user.id,
      weekStart,
      audience,
      text,
      JSON.stringify(sources.map(({ type, id }) => ({ type, id })))
    );
    const { created_at: createdAt } = db.prepare('SELECT created_at FROM ai_summaries WHERE id = ?')
      .get(saved.lastInsertRowid);

    res.status(201).json({
      id: saved.lastInsertRowid,
      childId,
      weekStart,
      weekEnd: records.weekEnd,
      audience,
      label: AI_LABEL,
      mode,
      summary: text,
      sources,
      createdAt,
    });
  } catch (err) {
    if (err instanceof aiService.AiUnavailableError) {
      // The reason is logged on the server only; the key is never logged.
      console.warn('AI service unavailable:', err.message);
      return res.status(503).json({ error: AI_UNAVAILABLE_MESSAGE });
    }
    console.error('Could not create AI summary:', err.message);
    res.status(500).json({ error: 'Could not create the AI summary' });
  }
});

// Finds the summary of :summaryId and sets req.params.childId, so that
// canAccessChild checks the parent / current link of that summary's child.
function loadSummary(req, res, next) {
  const id = parseId(req.params.summaryId);
  if (!id) {
    return res.status(400).json({ error: 'Invalid summary ID' });
  }

  try {
    const summary = db.prepare('SELECT id, child_id FROM ai_summaries WHERE id = ?').get(id);
    if (!summary) {
      return res.status(404).json({ error: 'Summary not found' });
    }

    req.summary = summary;
    req.params.childId = String(summary.child_id);
    next();
  } catch (err) {
    console.error('Could not load summary:', err.message);
    res.status(500).json({ error: 'Could not load summary' });
  }
}

// M8 – Save "helpful" or "incorrect" feedback for a summary (FR-M8-07).
// Body: { "rating": "helpful" }. A second feedback from the same user replaces the first.
router.post('/ai-summaries/:summaryId/feedback', requireAuth, loadSummary, canAccessChild, (req, res) => {
  const rating = req.body && req.body.rating;
  if (!RATINGS.includes(rating)) {
    return res.status(400).json({ error: 'rating must be "helpful" or "incorrect".' });
  }

  try {
    db.prepare(`
      INSERT INTO ai_feedback (summary_id, user_id, rating)
      VALUES (?, ?, ?)
      ON CONFLICT (summary_id, user_id)
      DO UPDATE SET rating = excluded.rating, created_at = CURRENT_TIMESTAMP
    `).run(req.summary.id, req.user.id, rating);

    res.json({ summaryId: req.summary.id, rating });
  } catch (err) {
    console.error('Could not save feedback:', err.message);
    res.status(500).json({ error: 'Could not save feedback' });
  }
});

module.exports = router;
