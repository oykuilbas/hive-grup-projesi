import { useEffect, useState } from 'react';
import { api } from '../api';

function rateText(rate) {
  return rate === null ? 'No tasks' : `${rate}%`;
}

// M7 – Task completion rate of the selected week, in total and by development
// area (FR-M7-01, FR-M7-02). "No tasks" is shown instead of a rate when there
// is nothing to count (FR-M7-03). The numbers come from the backend.
export default function WeeklyStats({ childId, weekStart, refreshKey = 0 }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    api.get(`/children/${childId}/stats?weekStart=${weekStart}`)
      .then((data) => { if (active) setStats(data); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [childId, weekStart, refreshKey]);

  return (
    <section className="card" aria-labelledby="weekly-stats-title">
      <h2 id="weekly-stats-title">Weekly statistics</h2>

      {loading && <p>Loading statistics...</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      {!loading && !error && stats && (
        <>
          <p className="stats-total">
            Completion rate: <strong>{rateText(stats.rate)}</strong>
            {stats.total > 0 && ` (${stats.completed} of ${stats.total} tasks completed)`}
          </p>

          <table className="data-table">
            <caption className="visually-hidden">Completion rate by development area</caption>
            <thead>
              <tr>
                <th scope="col">Development area</th>
                <th scope="col">Completed</th>
                <th scope="col">Rate</th>
              </tr>
            </thead>
            <tbody>
              {stats.byArea.map((row) => (
                <tr key={row.area}>
                  <th scope="row">{row.area}</th>
                  <td>{row.total === 0 ? '–' : `${row.completed} of ${row.total}`}</td>
                  <td>{rateText(row.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
