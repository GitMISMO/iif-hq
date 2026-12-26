// Opens IIF Planning HQ in a headless browser with a pretend sign-in and a pretend save relay,
// so the page can be checked without touching the real plan. Nothing here reaches MISMO:
// the plan comes from sample-reference.json (made-up tasks, decisions and figures).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
/* The page's clock is fixed for every check, so no check depends on today's date (CN-274).
   HQ_TEST_NOW moves it, to prove that: HQ_TEST_NOW=2027-02-28T23:30:00 npm test (a month's
   last day) and HQ_TEST_NOW=2026-12-31T23:30:00 npm test (the year's last day) must pass too. */
const NOW = process.env.HQ_TEST_NOW || '2026-11-25T14:00:00';
if (isNaN(new Date(NOW))) throw new Error('HQ_TEST_NOW is not a date: ' + NOW);

const SESSION = who => `window.ResourcesSession={current:()=>(${JSON.stringify(who || { email: 'tester@example.org', name: 'Test Person' })}),
  token:()=>'t',canEdit:()=>true,role:()=>'admin',requireAccess:()=>Promise.resolve(),signIn:()=>Promise.resolve(),
  onChange:()=>{},require:()=>Promise.resolve(),ready:Promise.resolve()};`;

async function open(opts = {}) {
  const file = opts.file || path.join(ROOT, 'index.html');
  const browser = opts.browser || await chromium.launch();
  const page = await browser.newPage({ viewport: { width: opts.w || 1440, height: opts.h || 900 } });
  const errs = [];
  /* anything the page safety list (Content-Security-Policy, CN-237) refuses is listed in window.__cspBlocked */
  await page.addInitScript(() => { window.__cspBlocked = []; document.addEventListener('securitypolicyviolation', e => window.__cspBlocked.push(e.violatedDirective + ' ' + (e.blockedURI || 'inline'))); });
  page.on('pageerror', e => errs.push(e.message));
  const puts = [], shas = {};
  let ver = 0;
  const store = opts.store || {};
  /* relay.limit = n answers the next n relay calls with GitHub's rate limit (HTTP 429, CN-117);
     relay.calls lists every call the page made, as "GET tasks" / "PUT tasks" */
  /* relay.fail = { n, status, body } answers the next n relay calls with that error (CN-120) */
  const relay = { limit: 0, calls: [], fail: null, errors: [] };
  if (!store.reference) store.reference = { docs: { 'reference/main': JSON.parse(fs.readFileSync(path.join(__dirname, 'sample-reference.json'), 'utf8')) } };
  await page.route('**/*', async r => {
    const u = r.request().url();
    if (u.startsWith('http://hq.test/iif-hq/')) return r.fulfill({ body: fs.readFileSync(file), contentType: 'text/html' });
    if (u.includes('/assets/session.js')) return r.fulfill({ contentType: 'application/javascript', body: SESSION(opts.who) });
    if (u.includes('/assets/back.js')) return r.fulfill({ contentType: 'application/javascript', body: await backJs() });
    /* page errors (CN-722) are kept apart from the plan's reads and saves */
    if (u.includes('lambda-url') && u.endsWith('/iif-hq/errors')) {
      relay.errors.push(JSON.parse(r.request().postData() || '{}'));
      return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
    }
    if (u.includes('lambda-url')) {
      /* like the real relay: each file has a version, and a save from an older version is refused (409) */
      const name = decodeURIComponent((u.split('/data/')[1] || '').split('?')[0]);
      relay.calls.push(r.request().method() + ' ' + name);
      if (relay.limit > 0) {
        relay.limit--;
        return r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'RATE_LIMITED', message: 'API rate limit exceeded for user ID 1.' }) });
      }
      if (relay.fail && relay.fail.n > 0) {
        relay.fail.n--;
        return r.fulfill({ status: relay.fail.status, contentType: 'application/json', body: JSON.stringify(relay.fail.body) });
      }
      if (r.request().method() === 'GET')
        return r.fulfill({ contentType: 'application/json', body: JSON.stringify(store[name] ? { data: store[name], sha: shas[name] || 's0' } : { data: null }) });
      let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
      const cur = store[name] ? (shas[name] || 's0') : null;
      if ((body.sha || null) !== cur) return r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'CONFLICT', message: 'stale' }) });
      puts.push(name);
      if (body.content) store[name] = body.content;
      shas[name] = 's' + (++ver);
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ sha: shas[name] }) });
    }
    if (u.startsWith('http://hq.test')) return r.fulfill({ status: 404, body: '' });
    return r.abort();
  });
  /* never run on the real clock: if the clock can't be fixed, the check fails */
  await page.clock.install({ time: new Date(NOW) });
  await page.goto('http://hq.test/iif-hq/');
  await page.waitForTimeout(opts.settle || 3000);
  return { browser, page, errs, puts, store, relay, close: () => opts.browser ? page.close() : browser.close() };
}

/* The shared Back-button helper (resources.mismo.org/assets/back.js) is tested as it is live:
   MISMO_BACK can point at a local copy instead (for trying a change before it is published). */
let BACK = null;
async function backJs() {
  if (BACK !== null) return BACK;
  try {
    if (process.env.MISMO_BACK) BACK = fs.readFileSync(process.env.MISMO_BACK, 'utf8');
    else { const r = await fetch('https://resources.mismo.org/assets/back.js'); BACK = r.ok ? await r.text() : ''; }
  } catch (e) { BACK = ''; }
  return BACK;
}

module.exports = { open, NOW, ROOT };
