import { chromium } from 'playwright';
const [W, H] = process.argv.slice(2).map(Number);
const mobile = W < 768;
const OUT = '/tmp/claude-1000/s/562541384226/scratchpad/ux';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const results = []; const log = (name, r) => { results.push([name, r]); console.log(`${W} ${name.padEnd(22)} ${JSON.stringify(r)}`); };
const wait = (p, ms = 1500) => p.waitForTimeout(ms);
const click = (p, sel, text) => p.evaluate(([sel, text]) => { const e = [...document.querySelectorAll(sel)].filter((x) => x.getBoundingClientRect().height > 0 && (!text || x.textContent.includes(text)))[0]; e?.click(); return !!e; }, [sel, text]);

// Card / sheet probe: scroll its body to the end (optionally after adding long filler) and check what stays reachable.
const probe = (p, o) => p.evaluate(async (o) => {
  const card = [...document.querySelectorAll(o.card)].find((e) => e.getBoundingClientRect().height > 0);
  if (!card) return { missing: o.card };
  const body = card.querySelector(o.body), foot = o.foot ? card.querySelector(o.foot) : null;
  const close = card.querySelector(o.close), title = card.querySelector(o.title);
  if (o.stress) for (let i = 0; i < 40; i++) { const x = document.createElement('p'); x.className = 'ux-filler'; x.textContent = `Filler line ${i}`; x.style.padding = '4px 0'; body.appendChild(x); }
  await new Promise((r) => setTimeout(r, 300));
  const c = card.getBoundingClientRect();
  const inView = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.height > 0 && r.top >= Math.max(0, c.top) - 1 && r.bottom <= Math.min(innerHeight, c.bottom) + 1; };
  const hit = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === el || el.contains(e); };
  const bodyScrolls = body.scrollHeight > body.clientHeight + 1;
  body.scrollTop = body.scrollHeight;
  await new Promise((r) => setTimeout(r, 300));
  const last = body.lastElementChild, lr = last?.getBoundingClientRect(), br = body.getBoundingClientRect();
  const res = {
    h: Math.round(c.height), bodyScrolls, cardItselfScrolls: card.scrollHeight > card.clientHeight + 1 && getComputedStyle(card).overflowY !== 'hidden',
    closeVisible: inView(close), closeTappable: hit(close), titleVisible: inView(title), footVisible: foot ? inView(foot) && hit(foot.querySelector('a,button') ?? foot) : 'n/a',
    lastItemFullyVisible: !last || lr.bottom <= br.bottom + 1, overscroll: getComputedStyle(body).overscrollBehaviorY,
  };
  if (o.stress) card.querySelectorAll('.ux-filler').forEach((x) => x.remove());
  return res;
}, o);
const pageScrollAtEnd = async (p, bodySel) => {
  const box = await p.evaluate((s) => { const b = [...document.querySelectorAll(s)].find((e) => e.getBoundingClientRect().height > 0); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 60) }; }, bodySel);
  const before = await p.evaluate(() => scrollY);
  await p.mouse.move(box.x, box.y); await p.mouse.wheel(0, 600); await wait(p, 600);
  return { pageMoved: (await p.evaluate(() => scrollY)) !== before };
};
const CARD = (cls, extra = {}) => ({ card: cls, body: ':scope > .hq-card-body', foot: ':scope > .hq-card-foot', close: ':scope > .hq-card-head .hq-zone-close:last-child', title: ':scope > .hq-card-head h3, :scope > .hq-card-head .hq-listing-back', ...extra });
const both = async (p, name, o) => { log(name, await probe(p, o)); log(name + ' (long)', await probe(p, { ...o, stress: true })); };
const errors = [];
const newPage = async (welcome) => {
  const p = await browser.newPage({ viewport: { width: W, height: H }, isMobile: mobile, hasTouch: mobile });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript((welcome) => { if (!welcome) localStorage.setItem('aapnu.cityWelcome.v1', JSON.stringify({ dismissed: true, at: Date.now() })); else localStorage.removeItem('aapnu.cityWelcome.v1'); localStorage.setItem('aapnu.cityHint.v1', '1'); }, welcome);
  await p.goto('http://localhost:3005/', { waitUntil: 'domcontentloaded', timeout: 300000 });
  await p.waitForSelector('.hq-discover-chips button', { timeout: 300000 }); await wait(p, 4000);
  return p;
};

// ---- 3D city cards
let p = await newPage(true);
await p.waitForSelector('.hq-welcome-card', { timeout: 60000 }).catch(() => {});
await both(p, 'welcome', CARD('.hq-welcome-card'));
await click(p, '.hq-welcome-options button', 'Sell'); await wait(p);
await both(p, 'sell form', CARD('.hq-sell-card'));
log('sell scroll at end', await pageScrollAtEnd(p, '.hq-sell-card .hq-card-body'));
await click(p, '.hq-sell-card .hq-sell-submit'); await wait(p, 800);
log('sell submit empty', await p.evaluate(() => ({ errorsShown: document.querySelectorAll('.hq-sell-card .hq-sell-error').length, footStillThere: !!document.querySelector('.hq-sell-card > .hq-card-foot .hq-sell-submit') })));
await click(p, '.hq-sell-card .hq-zone-close'); await wait(p, 600);
log('sell closed', { gone: !(await p.$('.hq-sell-card')) });

await click(p, '.hq-discover-chips button', 'Buy'); await wait(p, 2500);
await both(p, 'search results', CARD('.hq-match-card'));
log('results scroll at end', await pageScrollAtEnd(p, '.hq-match-card .hq-card-body'));
await p.screenshot({ path: `${OUT}/${W}-results-bottom.png` });
await click(p, '.hq-match-card .hq-zone-close'); await click(p, '.hq-discover-chips button', 'All homes'); await wait(p);

await click(p, '.hq-quest-btn:not(.hq-locate-btn)'); await wait(p);
await both(p, 'quest', CARD('.hq-quest-sheet'));
await click(p, '.hq-quest-sheet .hq-zone-close'); await wait(p, 500);
await click(p, '.hq-locate-btn'); await wait(p);
await both(p, 'homes near me', CARD('.hq-locate-card'));
await click(p, '.hq-locate-card .hq-zone-close'); await wait(p, 500);

const zones = await p.evaluate(() => [...document.querySelectorAll('.hq-city-label-wrap button[data-weight]')].sort((a, b) => b.dataset.weight - a.dataset.weight).map((b) => b.textContent));
await p.evaluate(() => [...document.querySelectorAll('.hq-city-label-wrap button[data-weight]')].sort((a, b) => b.dataset.weight - a.dataset.weight)[0].click()); await wait(p, 3000);
await both(p, 'locality card', CARD('.hq-area-card'));
log('locality scroll at end', await pageScrollAtEnd(p, '.hq-area-card .hq-card-body'));
await p.screenshot({ path: `${OUT}/${W}-locality-bottom.png` });
await p.evaluate(() => { const b = document.querySelector('.hq-area-card .hq-card-body'); b.scrollTop = b.scrollHeight; [...document.querySelectorAll('.hq-city-label-wrap button[data-weight]')].sort((a, b) => b.dataset.weight - a.dataset.weight)[1].click(); }); await wait(p, 3000);
log('switch locality', await p.evaluate((zones) => { const c = document.querySelector('.hq-area-card'); return { from: zones[0], to: c?.querySelector('h3')?.textContent, bodyBackAtTop: c?.querySelector('.hq-card-body').scrollTop === 0 }; }, zones));
await click(p, '.hq-zone-listings-wrap button'); await wait(p, 3000);
await both(p, 'property sheet', CARD('.hq-listing-card'));
if (mobile) { await click(p, '.hq-listing-card .hq-sheet-expand'); await wait(p, 800); await both(p, 'property expanded', CARD('.hq-listing-card')); }
await p.screenshot({ path: `${OUT}/${W}-property.png` });
await click(p, '.hq-listing-card .hq-sheet-primary button', 'Book'); await wait(p, 1500);
log('property booking', await probe(p, CARD('.hq-listing-card', { foot: null })));
await click(p, '.hq-listing-card .hq-card-head-tools .hq-zone-close:last-child'); await wait(p, 800);
await p.evaluate(() => document.querySelector('.hq-city-label-wrap button:not([data-weight])')?.click()); await wait(p, 3000);
await both(p, 'landmark', CARD('.hq-landmark-card'));
await click(p, '.hq-landmark-card .hq-zone-close'); await wait(p, 600);
log('all cards closed', { none: await p.evaluate(() => !document.querySelector('.hq-city-card')) });

// ---- homepage listing below the city (phones only) and its filter sheet
if (mobile) {
  await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await wait(p, 2500);
  await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await wait(p, 1500);
  log('home bar pinned', await p.evaluate(() => { const b = document.querySelector('.mobile-explore-sticky').getBoundingClientRect(); const hdr = document.querySelector('header').getBoundingClientRect(); return { barTop: Math.round(b.top), headerBottom: Math.round(hdr.bottom), barHeight: Math.round(b.height), scrolledDown: Math.round(scrollY) }; }));
  await p.screenshot({ path: `${OUT}/${W}-home-list-bottom.png` });
  await click(p, '.mobile-explore-filter-group nav button', 'For sale'); await wait(p, 3000);
  log('home filter from bottom', await p.evaluate(() => { const b = document.querySelector('.mobile-explore-sticky').getBoundingClientRect(); const h = document.querySelector('.mobile-explore-results-heading').getBoundingClientRect(); return { barTop: Math.round(b.top), headingJustBelowBar: Math.abs(h.top - b.bottom) < 30, heading: document.querySelector('.mobile-explore-results-heading h2').textContent, saleSelected: !!document.querySelector('.mobile-explore-filter-group nav button.is-selected')?.textContent.includes('sale') }; }));
  await p.screenshot({ path: `${OUT}/${W}-home-list-filtered.png` });
  await click(p, '.mobile-explore-filter'); await wait(p, 1500);
  const SHEET = (cls, foot) => ({ card: cls, body: '.sheet-body', foot, close: ':scope > button:last-child', title: 'h2' });
  await both(p, 'home filter sheet', SHEET('.mobile-home-filter-sheet', '.mobile-home-filter-actions'));
  log('home sheet locks page', await p.evaluate(() => ({ locked: document.body.hasAttribute('data-scroll-locked') || getComputedStyle(document.body).overflow === 'hidden' })));
  await p.screenshot({ path: `${OUT}/${W}-home-sheet.png` });
  await click(p, '.mobile-home-filter-sheet > button:last-child'); await wait(p, 800);
  log('home sheet closed', { gone: !(await p.$('.mobile-home-filter-sheet')) });
  await p.close();

  p = await browser.newPage({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('http://localhost:3005/buy', { waitUntil: 'domcontentloaded', timeout: 300000 }); await p.waitForSelector('.listing-mobile-filter-trigger', { timeout: 300000 }); await wait(p, 2000);
  await click(p, '.listing-mobile-filter-trigger'); await wait(p, 1500);
  await click(p, '.listing-filter-sheet button', 'More'); await wait(p, 800);
  await both(p, 'listings filter sheet', { card: '.listing-filter-sheet', body: '.sheet-body', foot: '.listing-search-button', close: ':scope > button:last-child', title: 'h2' });
  log('listing sheet search btn', await p.evaluate(() => { const b = document.querySelector('.sheet-body'); b.scrollTop = b.scrollHeight; const s = document.querySelector('.listing-search-button').getBoundingClientRect(); return { searchBtnOnScreen: s.bottom <= innerHeight && s.top >= 0 }; }));
  await p.screenshot({ path: `${OUT}/${W}-listing-sheet.png` });
}
log('console errors', errors);
await browser.close();
