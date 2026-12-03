// End-to-end browser verification of every screen, with evidence kept.
//
//   npm run e2e                          every page x 3 viewports x 2 themes,
//                                        plus the interaction flows
//   npm run e2e -- --only desktop        just that viewport (mobile, tablet, desktop)
//   npm run e2e -- --themes light        just that theme
//   npm run e2e -- --path /,/pricing/    just those pages (default: the sitemap + a 404)
//   npm run e2e -- --no-video            screenshots only
//   npm run e2e -- --no-flows            page sweep only
//
// Where shots.mjs is the layout gate (measurements at sixteen viewports, no
// interaction), this is the behaviour check. Every page is loaded, played
// through and scrolled top to bottom on camera, then checked: HTTP status,
// console and script errors, sideways scroll, broken images, one h1, a title
// and description, alt text, unnamed controls and in-page anchors that point
// nowhere. Every same-origin link found anywhere is then fetched once. After
// the sweep, the interactive parts (theme switch, the mobile drawer, the
// desktop menus, the hero's prompt box and its handoff, the board view switch,
// FAQ accordions, the blog filter, copy buttons, the 404) are driven the way a
// visitor would drive them, also on camera.
//
// Everything lands in e2e-results/<timestamp>/: full-page and fold
// screenshots, one .webm per page visit and per flow, report.json and a
// report.html that shows them side by side. Runs are never overwritten.
//
// Hermetic in one respect only: analytics hosts are blocked, so test traffic
// stays out of production numbers. Other third parties (embeds) load, so the
// screenshots look like the real page. The hero's handoff to the app is
// answered by a stub, so the test never opens a real guest chat.
//
// Needs a Chromium (found as shots.mjs finds one) and Playwright's ffmpeg for
// video (`npx playwright-core install ffmpeg`). Start the dev server first
// (astro dev --background).

import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const BASE = (process.env.URL ?? 'http://localhost:4321').replace(/\/$/, '');
const ORIGIN = new URL(BASE).origin;

const argv = process.argv.slice(2);
const flag = n => argv.includes(`--${n}`);
const opt = n => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : null; };

const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT = process.env.OUT ?? join('e2e-results', STAMP);
const VIDEO = !flag('no-video');
const FLOWS = !flag('no-flows');
const THEMES = (opt('themes') ?? 'light,dark').split(',');
const MISS = '/this-route-does-not-exist/';
const BLOCK = /googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net/;

const VIEWPORTS = [
  { name: 'mobile',  w: 390,  h: 844,  dpr: 2, mobile: true },
  { name: 'tablet',  w: 768,  h: 1024, dpr: 2, mobile: true },
  { name: 'desktop', w: 1440, h: 900,  dpr: 1 },
];
const only = opt('only')?.split(',');
const TARGETS = only ? VIEWPORTS.filter(v => only.includes(v.name)) : VIEWPORTS;
if (!TARGETS.length) throw new Error(`--only matched nothing. Names: ${VIEWPORTS.map(v => v.name).join(', ')}`);

function findChromium() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  try {
    const p = chromium.executablePath();
    if (p && existsSync(p)) return p;
  } catch {}
  for (const p of [
    '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium',
    '/usr/bin/chromium-browser', '/snap/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ]) if (existsSync(p)) return p;
  throw new Error('No Chromium found. Set CHROME_PATH to a Chrome/Chromium binary.');
}

async function resolvePaths() {
  if (opt('path')) return opt('path').split(',');
  const res = await fetch(`${BASE}/sitemap.xml`);
  if (!res.ok) throw new Error(`GET ${BASE}/sitemap.xml: ${res.status}. Is the dev server running?`);
  const paths = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname);
  if (!paths.length) throw new Error('sitemap.xml listed no pages');
  return [...paths, MISS];
}

const slug = p => (p === '/' ? 'home' : p.replace(/^\/|\/$/g, '').replace(/\//g, '-'));
const dir = (...p) => { const d = join(OUT, ...p); mkdirSync(d, { recursive: true }); return d; };
const rel = p => relative(OUT, p);

async function newContext(browser, v, theme, videoDir) {
  const ctx = await browser.newContext({
    viewport: { width: v.w, height: v.h },
    deviceScaleFactor: v.dpr,
    isMobile: !!v.mobile,
    hasTouch: !!v.mobile,
    colorScheme: theme,
    ...(VIDEO && videoDir ? { recordVideo: { dir: videoDir, size: { width: v.w, height: v.h } } } : {}),
  });
  await ctx.route(BLOCK, r => r.abort());
  // Astro's dev toolbar floats over the bottom of every page in dev; it is not
  // part of the site and would sit in every screenshot and video.
  await ctx.addInitScript(() => {
    const css = 'astro-dev-toolbar{display:none!important}';
    const add = () => document.head?.append(Object.assign(document.createElement('style'), { textContent: css }));
    if (document.head) add(); else document.addEventListener('DOMContentLoaded', add);
  });
  // Pins the theme the way the site's head script reads it, once per tab:
  // sessionStorage survives a reload, so a reload keeps whatever the page
  // itself stored since (which is what the theme flow tests).
  await ctx.addInitScript(t => {
    try {
      if (sessionStorage.getItem('e2e-theme-pinned')) return;
      localStorage.setItem('copperhead-theme', t);
      sessionStorage.setItem('e2e-theme-pinned', '1');
    } catch {}
  }, theme);
  return ctx;
}

// Console errors from this origin and uncaught script errors from anywhere.
// Off-origin resource failures are third-party weather (and the analytics
// block above), not the site's fault.
function watchErrors(page, path) {
  const errors = [];
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const at = m.location()?.url ?? '';
    let origin = null;
    try { origin = new URL(at).origin; } catch {}
    if (at && origin !== ORIGIN) return;
    // The deliberate miss answering 404 is the behaviour under test.
    if (at === BASE + MISS && m.text().startsWith('Failed to load resource')) return;
    errors.push(m.text());
  });
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  return errors;
}

// Lets every finite animation (the quickstart terminal's replay, reveals)
// finish, capped so a broken one cannot hang the run.
async function settle(page, cap = 15000) {
  await page.evaluate(() => document.fonts.ready);
  await Promise.race([
    page.evaluate(() => Promise.all(
      document.getAnimations()
        .filter(a => a.effect?.getComputedTiming?.().iterations !== Infinity)
        .map(a => a.finished.catch(() => {})))),
    page.waitForTimeout(cap),
  ]);
}

// Scrolls top to bottom at reading pace, so the video shows the whole page and
// every lazy image is asked for. At most ~40 steps however long the page is.
async function scrollThrough(page) {
  const { total, view } = await page.evaluate(() => ({
    total: document.documentElement.scrollHeight, view: innerHeight,
  }));
  const step = Math.max(view * 0.6, (total - view) / 40);
  for (let y = 0; y < total - view; y += step) {
    await page.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), y);
    await page.waitForTimeout(220);
  }
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(500);
  // Images that are rendered but still loading get a moment to finish.
  await page.waitForFunction(() => [...document.images]
    .filter(i => i.getClientRects().length).every(i => i.complete), null, { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(400);
}

async function inspect(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const visible = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const name = el => (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') ||
      el.getAttribute('title') || el.textContent.trim() || el.querySelector('img[alt]:not([alt=""]), svg title')?.textContent ||
      el.querySelector('img')?.alt || '').trim();
    const desc = el => el.tagName.toLowerCase() + (el.id ? `#${el.id}` : '') +
      (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');

    const imgs = [...document.images];
    const links = [...document.querySelectorAll('a[href]')];
    return {
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content ?? '',
      lang: document.documentElement.lang,
      h1: [...document.querySelectorAll('h1')].filter(visible).length,
      hScroll: document.documentElement.scrollWidth - vw,
      height: document.documentElement.scrollHeight,
      brokenImages: imgs.filter(i => visible(i) && i.complete && i.naturalWidth === 0)
        .map(i => i.currentSrc || i.src),
      pendingImages: imgs.filter(i => visible(i) && !i.complete && i.loading !== 'lazy').map(i => i.currentSrc || i.src),
      missingAlt: imgs.filter(i => !i.hasAttribute('alt')).map(i => i.src),
      unnamed: [...document.querySelectorAll('a[href], button')]
        .filter(el => visible(el) && !el.closest('[inert]') && !name(el)).map(desc).slice(0, 5),
      deadAnchors: [...new Set(links.map(a => a.getAttribute('href')).filter(h => h.startsWith('#') && h.length > 1))]
        .filter(h => !document.getElementById(decodeURIComponent(h.slice(1)))),
      // Controls in the header bar that sit on top of one another (a label
      // running under the theme switch, say). Overflow checks cannot see this:
      // nothing leaves the viewport, two things just share the same pixels.
      navOverlap: (() => {
        const els = [...document.querySelectorAll('header.bar :is(a[href], button)')]
          .filter(el => visible(el) && !el.closest('[inert], .panel'));
        const out = [];
        for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
          const [a, b] = [els[i], els[j]];
          if (a.contains(b) || b.contains(a)) continue;
          const r = a.getBoundingClientRect(), q = b.getBoundingClientRect();
          const w = Math.min(r.right, q.right) - Math.max(r.left, q.left);
          const h = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
          if (w > 1 && h > 1) out.push(`${name(a).slice(0, 20) || desc(a)} × ${name(b).slice(0, 20) || desc(b)} (${w.toFixed(0)}px)`);
        }
        return out;
      })(),
      // The share card is fetched by the link check like any page link, at
      // this server's origin (the tag names the production host).
      ogImage: (() => { const c = document.querySelector('meta[property="og:image"]')?.content;
        try { if (!c) return null; const u = new URL(c, location.href); return location.origin + u.pathname + u.search; } catch { return 'invalid'; } })(),
      internal: [...new Set(links.map(a => a.href).filter(h => h.startsWith(location.origin)).map(h => h.split('#')[0]))],
      external: links.filter(a => !a.href.startsWith(location.origin) && /^https?:/.test(a.href)).length,
    };
  });
}

// ── Page sweep ───────────────────────────────────────────────────────────────

async function sweep(browser, v, theme, paths, allInternal) {
  const shotDir = dir('screenshots', v.name, theme);
  const vidDir = VIDEO ? dir('videos', 'pages', v.name, theme) : null;
  const tmpVid = VIDEO ? dir('.tmp-video', `${v.name}-${theme}`) : null;
  const ctx = await newContext(browser, v, theme, tmpVid);
  const rows = [];

  for (const path of paths) {
    // A page the dev server reloads under the test (a file saved mid-run sets
    // off HMR in every open tab) is visited again, once. Any other throw is a
    // failed visit, recorded, not a crashed run.
    let row;
    for (let attempt = 1; attempt <= 2; attempt++) {
      row = await visit(path, attempt);
      if (!row.reloaded) break;
    }
    delete row.reloaded;
    rows.push(row);
    const { ok, checks } = row;
    console.log(`${ok ? 'pass' : 'FAIL'}  ${v.name.padEnd(8)}${theme.padEnd(6)}${path}` +
      (ok ? '' : '  ← ' + checks.filter(c => !c.ok).map(c => `${c.name}${c.detail ? ` (${c.detail.slice(0, 120)})` : ''}`).join('; ')));
  }

  async function visit(path, attempt) {
    const page = await ctx.newPage();
    const errors = watchErrors(page, path);
    const checks = [];
    const check = (name, ok, detail = '') => checks.push({ name, ok: !!ok, detail });
    const t0 = Date.now();
    let reloaded = false;
    let info = null;

    try {
      let nav = null;
      try {
        nav = await page.goto(BASE + path, { waitUntil: 'load', timeout: 30000 });
        await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      } catch (e) {
        errors.push(`goto: ${e.message.split('\n')[0]}`);
      }
      const status = nav?.status() ?? 0;
      check('HTTP status', path === MISS ? status === 404 : status >= 200 && status < 300,
        `${status} (expected ${path === MISS ? '404' : '2xx'})`);

      if (nav) {
        await settle(page);
        await page.screenshot({ path: join(shotDir, `${slug(path)}--fold.png`) });
        await scrollThrough(page);
        info = await inspect(page);
        for (const u of info.internal) allInternal.add(u);
        if (info.ogImage && info.ogImage !== 'invalid') allInternal.add(info.ogImage);
        await page.screenshot({ path: join(shotDir, `${slug(path)}--full.png`), fullPage: true });

        check('No horizontal scroll', info.hScroll <= 0, info.hScroll > 0 ? `+${info.hScroll}px` : '');
        check('Navbar controls do not overlap', !info.navOverlap.length, info.navOverlap.slice(0, 3).join(', '));
        check('Exactly one visible h1', info.h1 === 1, `${info.h1}`);
        check('Has <title>', info.title.length > 0, info.title);
        check('Has meta description', path === MISS || info.description.length > 0);
        check('Has <html lang>', !!info.lang, info.lang);
        check('Has og:image', path === MISS || (info.ogImage && info.ogImage !== 'invalid'), info.ogImage ?? 'none');
        check('No broken images', !info.brokenImages.length, info.brokenImages.slice(0, 3).join(', '));
        check('Images finished loading', !info.pendingImages.length, info.pendingImages.slice(0, 3).join(', '));
        check('Every <img> has alt', !info.missingAlt.length, info.missingAlt.slice(0, 3).join(', '));
        check('Every link/button has a name', !info.unnamed.length, info.unnamed.join(', '));
        check('In-page anchors resolve', !info.deadAnchors.length, info.deadAnchors.join(', '));
      }
    } catch (e) {
      const msg = e.message.split('\n')[0];
      if (attempt === 1 && /context was destroyed|navigat/i.test(msg)) reloaded = true;
      check('Visit ran to the end', false, (attempt > 1 ? 'reloaded twice: ' : '') + msg);
    }
    check('No console or script errors', !errors.length, errors.slice(0, 3).join(' | '));

    const video = page.video();
    await page.close().catch(() => {});
    let videoPath = null;
    if (video) {
      videoPath = join(vidDir, `${slug(path)}.webm`);
      await video.saveAs(videoPath).catch(() => { videoPath = null; });
      await video.delete().catch(() => {});
    }
    return {
      path, viewport: v.name, theme, ok: checks.every(c => c.ok), checks, attempts: attempt,
      ms: Date.now() - t0, height: info?.height, external: info?.external, reloaded,
      fold: rel(join(shotDir, `${slug(path)}--fold.png`)),
      full: rel(join(shotDir, `${slug(path)}--full.png`)),
      video: videoPath && rel(videoPath),
    };
  }
  await ctx.close();
  return rows;
}

// ── Interaction flows ────────────────────────────────────────────────────────

const FLOW_DEFS = [
  {
    name: 'theme-toggle', title: 'Theme switch flips, persists across reload and flips back',
    async run({ page, step, expect, v }) {
      await page.goto(BASE + '/');
      // On narrow screens the switch lives in the drawer.
      const openDrawer = async () => {
        if (await page.locator('.burger').isVisible()) {
          await page.click('.burger');
          await page.waitForTimeout(400);
        }
      };
      await openDrawer();
      const theme = page.locator('.theme');
      const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const before = { checked: await theme.getAttribute('aria-checked'), bg: await bg() };
      await step('before');
      await theme.click();
      await page.waitForTimeout(500);
      const after = { checked: await theme.getAttribute('aria-checked'), bg: await bg() };
      expect('aria-checked flips', before.checked !== after.checked, `${before.checked} → ${after.checked}`);
      expect('Page background changes', before.bg !== after.bg, `${before.bg} → ${after.bg}`);
      await step('after-click');
      await page.reload();
      await openDrawer();
      expect('Choice survives a reload', (await theme.getAttribute('aria-checked')) === after.checked);
      await step('after-reload');
      await theme.click();
      await page.waitForTimeout(400);
      expect('Second click returns to the start', (await theme.getAttribute('aria-checked')) === before.checked);
    },
  },
  {
    name: 'mobile-drawer', title: 'Hamburger opens the drawer, Escape closes it, a link navigates',
    when: v => v.name !== 'desktop',
    async run({ page, step, expect }) {
      await page.goto(BASE + '/');
      const burger = page.locator('.burger');
      expect('Hamburger is visible', await burger.isVisible());
      await burger.click();
      await page.waitForTimeout(500);
      expect('Drawer opens', (await page.getAttribute('header.bar', 'data-open')) === 'true');
      expect('aria-expanded is true', (await burger.getAttribute('aria-expanded')) === 'true');
      expect('Drawer is not inert', !(await page.evaluate(() => document.querySelector('.menu').inert)));
      await step('open');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      expect('Escape closes it', (await page.getAttribute('header.bar', 'data-open')) === 'false');
      await burger.click();
      await page.waitForTimeout(500);
      // Links may sit in collapsed groups; open the first group holding an
      // on-site link, as a visitor would.
      if (!(await page.locator('.menu a[href^="/"]:visible').count())) {
        const group = page.locator('.menu details', { has: page.locator('a[href^="/"]') }).first();
        await group.locator('summary').click();
        await page.waitForTimeout(350);
        await step('group-open');
      }
      const link = page.locator('.menu a[href^="/"]:visible').first();
      const href = await link.getAttribute('href');
      await Promise.all([page.waitForURL(u => new URL(u).pathname === new URL(href, BASE).pathname), link.click()]);
      expect(`Drawer link navigates (${href})`, new URL(page.url()).pathname === new URL(href, BASE).pathname);
      await step('navigated');
    },
  },
  {
    name: 'desktop-menus', title: 'Each nav menu opens on hover, closes on Escape; a panel link navigates',
    when: v => v.name === 'desktop',
    async run({ page, step, expect }) {
      await page.goto(BASE + '/');
      const items = page.locator('.has-menu');
      const n = await items.count();
      expect('Nav has dropdown menus', n > 0, `${n}`);
      for (let i = 0; i < n; i++) {
        const li = items.nth(i);
        const id = await li.getAttribute('data-menu');
        await li.locator('.trigger').hover();
        await page.waitForTimeout(450);
        expect(`"${id}" opens on hover`, (await li.locator('.panel').getAttribute('data-open')) === 'true');
        await step(`menu-${id}`);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        expect(`"${id}" closes on Escape`, (await li.locator('.panel').getAttribute('data-open')) === 'false');
      }
      const first = items.first();
      await first.locator('.trigger').click();
      await page.waitForTimeout(400);
      const link = first.locator('.panel a[href^="/"]').first();
      if (await link.count()) {
        const href = await link.getAttribute('href');
        await Promise.all([page.waitForLoadState('load'), link.click()]);
        await page.waitForTimeout(300);
        expect(`Panel link navigates (${href})`, new URL(page.url()).pathname === new URL(href, BASE).pathname);
        await step('navigated');
      }
    },
  },
  {
    name: 'hero-prompt', title: 'Prompt box animates, hints, holds on the button, empty send uses the example, typed text hands off',
    async run({ page, ctx, step, expect, v }) {
      // Answer the app with a stub so each handoff completes without a real chat.
      await page.goto(BASE + '/');
      const app = new URL(await page.getAttribute('[data-prompt-form]', 'action'), BASE);
      await ctx.route(u => u.origin === app.origin && u.pathname === app.pathname,
        r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>app stub</title><h1>App stub reached</h1>' }));
      const sent = () => decodeURIComponent(new URL(page.url()).hash.replace(/^#prompt=/, ''));

      const field = page.locator('.hero textarea');
      const send = page.locator('.hero .send');
      const hint = page.locator('#hero-tab-hint');
      // The hint and the stats share one line; .below[data-hint] is what swaps them.
      const hinting = () => page.locator('.hero .below').evaluate(b => b.hasAttribute('data-hint'));
      const touch = await page.evaluate(() => matchMedia('(hover: none) and (pointer: coarse)').matches);
      const p1 = await field.getAttribute('placeholder');
      await page.waitForTimeout(1500);
      const p2 = await field.getAttribute('placeholder');
      expect('Placeholder types itself', p1 !== p2, `"${p1.slice(-20)}" → "${p2.slice(-20)}"`);
      expect('No hint while idle', !(await hinting()));
      await step('animating');

      // Focus puts the example up whole and names the keys (or the tap).
      await field.focus();
      await page.waitForTimeout(250);
      const shown = await field.getAttribute('placeholder');
      await page.waitForTimeout(600);
      expect('Focus holds the example still', shown === (await field.getAttribute('placeholder')), shown.slice(0, 60));
      const hintText = (await hint.textContent()).trim();
      expect('Focus shows the hint', await hinting(), hintText);
      expect(`Hint fits the input (${touch ? 'touch' : 'keyboard'})`,
        touch ? /tap the arrow/i.test(hintText) : /Tab/.test(hintText) && /Enter/.test(hintText), hintText);
      await step('focused-hint');

      if (!touch) {
        await page.keyboard.press('Tab');
        const filled = await field.inputValue();
        expect('Tab writes the shown example in', filled === shown, filled.slice(0, 60));
        await step('tab-filled');
        await field.fill('');
        await field.blur();

        // Pointer on the button holds the example and says what a click does.
        await send.hover();
        await page.waitForTimeout(300);
        const held = await field.getAttribute('placeholder');
        await page.waitForTimeout(700);
        expect('Hovering the button holds the example', held === (await field.getAttribute('placeholder')));
        expect('Button hover hint', /starts a chat/i.test((await hint.textContent()) ?? '') && await hinting(),
          (await hint.textContent())?.trim());
        await step('button-hover');
      }

      // An empty box sends the example that was on show.
      await field.fill('');
      await field.blur();
      await send.hover().catch(() => {});
      await page.waitForTimeout(300);
      const example = await field.getAttribute('placeholder');
      await Promise.all([page.waitForURL(u => u.origin === app.origin, { timeout: 15000 }), send.click()]);
      expect('Empty send goes to the app', page.url().startsWith(app.href), page.url().slice(0, 80));
      expect('…with the example on show', sent() === example, `${sent().slice(0, 50)} | ${example.slice(0, 50)}`);
      await step('example-sent');

      // Typed text grows the box and is what gets sent.
      await page.goto(BASE + '/');
      await field.click();
      const h0 = await field.evaluate(f => f.getBoundingClientRect().height);
      const text = 'A 4-layer ESP32-S3 sensor board with USB-C power, a BME280, a LiPo charger and an e-ink connector. '.repeat(3).trim();
      await field.pressSequentially(text, { delay: 4 });
      const h1 = await field.evaluate(f => f.getBoundingClientRect().height);
      expect('Box grows with long text', h1 > h0, `${h0.toFixed(0)}px → ${h1.toFixed(0)}px`);
      expect('Hint gone once typing', !(await hinting()));
      await step('typed');
      await Promise.all([page.waitForURL(u => u.origin === app.origin, { timeout: 15000 }),
        touch ? send.click() : page.keyboard.press('Enter')]);
      expect(`${touch ? 'Tap' : 'Enter'} sends the typed text`, sent() === text);
      await step('handed-off');
    },
  },
  {
    name: 'nav-menu-links', title: 'Every link in the navbar menus and drawer resolves; menu card images load',
    async run({ page, step, expect, v }) {
      await page.goto(BASE + '/');
      const desktop = v.name === 'desktop';
      if (!desktop) {
        await page.click('.burger');
        await page.waitForTimeout(400);
        const groups = page.locator('.menu details');
        const n = await groups.count();
        for (let i = 0; i < n; i++) {
          const d = groups.nth(i);
          if (!(await d.isVisible())) continue;
          await d.locator('summary').click();
          await page.waitForTimeout(250);
          const label = (await d.locator('summary').textContent()).trim();
          expect(`Drawer group "${label}" opens with links`, await d.evaluate(e => e.open) && await d.locator('a[href]').count() > 0);
        }
        await step('drawer-groups-open');
      } else {
        const items = page.locator('.has-menu');
        for (let i = 0; i < await items.count(); i++) {
          const li = items.nth(i);
          await li.locator('.trigger').hover();
          await page.waitForTimeout(450);
          await li.locator('.panel img:visible').evaluateAll(is => Promise.all(is.map(i => i.complete ? 0 :
            new Promise(r => { i.addEventListener('load', r); i.addEventListener('error', r); setTimeout(r, 8000); }))));
          const imgs = await li.locator('.panel img:visible').evaluateAll(is => is.map(i => ({ src: i.currentSrc || i.src, ok: i.complete && i.naturalWidth > 0 })));
          const bad = imgs.filter(i => !i.ok);
          expect(`"${await li.getAttribute('data-menu')}" card images load`, !bad.length, bad.map(i => i.src).join(', '));
          await page.keyboard.press('Escape');
        }
      }
      // Every link the bar carries, hidden panels included.
      const hrefs = await page.locator('header.bar a[href]').evaluateAll(as => [...new Set(as.map(a => a.href))]);
      const internal = hrefs.filter(h => h.startsWith(ORIGIN + '/'));
      const bad = [];
      for (const h of internal) {
        const r = await page.request.get(h).catch(() => null);
        if (!r || r.status() >= 400) bad.push(`${r?.status() ?? 'ERR'} ${new URL(h).pathname}`);
      }
      expect(`All ${internal.length} internal nav links answer`, !bad.length, bad.join(', '));
      const ext = hrefs.filter(h => !h.startsWith(ORIGIN));
      expect(`${ext.length} external nav links are well-formed https`, ext.every(h => /^https:\/\/[^/]+/.test(h) || h.startsWith('mailto:')),
        ext.filter(h => !/^https:\/\//.test(h)).join(', '));
    },
  },
  {
    name: 'sectors', title: '"What will you build?" cards: renders load, each CTA carries its brief to the app',
    async run({ page, step, expect }) {
      await page.goto(BASE + '/');
      const sec = page.locator('#build');
      expect('Section is on the home page', await sec.count() > 0);
      if (!(await sec.count())) return;
      await sec.scrollIntoViewIfNeeded();
      const cards = await sec.evaluate(async s => {
        for (const i of s.querySelectorAll('img')) { i.loading = 'eager'; if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 5000); }); }
        return [...s.querySelectorAll('a[href*="#prompt="], a[href]')].filter(a => /prompt=|new/.test(a.href)).map(a => ({
          text: a.textContent.trim(), href: a.href,
          img: (() => { const i = a.closest('li, article, .card, div')?.querySelector('img'); return i ? { src: i.currentSrc, ok: i.naturalWidth > 0, alt: i.alt } : null; })(),
        }));
      });
      expect('Has sector CTAs', cards.length >= 8, `${cards.length}`);
      for (const c of cards) {
        const u = new URL(c.href);
        const prompt = decodeURIComponent(u.hash.replace(/^#prompt=/, ''));
        const label = c.text.replace(/\s+/g, ' ').slice(0, 40);
        if (u.hash) expect(`"${label}" brief decodes`, prompt.length > 20 && !/%[0-9A-F]{2}/.test(prompt), prompt.slice(0, 60));
        if (c.img) expect(`"${label}" render loads with alt`, c.img.ok && c.img.alt.length > 10, c.img.src.split('/').pop());
      }
      await step('sectors');
    },
  },
  {
    name: 'boards-renders', title: 'Every board card loads both its 3D render and its PCB view',
    async run({ page, step, expect }) {
      await page.goto(BASE + '/');
      const cards = page.locator('#boards .card');
      const n = await cards.count();
      expect('Has board cards', n > 0, `${n}`);
      for (let i = 0; i < n; i++) {
        const card = cards.nth(i);
        const name = (await card.locator('h3').textContent()).trim();
        for (const view of ['3d', 'pcb']) {
          await card.locator(`button[data-set="${view}"]`).click();
          await page.waitForTimeout(350);
          const ok = await card.locator(`.view-${view}`).evaluate(async i => {
            if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 5000); });
            return i.naturalWidth > 0 && getComputedStyle(i).opacity !== '0';
          });
          expect(`${name}: ${view} view shows`, ok);
        }
        const gh = await card.locator('a.gh').getAttribute('href');
        expect(`${name}: GitHub link`, /^https:\/\/github\.com\/[^/]+\/[^/]+/.test(gh ?? ''), gh);
        await card.locator('button[data-set="3d"]').click();
      }
      await page.waitForTimeout(400);
      await page.locator('#boards').scrollIntoViewIfNeeded();
      await step('all-3d');
    },
  },
  {
    name: 'section-heads', title: 'Section heads sit title-beside-intro on desktop and stack below 1024px',
    async run({ page, expect, v }) {
      for (const path of ['/', '/pricing/']) {
        await page.goto(BASE + path);
        const heads = await page.locator('.sx-head').evaluateAll(hs => hs.map(h => {
          const [t, i] = h.children;
          if (!i) return null;
          const a = t.getBoundingClientRect(), b = i.getBoundingClientRect();
          return { title: t.textContent.trim().slice(0, 30), side: b.left >= a.right - 1, stacked: b.top >= a.bottom - 1,
            baseline: Math.abs(a.bottom - b.bottom) };
        }).filter(Boolean));
        const wide = v.w >= 1024;
        for (const h of heads) {
          expect(`${path} "${h.title}" ${wide ? 'side by side' : 'stacked'}`, wide ? h.side && h.baseline < 16 : h.stacked,
            wide ? `bottoms differ ${h.baseline.toFixed(0)}px` : '');
        }
      }
    },
  },
  {
    name: 'faq-structured-data', title: 'FAQ JSON-LD parses and matches the questions on the page',
    async run({ page, step, expect }) {
      for (const path of ['/', '/pricing/', '/blog/faq/']) {
        await page.goto(BASE + path);
        const r = await page.evaluate(() => {
          const out = { errors: [], faq: null };
          for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
            let j; try { j = JSON.parse(s.textContent); } catch (e) { out.errors.push(e.message); continue; }
            for (const n of [j, ...(j['@graph'] ?? [])].flat()) if (n?.['@type'] === 'FAQPage') out.faq = n;
          }
          const visible = [...document.querySelectorAll('main details summary')].map(s => s.textContent.replace(/\s+/g, ' ').trim());
          if (out.faq) {
            const qs = out.faq.mainEntity ?? [];
            out.count = qs.length;
            out.empty = qs.filter(q => !q.name || !q.acceptedAnswer?.text).length;
            out.unmatched = qs.map(q => q.name).filter(n => !visible.some(v => v.includes(n.trim()))).slice(0, 3);
          }
          out.visible = visible.length;
          return out;
        });
        expect(`${path}: all JSON-LD parses`, !r.errors.length, r.errors.join('; '));
        if (r.faq) {
          expect(`${path}: FAQPage questions all answered`, r.count > 0 && r.empty === 0, `${r.count} questions, ${r.empty} empty`);
          expect(`${path}: every FAQPage question is on the page`, !r.unmatched.length, r.unmatched.join(' | '));
        } else if (path !== '/') expect(`${path}: has FAQPage data`, false, `${r.visible} questions shown, no FAQPage`);
      }
      await step('faq-page');
    },
  },
  {
    name: 'boards-switch', title: 'Board cards switch between 3D and PCB views',
    async run({ page, step, expect }) {
      await page.goto(BASE + '/');
      const card = page.locator('#boards .card').first();
      await card.scrollIntoViewIfNeeded();
      expect('View switch is revealed', await card.locator('.switch').isVisible());
      for (const view of ['pcb', '3d', 'pcb']) {
        await card.locator(`button[data-set="${view}"]`).click();
        await page.waitForTimeout(500);
        expect(`Shows ${view}`, (await card.getAttribute('data-view')) === view);
        expect(`${view} button is pressed`,
          (await card.locator(`button[data-set="${view}"]`).getAttribute('aria-pressed')) === 'true');
        await step(`view-${view}`);
      }
      // A clicked card stops auto-flipping.
      await page.mouse.move(0, 0);
      await page.waitForTimeout(3500);
      expect('A chosen view stays put', (await card.getAttribute('data-view')) === 'pcb');
    },
  },
  {
    name: 'faq', title: 'FAQ entries open and close',
    async run({ page, step, expect }) {
      for (const path of ['/blog/faq/', '/']) {
        await page.goto(BASE + path);
        const d = page.locator('main details').first();
        if (!(await d.count())) { expect(`${path} has FAQ entries`, false); continue; }
        await d.scrollIntoViewIfNeeded();
        await d.locator('summary').click();
        await page.waitForTimeout(400);
        expect(`${path}: entry opens`, await d.evaluate(e => e.open));
        await step(`${slug(path)}-open`);
        await d.locator('summary').click();
        await page.waitForTimeout(300);
        expect(`${path}: entry closes`, !(await d.evaluate(e => e.open)));
      }
    },
  },
  {
    name: 'blog-filter', title: 'Blog chips filter posts, mirror into the URL and reset',
    async run({ page, step, expect }) {
      await page.goto(BASE + '/blog/');
      const chips = page.locator('[data-filter]:not([data-filter="all"])');
      const n = await chips.count();
      expect('Has kind chips', n > 0, `${n}`);
      for (let i = 0; i < n; i++) {
        const chip = chips.nth(i);
        const kind = await chip.getAttribute('data-filter');
        await chip.click();
        await page.waitForTimeout(300);
        const r = await page.evaluate(k => {
          const shown = [...document.querySelectorAll('.blog-grid .post-card:not([hidden])')];
          return { shown: shown.length, wrong: shown.filter(c => c.dataset.kind !== k).length,
            feature: document.querySelector('.blog-feature')?.hidden, hash: location.hash };
        }, kind);
        expect(`"${kind}" shows only its posts`, r.shown > 0 && r.wrong === 0, `${r.shown} shown, ${r.wrong} wrong`);
        expect(`"${kind}" in the URL`, r.hash === `#${kind}`, r.hash);
        await step(`kind-${kind}`);
      }
      await page.click('[data-filter="all"]');
      await page.waitForTimeout(300);
      const reset = await page.evaluate(() => ({ hash: location.hash, feature: !document.querySelector('.blog-feature')?.hidden }));
      expect('"All" clears the hash and shows the feature', !reset.hash && reset.feature);
      // A linked filter is applied on arrival.
      const kind = await chips.first().getAttribute('data-filter');
      await page.goto(`${BASE}/blog/#${kind}`);
      await page.reload();
      await page.waitForTimeout(300);
      expect('A #kind link arrives filtered',
        (await page.getAttribute(`[data-filter="${kind}"]`, 'aria-pressed')) === 'true');
    },
  },
  {
    name: 'copy-buttons', title: 'Copy buttons put the right text on the clipboard',
    async run({ page, ctx, step, expect }) {
      await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
      // The clipboard is shared by every context in the browser, and flows run
      // side by side, so read back what this page wrote rather than the board.
      await ctx.addInitScript(() => {
        const write = navigator.clipboard?.writeText?.bind(navigator.clipboard);
        if (write) navigator.clipboard.writeText = t => { window.__copied = t; return write(t); };
      });
      await page.goto(BASE + '/');
      const copy = page.locator('button.copy[data-clip]:visible').first();
      if (await copy.count()) {
        await copy.scrollIntoViewIfNeeded();
        const want = await copy.getAttribute('data-clip');
        await copy.click();
        await page.waitForTimeout(300);
        const got = await page.evaluate(() => window.__copied ?? '');
        expect('Home install block copies its command', got.trim() === want.trim(), got.slice(0, 60));
        await step('home-copied');
      }
      await page.goto(BASE + '/blog/meet-copperhead/');
      const link = page.locator('[data-copy-link]');
      if (await link.count() && await link.isVisible()) {
        await link.scrollIntoViewIfNeeded();
        await link.click();
        await page.waitForTimeout(300);
        const got = await page.evaluate(() => window.__copied ?? '');
        expect('Post "copy link" copies the URL', got === page.url(), got);
        await step('post-link-copied');
      }
    },
  },
  {
    name: 'not-found', title: 'Unknown URL answers 404 and leads back home',
    async run({ page, step, expect }) {
      const res = await page.goto(BASE + MISS);
      expect('Answers 404', res.status() === 404, `${res.status()}`);
      await step('404');
      const home = page.locator('main a[href="/"]').first();
      expect('Offers a link home', await home.count() > 0);
      if (await home.count()) {
        await Promise.all([page.waitForURL(u => new URL(u).pathname === '/'), home.click()]);
        expect('The link goes home', new URL(page.url()).pathname === '/');
      }
    },
  },
  {
    name: 'keyboard', title: 'Tab reaches visible, focus-ringed controls in order',
    async run({ page, step, expect }) {
      await page.goto(BASE + '/');
      const seen = [];
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press('Tab');
        seen.push(await page.evaluate(() => {
          const el = document.activeElement;
          const r = el.getBoundingClientRect();
          // The ring may be drawn by a wrapper (the hero's panel rings itself
          // through :has(textarea:focus-visible)), so look up a few levels.
          const ringed = n => {
            const cs = getComputedStyle(n);
            return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 || cs.boxShadow !== 'none';
          };
          let ring = false;
          for (let n = el, i = 0; n && n !== document.body && i < 4; n = n.parentElement, i++) ring ||= ringed(n);
          return { tag: el.tagName.toLowerCase(), text: (el.getAttribute('aria-label') || el.textContent).trim().slice(0, 30),
            visible: r.width > 0 && r.height > 0, ring };
        }));
        if (i === 2) await step('tab-3');
      }
      const hidden = seen.filter(s => s.tag !== 'body' && !s.visible);
      expect('Every focused control is visible', !hidden.length, hidden.map(s => s.text).join(', '));
      const noRing = seen.filter(s => s.visible && !s.ring);
      expect('Every focused control shows a focus ring', !noRing.length, noRing.map(s => `${s.tag} "${s.text}"`).join(', '));
    },
  },
];

async function runFlows(browser, v) {
  const theme = 'light';
  const results = [];
  for (const f of FLOW_DEFS) {
    if (f.when && !f.when(v)) continue;
    const shotDir = dir('screenshots', 'flows', v.name, f.name);
    const tmpVid = VIDEO ? dir('.tmp-video', `flow-${v.name}-${f.name}`) : null;
    const ctx = await newContext(browser, v, theme, tmpVid);
    const page = await ctx.newPage();
    const errors = watchErrors(page, null);
    const checks = [];
    const shots = [];
    let n = 0;
    const expect = (name, ok, detail = '') => checks.push({ name, ok: !!ok, detail });
    const step = async label => {
      const p = join(shotDir, `${String(++n).padStart(2, '0')}-${label}.png`);
      await page.screenshot({ path: p });
      shots.push(rel(p));
    };
    try {
      await f.run({ page, ctx, step, expect, v });
    } catch (e) {
      expect('Flow ran to the end', false, e.message.split('\n')[0]);
      await step('error').catch(() => {});
    }
    expect('No console or script errors', !errors.length, errors.slice(0, 3).join(' | '));
    const video = page.video();
    await ctx.close();
    let videoPath = null;
    if (video) {
      videoPath = join(dir('videos', 'flows', v.name), `${f.name}.webm`);
      await video.saveAs(videoPath);
      await video.delete();
    }
    const ok = checks.every(c => c.ok);
    results.push({ flow: f.name, title: f.title, viewport: v.name, ok, checks, shots, video: videoPath && rel(videoPath) });
    console.log(`${ok ? 'pass' : 'FAIL'}  ${v.name.padEnd(8)}flow  ${f.name}` +
      (ok ? '' : '  ← ' + checks.filter(c => !c.ok).map(c => `${c.name}${c.detail ? ` (${c.detail})` : ''}`).join('; ')));
  }
  return results;
}

// ── Link check ───────────────────────────────────────────────────────────────

async function checkLinks(urls) {
  const out = [];
  const list = [...urls];
  for (let i = 0; i < list.length; i += 8) {
    out.push(...await Promise.all(list.slice(i, i + 8).map(async u => {
      try {
        const r = await fetch(u, { redirect: 'follow' });
        return { url: u, status: r.status, ok: r.ok };
      } catch (e) {
        return { url: u, status: 0, ok: false, error: e.message };
      }
    })));
  }
  return out;
}

// ── Report ───────────────────────────────────────────────────────────────────

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function html(report) {
  const { pages, flows, links, summary } = report;
  const badge = ok => `<span class="b ${ok ? 'ok' : 'no'}">${ok ? 'pass' : 'fail'}</span>`;
  const checkList = cs => `<ul class="checks">${cs.map(c =>
    `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '✗'} ${esc(c.name)}${c.detail && !c.ok ? ` <code>${esc(c.detail)}</code>` : ''}</li>`).join('')}</ul>`;
  const media = (img, vid) => `<div class="media">${img ? `<a href="${esc(img)}" target="_blank"><img loading="lazy" src="${esc(img)}"></a>` : ''}${vid ? `<video controls preload="none" src="${esc(vid)}"></video>` : ''}</div>`;

  const byPath = new Map();
  for (const r of pages) (byPath.get(r.path) ?? byPath.set(r.path, []).get(r.path)).push(r);

  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>E2E report ${esc(report.started)}</title>
<style>
  body{font:14px/1.45 system-ui,sans-serif;margin:0;background:#f6f6f4;color:#1b1b1b}
  header{padding:24px 32px;background:#1b1b1b;color:#fff} header h1{margin:0 0 6px;font-size:22px}
  main{padding:16px 32px 64px} h2{margin:32px 0 8px} h3{margin:0;font-size:15px}
  .b{display:inline-block;padding:1px 8px;border-radius:99px;font-size:12px;font-weight:600}
  .ok.b{background:#d7f2dc;color:#13692a} .no.b{background:#fbd9d6;color:#9d1c12}
  details.page{background:#fff;border:1px solid #e3e3df;border-radius:10px;margin:8px 0;padding:10px 14px}
  details.page>summary{cursor:pointer;display:flex;gap:10px;align-items:center}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;margin-top:12px}
  .cell{border:1px solid #ecece8;border-radius:8px;padding:10px}
  .media{display:flex;flex-direction:column;gap:6px;margin-top:6px}
  .media img{width:100%;max-height:420px;object-fit:cover;object-position:top;border:1px solid #ddd;border-radius:6px}
  .media video{width:100%;border-radius:6px;background:#000}
  .checks{list-style:none;padding:0;margin:6px 0;font-size:12.5px} .checks li.no{color:#9d1c12;font-weight:600}
  .checks li.ok{color:#4d6b52} code{font-size:11.5px;background:#f3f0ea;padding:0 4px;border-radius:4px;word-break:break-all}
  .steps{display:flex;gap:8px;overflow-x:auto} .steps img{height:220px;border:1px solid #ddd;border-radius:6px}
  table{border-collapse:collapse;background:#fff} td,th{padding:4px 10px;border-bottom:1px solid #eee;text-align:left}
</style>
<header><h1>Copperhead site · end-to-end verification</h1>
<div>${esc(report.base)} · ${esc(report.started)} · ${summary.pagesPassed}/${summary.pages} page visits passed ·
${summary.flowsPassed}/${summary.flows} flows passed · ${summary.linksOk}/${summary.links} internal links OK</div></header>
<main>
<h2>Interaction flows</h2>
${flows.map(f => `<details class="page" ${f.ok ? '' : 'open'}><summary>${badge(f.ok)}<h3>${esc(f.flow)} · ${esc(f.viewport)}</h3><span>${esc(f.title)}</span></summary>
${checkList(f.checks)}<div class="steps">${f.shots.map(s => `<a href="${esc(s)}" target="_blank"><img loading="lazy" src="${esc(s)}" title="${esc(s)}"></a>`).join('')}</div>
${f.video ? `<video controls preload="none" style="max-width:720px;width:100%;margin-top:8px" src="${esc(f.video)}"></video>` : ''}</details>`).join('')}
<h2>Pages</h2>
${[...byPath].map(([path, rs]) => { const ok = rs.every(r => r.ok); return `<details class="page" ${ok ? '' : 'open'}>
<summary>${badge(ok)}<h3>${esc(path)}</h3><span>${rs.filter(r => r.ok).length}/${rs.length} viewport×theme passed</span></summary>
<div class="grid">${rs.map(r => `<div class="cell">${badge(r.ok)} <b>${esc(r.viewport)}</b> · ${esc(r.theme)}
${checkList(r.checks)}${media(r.full, r.video)}</div>`).join('')}</div></details>`; }).join('')}
<h2>Internal links</h2>
<table><tr><th>status</th><th>url</th></tr>${links.filter(l => !l.ok).concat(links.filter(l => l.ok)).map(l =>
  `<tr><td>${badge(l.ok)} ${l.status}</td><td>${esc(l.url)}</td></tr>`).join('')}</table>
</main></html>`;
}

// ── Run ──────────────────────────────────────────────────────────────────────

const PATHS = await resolvePaths();
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: findChromium() });
const started = new Date().toISOString();
console.log(`${PATHS.length} pages × ${TARGETS.length} viewports × ${THEMES.length} themes → ${OUT}/\n`);

// One worker per viewport×theme, side by side; each walks the page list.
const allInternal = new Set();
const pageRows = (await Promise.all(
  TARGETS.flatMap(v => THEMES.map(t => sweep(browser, v, t, PATHS, allInternal))),
)).flat();

const flowRows = FLOWS ? (await Promise.all(TARGETS.map(v => runFlows(browser, v)))).flat() : [];
await browser.close();

const links = await checkLinks(allInternal);
rmSync(join(OUT, '.tmp-video'), { recursive: true, force: true });

const summary = {
  pages: pageRows.length, pagesPassed: pageRows.filter(r => r.ok).length,
  flows: flowRows.length, flowsPassed: flowRows.filter(r => r.ok).length,
  links: links.length, linksOk: links.filter(l => l.ok).length,
};
const report = { base: BASE, started, finished: new Date().toISOString(), summary, pages: pageRows, flows: flowRows, links };
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
writeFileSync(join(OUT, 'report.html'), html(report));

const bad = links.filter(l => !l.ok);
for (const l of bad) console.log(`FAIL  link  ${l.status}  ${l.url}`);
console.log(`\nPages ${summary.pagesPassed}/${summary.pages} · flows ${summary.flowsPassed}/${summary.flows} · ` +
  `internal links ${summary.linksOk}/${summary.links}`);
console.log(`Report: ${join(OUT, 'report.html')}`);
if (summary.pagesPassed < summary.pages || summary.flowsPassed < summary.flows || bad.length) process.exitCode = 1;
