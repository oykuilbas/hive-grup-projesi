import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import ObservationForm from './ObservationForm';

function newestFirst(observations) {
  return [...observations].sort((a, b) =>
    b.entry_date.localeCompare(a.entry_date) || b.id - a.id);
}

// M5 – The child's observations, newest first, with date, author and type
// (FR-M5-03). A linked specialist can add one; only the author sees the Edit
// button (FR-M5-04), and edited entries show an "edited" label (FR-M5-05).
// Each entry has id="observation-<id>", so the AI summary can link to it.
export default function ObservationList({ childId }) {
  const { user } = useAuth();
  const [observations, setObservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    api.get(`/children/${childId}/observations`)
      .then((data) => { if (active) setObservations(newestFirst(data)); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [childId]);

  async function addObservation(values) {
    setMessage('');
    const created = await api.post(`/children/${childId}/observations`, values);
    setObservations((current) => newestFirst([created, ...current]));
    setMessage('Observation saved.');
  }

  async function saveChanges(id, values) {
    setMessage('');
    const updated = await api.patch(`/observations/${id}`, values);
    setObservations((current) => newestFirst(current.map((item) => (item.id === id ? updated : item))));
    setEditingId(null);
    setMessage('Observation updated.');
  }

  return (
    <section className="card" aria-labelledby="observations-title">
      <h2 id="observations-title">Specialist observations</h2>

      {user.role === 'specialist' && (
        <>
          <h3>Add an observation</h3>
          <ObservationForm onSubmit={addObservation} />
        </>
      )}

      {message && <p role="status">{message}</p>}
      {loading && <p>Loading observations...</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!loading && !error && observations.length === 0 && <p>No observations yet.</p>}

      {!loading && !error && observations.length > 0 && (
        <ul className="record-list">
          {observations.map((observation) => (
            <li key={observation.id} id={`observation-${observation.id}`} className="record-item">
              <div className="record-meta">
                <strong>{observation.entry_date}</strong>
                {' · '}{observation.author_name}
                {observation.specialist_type && ` (${observation.specialist_type})`}
                {observation.is_edited && <span className="badge">edited</span>}
              </div>

              {editingId === observation.id ? (
                <ObservationForm
                  initial={observation}
                  submitLabel="Save changes"
                  onSubmit={(values) => saveChanges(observation.id, values)}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <>
                  <p>{observation.text}</p>
                  {user.role === 'specialist' && observation.specialist_id === user.id && (
                    <button type="button" onClick={() => setEditingId(observation.id)}>Edit</button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
