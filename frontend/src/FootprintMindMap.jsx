import { REPORTING_YEAR as YEAR } from "./dashboardData";
import { useEffect, useState } from 'react';
import { loadEmissions } from './emissionsData';
import elninoLogo from './assets/logo-elnino-black.svg';
import './FootprintMindMap.css';

const numberFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

const CATEGORY_IDS = { core: 'transport', digital: 'digital', shared: 'offices' };
const METRIC_IDS = { 'walking-cycling': 'Walking/Cycling' };

const MIN_BUBBLE_WIDTH = 108;
const MAX_BUBBLE_WIDTH = 224;
const BUBBLE_ASPECT_RATIO = 0.69;
const BUBBLE_SCALE_EXPONENT = 0.3;

function getEmissionValue(report, groupId, itemId) {
  const value = report?.categories?.[CATEGORY_IDS[groupId]]?.[METRIC_IDS[itemId] ?? itemId];
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

const QUALITY_LEVELS = [
  { id: 'good', label: 'Good' },
  { id: 'decent', label: 'Decent' },
  { id: 'poor', label: 'Poor' },
];

function getQuality(report, groupId, item) {
  const categoryId = CATEGORY_IDS[groupId];
  const metricId = METRIC_IDS[item.id] ?? item.id;
  const raw = report?.quality ? report.quality[categoryId]?.[metricId] : item.quality;
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return QUALITY_LEVELS.find((level) => level.id === normalized) ?? null;
}

function QualityIndicator({ quality }) {
  return (
    <span className="fp-quality" aria-hidden="true">
      <span className="fp-quality-heading">
        <span>Quality</span>
        <strong className={`fp-quality-result fp-quality-result--${quality?.id ?? 'unknown'}`}>
          {quality?.label ?? 'Not rated'}
        </strong>
      </span>
      <span className="fp-quality-scale">
        {QUALITY_LEVELS.map((level) => (
          <span
            key={level.id}
            className={`fp-quality-level fp-quality-level--${level.id}${quality?.id === level.id ? ' is-selected' : ''}`}
          >
            <span className="fp-quality-bar" />
            <span>{level.label}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

function getBubbleSize(value, maxEmission) {
  const ratio = value !== null && maxEmission > 0
    ? Math.min(1, Math.max(0, value / maxEmission))
    : 0;

  const emphasizedRatio = ratio === 0 ? 0 : ratio ** BUBBLE_SCALE_EXPONENT;

  const width =
    MIN_BUBBLE_WIDTH +
    emphasizedRatio * (MAX_BUBBLE_WIDTH - MIN_BUBBLE_WIDTH);

  return {
    '--bubble-width': `${width}px`,
    '--bubble-height': `${width * BUBBLE_ASPECT_RATIO}px`,
  };
}

function formatValue(value) {
  return value == null ? '—' : numberFormat.format(value);
}

const GROUPS = [
  {
    id: 'core',
    label: 'Transport',
    number: '01',
    categoryPosition: { x: 32.5, y: 34 },
    items: [
      {
        id: 'train', title: 'Train', x: 15, y: 14,
        details: 'Train journeys: distance travelled, ticket or route information, and an appropriate rail emissions factor.',
        unit: 'kg CO₂e / year',
      },
      {
        id: 'car', title: 'Car', x: 15, y: 34,
        details: 'Car journeys: distance travelled, fuel or vehicle type, and an appropriate road-transport emissions factor.',
        unit: 'kg CO₂e / year',
      },
      {
        id: 'walking-cycling', title: 'Walking / Cycling', x: 15, y: 54,
        details: 'Track travel distance. Walking and cycling have no direct fuel emissions; equipment lifecycle impacts can be counted separately.',
        unit: 'kg CO₂e / year',
      },
    ],
  },
  {
    id: 'digital',
    label: 'Digital Systems',
    number: '02',
    categoryPosition: { x: 67.5, y: 34 },
    items: [
      {
        id: 'ai', title: 'AI', x: 85, y: 14,
        details: 'AI usage: number of requests or compute-hours, energy consumed, and the electricity emissions factor. Avoid counting shared server energy twice.',
        unit: 'kg CO₂e / year',
      },
      {
        id: 'servers', title: 'Servers', x: 85, y: 34,
        details: 'Server electricity from power draw, utilization, operating hours and data-centre overhead, converted using the applicable emissions factor.',
        unit: 'kg CO₂e / year',
      },
      {
        id: 'cloud', title: 'Cloud', x: 85, y: 54,
        details: 'Cloud services: estimate emissions from allocated compute, storage and data transfer using provider usage and carbon information. Avoid double counting server or AI energy.',
        unit: 'kg CO₂e / year',
      },
    ],
  },
  {
    id: 'shared',
    label: 'Offices',
    number: '03',
    categoryPosition: { x: 50, y: 75 },
    items: [
      {
        id: 'enschede', title: 'Enschede', x: 32.5, y: 91.5,
        details: 'Enschede office: measure electricity, heating, cooling and other building energy use with the corresponding emissions factors.',
        unit: 'kg CO₂e / year',
      },
      {
        id: 'the-hague', title: 'The Hague', x: 50, y: 91.5,
        details: 'The Hague office: measure electricity, heating, cooling and other building energy use with the corresponding emissions factors.',
        unit: 'kg CO₂e / year',
      },
      {
        id: 'bought-laptops', title: 'Bought Laptops', x: 67.5, y: 91.5,
        details: 'Purchased laptops: number of devices and product lifecycle or manufacturer-reported embodied emissions.',
        unit: 'kg CO₂e / year',
      },
    ],
  },
];

function positionStyle(point) {
  return { '--node-x': `${point.x}%`, '--node-y': `${point.y}%` };
}

function Connections() {
  return (
    <svg className="fp-connections" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path className="fp-trunk" d="M 50 51 Q 40 41 32.5 34" />
      <path className="fp-trunk" d="M 50 51 Q 60 41 67.5 34" />
      <path className="fp-trunk" d="M 50 51 Q 50 63 50 75" />
      {GROUPS.map((group) => group.items.map((item) => (
        <path
          key={item.id}
          className={`fp-branch fp-branch--${group.id}`}
          d={`M ${group.categoryPosition.x} ${group.categoryPosition.y} L ${item.x} ${item.y}`}
        />
      )))}
    </svg>
  );
}

export default function FootprintMindMap() {
  const [selectedId, setSelectedId] = useState(null);
  const [report, setReport] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    const controller = new AbortController();

    async function fetchEmissions() {
      try {
        const result = await loadEmissions(YEAR, controller.signal);
        if (controller.signal.aborted) return;
        setReport(result.report);
        setStatus(result.source);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Could not load mind map emissions:', error);
        setReport(null);
        setStatus('error');
      }
    }

    fetchEmissions();
    return () => controller.abort();
  }, []);

  const maxEmission = Math.max(0, ...GROUPS.flatMap((group) =>
    group.items.map((item) => getEmissionValue(report, group.id, item.id) ?? 0)
  ));

  return (
    <section className="footprint-section" id="carbon-footprint" aria-labelledby="footprint-heading">
      <div className="footprint-inner">
        <div className="fp-heading-row">
          <div>
            <div className="fp-kicker">MEASURING WHAT MATTERS / 02</div>
            <div className="fp-title-wrap">
              <span className="fp-title-accent" aria-hidden="true" />
              <h2 id="footprint-heading">Where our footprint comes from</h2>
            </div>
          </div>
          <p className="fp-intro">
            Explore the people, products and infrastructure behind our emissions.
            Larger bubbles indicate higher emissions relative to other sources.
            Bubble sizes have a minimum for readability. Hover, focus or tap for details.
          </p>
        </div>

        <div className="fp-map" aria-label="Interactive carbon footprint mind map">
          <Connections />

          <div className="fp-hub">
            <div className="fp-hub-ring">
              <img src={elninoLogo} alt="El Niño" className="fp-hub-logo" />
              <span className="fp-hub-caption">CARBON FOOTPRINT</span>
            </div>
          </div>

          {GROUPS.map((group) => (
            <div className={`fp-group fp-group--${group.id}`} key={group.id}>
              <div className="fp-category" style={positionStyle(group.categoryPosition)}>
                <span className="fp-category-index">{group.number}</span>
                <span>{group.label}</span>
              </div>

              <div className="fp-items">
                {group.items.map((item) => {
                  const expanded = selectedId === item.id;
                  const value = getEmissionValue(report, group.id, item.id);
                  const isLargest = value !== null && maxEmission > 0 && value === maxEmission;
                  const displayValue = formatValue(value);
                  const quality = getQuality(report, group.id, item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`fp-node fp-node--${group.id}${isLargest ? ' fp-node--largest' : ''}${value === null ? ' fp-node--missing' : ''}${expanded ? ' is-active' : ''}`}
                      style={{ ...positionStyle(item), ...getBubbleSize(value, maxEmission) }}
                      aria-expanded={expanded}
                      aria-label={`${item.title}: ${item.details} ${value == null ? 'Measurement unavailable.' : displayValue + ' ' + item.unit} Quality: ${quality?.label ?? 'Not rated'}.`}
                      onClick={() => setSelectedId(expanded ? null : item.id)}
                    >
                      <span className="fp-node-front">
                        <span className="fp-node-name">{item.title}</span>
                        <span className="fp-node-value">{displayValue}{value !== null && ' kg CO₂e'}</span>
                      </span>
                      <span className="fp-node-info">
                        <strong className="fp-node-info-title">{item.title}</strong>
                        <span className="fp-node-description">{item.details}</span>
                        <span className="fp-node-metric">
                          <strong>{displayValue}</strong>
                          <span>{item.unit}</span>
                        </span>
                        <QualityIndicator quality={quality} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}