const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/authMiddleware');
const canAccessChild = require('../middleware/canAccessChild');
const { calculateWeeklyStats } = require('../services/statsService');
const { isMonday, addDays } = require('../utils/dates');

// M7 – Weekly statistics for the parent and linked specialists (FR-M7-04).
// The child cannot open them: canAccessChild is used without allowChild.
const router = express.Router();

// GET /api/children/:childId/stats?weekStart=2026-11-30
router.get('/children/:childId/stats', requireAuth, canAccessChild, (req, res) => {
  const { weekStart } = req.query;
  if (!isMonday(weekStart)) {
    return res.status(400).json({ error: 'weekStart must be a Monday (YYYY-MM-DD).' });
  }

  try {
    const tasks = db.prepare(`
      SELECT id, development_area, due_date, status
      FROM tasks
      WHERE child_id = ? AND due_date BETWEEN ? AND ?
    `).all(Number(req.params.childId), weekStart, addDays(weekStart, 6));

    res.json(calculateWeeklyStats(tasks, weekStart));
  } catch (err) {
    console.error('Could not calculate statistics:', err.message);
    res.status(500).json({ error: 'Could not calculate statistics' });
  }
});

module.exports = router;
