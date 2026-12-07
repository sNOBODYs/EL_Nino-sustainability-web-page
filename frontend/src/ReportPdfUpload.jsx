import { useEffect, useRef, useState } from 'react';

const PDF_API = import.meta.env.VITE_REPORT_PDF_API_URL?.trim();
const MAX_FILE_SIZE = 20 * 1024 * 1024;

function reportUrl(year) {
  const url = new URL(PDF_API, window.location.origin);
  url.searchParams.set('year', String(year));
  return url;
}

async function checkResponse(response) {
  if (response.status === 401 || response.status === 403) {
    throw new Error('You are not authorised to manage sustainability PDFs.');
  }

  if (!response.ok) {
    throw new Error(`PDF request failed (HTTP ${response.status}).`);
  }
}

export default function ReportPdfUpload({ year, onUploadingChange }) {
  const fileInput = useRef(null);
  const [currentReport, setCurrentReport] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [status, setStatus] = useState(PDF_API ? 'loading' : 'preview');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!PDF_API) return;

    const controller = new AbortController();

    async function loadPdf() {
      try {
        const response = await fetch(reportUrl(year), {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          signal: controller.signal,
        });

        await checkResponse(response);
        const data = await response.json();

        if (controller.signal.aborted) return;

        if (data.report !== null && typeof data.report?.fileName !== 'string') {
          throw new Error('Invalid PDF metadata returned by the backend.');
        }

        setCurrentReport(data.report);
        setStatus('ready');
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(err.message);
        setStatus('error');
      }
    }

    loadPdf();

    return () => controller.abort();
  }, [year]);

  function selectFile(event) {
    const file = event.target.files?.[0];

    setSelectedFile(null);
    setError('');
    setMessage('');

    if (!file) return;

    if (
      !file.name.toLowerCase().endsWith('.pdf') ||
      (file.type && file.type !== 'application/pdf')
    ) {
      setError('Please choose a PDF file.');
      event.target.value = '';
      return;
    }

    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      setError('Choose a non-empty PDF no larger than 20 MiB.');
      event.target.value = '';
      return;
    }

    setSelectedFile(file);
  }

  async function uploadPdf() {
    if (!PDF_API || !selectedFile || status !== 'ready') return;

    if (currentReport && !window.confirm(`Replace the downloadable PDF for ${year}?`)) {
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);

    setStatus('uploading');
    onUploadingChange(true);
    setError('');
    setMessage('');

    try {
      const response = await fetch(reportUrl(year), {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        body: formData,
      });

      await checkResponse(response);
      const data = await response.json();

      if (typeof data.report?.fileName !== 'string') {
        throw new Error('Invalid upload response. Reload the year before retrying.');
      }

      setCurrentReport(data.report);
      setSelectedFile(null);
      if (fileInput.current) fileInput.current.value = '';

      setMessage(`The PDF for ${year} was uploaded successfully.`);
    } catch (err) {
      setError(`${err.message} The selected file is still available to retry.`);
    } finally {
      setStatus('ready');
      onUploadingChange(false);
    }
  }

  let currentFileLabel = currentReport?.fileName || 'No PDF uploaded for this year.';

  if (status === 'preview') {
    currentFileLabel = 'Connect the PDF API to load the current file.';
  } else if (status === 'loading') {
    currentFileLabel = 'Loading the current PDF…';
  } else if (status === 'error') {
    currentFileLabel = 'Unable to retrieve the current PDF. Reload the year to retry.';
  }

  let uploadLabel = currentReport ? 'Replace PDF' : 'Upload PDF';
  if (status === 'uploading') uploadLabel = 'Uploading…';

  return (
    <div className="db-stack">
      <div className="db-item">
        <strong>Current PDF — {year}</strong>
        <p>{currentFileLabel}</p>
      </div>

      <label className="db-field">
        <span>Choose a new PDF</span>
        <input
          ref={fileInput}
          type="file"
          accept=".pdf,application/pdf"
          onChange={selectFile}
          disabled={status === 'loading' || status === 'uploading' || status === 'error'}
        />
        <small>PDF only. Maximum 20 MiB. Selecting a file does not publish it.</small>
      </label>

      {selectedFile && <p>Selected: {selectedFile.name}</p>}
      {error && <div className="db-notice db-error" role="alert">{error}</div>}
      {message && <div className="db-notice" role="status">{message}</div>}

      <div className="db-item-heading">
        <p>Uploading saves the PDF separately from the numerical report.</p>
        <button
          className="db-primary"
          type="button"
          onClick={uploadPdf}
          disabled={!PDF_API || !selectedFile || status !== 'ready'}
        >
          {uploadLabel}
        </button>
      </div>
    </div>
  );
}
