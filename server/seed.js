const bcrypt = require('bcryptjs');
const db = require('./db');
const { seedLinks } = require('./seedLinks');

// Synthetic demo data only (NFR-04). Every account uses the same password.
const DEMO_PASSWORD = 'Hive2026!';

const DEMO_USERS = {
  parent: { name: 'Ayşe Yılmaz', email: 'parent@hive.test', role: 'parent' },
  child: { name: 'Deniz Yılmaz', email: 'child@hive.test', role: 'child' },
  // Linked to the child in the M2 seed (HIVE-59).
  linkedSpecialist: { name: 'Zeynep Kaya', email: 'teacher@hive.test', role: 'specialist' },
  // Never linked to the child: used to test that access is denied (FR-M2-07).
  unlinkedSpecialist: { name: 'Murat Demir', email: 'psychologist@hive.test', role: 'specialist' },
};

// Tables are emptied children-first so that foreign keys are never broken.
// When you add a table that references users or children, delete from it here
// before the existing lines.
// Uploaded files of deleted documents stay in server/uploads; delete that folder to clean up.
const TABLES_IN_DELETE_ORDER = [
  'ai_feedback', 'ai_summaries', 'documents', 'observations', 'events', 'links', 'tasks', 'children', 'users',
];

// Seed dates are relative to the current week (Monday = 0, Sunday = 6), so the
// weekly dashboard opens on a week that has sample data.
function dayOfCurrentWeek(offset) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + offset);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function seedDatabase() {
  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);

  // One transaction: if any step fails, nothing is changed.
  const run = db.transaction(() => {
    for (const table of TABLES_IN_DELETE_ORDER) {
      db.prepare(`DELETE FROM ${table}`).run();
      db.prepare('DELETE FROM sqlite_sequence WHERE name = ?').run(table);
    }

    const insertUser = db.prepare(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
    );
    const ids = {};
    for (const [key, user] of Object.entries(DEMO_USERS)) {
      ids[key] = insertUser.run(user.name, user.email, passwordHash, user.role).lastInsertRowid;
    }

    const childId = db
      .prepare('INSERT INTO children (name, birth_date, parent_id, user_id) VALUES (?, ?, ?, ?)')
      .run('Deniz Yılmaz', '2017-05-14', ids.parent, ids.child).lastInsertRowid;
    
seedLinks(db, { childId, userIds: ids });
    // M4/M7 – tasks due this week: 3 of 5 completed (60%), Language 2 of 2 (100%),
    // Motor 1 of 3 (33%). The same numbers as the Flow 3 example in the SRS.
    const insertTask = db.prepare(`
      INSERT INTO tasks (child_id, title, description, development_area, due_date, status, assigned_by, completed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 'Completed' THEN CURRENT_TIMESTAMP END)
    `);
    const weekTasks = [
      ['Read for 20 minutes', 'Read one chapter of a picture book.', 'Language', 0, 'Completed', ids.parent],
      ['Name five animals', 'Name five animals in the picture book.', 'Language', 2, 'Completed', ids.linkedSpecialist],
      ['Hop on one foot', 'Hop on one foot ten times.', 'Motor', 1, 'Completed', ids.linkedSpecialist],
      ['Throw and catch a ball', 'Throw and catch a ball five times.', 'Motor', 3, 'Pending', ids.linkedSpecialist],
      ['Draw a circle and a square', 'Draw the shapes with a pencil.', 'Motor', 4, 'Pending', ids.parent],
    ];
    for (const [title, description, area, day, status, assignedBy] of weekTasks) {
      insertTask.run(childId, title, description, area, dayOfCurrentWeek(day), status, assignedBy, status);
    }

    // M5 – sample observations written by the linked teacher (synthetic text).
    const insertObservation = db.prepare(
      'INSERT INTO observations (child_id, specialist_id, entry_date, text) VALUES (?, ?, ?, ?)'
    );
    insertObservation.run(childId, ids.linkedSpecialist, dayOfCurrentWeek(1),
      'Read a short story aloud with some help and answered two questions about it.');
    insertObservation.run(childId, ids.linkedSpecialist, dayOfCurrentWeek(3),
      'Joined a group game and waited for their turn without reminders.');

    return { userIds: ids, childId };
  });

  return run();
}

module.exports = { seedDatabase, dayOfCurrentWeek, DEMO_USERS, DEMO_PASSWORD };

// Run only when called directly (npm run seed), not when imported by tests.
if (require.main === module) {
  const result = seedDatabase();
  console.log('Seed complete.');
  console.log(`Demo accounts (password for all: ${DEMO_PASSWORD}):`);
  for (const user of Object.values(DEMO_USERS)) {
    console.log(`  ${user.role.padEnd(10)} ${user.email}`);
  }
  console.log(`Child record id: ${result.childId}`);
}
