import { useEffect, useState } from 'react';
import { api } from '../api';
import FeedbackButtons from './FeedbackButtons';

function sourceText(source) {
  return source.type === 'task' ? `Task: ${source.label}` : source.label;
}

// M8 – AI summary of the selected week for the parent or a linked specialist
// (FR-M8-01). It is labelled "AI-generated" (FR-M8-05) and lists the records
// it is based on; each link jumps to that record on this page (FR-M8-06).
// The AI only describes the records; the reader decides.
export default function AiSummaryPanel({ childId, weekStart }) {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // A summary belongs to one week, so it is cleared when the week changes.
  useEffect(() => {
    setSummary(null);
    setError('');
  }, [childId, weekStart]);

  async function createSummary() {
    setLoading(true);
    setError('');
    try {
      setSummary(await api.post(`/children/${childId}/ai-summaries`, { weekStart }));
    } catch (err) {
      setSummary(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card" aria-labelledby="ai-summary-title">
      <h2 id="ai-summary-title">AI summary of the week</h2>
      <p className="muted">
        The summary only describes this week's records. It does not diagnose and does not decide anything.
      </p>

      <button type="button" className="primary" onClick={createSummary} disabled={loading}>
        {loading ? 'Creating summary...' : summary ? 'Create a new summary' : error ? 'Try again' : 'Create AI summary'}
      </button>

      {/* FR-M8-08 – e.g. "The AI service is not available right now…" (HTTP 503).
          Only this panel shows the error; the rest of the page keeps working. */}
      {error && <p className="form-error" role="alert">{error}</p>}

      {summary && (
        <article className="ai-summary" aria-label="AI-generated summary">
          <p>
            <span className="ai-label">{summary.label}</span>
            {summary.mode === 'mock' && <span className="badge">sample text (mock mode)</span>}
          </p>
          <p className="ai-summary-text">{summary.summary}</p>

          <h3>Source records</h3>
          {summary.sources.length === 0 ? (
            <p>There are no records for this week.</p>
          ) : (
            <ul className="source-list">
              {summary.sources.map((source) => (
                <li key={`${source.type}-${source.id}`}>
                  <a href={`#${source.type}-${source.id}`}>{sourceText(source)}</a>
                  <span className="source-detail"> — {source.detail}</span>
                </li>
              ))}
            </ul>
          )}

          <FeedbackButtons summaryId={summary.id} />
        </article>
      )}
    </section>
  );
}
