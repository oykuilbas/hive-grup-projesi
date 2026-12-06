const { DEVELOPMENT_AREAS } = require('../developmentAreas');
const { addDays } = require('../utils/dates');

// M7 – Weekly statistics. Pure functions: no database access, so they are
// easy to unit test (HIVE-98). The numbers are calculated here, never by the AI.

// Whole-number percentage rounded to the nearest integer, or null when there
// are no tasks, so that the screen can show "No tasks" (FR-M7-01, FR-M7-03).
function completionRate(completed, total) {
  return total === 0 ? null : Math.round((completed / total) * 100);
}

function countTasks(tasks) {
  const completed = tasks.filter((task) => task.status === 'Completed').length;
  return { total: tasks.length, completed, rate: completionRate(completed, tasks.length) };
}

// tasks: [{ development_area, due_date, status }, ...]
// weekStart: the Monday of the selected week, 'YYYY-MM-DD'
// Only tasks due from Monday to Sunday of that week are counted.
function calculateWeeklyStats(tasks, weekStart) {
  const weekEnd = addDays(weekStart, 6);
  const weekTasks = tasks.filter((task) =>
    typeof task.due_date === 'string' && task.due_date >= weekStart && task.due_date <= weekEnd);

  // Every area of the fixed list is shown, also when it has no tasks (FR-M7-02).
  const byArea = DEVELOPMENT_AREAS.map((area) => ({
    area,
    ...countTasks(weekTasks.filter((task) => task.development_area === area)),
  }));

  // Tasks created before the area list was enforced are shown as "Other".
  const other = weekTasks.filter((task) => !DEVELOPMENT_AREAS.includes(task.development_area));
  if (other.length > 0) {
    byArea.push({ area: 'Other', ...countTasks(other) });
  }

  return { weekStart, weekEnd, ...countTasks(weekTasks), byArea };
}

module.exports = { calculateWeeklyStats, completionRate };
