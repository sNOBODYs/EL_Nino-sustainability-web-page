import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { DEMO_SUPPLIERS } from './suppliersData';
import './SuppliersMap.css';

const TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN?.trim();
const STYLE = import.meta.env.VITE_MAPBOX_STYLE_URL?.trim() || 'mapbox://styles/mapbox/light-v11';

function popupContent(supplier) {
  const content = document.createElement('div');
  content.className = 'supplier-popup';
  for (const [tag, className, value] of [
    ['span', 'supplier-popup-type', supplier.type],
    ['h3', 'supplier-popup-name', supplier.name],
    ['p', 'supplier-popup-location', supplier.location],
    ['p', 'supplier-popup-description', supplier.description],
  ]) {
    if (!value) continue;
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = value;
    content.appendChild(element);
  }
  return content;
}

export default function SuppliersMap({ suppliers = DEMO_SUPPLIERS, isDemo = suppliers === DEMO_SUPPLIERS }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!TOKEN?.startsWith('pk.')) {
      setError('Configure a public Mapbox access token to display the map.');
      return;
    }
    if (!mapboxgl.supported()) {
      setError('This browser does not support Mapbox GL JS.');
      return;
    }
    let map;
    try {
      map = new mapboxgl.Map({
        container: containerRef.current,
        accessToken: TOKEN,
        style: STYLE,
        projection: 'mercator',
        center: [15, 25],
        zoom: 1.4,
        minZoom: 0.5,
        maxZoom: 14,
        scrollZoom: false,
        dragRotate: false,
        pitchWithRotate: false,
        renderWorldCopies: false,
        cooperativeGestures: true,
      });
    } catch (err) {
      setError('Map could not be initialized. Check your browser and configuration.');
      console.error(err);
      return;
    }
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'bottom-right');
    const onLoad = () => { setError(''); setReady(true); };
    const onError = (event) => {
      console.error('Mapbox:', event.error);
      if (!map.isStyleLoaded()) setError('Map could not load. Check the token, style URL and network.');
    };
    map.on('load', onLoad);
    map.on('error', onError);
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      map.off('load', onLoad);
      map.off('error', onError);
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const popup = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 19, maxWidth: '260px', className: 'supplier-map-popup' });
    let active = null;
    let pinned = false;
    const hide = () => { popup.remove(); active = null; pinned = false; };
    const show = (supplier, pin = false) => {
      active = supplier.id;
      pinned = pin;
      popup.setLngLat(supplier.coordinates).setDOMContent(popupContent(supplier)).addTo(map);
    };
    const markers = [];
    for (const supplier of suppliers) {
      if (!Array.isArray(supplier.coordinates) || supplier.coordinates.length !== 2) continue;
      const [lng, lat] = supplier.coordinates;
      if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 85.051129) continue;
      const element = document.createElement('button');
      element.type = 'button';
      element.className = 'supplier-map-marker';
      element.style.setProperty('--marker-color', supplier.color || '#0c12be');
      element.setAttribute('aria-label', `${supplier.name}, ${supplier.location || ''}`);
      const dot = document.createElement('span');
      dot.className = 'supplier-marker-dot';
      element.appendChild(dot);
      const enter = () => { if (!pinned) show(supplier); };
      const leave = () => { if (!pinned && active === supplier.id) hide(); };
      element.addEventListener('mouseenter', enter);
      element.addEventListener('mouseleave', leave);
      element.addEventListener('focus', enter);
      element.addEventListener('blur', leave);
      element.addEventListener('click', event => {
        event.stopPropagation();
        if (pinned && active === supplier.id) hide();
        else show(supplier, true);
      });
      element.addEventListener('keydown', event => {
        if (event.key === 'Escape') hide();
      });
      markers.push(new mapboxgl.Marker({ element, anchor: 'center' }).setLngLat(supplier.coordinates).addTo(map));
    }
    map.on('click', hide);
    return () => {
      map.off('click', hide);
      popup.remove();
      markers.forEach(marker => marker.remove());
    };
  }, [ready, suppliers]);

  return (
    <div className="suppliers-map-component">
      <div className="suppliers-map-frame">
        <div ref={containerRef} className="suppliers-map-canvas" aria-label="Interactive supplier locations map" />
        {error && <p className="suppliers-map-message" role="status">{error}</p>}
      </div>
      {isDemo && <p className="suppliers-map-note">Illustrative locations only — not actual El Niño suppliers.</p>}
      <details className="suppliers-map-list">
        <summary>View locations as a list</summary>
        <ul>{suppliers.map(supplier => <li key={supplier.id}><strong>{supplier.name}</strong> — {supplier.location}. {supplier.description}</li>)}</ul>
      </details>
    </div>
  );
}
