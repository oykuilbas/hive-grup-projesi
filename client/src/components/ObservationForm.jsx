import { useState } from 'react';

function today() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

// M5 – Form for a new observation and for editing one (FR-M5-01, FR-M5-04).
// onSubmit({ entry_date, text }) saves it and throws an Error if saving fails.
export default function ObservationForm({ initial, submitLabel = 'Save observation', onSubmit, onCancel }) {
  const [entryDate, setEntryDate] = useState(initial?.entry_date ?? today());
  const [text, setText] = useState(initial?.text ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const idPrefix = initial ? `observation-edit-${initial.id}` : 'observation-new';

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    // FR-M5-02 – a date and some text are required.
    if (!entryDate) {
      setError('Choose the date of the observation.');
      return;
    }
    if (!text.trim()) {
      setError('Write the observation text.');
      return;
    }

    setSaving(true);
    try {
      await onSubmit({ entry_date: entryDate, text: text.trim() });
      if (!initial) setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="observation-form" onSubmit={handleSubmit} noValidate>
      <label htmlFor={`${idPrefix}-date`}>Date *</label>
      <input
        id={`${idPrefix}-date`}
        type="date"
        value={entryDate}
        onChange={(event) => setEntryDate(event.target.value)}
      />

      <label htmlFor={`${idPrefix}-text`}>Observation *</label>
      <textarea
        id={`${idPrefix}-text`}
        rows={3}
        maxLength={2000}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="form-actions">
        <button type="submit" className="primary" disabled={saving}>
          {saving ? 'Saving...' : submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={saving}>Cancel</button>
        )}
      </div>
    </form>
  );
}
