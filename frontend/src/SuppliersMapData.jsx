import { useEffect, useState } from 'react';
import SuppliersMap from './SuppliersMap';
import { REPORTING_YEAR } from './dashboardData';

const API_URL = import.meta.env.VITE_SUPPLIERS_API_URL?.trim();
export default function SuppliersMapData() {
  const [suppliers, setSuppliers] = useState([]);
  const [status, setStatus] = useState(API_URL ? 'loading' : 'demo');
  useEffect(() => {
    if (!API_URL) return;
    const controller = new AbortController();
    async function load() {
      try {
        const url = new URL(API_URL, window.location.origin);
        url.searchParams.set('year', String(REPORTING_YEAR));
        const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error(`Suppliers API returned HTTP ${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error('Expected supplier array');
        const valid = data.filter(s => s && typeof s.id === 'string' && typeof s.name === 'string' && Array.isArray(s.coordinates) && s.coordinates.length === 2 && s.coordinates.every(Number.isFinite) && Math.abs(s.coordinates[0]) <= 180 && Math.abs(s.coordinates[1]) <= 85.051129);
        if (controller.signal.aborted) return;
        setSuppliers(valid); setStatus('ready');
      } catch (error) {
        if (!controller.signal.aborted) { console.error(error); setStatus('error'); }
      }
    }
    load();
    return () => controller.abort();
  }, []);
  if (!API_URL) return <SuppliersMap />;
  return <><SuppliersMap suppliers={suppliers} isDemo={false} />{status !== 'ready' && <p role="status">{status === 'loading' ? 'Loading supplier locations…' : 'Supplier locations are unavailable.'}</p>}</>;
}
