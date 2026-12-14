import { useEffect, useState } from 'react';
import './LiveServerUsage.css';

const API_URL = import.meta.env.VITE_SERVER_USAGE_API_URL?.trim() || '/api/server-usage';
const REFRESH_INTERVAL = 60_000;
const MINUTE = 60_000;
const HISTORY_WINDOW = 10 * MINUTE;
const STALE_AFTER = 3 * MINUTE;
const REQUEST_TIMEOUT = 10_000;

const METRICS = [
  { key: 'energy_kwh', label: 'Electricity', unit: 'kWh', style: 'energy' },
  { key: 'co2_g', label: 'CO₂ emissions', unit: 'g CO₂', style: 'emissions' },
];

const numberFormat = new Intl.NumberFormat('en-GB', { maximumSignificantDigits: 5 });
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam',
});
const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  timeZone: 'Europe/Amsterdam',
});

function formatNumber(value) {
  if (value == null) return '—';
  if (value !== 0 && (Math.abs(value) < 0.0001 || Math.abs(value) >= 1e6)) {
    return value.toExponential(2);
  }
  return numberFormat.format(value);
}

function formatReading(value, unit) {
  return value == null ? '—' : `${formatNumber(value)} ${unit}`;
}

const validNumber = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const parseTime = value => typeof value === 'string' ? Date.parse(value) : NaN;

function parseHistory(payload) {
  const generatedAt = parseTime(payload?.generated_at);
  if (!Number.isFinite(generatedAt) || !Array.isArray(payload?.minutely)) {
    throw new Error('Invalid live server history response');
  }

  const byEnd = new Map();
  for (const bucket of payload.minutely) {
    const start = parseTime(bucket?.start);
    const end = parseTime(bucket?.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end - start !== MINUTE || end > generatedAt) continue;

    const coverage = validNumber(bucket.coverage) && bucket.coverage <= 1 ? bucket.coverage : null;
    byEnd.set(end, {
      start, end, coverage,
      energy_kwh: coverage !== 0 && validNumber(bucket.energy_kwh) ? bucket.energy_kwh : null,
      co2_g: coverage !== 0 && validNumber(bucket.co2_g) ? bucket.co2_g : null,
    });
  }

  const latestEnd = byEnd.size ? Math.max(...byEnd.keys()) : null;
  const windowEnd = latestEnd == null
    ? Math.floor(generatedAt / MINUTE) * MINUTE
    : latestEnd + Math.floor((generatedAt - latestEnd) / MINUTE) * MINUTE;
  const readings = Array.from({ length: 10 }, (_, index) => {
    const end = windowEnd - HISTORY_WINDOW + (index + 1) * MINUTE;
    return byEnd.get(end) ?? {
      start: end - MINUTE, end, coverage: 0, energy_kwh: null, co2_g: null,
    };
  });

  return {
    generatedAt, windowEnd, readings,
    unavailable: Array.isArray(payload.unavailable) ? payload.unavailable : [],
  };
}

function axisMaximum(readings, key) {
  const maximum = Math.max(0, ...readings.map(point => point[key] ?? 0));
  if (maximum === 0) return 1;
  const roughStep = maximum / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalized = roughStep / magnitude;
  const step = ([1, 2, 2.5, 5, 10].find(value => value >= normalized) ?? 10) * magnitude;
  return Math.max(maximum, step * 4);
}

function splitSegments(points, key) {
  const segments = [];
  let segment = [];
  for (const point of points) {
    if (point[key] == null) {
      if (segment.length) segments.push(segment);
      segment = [];
    } else {
      segment.push(point);
    }
  }
  if (segment.length) segments.push(segment);
  return segments;
}

function hasData(point) {
  return METRICS.some(metric => point?.[metric.key] != null);
}

function coverageLabel(point) {
  return point.coverage == null ? 'Unknown coverage' : `${Math.round(point.coverage * 100)}% coverage`;
}

function HistoryPlot({ readings, windowEnd, scales, compact = false, hoverTime, setHoverTime }) {
  const width = 350;
  const height = compact ? 116 : 215;
  const left = 43, right = 307, top = 23, bottom = height - 23;
  const points = readings.map(reading => ({
    ...reading,
    x: left + (reading.end - (windowEnd - HISTORY_WINDOW)) / HISTORY_WINDOW * (right - left),
  }));
  const hovered = points.find(point => point.end === hoverTime);
  const active = hovered ?? points.at(-1);
  const yPosition = (point, key) => bottom - point[key] / scales[key] * (bottom - top);
  const description = points.map(point =>
    `${timeFormat.format(point.start)}–${timeFormat.format(point.end)}: ${METRICS.map(metric => formatReading(point[metric.key], metric.unit)).join(', ')}; ${coverageLabel(point)}`
  ).join('; ');

  function handlePointerMove(event) {
    if (!points.length) return;
    const svg = event.currentTarget;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const position = svg.createSVGPoint();
    position.x = event.clientX;
    position.y = event.clientY;
    const { x } = position.matrixTransform(matrix.inverse());
    const nearest = points.reduce((best, point) =>
      Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best);
    setHoverTime(nearest.end);
  }

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={`Electricity and CO₂ emissions per minute, last ten completed minutes. Independent vertical scales. ${description || 'No data available.'}`}
      onPointerMove={handlePointerMove} onPointerLeave={() => setHoverTime(null)}>
      <text x={left} y="10" textAnchor="end" className="server-history-axis energy">kWh</text>
      <text x={right} y="10" className="server-history-axis emissions">g CO₂</text>
      {(compact ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map(fraction => {
        const y = bottom - fraction * (bottom - top);
        return (
          <g key={fraction}>
            <line x1={left} x2={right} y1={y} y2={y} className="server-history-grid" />
            <text x={left - 5} y={y + 3} textAnchor="end" className="server-history-axis energy">
              {formatNumber(scales.energy_kwh * fraction)}
            </text>
            <text x={right + 5} y={y + 3} className="server-history-axis emissions">
              {formatNumber(scales.co2_g * fraction)}
            </text>
          </g>
        );
      })}
      {METRICS.map(metric => (
        <g key={metric.key} className={`server-history-series ${metric.style}`}>
          {splitSegments(points, metric.key).map(segment => (
            <g key={segment[0].end}>
              {segment.length > 1 && (
                <polyline points={segment.map(point => `${point.x},${yPosition(point, metric.key)}`).join(' ')}
                  className="server-history-line" />
              )}
              {segment.map(point => (
                <circle key={point.end} cx={point.x} cy={yPosition(point, metric.key)}
                  r={metric.style === 'energy' ? 2.8 : 1.7}
                  className={`server-history-point ${point.coverage !== 1 ? 'is-partial' : ''}`} />
              ))}
            </g>
          ))}
        </g>
      ))}
      {active && <g>
        {hovered && <line x1={active.x} x2={active.x} y1={top} y2={bottom} className="server-history-guide" />}
        {METRICS.filter(metric => active[metric.key] != null).map(metric => (
          <g key={metric.key} className={`server-history-series ${metric.style}`}>
            <circle cx={active.x} cy={yPosition(active, metric.key)} r={metric.style === 'energy' ? 6 : 3.5}
              className={`server-history-active-point ${active.coverage !== 1 ? 'is-partial' : ''}`} />
          </g>
        ))}
      </g>}
      {!points.some(hasData) && (
        <text x={(left + right) / 2} y={(top + bottom) / 2} textAnchor="middle" className="server-history-axis">
          No readings available
        </text>
      )}
      {[0, 0.5, 1].map(fraction => (
        <text key={fraction} x={left + fraction * (right - left)} y={height - 5}
          textAnchor={fraction === 0 ? 'start' : fraction === 1 ? 'end' : 'middle'} className="server-history-axis">
          {windowEnd == null ? '—' : timeFormat.format(windowEnd - HISTORY_WINDOW + fraction * HISTORY_WINDOW)}
        </text>
      ))}
    </svg>
  );
}

function ServerHistoryChart({ readings, windowEnd }) {
  const [hoverTime, setHoverTime] = useState(null);
  const scales = Object.fromEntries(METRICS.map(metric => [metric.key, axisMaximum(readings, metric.key)]));
  const hovered = readings.find(reading => reading.end === hoverTime);
  const active = hovered ?? readings.at(-1);
  const plotProps = { readings, windowEnd, scales, hoverTime, setHoverTime };

  return (
    <div className="server-history-chart">
      <div className="server-history-legend">
        {METRICS.map(metric => (
          <span key={metric.key} className={metric.style}>{metric.label}</span>
        ))}
      </div>
      <div className="server-history-desktop-chart"><HistoryPlot {...plotProps} /></div>
      <div className="server-history-mobile-chart"><HistoryPlot {...plotProps} compact /></div>
      <div className="server-history-inspection">
        {active ? `${hovered ? 'Selected' : 'Latest'}: ${timeFormat.format(active.start)}–${timeFormat.format(active.end)} · ${METRICS.map(metric => formatReading(active[metric.key], metric.unit)).join(' · ')} · ${coverageLabel(active)}` : 'No readings in this window'}
      </div>
    </div>
  );
}

export default function LiveServerUsage() {
  const [history, setHistory] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    let timer;
    let controller;

    async function refresh() {
      const startedAt = Date.now();
      controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
      try {
        const url = new URL(API_URL, window.location.origin);
        if (url.hostname === 'scrum.elnino.tech' && url.pathname.startsWith('/dashboard/api/co2/servers')) {
          throw new Error('Configure your own backend endpoint, not the protected El Niño API');
        }
        const response = await fetch(API_URL, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error(`Server usage API returned HTTP ${response.status}`);
        const incoming = parseHistory(await response.json());
        if (!active) return;
        setHistory(previous => !previous || incoming.generatedAt >= previous.generatedAt ? incoming : previous);
        setNow(Date.now());
        setStatus('success');
      } catch (error) {
        if (!active) return;
        setNow(Date.now());
        setStatus('error');
        console.warn('Server usage history refresh failed:', error.message);
      } finally {
        clearTimeout(timeout);
        if (active) timer = setTimeout(refresh, Math.max(0, REFRESH_INTERVAL - (Date.now() - startedAt)));
      }
    }

    refresh();
    return () => { active = false; clearTimeout(timer); controller?.abort(); };
  }, []);

  const readings = history?.readings ?? [];
  const latest = readings.at(-1);
  const available = readings.some(hasData);
  const fresh = history != null && now - history.generatedAt <= STALE_AFTER && history.generatedAt <= now + MINUTE;
  const partial = available && (history.unavailable.length > 0 || readings.some(point =>
    point.coverage !== 1 || METRICS.some(metric => point[metric.key] == null)));
  const statusLabel = status === 'loading' ? 'CONNECTING'
    : !available ? 'UNAVAILABLE'
    : status === 'error' || !fresh ? 'STALE'
    : partial ? 'PARTIAL' : 'LIVE';

  return (
    <section className="live-server-usage server-history" aria-label="Server electricity and CO₂ monitoring">
      <header className="server-history-header">
        <div className="server-history-heading">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <rect x="3" y="3" width="18" height="8" rx="2" /><rect x="3" y="13" width="18" height="8" rx="2" />
            <path d="M7 7h.01M7 17h.01M11 7h6m-6 10h6" strokeLinecap="round" />
          </svg>
          <div><h3>Server activity</h3></div>
        </div>
        <span className={`server-history-status ${statusLabel === 'LIVE' ? 'is-live' : status === 'loading' ? 'is-loading' : 'is-stale'}`} role="status">{statusLabel}</span>
      </header>
      <div className="server-history-summary">
        {METRICS.map(metric => (
          <div key={metric.key}>
            <span>{metric.label}</span>
            <strong className={`server-history-current ${metric.style}`}>{formatNumber(latest?.[metric.key])} <small>{metric.unit}</small></strong>
            <span>{statusLabel === 'STALE' ? 'Last cached minute' : 'Latest results'}</span>
          </div>
        ))}
      </div>
      <ServerHistoryChart readings={readings} windowEnd={history?.windowEnd} />
      <div className="server-history-stats">
        {METRICS.map(metric => {
          const values = readings.filter(point => point.coverage === 1 && point[metric.key] != null).map(point => point[metric.key]);
          const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
          return (
            <div key={metric.key}>
              <span>{metric.label} · Average</span>
              <strong className={metric.style}>{formatReading(average, metric.unit)}</strong>
            </div>
          );
        })}
      </div>
      <p className="server-history-collection">Last 10 min · Refreshes every 60s{history && ` · Updated ${dateTimeFormat.format(history.generatedAt)}`}</p>
      {partial && <p className="server-history-warning">Some readings are incomplete or missing. Hollow points indicate incomplete or unknown coverage.{history.unavailable.length > 0 && ' One or more clusters are unavailable.'}</p>}
      {status === 'error' && <p className="server-history-warning">Refresh failed. {available ? 'Showing the last cached history.' : 'No server data available.'}</p>}
      {status === 'success' && !fresh && <p className="server-history-warning">The server response is out of date or its clock differs from this device.</p>}
      {status === 'success' && !available && <p className="server-history-warning">No measurements are available in this ten-minute window.</p>}
    </section>
  );
}
