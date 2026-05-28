// Quick sanity tests for the new pure-logic modules from v0.39.0.
// Not part of the production build — run with `node scripts/test-pure-logic.mjs`.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

function loadTs(rel) {
  const src = readFileSync(resolve(root, rel), 'utf8');
  return transformSync(src, { loader: 'ts', format: 'esm', target: 'esnext' }).code;
}

const tmp = mkdtempSync(join(tmpdir(), 'embedist-test-'));
const parserPath = join(tmp, 'parser.mjs');
const pricingPath = join(tmp, 'pricing.mjs');
writeFileSync(parserPath, loadTs('src/lib/serial-parsing.ts'));
writeFileSync(pricingPath, loadTs('src/lib/ai-pricing.ts'));

const { parseTelemetryLine } = await import(pathToFileURL(parserPath).href);
const { estimateCostUSD, formatUSD, formatTokens } = await import(pathToFileURL(pricingPath).href);

let pass = 0, fail = 0;
function eq(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else    { fail++; console.log(`  FAIL  ${label}\n        expected: ${JSON.stringify(expected)}\n        actual:   ${JSON.stringify(actual)}`); }
}

console.log('parseTelemetryLine — CSV shape:');
eq('basic CSV',           parseTelemetryLine('1.23,4.56,7.89'),  { values: { ch0: 1.23, ch1: 4.56, ch2: 7.89 } });
eq('integer CSV',         parseTelemetryLine('10,20,30'),        { values: { ch0: 10, ch1: 20, ch2: 30 } });
eq('negative CSV',        parseTelemetryLine('-1,-2.5,3'),       { values: { ch0: -1, ch1: -2.5, ch2: 3 } });
eq('TSV (tab separator)', parseTelemetryLine('1\t2\t3'),         { values: { ch0: 1, ch1: 2, ch2: 3 } });
eq('space separator',     parseTelemetryLine('1 2 3'),           { values: { ch0: 1, ch1: 2, ch2: 3 } });
eq('single number',       parseTelemetryLine('42'),              { values: { ch0: 42 } });

console.log('\nparseTelemetryLine — key:value shape:');
eq('colon style',         parseTelemetryLine('temp:23.5 humidity:60'),               { values: { temp: 23.5, humidity: 60 } });
eq('equals style',        parseTelemetryLine('temp=23.5 humidity=60'),               { values: { temp: 23.5, humidity: 60 } });
eq('mixed separators',    parseTelemetryLine('x:1, y=2.5'),                          { values: { x: 1, y: 2.5 } });
eq('embedded in text',    parseTelemetryLine('INFO temp:42 humidity:55 packets received'), { values: { temp: 42, humidity: 55 } });

console.log('\nparseTelemetryLine — JSON shape:');
eq('basic JSON',          parseTelemetryLine('{"x":1,"y":2}'),                       { values: { x: 1, y: 2 } });
eq('float JSON',          parseTelemetryLine('{"temp":23.5}'),                       { values: { temp: 23.5 } });
eq('mixed JSON drops non-numeric', parseTelemetryLine('{"x":1,"name":"sensor","y":2}'), { values: { x: 1, y: 2 } });

console.log('\nparseTelemetryLine — rejection cases:');
eq('plain log line',      parseTelemetryLine('hello world'),     null);
eq('empty string',        parseTelemetryLine(''),                null);
eq('whitespace only',     parseTelemetryLine('   '),             null);
eq('non-numeric label',   parseTelemetryLine('INFO: starting up'), null);

console.log('\nestimateCostUSD — pricing math:');
// gpt-4o: $2.50 in / $10.00 out per Mtok. 1000 in + 500 out = 0.0025 + 0.005 = 0.0075
eq('gpt-4o',              estimateCostUSD('gpt-4o', 1000, 500), 0.0075);
// claude-3-5-sonnet: $3 / $15. 10k in + 5k out = 0.03 + 0.075 = 0.105
eq('claude-3-5-sonnet',   estimateCostUSD('claude-3-5-sonnet-20241014', 10000, 5000), 0.105);
eq('ollama is free',      estimateCostUSD('llama3.2', 1_000_000, 1_000_000), 0);
eq('unknown returns null',estimateCostUSD('mystery-model-99', 1000, 500), null);
eq('null model',          estimateCostUSD(null, 1000, 500), null);

console.log('\nformatUSD — display rounding:');
eq('zero',                formatUSD(0),         '$0');
eq('tiny',                formatUSD(0.00005),   '<$0.0001');
eq('sub-cent',            formatUSD(0.0035),    '$0.0035');
eq('sub-dollar',          formatUSD(0.123),     '$0.123');
eq('dollars',             formatUSD(12.5),      '$12.50');

console.log('\nformatTokens — compact display:');
eq('small',               formatTokens(42),         '42');
eq('thousands',           formatTokens(1234),       '1.2K');
eq('millions',            formatTokens(2_500_000),  '2.50M');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
