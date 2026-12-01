import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { startComposition } from './composition.mjs';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, message, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await check()) return; await delay(100); }
  assert.fail(message);
}
const VIEWPORTS = [{ width: 1280, height: 800 }, { width: 375, height: 800 }];
const LONG_NAME = 'The Extraordinarily Long Named Premium Electric Grand Touring Estate Edition with Panoramic Roof and Every Optional Extra';
const pointsOf = (d) => d.terms?.points?.value;
const eligibleScores = (preview) => preview.decisions.filter((d) => d.gateStatus === 'eligible' && Number.isFinite(d.score)).map((d) => d.score);

// Mirrors previewCard() in preferences.component.ts; the label rule itself is unchanged by FUCQ-339.
function expectedLabelled(preview) {
  const scores = eligibleScores(preview); const top = Math.max(...scores);
  const informative = top > 0 && scores.some((score) => score < top);
  const recommended = preview.recommendations?.[0];
  const distinct = recommended && preview.decisions.some((d) => d.gateStatus === 'eligible'
    && (d.score !== recommended.score || pointsOf(d) !== pointsOf(recommended)));
  const offered = preview.decisions.filter((d) => d.gateStatus !== 'ineligible');
  const ids = preview.ranking?.rule === 'similarFitThenPoints'
    ? offered.filter((d) => d.gateStatus === 'eligible' && distinct && d.orderUuid === recommended.orderUuid)
    : offered.filter((d) => d.gateStatus === 'eligible' && informative && d.score === top);
  return { ids: ids.map((d) => d.orderUuid), informative };
}

// Intercept-only variants of the real response; the composition has no controls for these states.
function forceBest(preview) {
  delete preview.ranking;
  const eligible = preview.decisions.filter((d) => d.gateStatus === 'eligible');
  assert.ok(eligible.length > 0, 'The real preview has an eligible car to vary');
  if (eligible.length === 1) preview.decisions.push({ ...structuredClone(eligible[0]), orderUuid: `${eligible[0].orderUuid}-other` });
  preview.decisions.filter((d) => d.gateStatus === 'eligible').forEach((d, index) => { d.score = index === 0 ? 90 : 40; });
  return preview.decisions.find((d) => d.gateStatus === 'eligible');
}
const variants = {
  real: () => {},
  best: (preview) => { forceBest(preview); },
  tie: (preview) => { forceBest(preview); preview.decisions.forEach((d) => { if (d.gateStatus === 'eligible') d.score = 70; }); },
  empty: (preview) => { preview.decisions = []; preview.recommendations = []; preview.eligibleCount = 0; preview.state = 'no-stock'; },
  allIneligible: (preview) => { preview.decisions.forEach((d) => { d.gateStatus = 'ineligible'; }); preview.recommendations = []; preview.eligibleCount = 0; preview.state = 'no-viable-stock'; },
  noImageLongName: (preview) => {
    const top = forceBest(preview);
    top.snapshot = { ...top.snapshot, display: { ...top.snapshot?.display, name: LONG_NAME, photo: null, images: [] } };
  },
};

async function load(suite, page, viewport, variant) {
  await page.setViewportSize(viewport);
  let seen = null;
  const handler = async (route) => {
    const response = await route.fetch(); const body = await response.json();
    if (body.status === 'ok') variants[variant](body.value);
    seen = body.value ?? null; await route.fulfill({ response, json: body });
  };
  await page.route('**/brief/preview', handler);
  try {
    await page.goto(`${suite.origins.web}/gcsp/preferences`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Your preferences', exact: true, level: 1 }).waitFor();
    const more = page.locator('.gcsp-brief-more');
    if (await more.count()) await more.locator('summary').click();
    await until(async () => {
      if (!seen) return false;
      const offered = seen.decisions.filter((d) => d.gateStatus !== 'ineligible').length;
      return offered ? await page.locator('.gcsp-brief-cards article.vm-card').count() === offered
        : await page.locator('.gcsp-brief-cards article.vm-card').count() === 0 && await page.locator('.gcsp-brief-cards p').count() > 0;
    }, `${variant} preview renders at ${viewport.width}px`);
  } finally { await page.unroute('**/brief/preview', handler); }
  const dom = await page.evaluate(() => {
    const box = (node) => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width, height: r.height }; };
    const visible = (node) => !!node && !node.hidden && box(node).width > 0 && box(node).height > 0
      && getComputedStyle(node).visibility === 'visible' && getComputedStyle(node).display !== 'none';
    return {
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      empty: [...document.querySelectorAll('.gcsp-brief-cards > p')].map((node) => node.textContent.trim()),
      recommendedCount: document.querySelectorAll('.gcsp-brief-cards .is-recommended').length,
      cards: [...document.querySelectorAll('.gcsp-brief-cards article.vm-card')].map((card) => {
        const chip = card.querySelector('.vm-score'); const name = card.querySelector('.vm-card-name'); const soon = card.querySelector('.vm-card-soon');
        const labelled = (card.getAttribute('aria-labelledby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id)?.textContent.trim() ?? '');
        return { member: card.dataset.memberId, recommended: card.classList.contains('is-recommended'),
          chipRecommended: chip.classList.contains('is-recommended'), chipText: chip.textContent.trim(), chipVisible: visible(chip),
          labelledBy: labelled, cardBox: box(card), chipBox: box(chip), nameOverflow: name.scrollWidth > name.clientWidth + 1,
          nameBox: box(name), hasPhoto: card.querySelector('.vm-card-media').classList.contains('has-photo'),
          soonVisible: visible(soon) };
      }),
    };
  });
  return { preview: seen, dom };
}

function assertHierarchy({ preview, dom }, label) {
  const offered = preview.decisions.filter((d) => d.gateStatus !== 'ineligible').map((d) => d.orderUuid);
  assert.deepEqual(dom.cards.map((card) => card.member), offered, `${label}: rendered order equals the offered response order`);
  const expected = expectedLabelled(preview);
  const labelled = dom.cards.filter((card) => card.recommended);
  assert.deepEqual(labelled.map((card) => card.member), expected.ids, `${label}: the unchanged rule picks the labelled card(s)`);
  assert.equal(dom.recommendedCount, labelled.length * 2, `${label}: only labelled cards and their chips carry is-recommended`);
  assert.equal(dom.overflow, false, `${label}: no horizontal page scroll`);
  for (const card of dom.cards) {
    assert.ok(card.nameBox.right <= card.cardBox.right + 1 && !card.nameOverflow, `${label}: name stays inside its card`);
    if (!card.recommended) { assert.equal(card.chipRecommended, false); assert.equal(card.labelledBy.length, 0, `${label}: no accessible label override`); continue; }
    assert.match(card.chipText, /^(Best match|Recommended)$/, `${label}: label text`);
    assert.equal(card.chipRecommended, true); assert.equal(card.chipVisible, true, `${label}: label is visible`);
    assert.ok(card.chipBox.left >= card.cardBox.left - 1 && card.chipBox.right <= card.cardBox.right + 1, `${label}: label stays inside the card`);
    assert.equal(card.labelledBy.length, 2, `${label}: heading and chip name the card`);
    assert.ok(card.labelledBy.includes(card.chipText) && card.labelledBy.every(Boolean), `${label}: accessible name contains the label`);
  }
  return expected;
}

async function capture(suite, page, name) {
  const destination = path.join(process.env.GCSP_E2E_OUTPUT, 'f339', `${name}.png`);
  const first = page.locator('.gcsp-brief-cards').first();
  await first.evaluate((node) => {
    const header = document.querySelector('.gcsp-header')?.getBoundingClientRect().height ?? 0;
    window.scrollTo({ top: scrollY + node.getBoundingClientRect().top - header - 16, behavior: 'instant' });
  });
  await page.waitForFunction(() => [...document.images].filter((image) => {
    const box = image.getBoundingClientRect();
    return image.loading !== 'lazy' || box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
  }).every((image) => image.complete), null, { timeout: 15000 });
  await page.screenshot({ path: destination, fullPage: false });
  suite.receipt.screenshots.push({ name, path: destination, viewport: page.viewportSize(), anchor: first.toString(),
    scroll: await page.evaluate(() => ({ x: scrollX, y: scrollY })) });
}

test('FUCQ-339: best-match hierarchy on the real preview and its edge states', { timeout: 540000 }, async (t) => {
  const suite = await startComposition({ caseId: 'f339' });
  t.after(() => suite.close());
  let completed = 0;
  const check = (name, action) => t.test(name, async () => {
    try { await action(); completed++; }
    catch (error) { suite.receipt.failure ??= { group: name, name: error.name, message: error.message.slice(0, 1000) }; throw error; }
  });
  try {
    const employee = await suite.newPage('employee', 'demo-paula', 'account');
    const presenter = await suite.newPage('presenter', 'demo-presenter', 'presenter');
    await suite.releaseMainOffer(employee, presenter); await presenter.close();
    suite.receipt.bestMatch = {};

    await check('Best indication: the real preview marks at most one clear best car, and a forced clear best is prominent', async () => {
      for (const viewport of VIEWPORTS) {
        const real = await load(suite, employee, viewport, 'real');
        assertHierarchy(real, `real ${viewport.width}`);
        suite.receipt.bestMatch[`real-${viewport.width}`] = { source: 'real response', labelled: real.dom.cards.filter((c) => c.recommended).map((c) => c.chipText) };
        await capture(suite, employee, `real-preview-${viewport.width}`);
        const best = await load(suite, employee, viewport, 'best');
        const expected = assertHierarchy(best, `forced best ${viewport.width}`);
        assert.equal(expected.ids.length, 1, 'A clear best score labels exactly one card');
        assert.equal(best.dom.cards.find((c) => c.recommended).chipText, 'Best match');
        await capture(suite, employee, `forced-best-${viewport.width}`);
      }
    });

    await check('Unchanged ranking and ties: order follows the response and a tie has no label', async () => {
      for (const viewport of VIEWPORTS) {
        const real = await load(suite, employee, viewport, 'real');
        const expected = assertHierarchy(real, `real order ${viewport.width}`);
        if (!expected.informative && real.preview.ranking?.rule !== 'similarFitThenPoints') assert.equal(real.dom.recommendedCount, 0, 'No informative score means no label');
        const tie = await load(suite, employee, viewport, 'tie');
        assertHierarchy(tie, `tie ${viewport.width}`);
        assert.equal(tie.dom.recommendedCount, 0, 'Equal eligible scores leave every card unlabelled');
      }
    });

    await check('No results: the existing empty text shows and nothing is marked recommended', async () => {
      for (const viewport of VIEWPORTS) {
        const none = await load(suite, employee, viewport, 'empty');
        assert.deepEqual(none.dom.empty, ['No stock is available for this preview.']);
        const blocked = await load(suite, employee, viewport, 'allIneligible');
        assert.deepEqual(blocked.dom.empty, ['No eligible cars for your scheme right now.']);
        for (const state of [none, blocked]) { assert.equal(state.dom.cards.length, 0); assert.equal(state.dom.recommendedCount, 0); assert.equal(state.dom.overflow, false); }
        await capture(suite, employee, `no-results-${viewport.width}`);
      }
    });

    await check('Absent image and long name: placeholder shows, the label stays visible and inside the card', async () => {
      for (const viewport of VIEWPORTS) {
        const state = await load(suite, employee, viewport, 'noImageLongName');
        assertHierarchy(state, `no image, long name ${viewport.width}`);
        const card = state.dom.cards.find((c) => c.recommended);
        assert.ok(card, 'The varied car is labelled'); assert.equal(card.hasPhoto, false);
        assert.equal(card.soonVisible, true, 'The no-image placeholder is visible');
        assert.ok(card.labelledBy[0].startsWith(LONG_NAME), 'The long name is rendered in full');
        if (viewport.width === 375) assert.ok(card.nameBox.height > 30, 'The long name wraps at 375px');
        await capture(suite, employee, `no-image-long-name-${viewport.width}`);
      }
    });

    assert.deepEqual(suite.receipt.consoleErrors, [], 'No app runtime errors in the checked preview flow');
    assert.equal(completed, 4, 'All four acceptance groups completed');
    suite.receipt.checks.f339 = true;
  } catch (error) {
    suite.receipt.failure ??= { name: error.name, message: error.message.slice(0, 1000) }; throw error;
  }
});
