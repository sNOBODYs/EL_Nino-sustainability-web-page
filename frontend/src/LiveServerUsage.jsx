import { useEffect, useId, useState } from 'react';
import './LiveServerUsage.css';

const API_URL = import.meta.env.VITE_SERVER_CPU_API_URL;
const REFRESH_INTERVAL = 30_000;
const HISTORY_WINDOW = 10 * 60_000;
const MAX_SAMPLE_GAP = 45_000;
const REQUEST_TIMEOUT = 10_000;
const numberFormat = new Intl.NumberFormat('en-GB', {
  minimumFractionDigits: 1, maximumFractionDigits: 1,
});
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const percent = (value) => value == null ? '—' : `${numberFormat.format(value)}%`;

function parseReading(payload, receivedAt) {
  const value = payload?.cpuUsage;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
    return null;
  }
  const timestamp = payload.timestamp == null
    ? receivedAt
    : typeof payload.timestamp === 'string' ? Date.parse(payload.timestamp) : NaN;
  if (!Number.isFinite(timestamp) || timestamp > receivedAt) return null;
  return { timestamp, cpuUsage: value };
}

function mergeReadings(previous, incoming, now) {
  const byTime = new Map();
  for (const point of [...previous, ...incoming]) {
    if (point.timestamp >= now - HISTORY_WINDOW && point.timestamp <= now) {
      byTime.set(point.timestamp, point);
    }
  }
  return [...byTime.values()].sort((a, b) => a.timestamp - b.timestamp);
}

function CpuChart({ readings, now }) {
  const gradientId = useId();
  const [hoverTime, setHoverTime] = useState(null);
  const left = 37, right = 338, top = 14, bottom = 164;
  const points = readings.map((reading) => ({
    ...reading,
    x: left + (reading.timestamp - (now - HISTORY_WINDOW)) / HISTORY_WINDOW * (right - left),
    y: bottom - reading.cpuUsage / 100 * (bottom - top),
  }));
  const segments = [];
  for (const point of points) {
    const last = segments.at(-1);
    if (!last || point.timestamp - last.at(-1).timestamp > MAX_SAMPLE_GAP) segments.push([point]);
    else last.push(point);
  }
  const latest = points.at(-1);
  const hovered = points.find((point) => point.timestamp === hoverTime);
  const active = hovered ?? latest;
  const description = readings.length
    ? readings.map(p => `${timeFormat.format(p.timestamp)}: ${percent(p.cpuUsage)}`).join('; ')
    : 'No CPU readings available in the last ten minutes.';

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
    setHoverTime(nearest.timestamp);
  }

  return (
    <div className="cpu-history-chart">
      <svg className="cpu-history-desktop-chart" viewBox="0 0 350 190" role="img" aria-label={`CPU utilization over the last ten minutes. ${description}`}
        onPointerMove={handlePointerMove} onPointerLeave={() => setHoverTime(null)}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
            <stop offset="0%" stopColor="#ff98cd" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#ff98cd" stopOpacity="0.025" />
          </linearGradient>
        </defs>
        {[0, 25, 50, 75, 100].map(value => {
          const y = bottom - value / 100 * (bottom - top);
          return <g key={value}>
            <line x1={left} x2={right} y1={y} y2={y} className="cpu-history-grid" />
            <text x={left - 8} y={y + 3} textAnchor="end" className="cpu-history-axis">{value}%</text>
          </g>;
        })}
        {segments.map(segment => {
          const first = segment[0], last = segment.at(-1);
          const line = segment.map(p => `${p.x},${p.y}`).join(' ');
          return <g key={first.timestamp}>
            {segment.length > 1 && <>
              <polygon points={`${first.x},${bottom} ${line} ${last.x},${bottom}`} fill={`url(#${gradientId})`} />
              <polyline points={line} className="cpu-history-line" />
            </>}
            {segment.map(p => <circle key={p.timestamp} cx={p.x} cy={p.y} r="2.4" className="cpu-history-point" />)}
          </g>;
        })}
        {active && <g>
          {hovered && <line x1={active.x} x2={active.x} y1={top} y2={bottom} className="cpu-history-guide" />}
          <circle cx={active.x} cy={active.y} r="7" className="cpu-history-halo" />
          <circle cx={active.x} cy={active.y} r="4" className="cpu-history-active-point" />
        </g>}
        {!points.length && <text x={(left + right) / 2} y={(top + bottom) / 2} textAnchor="middle" className="cpu-history-axis">Waiting for readings</text>}
        <text x={left} y="184" className="cpu-history-axis">10 min ago</text>
        <text x={(left + right) / 2} y="184" textAnchor="middle" className="cpu-history-axis">5 min ago</text>
        <text x={right} y="184" textAnchor="end" className="cpu-history-axis">Now</text>
      </svg>
      {/* Compact phone chart: same readings, same time window, no extra API requests. */}
      <div className="cpu-history-mobile-chart">
        <svg viewBox="0 0 310 76" role="img"
          aria-label={`CPU utilization over the last ten minutes in this session. ${description}`}>
          {[6, 38, 70].map(y => (
            <line key={y} x1="5" x2="305" y1={y} y2={y} className="cpu-history-grid" />
          ))}
          {segments.map(segment => {
            const compact = segment.map(p => ({
              ...p,
              x: 5 + (p.x - left) / (right - left) * 300,
              y: 6 + (p.y - top) / (bottom - top) * 64,
            }));
            return (
              <g key={segment[0].timestamp}>
                {compact.length > 1 && (
                  <polyline points={compact.map(p => `${p.x},${p.y}`).join(' ')}
                    className="cpu-history-line" />
                )}
                {compact.map(p => (
                  <circle key={p.timestamp} cx={p.x} cy={p.y}
                    r={p.timestamp === latest?.timestamp ? 3.5 : 1.8}
                    className="cpu-history-point" />
                ))}
              </g>
            );
          })}
          {!points.length && (
            <text x="155" y="41" textAnchor="middle" className="cpu-history-axis">
              Waiting for readings
            </text>
          )}
        </svg>
        <div className="cpu-history-mobile-caption">
          <span>Last 10 min · This session</span>
          <span>0–100%</span>
        </div>
      </div>
      <div className="cpu-history-inspection">
        {active ? `${hovered ? 'Selected' : 'Latest'}: ${timeFormat.format(active.timestamp)} · ${percent(active.cpuUsage)}` : 'No readings in this window'}
      </div>
    </div>
  );
}

export default function LiveServerUsage() {
  const [readings, setReadings] = useState([]);
  const [now, setNow] = useState(() => Date.now());
  const [lastReading, setLastReading] = useState(null);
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
        if (!API_URL) throw new Error('VITE_SERVER_CPU_API_URL is missing');
        const response = await fetch(API_URL, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error(`CPU API returned HTTP ${response.status}`);
        const payload = await response.json();
        const receivedAt = Date.now();
        const reading = parseReading(payload, receivedAt);
        if (!active) return;
        if (!reading) throw new Error('No valid CPU reading returned');
        setReadings(previous => mergeReadings(previous, [reading], receivedAt));
        setLastReading(previous => !previous || reading.timestamp >= previous.timestamp ? reading : previous);
        setNow(receivedAt);
        setStatus('success');
      } catch (error) {
        if (!active) return;
        const failedAt = Date.now();
        setNow(failedAt);
        setReadings(previous => mergeReadings(previous, [], failedAt));
        setStatus('error');
        console.warn('CPU history refresh failed:', error.message);
      } finally {
        clearTimeout(timeout);
        if (active) timer = setTimeout(refresh, Math.max(0, REFRESH_INTERVAL - (Date.now() - startedAt)));
      }
    }
    refresh();
    return () => { active = false; clearTimeout(timer); controller?.abort(); };
  }, []);

  const fresh = lastReading && now - lastReading.timestamp <= MAX_SAMPLE_GAP;
  const live = status === 'success' && fresh;
  const statusLabel = live ? 'LIVE' : status === 'loading' ? 'CONNECTING' : lastReading ? 'STALE' : 'UNAVAILABLE';
  const average = readings.length ? readings.reduce((sum, p) => sum + p.cpuUsage, 0) / readings.length : null;
  const peak = readings.length ? Math.max(...readings.map(p => p.cpuUsage)) : null;

  return (
    <section className="live-server-usage cpu-history" aria-label="Server CPU monitoring">
      <header className="cpu-history-header">
        <div className="cpu-history-heading">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <rect x="5" y="5" width="14" height="14" rx="2" /><rect x="9" y="9" width="6" height="6" rx="1" />
            <path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3" />
          </svg>
          <div><h3>Server activity</h3><span>CPU utilization</span></div>
        </div>
        <span className={`cpu-history-status ${live ? 'is-live' : status === 'loading' ? 'is-loading' : 'is-stale'}`} role="status">{statusLabel}</span>
      </header>
      <div className="cpu-history-summary">
        <div><strong className="cpu-history-current">{percent(lastReading?.cpuUsage)}</strong><span>{live ? 'Current CPU usage' : 'Last CPU reading'}</span></div>
        <div className="cpu-history-peak"><strong>{percent(peak)}</strong><span>10-minute peak</span></div>
      </div>
      <CpuChart readings={readings} now={now} />
      <div className="cpu-history-stats">
        <div><span>Average CPU</span><strong>{percent(average)}</strong></div>
        <div><span>Refresh interval</span><strong>{REFRESH_INTERVAL / 1000}s</strong></div>
      </div>
      {readings.length > 0 && now - readings[0].timestamp < HISTORY_WINDOW - MAX_SAMPLE_GAP && (
        <p className="cpu-history-collection">Collecting readings in this browser. The graph fills over time.</p>
      )}
      {status === 'error' && <p className="cpu-history-warning">Refresh failed. {lastReading ? 'Showing available readings.' : 'No server data available.'}</p>}
    </section>
  );
}
