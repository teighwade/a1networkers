// Reads "Chapter Speakers" from the BNI Arizona chapter home page and updates data/speakers.json.
// Runs daily in GitHub Actions (.github/workflows/update-members.yml). Needs: npm i --no-save playwright && npx playwright install chromium
// BNI lists only the next couple of speakers, so past entries are kept as history and never changed.
import fs from 'node:fs';
import { chromium } from 'playwright';

const PAGE_URL = 'https://bniarizona.com/az-west-bni-a1-networkers/en-US/index';
const FILE = new URL('../data/speakers.json', import.meta.url);
const todayAZ = new Date(Date.now() - 7 * 3600e3).toISOString().slice(0, 10);

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 60000 });
let rows = [];
try {
  await page.waitForSelector('.chapterSpeakerRow', { timeout: 30000 });
  rows = await page.$$eval('.chapterSpeakerRow p', (ps) => ps.map((p) => ({
    date: (p.querySelector('.date')?.textContent || '').trim(),
    name: (p.querySelector('.name')?.textContent || '').trim(),
  })));
} catch (e) { console.log('No Chapter Speakers section found:', e.message); }
await browser.close();

const iso = (d) => { const m = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : ''; };
const found = rows.map((r) => ({ date: iso(r.date), name: r.name.replace(/\s+/g, ' ') })).filter((s) => s.date && s.name && s.date >= todayAZ);
if (!found.length) { console.log('No upcoming speakers listed on BNI; not changing anything.'); process.exit(0); }

const old = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const dates = found.map((s) => s.date).sort(); const first = dates[0]; const last = dates.at(-1);
// Keep entries before and after the dates BNI lists; BNI is the source for the dates it covers.
const kept = old.speakers.filter((s) => s.date < first || s.date > last);
const speakers = [...kept, ...found].sort((a, b) => a.date.localeCompare(b.date));
const key = (ss) => JSON.stringify(ss.map((s) => [s.date, s.name]));
if (key(old.speakers.slice().sort((a, b) => a.date.localeCompare(b.date))) === key(speakers)) { console.log(`No speaker changes (${found.map((s) => `${s.date} ${s.name}`).join('; ')}).`); process.exit(0); }
fs.writeFileSync(FILE, JSON.stringify({ updated: todayAZ, source: 'BNI Arizona chapter page (Chapter Speakers), plus earlier meeting slides', speakers }, null, 2) + '\n');
console.log('Updated data/speakers.json:', found.map((s) => `${s.date} ${s.name}`).join('; '));
