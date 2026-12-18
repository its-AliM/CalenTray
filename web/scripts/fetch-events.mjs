import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EVENTS_URL =
  'https://raw.githubusercontent.com/persian-calendar/events/main/events.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '../src/data/events.json');

function compactEntry(e) {
  const item = {
    c: e.calendar, // "Persian" | "Hijri" | "Gregorian"
    t: e.type,     // "Iran" | "AncientIran" | "International" | "Afghanistan" | "IranFormer"
    r: e.rule,     // "simple" | "end of month" | "nth weekday of month" | "last weekday of month" | "nth day from" | "single event"
    m: e.month,
    title: e.title,
    h: Boolean(e.holiday),
  };
  if (e.day !== undefined && e.day !== null) item.d = e.day;
  if (e.year !== undefined && e.year !== null) item.y = e.year;
  if (e.nth !== undefined && e.nth !== null) item.n = e.nth;
  if (e.weekday !== undefined && e.weekday !== null) item.w = e.weekday;
  if (e.offset !== undefined && e.offset !== null) item.o = e.offset;
  return item;
}

async function main() {
  await fs.mkdir(path.dirname(outPath), { recursive: true });

  try {
    console.log(`[fetch-events] Downloading latest events from ${EVENTS_URL} ...`);
    const res = await fetch(EVENTS_URL, {
      headers: { 'User-Agent': 'ShamsiTray-Build/3.0' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }

    const raw = await res.json();
    if (!raw || !Array.isArray(raw.data) || raw.data.length === 0) {
      throw new Error('Invalid events.json schema: missing non-empty "data" array');
    }

    const compact = {
      source: EVENTS_URL,
      updatedAt: new Date().toISOString(),
      count: raw.data.length,
      data: raw.data
        .filter((e) => e && typeof e.title === 'string' && e.calendar && e.rule)
        .map(compactEntry),
    };

    await fs.writeFile(outPath, JSON.stringify(compact), 'utf8');
    const kb = (Buffer.byteLength(JSON.stringify(compact), 'utf8') / 1024).toFixed(1);
    console.log(
      `[fetch-events] Saved ${compact.data.length} events to ${path.relative(
        process.cwd(),
        outPath,
      )} (${kb} KB)`,
    );
  } catch (err) {
    try {
      await fs.access(outPath);
      console.warn(
        `[fetch-events] Warning: failed to download latest events (${err.message}). Using existing bundled file.`,
      );
    } catch {
      console.error(
        `[fetch-events] Error: failed to download events.json and no fallback file exists: ${err.message}`,
      );
      process.exit(1);
    }
  }
}

main();
