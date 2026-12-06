const express = require('express');
const assignedTaskRoutes = require('./routes/assignedTaskRoutes');
const taskCompletionRoutes = require('./routes/taskCompletionRoutes');
const eventRoutes = require('./routes/eventRoutes');
const db = require('./db');

const authRoutes = require('./routes/authRoutes');
const taskRoutes = require('./routes/taskRoutes');
const { requireAuth } = require('./middleware/authMiddleware');

const { createM2Router } = require('./routes/m2Routes');
const observationRoutes = require('./routes/observationRoutes');
const documentRoutes = require('./routes/documentRoutes');
const statsRoutes = require('./routes/statsRoutes');
const aiSummaryRoutes = require('./routes/aiSummaryRoutes');

// The app is created here and started in index.js, so that API tests
// (Jest + Supertest) can use the app without opening a port.
const app = express();

app.use(express.json());

// Health check: shows that the backend is running.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// M1 – Login and roles
app.use('/api/auth', authRoutes);
app.use('/api/children', taskRoutes);
app.use('/api/tasks', taskCompletionRoutes);
app.use('/api/tasks', assignedTaskRoutes);
app.use('/api/children', eventRoutes);

// M2 – child listing and parent-managed specialist links.
app.use('/api', createM2Router({ db, requireAuth }));

// M5 – Specialist observations
app.use('/api', observationRoutes);

// M6 – Documents
app.use('/api', documentRoutes);

// M7 – Weekly statistics
app.use('/api', statsRoutes);

// M8 – Role-based AI summary
app.use('/api', aiSummaryRoutes);

// The walking-skeleton endpoint GET /api/tasks was removed: it returned every
// child's tasks to any logged-in user without checking the child (FR-M2-07).
// Tasks are read through GET /api/children/:childId/tasks instead.

module.exports = app;
