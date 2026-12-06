import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import UploadForm from '../components/UploadForm';

const TYPE_LABEL = { pdf: 'PDF', jpg: 'JPG image', png: 'PNG image' };

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// SQLite stores the upload time in UTC ("2026-12-06 07:15:00"); show it in local time.
function formatUploadTime(value) {
  const date = new Date(`${value.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

// M6 – Documents of a child for the parent and linked specialists:
// upload, list, view and download (FR-M6-01 … FR-M6-04).
// The child has no route to this page and the API refuses them (FR-M6-05).
export default function DocumentsPage() {
  const { childId } = useParams();
  const { user } = useAuth();
  const base = user.role === 'parent' ? '/parent' : '/specialist';

  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    api.get(`/children/${childId}/documents`)
      .then((data) => { if (active) setDocuments(data); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [childId]);

  // Frees the memory of the previous preview.
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  // Files are read with the login token, so a plain link cannot be used.
  async function viewDocument(doc) {
    setActionError('');
    try {
      const blob = await api.getBlob(`/documents/${doc.id}/view`);
      setPreview({ name: doc.original_name, fileType: doc.file_type, url: URL.createObjectURL(blob) });
    } catch (err) {
      setActionError(err.message);
    }
  }

  async function downloadDocument(doc) {
    setActionError('');
    try {
      const blob = await api.getBlob(`/documents/${doc.id}/download`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = doc.original_name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setActionError(err.message);
    }
  }

  return (
    <section className="card">
      <Link className="m2-back" to={`${base}/children/${childId}`}>← Child dashboard</Link>
      <h1>Documents</h1>
      <p className="muted">Everyone linked to the child can see these documents.</p>

      <UploadForm childId={childId} onUploaded={(doc) => setDocuments((current) => [doc, ...current])} />

      {actionError && <p className="form-error" role="alert">{actionError}</p>}
      {loading && <p>Loading documents...</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!loading && !error && documents.length === 0 && <p>No documents yet.</p>}

      {!loading && !error && documents.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Size</th>
              <th>Uploaded by</th>
              <th>Date</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {documents.map((doc) => (
              <tr key={doc.id}>
                <td>{doc.original_name}</td>
                <td>{TYPE_LABEL[doc.file_type] ?? doc.file_type}</td>
                <td>{formatSize(doc.size_bytes)}</td>
                <td>{doc.uploader_name}</td>
                <td>{formatUploadTime(doc.uploaded_at)}</td>
                <td>
                  <div className="table-actions">
                    <button type="button" onClick={() => viewDocument(doc)}>View</button>
                    <button type="button" onClick={() => downloadDocument(doc)}>Download</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {preview && (
        <div className="document-preview">
          <div className="document-preview-header">
            <h2>{preview.name}</h2>
            <button type="button" onClick={() => setPreview(null)}>Close preview</button>
          </div>
          {preview.fileType === 'pdf'
            ? <iframe title={`Preview of ${preview.name}`} src={preview.url} />
            : <img src={preview.url} alt={`Preview of ${preview.name}`} />}
        </div>
      )}
    </section>
  );
}
