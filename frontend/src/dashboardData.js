export const REPORTING_YEAR = Number(import.meta.env.VITE_REPORTING_YEAR) || new Date().getFullYear();
export const DASHBOARD_API = import.meta.env.VITE_DASHBOARD_API_URL?.trim();

// [id, label, unit, kind, hint]
export const SECTIONS = [
  {
    id: 'overview', number: '01', title: 'General overview', description: 'Company-wide annual figures.', fields: [
      ['totalElectricityKwh', 'Total electricity consumption', 'kWh', 'number', 'Reported company total. Do not add this again to the category totals.'],
      ['renewableEnergyPercent', 'Renewable electricity share', '%', 'percent'],
      ['digitalProducts', 'Digital products', 'products', 'integer'],
      ['officeCount', 'Number of offices', 'offices', 'integer'],
    ]
  },
  {
    id: 'transport', number: '02', title: 'Transport', description: 'Business travel and electric vehicle charging.', fields: [
      ['carElectricityKwh', 'Electric car charging', 'kWh', 'number'],
      ['carDistanceKm', 'Car distance travelled', 'km', 'number'],
      ['trainDistanceKm', 'Train distance travelled', 'passenger-km', 'number'],
      ['walkingCyclingDistanceKm', 'Walking / cycling distance', 'km', 'number'],
      ['walkingCyclingReportedKg', 'Walking / cycling reported emissions', 'kg CO₂e', 'number', 'Optional verified lifecycle emissions; not inferred from distance.'],
    ]
  },
  {
    id: 'digital', number: '03', title: 'Digital systems', description: 'AI, servers and cloud infrastructure.', fields: [
      ['aiElectricityKwh', 'AI electricity consumption', 'kWh', 'number'],
      ['serverElectricityKwh', 'Server electricity consumption', 'kWh', 'number'],
      ['cloudElectricityKwh', 'Cloud electricity consumption', 'kWh', 'number'],
    ]
  },
  {
    id: 'offices', number: '04', title: 'Offices and equipment', description: 'Office electricity and purchased hardware.', fields: [
      ['enschedeElectricityKwh', 'Enschede office electricity', 'kWh', 'number'],
      ['theHagueElectricityKwh', 'The Hague office electricity', 'kWh', 'number'],
      ['laptopCount', 'Purchased laptops', 'laptops', 'integer'],
      ['laptopEmbodiedKg', 'Total embodied emissions of purchased laptops', 'kg CO₂e', 'number', 'This figure should be the total consumption. Not per device.'],
    ]
  },
];
export const QUALITY_FIELDS = {
  transport: [['train', 'Train'], ['car', 'Car'], ['Walking/Cycling', 'Walking / cycling']],
  digital: [['ai', 'AI'], ['servers', 'Servers'], ['cloud', 'Cloud']],
  offices: [['enschede', 'Enschede'], ['the-hague', 'The Hague'], ['bought-laptops', 'Purchased laptops']],
};
export const newId = () => globalThis.crypto?.randomUUID?.() || `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const newSupplier = () => ({ id: newId(), name: '', type: '', location: '', longitude: '', latitude: '', description: '', color: '#0c12be' });
export const newFAQ = () => ({ id: newId(), question: '', answer: '' });
export function emptyReport(year) {
  return { year, revision: null, inputs: Object.fromEntries(SECTIONS.map(s => [s.id, Object.fromEntries(s.fields.map(([id]) => [id, '']))])), quality: Object.fromEntries(Object.entries(QUALITY_FIELDS).map(([group, fields]) => [group, Object.fromEntries(fields.map(([id]) => [id, '']))])), suppliers: [], faqs: [], notes: '' };
}
function asInput(value) { return value == null ? '' : String(value); }
export function fromApi(data, year) {
  if (!data || data.year !== year || typeof data.inputs !== 'object' || !data.inputs || typeof data.revision !== 'string' || !data.revision || !Array.isArray(data.suppliers) || !Array.isArray(data.faqs)) throw new Error('Invalid dashboard response or mismatched reporting year.');
  const report = emptyReport(year);
  report.revision = data.revision;
  for (const section of SECTIONS) for (const [id] of section.fields) report.inputs[section.id][id] = asInput(data.inputs[section.id]?.[id]);
  for (const [group, fields] of Object.entries(QUALITY_FIELDS)) for (const [id] of fields) report.quality[group][id] = data.quality?.[group]?.[id] ?? '';
  report.notes = typeof data.notes === 'string' ? data.notes : '';
  report.suppliers = data.suppliers.map(s => ({ id: String(s.id), name: s.name ?? '', type: s.type ?? '', location: s.location ?? '', longitude: asInput(s.coordinates?.[0]), latitude: asInput(s.coordinates?.[1]), description: s.description ?? '', color: /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#0c12be' }));
  report.faqs = data.faqs.map(f => ({ id: String(f.id), question: f.question ?? '', answer: f.answer ?? '' }));
  return report;
}
function numeric(value, label, { min = 0, max = Infinity, integer = false, required = false } = {}) {
  if (String(value).trim() === '') { if (required) throw new Error(`${label} is required.`); return null; }
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) throw new Error(`${label}: enter a valid ${integer ? 'whole ' : ''}number${Number.isFinite(max) ? ` between ${min} and ${max}` : ` of at least ${min}`}.`);
  return n;
}
export function toApi(report) {
  const inputs = {};
  for (const s of SECTIONS) {
    inputs[s.id] = {};
    for (const [id, label, , kind] of s.fields) inputs[s.id][id] = numeric(report.inputs[s.id][id], label, { integer: kind === 'integer', max: kind === 'percent' ? 100 : Infinity });
  }
  const quality = Object.fromEntries(Object.entries(report.quality).map(([group, fields]) => [group, Object.fromEntries(Object.entries(fields).map(([id, value]) => [id, ['good', 'decent', 'poor'].includes(value) ? value : null]))]));
  const suppliers = report.suppliers.map((s, i) => {
    if (!s.name.trim() || !s.location.trim()) throw new Error(`Supplier ${i + 1}: name and location are required.`);
    if (!/^#[0-9a-f]{6}$/i.test(s.color)) throw new Error(`Supplier ${i + 1}: invalid marker colour.`);
    return { id: s.id, name: s.name.trim(), type: s.type.trim(), location: s.location.trim(), coordinates: [numeric(s.longitude, `Supplier ${i + 1} longitude`, { min: -180, max: 180, required: true }), numeric(s.latitude, `Supplier ${i + 1} latitude`, { min: -85.051129, max: 85.051129, required: true })], description: s.description.trim(), color: s.color };
  });
  const faqs = report.faqs.map((f, i) => {
    if (!f.question.trim() || !f.answer.trim()) throw new Error(`FAQ ${i + 1}: question and answer are required.`);
    return { id: f.id, question: f.question.trim(), answer: f.answer.trim() };
  });
  return { year: report.year, revision: report.revision, inputs, quality, suppliers, faqs, notes: report.notes.trim() };
}
function yearUrl(year) { const url = new URL(DASHBOARD_API, window.location.origin); url.searchParams.set('year', String(year)); return url; }
async function responseError(response) {
  if (response.status === 401 || response.status === 403) throw new Error('You are not authorised to access or change this report. Sign in with an authorised account.');
  if (response.status === 409 || response.status === 412) throw new Error('This report was changed by another user. Copy any unsaved changes before reloading the year.');
  throw new Error(`Dashboard API returned HTTP ${response.status}.`);
}
export async function getReport(year, signal) {
  if (!DASHBOARD_API) return emptyReport(year);
  const response = await fetch(yearUrl(year), { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' }, signal });
  if (response.status === 404) {
    const detail = await response.json().catch(() => null);
    if (detail?.code === 'REPORT_NOT_FOUND') return emptyReport(year);
    throw new Error('Dashboard API route not found. Check the endpoint configuration.');
  }
  if (!response.ok) await responseError(response);
  return fromApi(await response.json(), year);
}
export async function saveReport(report) {
  if (!DASHBOARD_API) throw new Error('The dashboard API is not configured. Nothing was saved.');
  const payload = toApi(report);
  const response = await fetch(yearUrl(report.year), { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload) });
  if (!response.ok) await responseError(response);
  return fromApi(await response.json(), report.year);
}
