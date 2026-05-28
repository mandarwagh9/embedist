import { useMemo, useRef, useEffect, useState } from 'react';
import type { ParsedTelemetry } from '../../lib/serial-parsing';
import './SerialPlotter.css';

interface SerialPlotterProps {
  /** Time-ordered samples; each entry is one parsed serial line. */
  samples: { ts: number; values: Record<string, number> }[];
  /** Hard ceiling on plotted points per series. Older samples drop off. */
  maxPoints?: number;
}

const PALETTE = [
  '#6366F1', // accent
  '#22C55E', // success
  '#F59E0B', // warning
  '#EF4444', // error
  '#3B82F6', // info
  '#A78BFA', // agent purple
  '#EC4899', // pink
  '#14B8A6', // teal
];

// Coordinate system: SVG viewBox is 1000x300. We map data ranges to it.
const VB_W = 1000;
const VB_H = 300;
const PAD_X = 36;
const PAD_Y = 14;

export function SerialPlotter({ samples, maxPoints = 500 }: SerialPlotterProps) {
  const [paused, setPaused] = useState(false);
  const lastRenderedSamples = useRef(samples);

  // When paused, freeze the slice we render against — but always rerender
  // when the consumer hits "Resume". We do this by snapshotting on pause.
  useEffect(() => {
    if (!paused) lastRenderedSamples.current = samples;
  }, [samples, paused]);
  const data = paused ? lastRenderedSamples.current : samples;

  const { seriesKeys, points, yMin, yMax, xMin, xMax } = useMemo(() => {
    const trimmed = data.slice(-maxPoints);
    const keys = new Set<string>();
    for (const s of trimmed) for (const k of Object.keys(s.values)) keys.add(k);
    const seriesKeys = [...keys];
    if (trimmed.length === 0 || seriesKeys.length === 0) {
      return { seriesKeys: [], points: new Map<string, [number, number][]>(), yMin: 0, yMax: 1, xMin: 0, xMax: 1 };
    }

    let yMin = Infinity;
    let yMax = -Infinity;
    const points = new Map<string, [number, number][]>();
    for (const k of seriesKeys) points.set(k, []);
    for (const s of trimmed) {
      for (const k of seriesKeys) {
        const v = s.values[k];
        if (typeof v === 'number' && Number.isFinite(v)) {
          points.get(k)!.push([s.ts, v]);
          if (v < yMin) yMin = v;
          if (v > yMax) yMax = v;
        }
      }
    }
    if (yMin === Infinity) { yMin = 0; yMax = 1; }
    if (yMin === yMax) { yMin -= 1; yMax += 1; }
    const xMin = trimmed[0].ts;
    const xMax = trimmed[trimmed.length - 1].ts;
    return { seriesKeys, points, yMin, yMax, xMin, xMax: xMin === xMax ? xMin + 1 : xMax };
  }, [data, maxPoints]);

  const mapX = (t: number) => PAD_X + ((t - xMin) / (xMax - xMin)) * (VB_W - PAD_X * 2);
  const mapY = (v: number) => VB_H - PAD_Y - ((v - yMin) / (yMax - yMin)) * (VB_H - PAD_Y * 2);

  // Latest value per series — shown in the legend so the user has a
  // numeric readout next to the line color.
  const latest = useMemo(() => {
    const out: Record<string, number | undefined> = {};
    for (const k of seriesKeys) {
      const arr = points.get(k);
      out[k] = arr && arr.length > 0 ? arr[arr.length - 1][1] : undefined;
    }
    return out;
  }, [points, seriesKeys]);

  // Five horizontal gridlines.
  const gridYs = Array.from({ length: 5 }, (_, i) => {
    const ratio = i / 4;
    const v = yMax - ratio * (yMax - yMin);
    return { y: PAD_Y + ratio * (VB_H - PAD_Y * 2), label: v.toPrecision(3) };
  });

  return (
    <div className="serial-plotter">
      <div className="serial-plotter-toolbar">
        <button
          className={`serial-plotter-btn ${paused ? 'paused' : ''}`}
          onClick={() => setPaused(p => !p)}
          title={paused ? 'Resume' : 'Pause'}
        >
          {paused ? 'Resume' : 'Pause'}
        </button>
        <span className="serial-plotter-stats">
          {data.length} samples · {seriesKeys.length} series
        </span>
      </div>

      <div className="serial-plotter-chart">
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Serial telemetry plot"
        >
          {/* Y-axis gridlines and labels */}
          {gridYs.map((g, i) => (
            <g key={i}>
              <line
                x1={PAD_X}
                x2={VB_W - PAD_X}
                y1={g.y}
                y2={g.y}
                className="serial-plotter-grid"
              />
              <text
                x={PAD_X - 6}
                y={g.y + 4}
                textAnchor="end"
                className="serial-plotter-axis-label"
              >
                {g.label}
              </text>
            </g>
          ))}

          {/* Series paths */}
          {seriesKeys.length === 0 ? (
            <text x={VB_W / 2} y={VB_H / 2} textAnchor="middle" className="serial-plotter-empty">
              Waiting for numeric data (CSV, JSON, or key:value)…
            </text>
          ) : (
            seriesKeys.map((k, idx) => {
              const arr = points.get(k) ?? [];
              if (arr.length === 0) return null;
              const d = arr
                .map(([t, v], i) => `${i === 0 ? 'M' : 'L'} ${mapX(t).toFixed(1)} ${mapY(v).toFixed(1)}`)
                .join(' ');
              return (
                <path
                  key={k}
                  d={d}
                  fill="none"
                  stroke={PALETTE[idx % PALETTE.length]}
                  strokeWidth={1.5}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })
          )}
        </svg>
      </div>

      {seriesKeys.length > 0 && (
        <div className="serial-plotter-legend">
          {seriesKeys.map((k, idx) => (
            <span key={k} className="serial-plotter-legend-item">
              <span
                className="serial-plotter-legend-swatch"
                style={{ background: PALETTE[idx % PALETTE.length] }}
              />
              <span className="serial-plotter-legend-name">{k}</span>
              <span className="serial-plotter-legend-value">
                {latest[k] !== undefined ? latest[k]!.toPrecision(4) : '—'}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Re-export so SerialMonitor can import the parser without importing the
 * heavy chart component when in text-only mode.
 */
export type { ParsedTelemetry };
