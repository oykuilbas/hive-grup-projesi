// Shared date helpers. Dates are plain 'YYYY-MM-DD' strings, as stored in SQLite.

// True when value is a real calendar date in YYYY-MM-DD form
// ('2026-02-30' and '2026-2-3' are rejected).
function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// True when a valid date is a Monday (weeks run from Monday to Sunday, FR-M3-03).
function isMonday(value) {
  return isValidDate(value) && new Date(`${value}T00:00:00Z`).getUTCDay() === 1;
}

// addDays('2026-11-30', 6) === '2026-12-06'
function addDays(value, days) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

module.exports = { isValidDate, isMonday, addDays };
