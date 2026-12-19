// Daily: read ihfi.co.il like a visitor would, and update games, results and game-sheet officials.
// Needs SUPABASE_URL and SUPABASE_SERVICE_KEY (GitHub secrets). Run: node scripts/sync.mjs
import { teamName, SITE_LEAGUE } from './teams.mjs';

const SITE = 'https://www.ihfi.co.il';
const MON = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };

export function venueName(v) {
  const k = String(v || '').toUpperCase().replace(/[\s()]/g, '');
  return { ICEPLANET: 'Ice Planet', ICEPEAKS: 'Ice Peaks', ONEICEBIG: 'OneIce Big', ONEICESMALL: 'OneIce Small' }[k] || String(v || '').trim();
}

// Israel local time -> ISO with the right offset (handles summer/winter time)
export function israelISO(dateStr, timeStr) {
  const guess = new Date(`${dateStr}T${timeStr}:00Z`);
  const local = new Date(guess.toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' }));
  const utc = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' }));
  const offsetMin = (local - utc) / 60000;
  return new Date(guess.getTime() - offsetMin * 60000).toISOString();
}

// Schedule page text -> upcoming games. Each card: LEAGUE, STATUS, away, (record), AWAY, VS, home, (record), HOME ... DATE, • TIME, VENUE
export function parseSchedule(text) {
  const re = /(^|\n)([A-Z0-9 ]{2,20})\n(UPCOMING|POSTPONED|LIVE|IN PROGRESS)\n(.+)\n\(.*\)\nAWAY\nVS\n(.+)\n\(.*\)\nHOME[\s\S]*?\n[A-Z]{3}, ([A-Z]{3}) (\d{1,2}), (\d{4})\n• (\d{1,2}:\d{2})\n(.+)/g;
  const out = [];
  for (const m of text.matchAll(re)) {
    const league = SITE_LEAGUE[m[2].trim()];
    if (!league) continue;
    const date = `${m[8]}-${String(MON[m[6]]).padStart(2, '0')}-${m[7].padStart(2, '0')}`;
    out.push({
      league, status: m[3] === 'POSTPONED' ? 'postponed' : 'scheduled',
      away: teamName(m[4], league), home: teamName(m[5], league),
      starts_at: israelISO(date, m[9].padStart(5, '0')), venue: venueName(m[10]),
    });
  }
  return out;
}

// Results ticker link (href + text) -> finished game. Text: FINAL\nU16\nDragons\n13\nChiefs\n2\nIce Planet
export function parseResultLink(href, text) {
  const id = (href.match(/game=([0-9a-f-]{36})/) || [])[1];
  const date = (href.match(/date=(\d{4}-\d{2}-\d{2})/) || [])[1];
  const p = text.split('\n').map((s) => s.trim()).filter(Boolean);
  if (!id || !date || p[0] !== 'FINAL' || p.length < 6) return null;
  const league = SITE_LEAGUE[p[1]];
  if (!league) return null;
  return { site_game_id: id, date, league, home: teamName(p[2], league), home_score: +p[3], away: teamName(p[4], league), away_score: +p[5], venue: venueName(p[6]) };
}

// Game modal text -> official names
export function parseOfficials(text) {
  const m = text.match(/GAME OFFICIALS\n([\s\S]*?)(\nClose|$)/);
  if (!m) return [];
  return m[1].split('\n').map((s) => s.trim()).filter((s) => s && !/^(REFEREES?|LINESM[AE]N|LINESPERSONS?)$/i.test(s));
}

async function main() {
  const { chromium } = await import('playwright');
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const log = { scheduled: 0, finals: 0, inserted: 0, errors: [] };

  async function upsert(g) {
    const { data, error } = await sb.rpc('sync_upsert_game', {
      p_site_id: g.site_game_id || null, p_league: g.league, p_home: g.home, p_away: g.away, p_starts: g.starts_at,
      p_venue: g.venue || null, p_status: g.status, p_hs: g.home_score ?? null, p_as: g.away_score ?? null, p_officials: g.officials || null,
    });
    if (error) log.errors.push(`${g.home} v ${g.away}: ${error.message}`);
    if (data === 'inserted') log.inserted++;
  }

  // 1) upcoming schedule
  await page.goto(SITE + '/Schedule', { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const upcoming = parseSchedule(await page.evaluate(() => document.body.innerText));
  for (const g of upcoming) { await upsert(g); log.scheduled++; }

  // 2) recent results (the strip on every page) + officials from each game sheet
  const links = await page.evaluate(() => [...document.querySelectorAll('a[href*="game="]')].map((a) => [a.getAttribute('href'), a.innerText]));
  const finals = [...new Map(links.map(([h, t]) => parseResultLink(h, t)).filter(Boolean).map((g) => [g.site_game_id, g])).values()];
  for (const g of finals) {
    await page.goto(`${SITE}/Results?date=${g.date}&game=${g.site_game_id}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.body.innerText.includes('GAME OFFICIALS') || document.body.innerText.includes('THREE STARS'), null, { timeout: 15000 }).catch(() => {});
    const text = await page.evaluate(() => document.body.innerText);
    const time = (text.match(/•\s*(\d{1,2}:\d{2})/) || [])[1] || '12:00';
    await upsert({ ...g, status: 'final', starts_at: israelISO(g.date, time.padStart(5, '0')), officials: parseOfficials(text) });
    log.finals++;
  }
  await browser.close();
  console.log(JSON.stringify(log, null, 2));
  if (!upcoming.length && !finals.length) { console.error('Read nothing from the website. Its layout may have changed.'); process.exit(1); }
  if (log.errors.length) process.exit(1);
}

if (process.argv[1] && process.argv[1].endsWith('sync.mjs')) main().catch((e) => { console.error(e); process.exit(1); });
