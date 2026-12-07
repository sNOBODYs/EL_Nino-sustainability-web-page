import { useEffect, useState } from 'react';
import {
  DASHBOARD_API,
  REPORTING_YEAR,
  SECTIONS,
  QUALITY_FIELDS,
  emptyReport,
  getReport,
  saveReport,
  newSupplier,
  newFAQ,
} from './dashboardData';
import ReportPdfUpload from './ReportPdfUpload';
import './Dashboard.css';

const MAX_YEAR = new Date().getFullYear() + 1;
const MIN_YEAR = 2000;

function Field({ label, unit, hint, children }) {
  return (
    <label className="db-field">
      <span>{label}</span>
      <span className="db-input-wrap">
        {children}
        {unit && <span className="db-unit">{unit}</span>}
      </span>
      {hint && <small>{hint}</small>}
    </label>
  );
}

function Section({ number, title, description, children, action }) {
  return (
    <section className="db-card">
      <div className="db-card-heading">
        <span className="db-index">{number}</span>
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function Dashboard() {
  const initialYear = Math.min(MAX_YEAR, Math.max(MIN_YEAR, REPORTING_YEAR));
  const [year, setYear] = useState(initialYear);
  const [yearInput, setYearInput] = useState(String(initialYear));
  const [reload, setReload] = useState(0);
  const [report, setReport] = useState(() => emptyReport(initialYear));
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [pdfUploading, setPdfUploading] = useState(false);

  const busy = status === 'loading' || status === 'saving' || pdfUploading;
  const editable = !busy && status !== 'error';

  useEffect(() => {
    const controller = new AbortController();

    setStatus('loading');
    setError('');
    setMessage('');
    setDirty(false);

    getReport(year, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;

        setReport(result);
        setStatus('ready');

        if (!DASHBOARD_API) {
          setMessage('Preview mode — values are not stored.');
        } else if (result.revision === null) {
          setMessage(`No existing report for ${year}. Enter values to create one.`);
        } else {
          setMessage(`Loaded saved report for ${year}.`);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setReport(emptyReport(year));
          setStatus('error');
          setError(err.message);
        }
      });

    return () => controller.abort();
  }, [year, reload]);

  useEffect(() => {
    if (!dirty && status !== 'saving' && !pdfUploading) return;

    function warn(event) {
      event.preventDefault();
      event.returnValue = '';
    }

    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, status, pdfUploading]);

  function change(update) {
    setReport(update);
    setDirty(true);
    setMessage('');
    setError('');
  }

  function updateInput(group, id, value) {
    change((previous) => ({
      ...previous,
      inputs: {
        ...previous.inputs,
        [group]: {
          ...previous.inputs[group],
          [id]: value,
        },
      },
    }));
  }

  function updateQuality(group, id, value) {
    change((previous) => ({
      ...previous,
      quality: {
        ...previous.quality,
        [group]: {
          ...previous.quality[group],
          [id]: value,
        },
      },
    }));
  }

  function updateItem(list, id, key, value) {
    change((previous) => ({
      ...previous,
      [list]: previous[list].map((item) =>
        item.id === id ? { ...item, [key]: value } : item
      ),
    }));
  }

  function addItem(list, factory) {
    const item = factory();

    change((previous) => ({
      ...previous,
      [list]: [...previous[list], item],
    }));
  }

  function removeItem(list, id) {
    change((previous) => ({
      ...previous,
      [list]: previous[list].filter((item) => item.id !== id),
    }));
  }

  function loadYear(event) {
    event.preventDefault();
    if (busy) return;

    const nextYear = Number(yearInput);

    if (!Number.isInteger(nextYear) || nextYear < MIN_YEAR || nextYear > MAX_YEAR) {
      setError(`Choose a year between ${MIN_YEAR} and ${MAX_YEAR}.`);
      return;
    }

    if (dirty && !window.confirm('Discard unsaved changes and load a report?')) {
      return;
    }

    setStatus('loading');
    setReport(emptyReport(nextYear));

    if (nextYear === year) {
      setReload((previous) => previous + 1);
    } else {
      setYear(nextYear);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!DASHBOARD_API || !editable || !dirty) return;

    setStatus('saving');
    setError('');
    setMessage('');

    try {
      const saved = await saveReport(report);
      setReport(saved);
      setDirty(false);
      setMessage(`Report for ${saved.year} saved successfully.`);
    } catch (err) {
      setError(err.message || 'Save failed. Your changes are still in the form.');
    } finally {
      setStatus('ready');
    }
  }

  const filled = SECTIONS.reduce((total, section) => {
    const filledFields = section.fields.filter(
      ([id]) => report.inputs[section.id][id] !== ''
    );
    return total + filledFields.length;
  }, 0);

  const total = SECTIONS.reduce(
    (sum, section) => sum + section.fields.length,
    0
  );

  let toolbarStatus = `${filled} / ${total} numerical fields filled`;
  if (pdfUploading) {
    toolbarStatus = 'Uploading PDF…';
  } else if (status === 'saving') {
    toolbarStatus = 'Saving…';
  } else if (status === 'loading') {
    toolbarStatus = 'Loading…';
  } else if (dirty) {
    toolbarStatus = 'Unsaved changes';
  }

  return (
    <main className="db-page" id="dashboard">
      <div className="db-hero">
        <div>
          <span className="db-sticker">SUSTAINABILITY / ADMINISTRATION</span>
          <h1>Dashboard.</h1>
          <p>Manage the annual data behind our sustainability reporting.</p>
        </div>
        <a className="db-secondary" href="/sustainability">
          View sustainability page ↗
        </a>
      </div>

      <div className="db-toolbar">
        <form className="db-year-form" onSubmit={loadYear}>
          <label htmlFor="db-year">Reporting year</label>
          <div>
            <input
              id="db-year"
              type="number"
              min={MIN_YEAR}
              max={MAX_YEAR}
              step="1"
              required
              value={yearInput}
              onChange={(event) => setYearInput(event.target.value)}
              disabled={busy}
            />
            <button type="submit" className="db-secondary" disabled={busy}>
              Load year
            </button>
          </div>
        </form>
        <div className="db-toolbar-status">
          <span className="db-year-tag">{year} REPORT</span>
          <span>{toolbarStatus}</span>
        </div>
      </div>

      {!DASHBOARD_API && (
        <div className="db-notice">
          Backend not configured. You can try the form, but changes will not be saved or published.
        </div>
      )}
      {error && (
        <div className="db-notice db-error" role="alert">{error}</div>
      )}
      {message && (
        <div className="db-notice" role="status">{message}</div>
      )}

      <form onSubmit={submit}>
        <fieldset className="db-fields" disabled={!editable}>
          <legend className="db-sr">Annual data for {year}</legend>

          {/* Sections 01–04: annual numerical measurements */}
          {SECTIONS.map((section) => (
            <Section key={section.id} {...section}>
              <div className="db-grid">
                {section.fields.map(([id, label, unit, kind, hint]) => (
                  <Field key={id} label={label} unit={unit} hint={hint}>
                    <input
                      type="number"
                      min="0"
                      max={kind === 'percent' ? 100 : undefined}
                      step={kind === 'integer' ? '1' : 'any'}
                      placeholder="Not entered"
                      value={report.inputs[section.id][id]}
                      onChange={(event) =>
                        updateInput(section.id, id, event.target.value)
                      }
                    />
                  </Field>
                ))}
              </div>
            </Section>
          ))}

          <Section
            number="05"
            title="Data quality"
            description="Rate the reliability of the data used in the footprint mind map."
          >
            <div className="db-grid">
              {Object.entries(QUALITY_FIELDS).flatMap(([group, fields]) =>
                fields.map(([id, label]) => (
                  <Field key={`${group}-${id}`} label={label}>
                    <select
                      value={report.quality[group][id]}
                      onChange={(event) => updateQuality(group, id, event.target.value)}
                    >
                      <option value="">Not rated</option>
                      <option value="good">Good</option>
                      <option value="decent">Decent</option>
                      <option value="poor">Poor</option>
                    </select>
                  </Field>
                ))
              )}
            </div>
          </Section>

          <Section
            number="06"
            title="Suppliers and partners"
            description="Manage map waypoints for the reporting year."
            action={
              <button
                className="db-secondary"
                type="button"
                onClick={() => addItem('suppliers', newSupplier)}
              >
                + Add supplier
              </button>
            }
          >
            {!report.suppliers.length && (
              <p className="db-empty">No supplier locations entered.</p>
            )}
            {report.suppliers.map((supplier, index) => (
              <div className="db-item" key={supplier.id}>
                <div className="db-item-heading">
                  <strong>{supplier.name || `Supplier ${index + 1}`}</strong>
                  <button
                    className="db-remove"
                    type="button"
                    onClick={() => removeItem('suppliers', supplier.id)}
                  >
                    Remove
                  </button>
                </div>
                <div className="db-grid">
                  {[
                    ['name', 'Supplier name'],
                    ['type', 'Type'],
                    ['location', 'Location'],
                  ].map(([key, label]) => (
                    <Field key={key} label={label}>
                      <input
                        required={key !== 'type'}
                        value={supplier[key]}
                        onChange={(event) =>
                          updateItem('suppliers', supplier.id, key, event.target.value)
                        }
                      />
                    </Field>
                  ))}
                  <Field label="Longitude">
                    <input
                      required
                      type="number"
                      min="-180"
                      max="180"
                      step="any"
                      value={supplier.longitude}
                      onChange={(event) =>
                        updateItem('suppliers', supplier.id, 'longitude', event.target.value)
                      }
                    />
                  </Field>
                  <Field label="Latitude">
                    <input
                      required
                      type="number"
                      min="-85.051129"
                      max="85.051129"
                      step="any"
                      value={supplier.latitude}
                      onChange={(event) =>
                        updateItem('suppliers', supplier.id, 'latitude', event.target.value)
                      }
                    />
                  </Field>
                  <Field label="Marker colour">
                    <input
                      type="color"
                      value={supplier.color}
                      onChange={(event) =>
                        updateItem('suppliers', supplier.id, 'color', event.target.value)
                      }
                    />
                  </Field>
                  <Field label="Description">
                    <textarea
                      rows="3"
                      value={supplier.description}
                      onChange={(event) =>
                        updateItem('suppliers', supplier.id, 'description', event.target.value)
                      }
                    />
                  </Field>
                </div>
              </div>
            ))}
          </Section>

          <Section
            number="07"
            title="Frequently asked questions"
            description="Manage the FAQ content for this report."
            action={
              <button
                className="db-secondary"
                type="button"
                onClick={() => addItem('faqs', newFAQ)}
              >
                + Add FAQ
              </button>
            }
          >
            {!report.faqs.length && <p className="db-empty">No FAQs entered.</p>}
            {report.faqs.map((faq, index) => (
              <div className="db-item" key={faq.id}>
                <div className="db-item-heading">
                  <strong>Question {index + 1}</strong>
                  <button
                    className="db-remove"
                    type="button"
                    onClick={() => removeItem('faqs', faq.id)}
                  >
                    Remove
                  </button>
                </div>
                <div className="db-stack">
                  <Field label="Question">
                    <input
                      required
                      value={faq.question}
                      onChange={(event) =>
                        updateItem('faqs', faq.id, 'question', event.target.value)
                      }
                    />
                  </Field>
                  <Field label="Answer">
                    <textarea
                      required
                      rows="3"
                      value={faq.answer}
                      onChange={(event) =>
                        updateItem('faqs', faq.id, 'answer', event.target.value)
                      }
                    />
                  </Field>
                </div>
              </div>
            ))}
          </Section>

          <Section
            number="08"
            title="Internal notes"
            description="Record data sources, calculation boundaries or missing measurements. Not displayed publicly."
          >
            <Field label="Reporting notes">
              <textarea
                rows="5"
                value={report.notes}
                onChange={(event) =>
                  change((previous) => ({ ...previous, notes: event.target.value }))
                }
              />
            </Field>
          </Section>

          <Section
            number="09"
            title="Sustainability report"
            description="Manage the downloadable PDF for the reporting year."
          >
            <ReportPdfUpload
              key={`${year}-${reload}`}
              year={year}
              onUploadingChange={setPdfUploading}
            />
          </Section>
        </fieldset>

        <div className="db-save">
          <div>
            <strong>Save annual report · {year}</strong>
            <p>
              {!DASHBOARD_API
                ? 'Configure the backend to enable saving.'
                : 'Blank numerical fields are saved as unknown, not zero.'}
            </p>
            {message && <p role="status">{message}</p>}
            {error && <p className="db-save-error" role="alert">{error}</p>}
          </div>
          <button
            className="db-primary"
            type="submit"
            disabled={!DASHBOARD_API || !editable || !dirty}
          >
            {status === 'saving' ? 'Saving…' : 'Save changes ↗'}
          </button>
        </div>
      </form>
    </main>
  );
}