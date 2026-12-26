// IIF Planning HQ checks. Run with:  npm test   (or: node tests/run.js "<part of a check's name>")
// Every check opens the page against a pretend relay with sample data, so nothing real is
// read or changed. The run fails (exit code 1) if any check fails.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { chromium } = require('playwright');
const { open, ROOT } = require('./harness');

const results = [];
let browser;
const only = process.argv.slice(2);

async function check(name, fn) {
  if (only.length && !only.some(o => name.toLowerCase().includes(o.toLowerCase()))) return;
  const t0 = Date.now();
  try { await fn(); results.push({ name, ok: true, ms: Date.now() - t0 }); console.log('  PASS  ' + name); }
  catch (e) { results.push({ name, ok: false, why: e.message }); console.log('  FAIL  ' + name + '\n        ' + String(e.message).split('\n').join('\n        ')); }
}
function expect(cond, msg) { if (!cond) throw new Error(msg); }
const noErrors = (errs, where) => expect(!errs.length, 'Page errors' + (where ? ' on ' + where : '') + ':\n' + errs.join('\n'));

(async () => {
  browser = await chromium.launch();
  const opts = o => Object.assign({ browser }, o || {});

  /* 1. Every script on the page reads as valid JavaScript */
  await check('Every page script parses', async () => {
    const bad = [];
    for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith('.html'))) {
      const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
      const re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g; let m, i = 0;
      while ((m = re.exec(html))) {
        i++; if (/type=["'](?!text\/javascript|module)/.test(m[1])) continue;
        try { new vm.Script(m[2], { filename: f + ' script ' + i }); } catch (e) { bad.push(f + ' script ' + i + ': ' + e.message); }
      }
    }
    expect(!bad.length, bad.join('\n'));
  });

  /* 2. The page opens, every menu page draws, and nothing errors */
  await check('Every menu page opens without errors', async () => {
    const s = await open(opts());
    const tabs = await s.page.$$eval('.hq nav button[data-hq]', bs => bs.map(b => b.dataset.hq));
    expect(tabs.length >= 6, 'the left menu has ' + tabs.length + ' pages');
    for (const t of tabs) {
      await s.page.click('.hq nav button[data-hq="' + t + '"]'); await s.page.waitForTimeout(300);
      const ok = await s.page.evaluate(t => !document.getElementById('v-' + t).hidden &&
        document.querySelector('.hq nav button[data-hq="' + t + '"]').hasAttribute('aria-current'), t);
      expect(ok, t + ' did not show, or its menu button is not marked aria-current');
    }
    noErrors(s.errs); await s.close();
  });

  /* 3. The browser's Back button: it closes what is open, then goes to the last page you were on (CN-033, Nov 25, 2026) */
  await check('Back button: closes the panel, then returns to the last page', async () => {
    const s = await open(opts());
    const state = () => s.page.evaluate(() => ({
      tab: (document.querySelector('.hq nav button[data-hq][aria-current]') || {}).dataset?.hq || '',
      pane: document.body.classList.contains('paneon'), helper: !!window.MismoBack }));
    expect((await state()).helper, 'the shared Back helper (/assets/back.js) did not load');
    const go = async tab => { await s.page.click('.hq nav button[data-hq="' + tab + '"]'); await s.page.waitForTimeout(700); };
    const back = async () => { await s.page.evaluate(() => history.back()); await s.page.waitForTimeout(900); };
    const start = (await state()).tab;
    expect(start === 'overview', 'the page should still open on the Overview: ' + start);
    await go('tasks'); await go('dates'); await go('raid');
    let st = await state(); expect(st.tab === 'raid', 'Decisions and Risks did not open: ' + JSON.stringify(st));
    await back(); st = await state(); expect(st.tab === 'dates', 'Back from Decisions and Risks should land on Key Dates: ' + JSON.stringify(st));
    await back(); st = await state(); expect(st.tab === 'tasks', 'Back again should land on Tasks: ' + JSON.stringify(st));
    await s.page.evaluate(() => history.forward()); await s.page.waitForTimeout(900);
    st = await state(); expect(st.tab === 'dates', 'Forward should go again to Key Dates: ' + JSON.stringify(st));
    await back(); await back(); st = await state(); expect(st.tab === start, 'Back to where the page opened (' + start + '): ' + JSON.stringify(st));
    /* a panel: Back closes it first and stays on the page */
    await go('raid');
    const row = await s.page.$('#r-rows .rowbtn');
    expect(row, 'Decisions and Risks has no rows to open');
    await row.click(); await s.page.waitForTimeout(700);
    expect((await state()).pane, 'an entry did not open in the right-hand panel');
    await back(); st = await state();
    expect(!st.pane && st.tab === 'raid', 'Back should close the panel and stay on Decisions and Risks: ' + JSON.stringify(st));
    await back(); st = await state(); expect(st.tab === start, 'Back after the panel should go to the page before: ' + JSON.stringify(st));
    /* closing the panel with its X doesn't leave a step behind */
    await go('raid'); await (await s.page.$('#r-rows .rowbtn')).click(); await s.page.waitForTimeout(700);
    await s.page.click('#iif-pane-x'); await s.page.waitForTimeout(700);
    expect(!(await state()).pane, 'the X did not close the panel');
    await back(); st = await state(); expect(st.tab === start, 'after closing the panel with X, Back should go straight to the page before: ' + JSON.stringify(st));
    noErrors(s.errs); await s.close();
  });

  /* 4. On a narrow screen the open menu is a drawer: Back closes it first */
  await check('Back button: closes the open menu on a narrow screen', async () => {
    const s = await open(opts({ w: 700, h: 900 }));
    const mini = () => s.page.evaluate(() => document.body.classList.contains('railmini'));
    expect(await mini(), 'the menu should start narrow on a small screen');
    await s.page.click('#rail-hide'); await s.page.waitForTimeout(700);
    expect(!(await mini()), 'the menu did not open');
    await s.page.evaluate(() => history.back()); await s.page.waitForTimeout(900);
    expect(await mini(), 'Back should close the open menu');
    const tab = await s.page.evaluate(() => document.querySelector('.hq nav button[aria-current]').dataset.hq);
    expect(tab === 'overview', 'Back should stay on the Overview: ' + tab);
    noErrors(s.errs); await s.close();
  });

  /* 5. The masthead is Certification Management's, to the pixel (CN-053, Nov 26, 2026) */
  const mastAt = async (w, h, want) => {
    const s = await open(opts({ w, h }));
    const m = await s.page.evaluate(() => {
      const r = el => { const b = document.querySelector(el).getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, b: b.bottom }; };
      const cs = el => getComputedStyle(document.querySelector(el));
      const rail = document.querySelector('.hq.rail').getBoundingClientRect();
      const pane = document.querySelector('.hqpane').getBoundingClientRect();
      return { bar: r('.hqtop'), plate: r('.logoplate'), logo: r('.logoplate .wordmark'), rule: r('.hqtop .mastrule'), name: r('.hqtop .hqname'),
        radius: cs('.logoplate').borderTopLeftRadius, plateShadow: cs('.logoplate').boxShadow, barShadow: cs('.hqtop').boxShadow,
        ruleBg: cs('.hqtop .mastrule').backgroundColor, nameSize: cs('.hqtop .hqname').fontSize, nameWeight: cs('.hqtop .hqname').fontWeight,
        nameColor: cs('.hqtop .hqname').color, barBg: cs('.hqtop').backgroundColor, railTop: rail.top, paneTop: pane.top,
        oldHat: !!document.querySelector('.santa, #mismo-hat') || document.documentElement.hasAttribute('data-season'),
        oneRow: document.querySelector('.hqtop').scrollHeight <= document.querySelector('.hqtop').clientHeight };
    });
    const near = (a, b) => Math.abs(a - b) < 0.6;
    const bad = [];
    for (const [k, v] of Object.entries(want)) { const got = k.split('.').reduce((o, p) => o[p], m); if (typeof v === 'number' ? !near(got, v) : got !== v) bad.push(k + ' is ' + got + ', should be ' + v); }
    expect(near(m.railTop, m.bar.h) && near(m.paneTop, m.bar.h), 'the left menu (' + m.railTop + ') or panel (' + m.paneTop + ') does not start where the ' + m.bar.h + 'px bar ends');
    expect(!m.oldHat, 'the retired December hat (.santa, #mismo-hat, data-season) is still on the page');
    expect(m.oneRow, 'the masthead overflows its bar');
    expect(!bad.length, bad.join('\n'));
    noErrors(s.errs); await s.close();
  };
  await check('Masthead matches Certification Management on a wide screen', () => mastAt(1440, 900, {
    'bar.y': 0, 'bar.h': 68, 'plate.x': 22, 'plate.y': 13, 'plate.h': 42, 'logo.h': 24, 'logo.w': 157.3, 'rule.w': 1, 'rule.h': 42,
    radius: '5px', nameSize: '16px', nameWeight: '500', nameColor: 'rgb(148, 200, 233)', barBg: 'rgb(13, 49, 76)', ruleBg: 'rgba(80, 164, 219, 0.4)',
    plateShadow: 'rgba(80, 164, 219, 0.35) 0px 1px 0px 0px', barShadow: 'rgba(80, 164, 219, 0.28) 0px 1px 0px 0px' }));
  await check('Masthead matches Certification Management on a phone', () => mastAt(390, 844, {
    'bar.h': 62, 'plate.x': 16, 'plate.y': 14.5, 'plate.h': 33, 'plate.w': 144.5, 'logo.h': 19, 'rule.h': 40, 'rule.x': 171.5 }));
  await check('Masthead on a tablet keeps the 68px bar', () => mastAt(768, 1024, { 'bar.h': 68, 'plate.x': 22, 'plate.y': 13 }));

  /* 6. GitHub's hourly limit (CN-117, Nov 29, 2026): a forced 429 keeps the change and saves it after */
  await check('Rate limit: a save that hits 429 is kept and sent after the pause', async () => {
    const s = await open(opts());
    s.relay.calls.length = 0; s.relay.limit = 1;
    const r = await s.page.evaluate(() => window.claude.use('db').then(db => {
      window.__saveResult = 'waiting';
      db.doc('tasks/cn117-check').set({ title: 'Rate limit check', status: 'Not Started' })
        .then(() => { window.__saveResult = 'saved'; }, e => { window.__saveResult = 'refused: ' + (e && (e.code || e.message)); });
      return true;
    }));
    expect(r, 'the page store did not open');
    await s.page.waitForTimeout(1500);
    const mid = await s.page.evaluate(() => ({ res: window.__saveResult, pending: window.__hqRelay.pending(),
      until: window.__hqRelay.status.limitedUntil - Date.now(), toast: (document.getElementById('hq-savestate') || {}).textContent || '' }));
    expect(mid.res === 'waiting', 'the save should still be waiting, not ' + mid.res);
    expect(mid.pending, 'the change was dropped from the page');
    expect(mid.until > 4 * 60000 && mid.until <= 5 * 60000, 'reads and saves should pause about 5 minutes: ' + mid.until + 'ms');
    expect(/will save shortly/.test(mid.toast), 'no quiet "will save shortly" line: ' + JSON.stringify(mid.toast));
    expect(!/GitHub|relay|repositor|\bkey\b|flow|job|feed/i.test(mid.toast), 'the save line names a background system (CN-120): ' + JSON.stringify(mid.toast));
    expect(!s.store.tasks || !s.store.tasks.docs['tasks/cn117-check'], 'the change reached the relay during the pause');
    const during = s.relay.calls.length;
    await s.page.clock.runFor(4 * 60000);
    expect(s.relay.calls.length === during, 'the page called the relay during the pause: ' + s.relay.calls.slice(during).join(', '));
    await s.page.clock.runFor(2 * 60000); await s.page.waitForTimeout(1500);
    await s.page.clock.runFor(3000); await s.page.waitForTimeout(1000);
    const res = await s.page.evaluate(() => window.__saveResult);
    expect(res === 'saved', 'after the pause the save should go through: ' + res);
    expect(s.store.tasks && s.store.tasks.docs['tasks/cn117-check'] && s.store.tasks.docs['tasks/cn117-check'].title === 'Rate limit check', 'the kept change is not in the saved file');
    noErrors(s.errs); await s.close();
  });

  await check('Rate limit: read timings (2 min busy, 15 min reference, none while hidden)', async () => {
    const s = await open(opts());
    const cfg = await s.page.evaluate(() => window.__hqRelay.config);
    expect(cfg.POLL_MS >= 120000 && cfg.IDLE_POLL_MS >= 180000 && cfg.COOL_POLL_MS >= 900000, 'read timings too short: ' + JSON.stringify(cfg));
    s.relay.calls.length = 0;
    await s.page.clock.runFor(10 * 60000); await s.page.waitForTimeout(500);
    const gets = n => s.relay.calls.filter(c => c === 'GET ' + n).length;
    const busy = Object.keys(s.store).concat(['tasks', 'raid', 'autos']).filter((v, i, a) => a.indexOf(v) === i && v !== 'reference');
    for (const n of busy) expect(gets(n) <= 5, n + ' was read ' + gets(n) + ' times in 10 minutes (at most every 2 minutes)');
    expect(gets('reference') === 0, 'reference was read ' + gets('reference') + ' times in 10 minutes (every 15 minutes or more)');
    expect(s.relay.calls.length > 0, 'nothing was re-read at all in 10 minutes');
    await s.page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    s.relay.calls.length = 0;
    await s.page.clock.runFor(20 * 60000); await s.page.waitForTimeout(500);
    expect(s.relay.calls.length === 0, 'the hidden tab called the relay: ' + s.relay.calls.join(', '));
    await s.page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await s.page.waitForTimeout(1000);
    const back = s.relay.calls.slice();
    expect(back.length > 0, 'no catch-up read when the tab showed again');
    expect(back.length === new Set(back).size, 'each file should be read once on catch-up: ' + back.join(', '));
    noErrors(s.errs); await s.close();
  });

  /* 7. Background problems go on System Health, never in a pop-up (CN-120, Nov 30, 2026) */
  const JONNA = { email: 'jonna@example.org', name: 'Jonna Critchley' };
  const savestate = s => s.page.evaluate(() => { const t = document.getElementById('hq-savestate'); return t && !t.hidden ? t.textContent : ''; });
  const techy = /GitHub|relay|repositor|\bkey\b|flow|job|feed|iif-hq-data|HTTP|\b[45]\d\d\b/i;
  await check('Background: a failed background read shows no pop-up and goes on System Health', async () => {
    const s = await open(opts({ who: JONNA }));
    s.relay.fail = { n: 50, status: 502, body: { error: 'TOKEN', message: 'Bad credentials' } };
    await s.page.evaluate(() => window.__hqRelay.poll()); await s.page.waitForTimeout(1500);
    s.relay.fail = null;
    expect(!(await savestate(s)), 'a background read put up a pop-up: ' + await savestate(s));
    const toast = await s.page.evaluate(() => document.getElementById('toast').className);
    expect(!/\bon\b/.test(toast), 'the page toast showed for a background read');
    const H = await s.page.evaluate(() => window.__hqRelay.health.list());
    const w = H.find(x => x.key.startsWith('read:'));
    expect(w && w.level === 'Warning' && w.since && /iif-hq-data/.test(w.what) && w.fix, 'no System Health warning with what, since and fix: ' + JSON.stringify(H));
    const line = await s.page.evaluate(() => { const e = document.getElementById('healthline'); return e.hidden ? '' : e.textContent; });
    expect(/System Health: .*warning/.test(line) && /only you see this/.test(line), 'Jonna\'s System Health line is missing: ' + JSON.stringify(line));
    const navHealth = await s.page.evaluate(() => /health/i.test(document.querySelector('.hq nav').textContent));
    expect(!navHealth, 'System Health shows in the left menu');
    await s.page.evaluate(() => window.__hqRelay.poll()); await s.page.waitForTimeout(1200);
    const after = await s.page.evaluate(() => window.__hqRelay.health.list().filter(x => x.key.startsWith('read:')).length);
    expect(after === 0, 'the warning did not clear once reads worked again');
    noErrors(s.errs); await s.close();
  });

  await check('Background: staff never see System Health; a refused save is worded calmly', async () => {
    const s = await open(opts());
    const hidden = await s.page.evaluate(() => document.getElementById('healthline').hidden);
    expect(hidden, 'staff can see the System Health line');
    s.relay.fail = { n: 5, status: 502, body: { error: 'GITHUB', status: 404, message: 'Not Found' } };
    await s.page.evaluate(() => window.claude.use('db').then(db => {
      window.__r = 'waiting';
      db.doc('tasks/cn120-check').set({ title: 'Background check', status: 'Not Started' }).then(() => { window.__r = 'saved'; }, () => { window.__r = 'taken back'; });
    }));
    await s.page.waitForTimeout(2500);
    const msg = await savestate(s);
    expect(await s.page.evaluate(() => window.__r) === 'taken back', 'the refused save was not taken back');
    expect(msg && /taken back/.test(msg), 'no line telling the person their change was taken back: ' + JSON.stringify(msg));
    expect(!techy.test(msg), 'the line names a background system (CN-120): ' + JSON.stringify(msg));
    const H = await s.page.evaluate(() => window.__hqRelay.health.list());
    const p = H.find(x => x.key === 'save');
    expect(p && p.level === 'Problem' && /iif-hq-data/.test(p.what + p.fix), 'the cause is not on System Health as a Problem: ' + JSON.stringify(H));
    const hiddenStill = await s.page.evaluate(() => document.getElementById('healthline').hidden);
    expect(hiddenStill, 'staff can see the System Health line after a problem');
    s.relay.fail = { n: 1, status: 502, body: { error: 'RELAY_BUSY', message: 'upstream timeout' } };
    await s.page.evaluate(() => { const t = document.getElementById('hq-savestate'); window.__lines = [];
      new MutationObserver(() => window.__lines.push({ text: t.textContent, bg: t.style.background })).observe(t, { childList: true, characterData: true, subtree: true }); });
    await s.page.evaluate(() => window.claude.use('db').then(db => { db.doc('tasks/cn120-two').set({ title: 'Retry check', status: 'Not Started' }); }));
    await s.page.waitForTimeout(1200);
    const lines = await s.page.evaluate(() => window.__lines);
    const first = lines[0] || {}, retry = first.text || '';
    expect(/will save shortly/.test(retry) && !techy.test(retry), 'the retry line is not calm: ' + JSON.stringify(retry));
    expect(!/b3372c|179, 55, 44/i.test(first.bg || ''), 'a retry that loses nothing should not be red: ' + first.bg);
    noErrors(s.errs); await s.close();
  });

  await check('Background: the opening card stays calm for staff, with the cause only for Jonna', async () => {
    for (const [who, wantCause] of [[null, false], [JONNA, true]]) {
      const s = await open(opts({ who, store: { reference: { docs: {} } } }));
      const card = await s.page.evaluate(() => { const g = document.getElementById('hq-gate'); return g && !g.hidden ? g.textContent : ''; });
      expect(card, 'the opening card did not show for missing starting data');
      const staffPart = card.replace(/System Health \(only you see this\).*$/, '');
      expect(!techy.test(staffPart) && !/reference\.json/.test(staffPart), 'the opening card names a background system: ' + JSON.stringify(card));
      expect(/System Health/.test(card) === wantCause, (who ? 'Jonna should' : 'staff should not') + ' see the cause: ' + JSON.stringify(card));
      noErrors(s.errs); await s.close();
    }
  });

  /* Page safety list (CN-237, Dec 6, 2026): a Content-Security-Policy, before any script, naming the only places
     the page may load code from or send data to. Missing, late or too loose fails the check. */
  await check('Page safety list (Content-Security-Policy) is present and tight', async () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const m = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(html);
    expect(m, 'index.html has no page safety list (Content-Security-Policy meta tag)');
    expect(m.index < html.search(/<script/i), 'the page safety list must come before the first script');
    const dir = {};
    m[1].split(';').map(x => x.trim()).filter(Boolean).forEach(x => { const [k, ...v] = x.split(/\s+/); dir[k] = v; });
    for (const need of ['default-src', 'script-src', 'connect-src', 'object-src', 'base-uri', 'form-action'])
      expect(dir[need], 'the page safety list has no ' + need);
    expect(!m[1].includes("'unsafe-eval'"), "the page safety list allows 'unsafe-eval'");
    expect(!dir['script-src'].some(v => v === '*' || v === 'https:' || v === 'http:' || v === 'data:'), 'script-src lets code load from anywhere');
    expect(!dir['connect-src'].some(v => v === '*' || v === 'https:' || v === 'http:'), 'connect-src lets data go anywhere');
    expect(dir['object-src'].join(' ') === "'none'", "object-src should be 'none'");
    const relay = (/RELAY_URL\s*=\s*['"]([^'"]+)['"]/.exec(html) || [])[1];
    expect(relay, 'could not find RELAY_URL in the page');
    expect(dir['connect-src'].includes(new URL(relay).origin), 'connect-src does not include the save relay ' + new URL(relay).origin);
  });

  await check('Page safety list: no page is blocked by it', async () => {
    const s = await open(opts());
    const blocked = await s.page.evaluate(() => window.__cspBlocked || []);
    expect(!blocked.length, 'the page safety list blocked: ' + [...new Set(blocked)].join(', '));
    const tabs = await s.page.$$eval('.hq nav button[data-hq]', bs => bs.map(b => b.dataset.hq));
    for (const t of tabs) { await s.page.click('.hq nav button[data-hq="' + t + '"]'); await s.page.waitForTimeout(200); }
    const all = await s.page.evaluate(() => window.__cspBlocked || []);
    expect(!all.length, 'the page safety list blocked: ' + [...new Set(all)].join(', '));
    noErrors(s.errs); await s.close();
  });

  /* Storage watch (CN-274, Dec 6, 2026): a part of the plan over 70% of the relay's 1 MB limit goes on System Health */
  await check('Storage watch: a part of the plan over 716,800 bytes goes on System Health, never in a pop-up', async () => {
    const big = { docs: {} };
    for (let i = 0; i < 40; i++) big.docs['raid/r' + i] = { type: 'Risk', desc: 'Made-up risk ' + i, notes: 'x'.repeat(19000), status: 'Open' };
    const s = await open(opts({ who: JONNA, store: { raid: big } }));
    await s.page.click('.hq nav button[data-hq="raid"]').catch(() => {});
    await s.page.evaluate(() => window.__hqRelay.poll()); await s.page.waitForTimeout(1500);
    let H = await s.page.evaluate(() => window.__hqRelay.health.list());
    const w = H.find(x => x.key === 'size:raid');
    expect(w && w.level === 'Warning' && /data\/raid\.json/.test(w.what) && /716,800/.test(w.what) && /\d{3},\d{3} bytes/.test(w.what) && w.fix,
      'no System Health warning naming the file and its size: ' + JSON.stringify(H));
    expect(!H.some(x => x.key === 'size:tasks'), 'a small file was flagged: ' + JSON.stringify(H));
    expect(!(await savestate(s)), 'the storage watch put up a pop-up: ' + await savestate(s));
    const toast = await s.page.evaluate(() => document.getElementById('toast').className);
    expect(!/\bon\b/.test(toast), 'the page toast showed for the storage watch');
    /* once the file is small again, the warning clears */
    s.store.raid = { docs: { 'raid/r1': { type: 'Risk', desc: 'Made-up risk', notes: '', status: 'Open' } } };
    await s.page.evaluate(() => window.__hqRelay.poll()); await s.page.waitForTimeout(1500);
    H = await s.page.evaluate(() => window.__hqRelay.health.list());
    expect(!H.some(x => x.key === 'size:raid'), 'the warning did not clear once the file was small again: ' + JSON.stringify(H));
    noErrors(s.errs); await s.close();
  });

  /* Accessibility scan (iif-a11y, CN-500, Dec 12, 2026): axe-core scans every menu page and fails on any problem */
  await check('Accessibility scan: every menu page has no axe-core problems', async () => {
    const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
    const s = await open(opts());
    const tabs = await s.page.$$eval('.hq nav button[data-hq]', bs => bs.map(b => b.dataset.hq));
    const found = [];
    for (const t of tabs) {
      await s.page.click('.hq nav button[data-hq="' + t + '"]'); await s.page.waitForTimeout(300);
      await s.page.evaluate(axeSrc);
      const r = await s.page.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }));
      for (const v of r.violations) found.push(t + ': ' + v.id + ' (' + v.impact + ') ' + v.help + ' - ' + v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | '));
    }
    expect(!found.length, found.length + ' accessibility problem(s):\n' + found.join('\n'));
    noErrors(s.errs); await s.close();
  });

  /* Page errors (iif-errs, CN-722): sent to the relay for the health report, once per kind */
  await check('Page errors go to the relay once per kind, with no personal data', async () => {
    const s = await open(opts());
    expect(!s.relay.errors.length, 'a clean page sent errors: ' + JSON.stringify(s.relay.errors));
    await s.page.evaluate(() => {
      /* from a real script tag: the fixed clock swallows errors thrown inside its timers */
      const boom = () => { const t = document.createElement('script'); t.textContent = "throw new Error('made-up failure for someone@example.org 1234567')"; document.body.appendChild(t); };
      boom(); boom();
      Promise.reject(new Error('made-up rejection'));
      Promise.reject(Object.assign(new Error('offline'), { code: 'OFFLINE' }));
    });
    await s.page.clock.runFor(100); await s.page.waitForTimeout(500);
    const E = s.relay.errors;
    expect(E.length === 2, 'expected one of each kind, got ' + JSON.stringify(E));
    const a = E.find(e => /made-up failure/.test(e.msg));
    expect(a && /\[email\]/.test(a.msg) && /\[number\]/.test(a.msg) && a.page === '/iif-hq/', 'wrong report: ' + JSON.stringify(E));
    expect(E.some(e => e.msg === 'Unhandled: made-up rejection'), 'the rejection was not sent: ' + JSON.stringify(E));
    expect(!(await s.page.evaluate(() => window.__cspBlocked.length)), 'the page safety list blocked something');
    await s.close();
  });

  await browser.close();
  const failed = results.filter(r => !r.ok);
  console.log('\n' + (results.length - failed.length) + ' of ' + results.length + ' checks passed.');
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
