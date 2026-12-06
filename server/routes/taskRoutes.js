const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/authMiddleware');
const canAccessChild = require('../middleware/canAccessChild');
const { DEVELOPMENT_AREAS } = require('../developmentAreas');
const { isValidDate } = require('../utils/dates');

const router = express.Router();

router.use(requireAuth);

// M4 – List tasks for a child
router.get('/:childId/tasks', canAccessChild.allowChild, (req, res) => {
  try {
    const tasks = db.prepare(`
      SELECT id, child_id, title, description,
             development_area, due_date, assigned_by,
             status, completed_at
      FROM tasks
      WHERE child_id = ?
      ORDER BY id
    `).all(req.params.childId);

    res.json(tasks);
  } catch (err) {
    console.error('Could not list tasks:', err.message);
    res.status(500).json({ error: 'Could not list tasks' });
  }
});
// M4 – Create a task for a child
router.post('/:childId/tasks', canAccessChild, (req, res) => {
  try {
    const childId = Number(req.params.childId);
    if (!['parent', 'specialist'].includes(req.user.role?.toLowerCase())) {
  return res.status(403).json({
    error: 'Only parents and specialists can create tasks'
  });
}
    const { title, description, development_area, due_date } = req.body;

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Title is required' });
    }

    // FR-M4-02, FR-M4-03 – the area comes from the fixed list and a due date is required.
    if (!DEVELOPMENT_AREAS.includes(development_area)) {
      return res.status(400).json({
        error: `Development area is required and must be one of: ${DEVELOPMENT_AREAS.join(', ')}`
      });
    }

    if (!isValidDate(due_date)) {
      return res.status(400).json({ error: 'Due date is required (YYYY-MM-DD)' });
    }

    const result = db.prepare(`
      INSERT INTO tasks
        (child_id, title, description, development_area, due_date, assigned_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      childId,
      title.trim(),
      description ?? null,
      development_area,
      due_date,
      req.user.id
    );

    const task = db.prepare(
      'SELECT * FROM tasks WHERE id = ?'
    ).get(result.lastInsertRowid);

    res.status(201).json(task);
  } catch (err) {
    console.error('Could not create task:', err.message);
    res.status(500).json({ error: 'Could not create task' });
  }
});
module.exports = router;