// Week helpers for the dashboard. Weeks run from Monday to Sunday (FR-M3-03)
// and dates are 'YYYY-MM-DD' strings in local time.

export function formatDate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

// Monday of the week that contains the given day (today by default).
export function mondayOf(day = new Date()) {
  const date = new Date(day);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return formatDate(date);
}

export function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T12:00:00`);
  date.setDate(date.getDate() + days);
  return formatDate(date);
}

export function isMonday(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && formatDate(date) === value && date.getDay() === 1;
}
