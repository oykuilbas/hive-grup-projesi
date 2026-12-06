import { useEffect, useState } from 'react';
import { api } from '../api';

// M8 – "Helpful" or "Incorrect" feedback for one AI summary (FR-M8-07).
// Choosing again replaces the earlier feedback.
export default function FeedbackButtons({ summaryId }) {
  const [rating, setRating] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setRating(null);
    setError('');
  }, [summaryId]);

  async function sendFeedback(value) {
    setSaving(true);
    setError('');
    try {
      await api.post(`/ai-summaries/${summaryId}/feedback`, { rating: value });
      setRating(value);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="feedback" role="group" aria-label="Feedback on this summary">
      <span>Was this summary correct?</span>
      <button type="button" aria-pressed={rating === 'helpful'} disabled={saving} onClick={() => sendFeedback('helpful')}>
        Helpful
      </button>
      <button type="button" aria-pressed={rating === 'incorrect'} disabled={saving} onClick={() => sendFeedback('incorrect')}>
        Incorrect
      </button>
      {rating && <span role="status">Thank you, your feedback was saved.</span>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
