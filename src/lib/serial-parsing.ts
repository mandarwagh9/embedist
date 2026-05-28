// Parses telemetry-style serial lines into named numeric series so the
// SerialPlotter can graph them. Recognizes three shapes:
//
//  1. Plain CSV:                "1.23,4.56,7.89"        → ch0=1.23, ch1=4.56, ch2=7.89
//  2. Labelled key:value pairs: "temp:23.5 humidity:60" → temp=23.5, humidity=60
//  3. Compact JSON:             '{"x":1,"y":2}'         → x=1, y=2
//
// Any line that doesn't match any of these returns `null` and the plotter
// just ignores it. The parser is intentionally cheap so it can run on
// every incoming line without slowing down the live UI.

export interface ParsedTelemetry {
  // Mapping from channel name to its current numeric value.
  values: Record<string, number>;
}

const KV_RE = /([A-Za-z_][A-Za-z0-9_]*)\s*[:=]\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

export function parseTelemetryLine(line: string): ParsedTelemetry | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // Shape 3: JSON object with numeric values.
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const values: Record<string, number> = {};
      let any = false;
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          values[k] = v;
          any = true;
        }
      }
      return any ? { values } : null;
    } catch {
      // fall through to other parsers
    }
  }

  // Shape 2: labelled pairs — anywhere in the line.
  const kvMatches = [...trimmed.matchAll(KV_RE)];
  if (kvMatches.length > 0) {
    const values: Record<string, number> = {};
    for (const m of kvMatches) {
      const num = Number.parseFloat(m[2]);
      if (Number.isFinite(num)) values[m[1]] = num;
    }
    if (Object.keys(values).length > 0) return { values };
  }

  // Shape 1: CSV / TSV / space-separated numbers. Reject lines that have
  // anything that isn't a number, separator, or sign — that catches log
  // lines like "INFO: 12 packets" which would otherwise mis-plot.
  const tokens = trimmed.split(/[,\t ]+/);
  if (tokens.length < 1) return null;
  const values: Record<string, number> = {};
  let allNumeric = true;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '') continue;
    const num = Number.parseFloat(t);
    if (!Number.isFinite(num) || !/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(t)) {
      allNumeric = false;
      break;
    }
    values[`ch${i}`] = num;
  }
  if (!allNumeric || Object.keys(values).length === 0) return null;
  return { values };
}
