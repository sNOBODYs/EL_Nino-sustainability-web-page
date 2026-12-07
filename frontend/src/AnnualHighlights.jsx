import { REPORTING_YEAR as YEAR } from "./dashboardData";
import { useEffect, useRef, useState } from "react";
import "./AnnualHighlights.css";

// Temporary values — replace with backend data
const DEMO_HIGHLIGHTS = [
  {
    id: "total-emissions",
    title: "Total Emission",
    value: 24.6,
    unit: "t CO₂e"
  },
  {
    id: "digital-products",
    title: "Digital Products",
    value: 32,
    unit: ""
  },
  {
    id: "offices",
    title: "Offices",
    value: 3,
    unit: ""
  },
  {
    id: "green-energy",
    title: "Green Energy",
    value: 82,
    unit: "%"
  }
];

const API_URL = import.meta.env.VITE_ANNUAL_HIGHLIGHTS_API_URL;

const numberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2
});

function formatValue(value) {
  return typeof value === "number" ? numberFormatter.format(value) : value;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return reduced;
}

function useReveal(ref) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.12 });

    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return visible;
}

function AnimatedValue({ value, unit, visible, delay, reducedMotion }) {
  const numeric = typeof value === "number" && Number.isFinite(value);
  const [displayValue, setDisplayValue] = useState(numeric ? 0 : value);
  const currentValue = useRef(numeric ? 0 : value);

  useEffect(() => {
    if (!numeric || reducedMotion) {
      currentValue.current = value;
      setDisplayValue(value);
      return;
    }
    if (!visible) return;

    const from = typeof currentValue.current === "number" ? currentValue.current : 0;
    const duration = 1250;
    const start = performance.now() + delay;
    let frame;

    function tick(now) {
      const progress = Math.max(0, Math.min(1, (now - start) / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = progress === 1 ? value : from + (value - from) * eased;
      const rounded = Number.isInteger(value) ? Math.round(next) : Math.round(next * 100) / 100;
      currentValue.current = next;
      setDisplayValue(progress === 1 ? value : rounded);
      if (progress < 1) frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, numeric, visible, delay, reducedMotion]);

  const actual = formatValue(value);
  const displayed = numeric && !reducedMotion ? formatValue(displayValue) : actual;
  const separator = unit && unit !== "%" ? " " : "";

  return (
    <>
      <span className="annual-sr-only">{actual}{separator}{unit}</span>
      <span className="annual-metric" aria-hidden="true">
        <span className="annual-number">{displayed}</span>
        {unit && <span className="annual-value-unit">{separator}{unit}</span>}
      </span>
    </>
  );
}

function HighlightIcon({ id }) {
  const paths = {
    "total-emissions": <path d="M20 17.5a4 4 0 0 0-.8-7.9A7 7 0 0 0 6 8a4.8 4.8 0 0 0 .8 9.5H20Z" />,
    "digital-products": <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8m-4-4v4M7 8h4" /></>,
    offices: <><rect x="5" y="3" width="14" height="18" rx="1" /><path d="M9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1m-4 6v-3h4v3" /></>,
    "green-energy": <path d="m13 2-9 12h7l-1 8 10-12h-8l1-8Z" />
  };

  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {Object.hasOwn(paths, id) ? paths[id] : <><path d="M4 19V5m0 14h16M8 15v-4m5 4V8m5 7V5" /></>}
    </svg>
  );
}

function HighlightCard({ item, index, reducedMotion }) {
  const ref = useRef(null);
  const visible = useReveal(ref);
  const delay = Math.min(index, 3) * 110;
  const id = item.id;
  const variant = id === "total-emissions" ? "emissions" : id === "green-energy" ? "energy" : "default";
  const percentage = typeof item.value === "number" ||
    (typeof item.value === "string" && item.value.trim() !== "")
    ? Number(item.value) : NaN;
  const hasRing = id === "green-energy" && item.unit === "%" &&
    Number.isFinite(percentage) && percentage >= 0 && percentage <= 100;
  const ringValue = visible || reducedMotion ? percentage : 0;

  return (
    <div ref={ref} className={`annual-card-reveal${visible ? " is-visible" : ""}`}
      style={{ "--annual-delay": `${delay}ms` }}>
      <article className={`annual-card annual-card--${variant}`}>
        <div className="annual-card-top">
          <div className={`annual-icon${hasRing ? " annual-icon--ring" : ""}`} aria-hidden="true">
            {hasRing && (
              <svg className="annual-ring" viewBox="0 0 64 64" aria-hidden="true">
                <circle className="annual-ring-track" cx="32" cy="32" r="28" fill="none" strokeWidth="3" />
                <circle className="annual-ring-fill" cx="32" cy="32" r="28" fill="none" strokeWidth="3"
                  pathLength="100" strokeDasharray="100 100" strokeDashoffset={100 - ringValue}
                  transform="rotate(-90 32 32)" />
              </svg>
            )}
            <HighlightIcon id={id} />
          </div>
          <span className="annual-card-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
        </div>
        <div className="annual-card-body">
          <h3>{item.title}</h3>
          <div className="annual-card-value">
            <AnimatedValue value={item.value} unit={item.unit} visible={visible}
              delay={delay} reducedMotion={reducedMotion} />
          </div>
        </div>
      </article>
    </div>
  );
}

function AnnualHighlights() {
  const [highlights, setHighlights] = useState(API_URL ? [] : DEMO_HIGHLIGHTS);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!API_URL) return;

    const controller = new AbortController();

    async function fetchHighlights() {
      try {
        const url = new URL(API_URL, window.location.origin);
        url.searchParams.set("year", String(YEAR));
        const response = await fetch(url, {
          signal: controller.signal
        });

        if (!response.ok) {
          throw new Error("Failed to fetch annual highlights");
        }

        const data = await response.json();

        if (Array.isArray(data)) {
          const validHighlights = data.filter(
            (item) =>
              item &&
              typeof item.title === "string" &&
              item.title.trim() !== "" &&
              item.value !== null &&
              item.value !== undefined &&
              (typeof item.value === "string" ||
                (typeof item.value === "number" &&
                  Number.isFinite(item.value)))
          );

          if (validHighlights.length > 0) {
            setHighlights(validHighlights);
          } else {
            setHighlights([]);
          }
        } else {
          setHighlights([]);
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          console.error("Annual Highlights API error:", error);
          setHighlights([]);
        }
      }
    }

    fetchHighlights();

    return () => controller.abort();
  }, []);

  return (
    <section className="annual-highlights" aria-label="Annual Highlights">
      <div className="annual-content">
        <div className="annual-heading">
          <span className="annual-heading-line" aria-hidden="true" />
          <div>
            <h2>Annual Highlights</h2>
          </div>
        </div>
        {API_URL && highlights.length === 0 && <p role="status">Annual highlights are not available yet.</p>}
        <div className="annual-cards">
          {highlights.map((item, index) => (
            <HighlightCard key={item.id ?? index} item={item} index={index}
              reducedMotion={reducedMotion} />
          ))}
        </div>
      </div>
    </section>
  );
}

export default AnnualHighlights;
