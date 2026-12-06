import { useRef, useState } from 'react';
import { api } from '../api';

const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];
const MAX_BYTES = 10 * 1024 * 1024;

// M6 – Upload a PDF or image for the child (FR-M6-01). The type and size are
// checked here to give a quick message, and again on the server (FR-M6-02).
export default function UploadForm({ childId, onUploaded }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState(false);

  function problemWith(selected) {
    if (!selected) return 'Choose a file to upload.';
    const name = selected.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((extension) => name.endsWith(extension))) {
      return 'Only PDF, JPG and PNG files can be uploaded.';
    }
    if (selected.size > MAX_BYTES) return 'The file is larger than 10 MB.';
    return '';
  }

  function handleFileChange(event) {
    setFile(event.target.files[0] ?? null);
    setError('');
    setMessage('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    const problem = problemWith(file);
    if (problem) {
      setError(problem);
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    try {
      const document = await api.upload(`/children/${childId}/documents`, formData);
      setMessage(`"${document.original_name}" was uploaded.`);
      setFile(null);
      if (inputRef.current) inputRef.current.value = '';
      onUploaded?.(document);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <form className="upload-form" onSubmit={handleSubmit} noValidate>
      <h2>Upload a document</h2>
      <label htmlFor="document-file">File (PDF, JPG or PNG, at most 10 MB)</label>
      <input
        id="document-file"
        ref={inputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        onChange={handleFileChange}
      />

      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      <button type="submit" className="primary" disabled={uploading}>
        {uploading ? 'Uploading...' : 'Upload'}
      </button>
    </form>
  );
}
