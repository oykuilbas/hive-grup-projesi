// M7 unit tests for calculateWeeklyStats (HIVE-98). No database is needed.
const { calculateWeeklyStats, completionRate } = require('../services/statsService');

const WEEK = '2026-11-30'; // Monday; the week ends on Sunday 2026-12-06

function task(development_area, due_date, status = 'Pending') {
  return { development_area, due_date, status };
}

function area(stats, name) {
  return stats.byArea.find((row) => row.area === name);
}

describe('HIVE-98 – calculateWeeklyStats', () => {
  test('Flow 3 example: 3 of 5 tasks done is 60%, Language 100%, Motor 33% (FR-M7-01, FR-M7-02)', () => {
    const tasks = [
      task('Language', '2026-11-30', 'Completed'),
      task('Language', '2026-12-02', 'Completed'),
      task('Motor', '2026-12-01', 'Completed'),
      task('Motor', '2026-12-03'),
      task('Motor', '2026-12-04'),
    ];

    const stats = calculateWeeklyStats(tasks, WEEK);

    expect(stats).toMatchObject({ weekStart: WEEK, weekEnd: '2026-12-06', total: 5, completed: 3, rate: 60 });
    expect(area(stats, 'Language')).toEqual({ area: 'Language', total: 2, completed: 2, rate: 100 });
    expect(area(stats, 'Motor')).toEqual({ area: 'Motor', total: 3, completed: 1, rate: 33 });
  });

  test('Areas without tasks have no rate, so the screen shows "No tasks" (FR-M7-03)', () => {
    const stats = calculateWeeklyStats([task('Language', '2026-12-01')], WEEK);

    expect(stats.byArea.map((row) => row.area))
      .toEqual(['Language', 'Motor', 'Cognitive', 'Social-Emotional', 'Self-Care']);
    expect(area(stats, 'Cognitive')).toEqual({ area: 'Cognitive', total: 0, completed: 0, rate: null });
  });

  test('A week without tasks has no rate (FR-M7-03)', () => {
    const stats = calculateWeeklyStats([], WEEK);

    expect(stats).toMatchObject({ total: 0, completed: 0, rate: null });
    expect(stats.byArea.every((row) => row.rate === null)).toBe(true);
  });

  test('Only tasks due from Monday to Sunday of the week are counted', () => {
    const tasks = [
      task('Motor', '2026-11-29', 'Completed'), // Sunday before
      task('Motor', '2026-11-30', 'Completed'), // Monday – counted
      task('Motor', '2026-12-06'), //              Sunday – counted
      task('Motor', '2026-12-07', 'Completed'), // Monday after
      task('Motor', null, 'Completed'), //         no due date
    ];

    const stats = calculateWeeklyStats(tasks, WEEK);

    expect(stats).toMatchObject({ total: 2, completed: 1, rate: 50 });
  });

  test('Tasks with an area outside the list are counted as "Other"', () => {
    const stats = calculateWeeklyStats([task('music', '2026-12-01', 'Completed'), task(null, '2026-12-02')], WEEK);

    expect(area(stats, 'Other')).toEqual({ area: 'Other', total: 2, completed: 1, rate: 50 });
    expect(stats.total).toBe(2);
  });

  test('completionRate rounds to the nearest whole number', () => {
    expect(completionRate(1, 3)).toBe(33);
    expect(completionRate(2, 3)).toBe(67);
    expect(completionRate(1, 8)).toBe(13);
    expect(completionRate(0, 4)).toBe(0);
    expect(completionRate(0, 0)).toBeNull();
  });
});
