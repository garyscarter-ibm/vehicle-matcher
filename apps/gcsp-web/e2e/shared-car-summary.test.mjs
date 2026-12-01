import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { startComposition } from './composition.mjs';

// FUCQ-357: one kit car summary on every consumer. Three real compositions reach all six screens.
// f357 stock + manual, f357-order accepted order (Activity, Account home, Order progress), f357-offer refused offer card.
const good = (response, name) => {
  assert.equal(response.status, 200, name); assert.equal(response.body.status, 'ok', name); return response.body.value;
};
async function until(check, message, timeout = 20000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 150)); }
  assert.fail(message);
}
const sizes = [[1280, 800], [390, 844]];
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const grouped = (value) => value.toLocaleString('en-GB');

// The one points phrase, worked out here from the API's points and allowance, not read from the app.
function phrase(points, allowance) {
  const known = Number.isFinite(allowance);
  if (!Number.isFinite(points)) return { points: 'Monthly points not supplied', standing: known ? `${grouped(allowance)} points a month allowance` : 'Allowance not supplied' };
  const amount = `${grouped(points)} points a month`;
  if (!known) return { points: amount, standing: 'Allowance not supplied' };
  return { points: amount, standing: points > allowance ? `${grouped(points - allowance)} points over your allowance` : `Within your allowance, ${grouped(allowance - points)} points left` };
}
const termsOf = (terms) => ({ points: terms?.points?.value ?? null, allowance: terms?.allowanceInputs?.allowance?.value ?? null });
const knownStanding = /^(Within your allowance, [\d,]+ points left|[\d,]+ points over your allowance)$/;
const words = (value) => value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/-/g, ' ').replace(/^./, (letter) => letter.toUpperCase()).replace(/_/g, ' ');

// Hand-built wrappers that the shared summary replaced; none may come back on any screen.
const oldWrappers = ['activity-offer-details', 'activity-offer-grid', 'activity-offer-name', 'activity-offer-state', 'car-copy', 'car-media',
  'gcsp-account-title', 'gcsp-activity-offer-details', 'gcsp-activity-offer-grid', 'gcsp-activity-offer-name', 'gcsp-activity-offer-state',
  'gcsp-feature-copy', 'gcsp-stock-detail-cost', 'image-placeholder', 'order-car', 'order-summary-copy'];
const oldCopy = [/\border no\.|\border no:|\border no\s*\d/i, /\bCAR ORDER\b(?! NUMBER)/, /\bcar order \d/i];

function readSummaries(page, selector) {
  return page.evaluate((selector) => {
    const norm = (text) => (text ?? '').replace(/\s+/g, ' ').trim();
    const visible = (node) => !!node && getComputedStyle(node).display !== 'none' && node.getClientRects().length > 0;
    return [...document.querySelectorAll(selector)].map((host) => {
      const heading = host.querySelector('.vm-card-head > :is(h2, h3, h4, h5, h6)');
      const img = host.querySelector('img.vm-card-photo, .activity-image-frame img');
      const placeholder = [...host.querySelectorAll('.vm-card-soon, .activity-image-frame p:not(.activity-image-caption)')].find(visible);
      const terms = host.querySelector('.vm-card-terms');
      const outside = host.cloneNode(true); outside.querySelectorAll('dl').forEach((node) => node.remove());
      return {
        full: host.classList.contains('is-full'), name: norm(heading?.textContent), tag: heading?.tagName ?? null,
        memberId: host.closest('[data-member-id]')?.getAttribute('data-member-id') ?? null,
        kicker: norm(host.querySelector('.vm-card-body > p.gcsp-note:first-child')?.textContent) || null,
        points: norm(terms?.querySelector('.gcsp-points')?.textContent) || null,
        standing: norm(terms?.querySelector('.gcsp-status.is-ok, .gcsp-status.is-over, p.gcsp-note')?.textContent) || null,
        status: norm(terms?.querySelector('p.gcsp-status:not(.is-ok):not(.is-over)')?.textContent) || null,
        img: img ? { src: img.src, attr: img.getAttribute('src'), loaded: img.complete && img.naturalWidth > 0 } : null,
        placeholder: placeholder ? norm(placeholder.textContent) : null,
        facts: [...host.querySelectorAll('dl > div')].map((row) => [norm(row.querySelector('dt')?.textContent), norm(row.querySelector('dd')?.textContent)]),
        outside: norm(outside.textContent), text: norm(host.textContent),
      };
    });
  }, selector);
}

// One summary against what the API said: size, identity, points phrase, status, image or placeholder, number row.
function assertSummary(s, spec, label) {
  assert.equal(s.full, spec.size === 'full', `${label}: ${spec.size} size`);
  assert.equal(s.name, spec.name, `${label}: the exact car name from the API`);
  if (spec.level) assert.equal(s.tag, `H${spec.level}`, `${label}: heading level`);
  if (spec.kicker !== undefined) assert.equal(s.kicker, spec.kicker, `${label}: kicker`);
  if (spec.points === undefined) { assert.equal(s.points, null, `${label}: shows no points`); assert.equal(s.standing, null, `${label}: shows no allowance line`); }
  else {
    const want = phrase(spec.points.points, spec.points.allowance);
    assert.equal(s.points, want.points, `${label}: points text`);
    assert.equal(s.standing, want.standing, `${label}: allowance line from points ${spec.points.points} and allowance ${spec.points.allowance}`);
    if (Number.isFinite(spec.points.points) && Number.isFinite(spec.points.allowance)) assert.match(s.standing, knownStanding, `${label}: the one points phrase`);
  }
  if (typeof spec.status === 'string') assert.equal(s.status, spec.status || null, `${label}: status line`);
  else if (spec.status) assert.match(s.status ?? '', spec.status, `${label}: status line`);
  const rows = s.facts.filter(([fact]) => fact === 'Car order number');
  if (spec.number) {
    if (spec.requireNumber !== false) assert.ok(rows.length >= 1, `${label}: has a Car order number fact row`);
    for (const [, value] of rows) assert.equal(value, spec.number, `${label}: exact car order number`);
    assert.ok(!s.outside.includes(spec.number), `${label}: the car number is in the details only`);
  }
  for (const pattern of oldCopy) assert.ok(!pattern.test(s.text), `${label}: no old order label ${pattern}`);
  if (spec.image === 'strict') assert.equal(s.img?.loaded, true, `${label}: the supplied image loads`);
  else assert.ok(s.img || s.placeholder, `${label}: an image or the placeholder`);
  if (spec.imageAttr) assert.equal(s.img?.attr, spec.imageAttr, `${label}: the supplied image`);
  return { size: spec.size, tag: s.tag, name: s.name, points: s.points, standing: s.standing, status: s.status, kicker: s.kicker, image: s.img ? { loaded: s.img.loaded } : null, placeholder: s.placeholder };
}

// One consumer at both widths: size, identity, points, status, media, no hand-built wrappers, no overflow, a screenshot.
async function checkConsumer(suite, page, spec) {
  const seen = {};
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.locator(spec.selector).first().scrollIntoViewIfNeeded();
    const first = async () => (await readSummaries(page, spec.selector))[0];
    await until(async () => (await first())?.name === spec.name, `${spec.key} ${width}: shows ${spec.name}`);
    await until(async () => { const s = await first(); return spec.image === 'strict' ? s.img?.loaded : s.img?.loaded || s.placeholder; }, `${spec.key} ${width}: image or placeholder settles`);
    const found = await readSummaries(page, spec.selector);
    if (spec.count === 'any') assert.ok(found.length >= 1, `${spec.key} ${width}: a car summary`);
    else assert.equal(found.length, spec.count ?? 1, `${spec.key} ${width}: one car summary`);
    seen[width] = assertSummary(found[0], spec, `${spec.key} ${width}`);
    const stale = await page.evaluate((names) => names.filter((name) => document.querySelector(`.${name}`)), oldWrappers);
    assert.deepEqual(stale, [], `${spec.key} ${width}: no hand-built car wrappers remain`);
    const copy = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
    for (const pattern of oldCopy) assert.ok(!pattern.test(copy), `${spec.key} ${width}: no old order label ${pattern} on the screen`);
    assert.equal(await fits(page), true, `${spec.key} ${width}: fits its viewport`);
    await suite.screenshot(page, `f357-${spec.key}-${width}`);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  return seen;
}

// Route one image to 404 for the action, so a failed image shows the existing placeholder.
async function withImageBlocked(page, src, action) {
  const pathname = new URL(src).pathname;
  const match = (url) => url.pathname === pathname;
  const missing = (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing' });
  await page.route(match, missing);
  try { return await action(); } finally { await page.unroute(match, missing); }
}

function groups(suite, key) {
  const evidence = suite.receipt.f357 = { key, groups: [], consumers: {} };
  return async function check(name, run) {
    const row = { name, state: 'running' }; evidence.groups.push(row);
    try { await run(row, evidence.consumers); row.state = 'passed'; } catch (error) { row.state = 'failed'; row.failure = error.message.slice(0, 600); throw error; }
  };
}

// Release the Main window through the public presenter controls; Buddy is paused first so no offer holds the slot.
async function releaseStock(suite, employee, presenter) {
  const advanced = presenter.locator('.gcsp-console-mode');
  await advanced.waitFor();
  if (await advanced.getAttribute('aria-pressed') === 'false') await advanced.click();
  await until(async () => await advanced.getAttribute('aria-pressed') === 'true', 'The presenter shows its advanced controls');
  await suite.prepareInitialBrief(employee, presenter);
  const editor = good(await suite.call(employee, 'GET', '/brief/editor'), 'Actual brief editor').initial;
  good(await suite.call(employee, 'POST', '/brief/pause-search', { commandId: `e2e:${randomUUID()}`,
    expectedBriefVersion: editor.briefVersion, expectedDraftVersion: editor.draftVersion }), 'Public pause so allocation leaves the slot free');
  let clock = good(await suite.call(presenter, 'GET', '/presenter/controls'), 'Initial clock');
  const first = clock.clockVersion;
  await presenter.getByRole('button', { name: 'Next release', exact: true }).click();
  await until(async () => { clock = good(await suite.call(presenter, 'GET', '/presenter/controls'), 'Clock after Next release'); return clock.clockVersion > first; },
    'The public Next release completes');
  const target = suite.input.clock.nextRelease.at;
  if (Date.parse(clock.now) < Date.parse(target)) {
    const step = clock.controls.step.value;
    const seconds = (Date.parse(target) - Date.parse(clock.now)) / 1000 - step;
    assert.ok(Number.isSafeInteger(seconds) && seconds > 0);
    await presenter.getByText('Advanced clock controls', { exact: true }).click();
    await presenter.getByLabel('Seconds', { exact: true }).fill(String(seconds));
    await presenter.getByRole('button', { name: 'Advance clock', exact: true }).click();
    await until(async () => { clock = good(await suite.call(presenter, 'GET', '/presenter/controls'), 'Advanced clock');
      return Date.parse(clock.now) === Date.parse(target) - step * 1000; }, 'The public advance reaches the release minus a step');
    await presenter.getByRole('button', { name: /^Step \d+ seconds$/ }).click();
    await until(async () => { clock = good(await suite.call(presenter, 'GET', '/presenter/controls'), 'Released clock'); return clock.now === target; },
      'The public tick reaches the release');
  }
  await chooseOrderDetails(suite, employee);
  let stock;
  await until(async () => { stock = await suite.call(employee, 'GET', '/manual/stock');
    return stock.status === 200 && stock.body.value.decisions?.length > 0; }, 'Actual released stock is browsable');
  return good(stock, 'Actual manual stock');
}

// The stock read needs saved order choices, so use the real account form (replacement is Main's only action).
async function chooseOrderDetails(suite, employee) {
  await employee.goto(`${suite.origins.web}/gcsp/account`, { waitUntil: 'domcontentloaded' });
  await employee.getByRole('button', { name: 'Choose a replacement', exact: true }).click();
  const form = employee.locator('#choices-panel');
  await form.waitFor();
  await form.locator('#choices-driverId').selectOption('driver:employee-paula');
  await form.locator('#choices-contractOptionId').selectOption('twelve-month-12000');
  await form.locator('#choices-requestedCollectionDate').fill(await form.locator('#choices-requestedCollectionDate').getAttribute('min'));
  await form.locator('#choices-collectionLocationId').selectOption('demo-collection-centre');
  const mileage = form.locator('#choices-expectedReturnMileage');
  if (await mileage.count()) await mileage.fill('5000');
  for (const [id, value] of [['#choices-phone', '07700 900123'], ['#choices-email', 'paula@example.test']]) {
    if (!await form.locator(id).inputValue()) await form.locator(id).fill(value);
  }
  await form.getByRole('button', { name: 'Save and continue', exact: true }).click();
  await employee.waitForURL((url) => url.pathname === '/gcsp/stock');
}

// Accept through the real dialog: mileage, every declaration, one explicit Accept offer.
async function acceptOffer(suite, page, state) {
  await page.goto(`${suite.origins.web}/gcsp/offers/${encodeURIComponent(state.offer.offerRef.offerId)}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Review & accept', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Accept your offer', exact: true });
  await dialog.waitFor();
  const mileage = dialog.getByLabel('Expected return mileage (miles)', { exact: true });
  await mileage.fill('5400'); await mileage.press('Tab');
  const boxes = dialog.getByRole('checkbox');
  assert.ok(await boxes.count() > 0, 'The actual offer supplies declarations');
  for (let index = 0; index < await boxes.count(); index++) { await boxes.nth(index).focus(); await page.keyboard.press('Space'); }
  const confirm = dialog.getByRole('button', { name: 'Accept offer', exact: true });
  await until(() => confirm.isEnabled(), 'Accept offer enables after the declarations');
  const response = page.waitForResponse((value) => value.request().method() === 'POST' && new URL(value.url()).pathname.endsWith('/decision'));
  await confirm.click();
  const actual = await response;
  assert.equal(actual.status(), 200, 'The acceptance is accepted'); assert.equal((await actual.json()).status, 'ok');
}

const stage = (suite) => suite.receipt.f357;

test('FUCQ-357: Released cars and manual review and summary use the shared car summary', { timeout: 540000 }, async (t) => {
  const suite = await startComposition({ caseId: 'f357' }); t.after(() => suite.close());
  const check = groups(suite, 'stock-manual');
  try {
    const employee = await suite.newPage('employee', 'demo-paula', 'account');
    const presenter = await suite.newPage('presenter', 'demo-presenter', 'presenter');
    const stock = await releaseStock(suite, employee, presenter);
    assert.equal(stock.heldOffer ?? null, null, 'No held offer blocks review');
    const decisions = new Map(stock.decisions.map((decision) => [decision.orderUuid, decision]));
    const named = (decision) => decision.snapshot.display.name?.trim() || 'Car name not supplied';
    const gridSelector = '.gcsp-stock-grid gcsp-car-summary';
    const openStock = async () => {
      await employee.goto(`${suite.origins.web}/gcsp/stock`, { waitUntil: 'domcontentloaded' });
      await employee.locator('.gcsp-stock-grid gcsp-vehicle-card').first().waitFor();
    };

    await check('AC1/AC2/AC3: Released cars grid draws every card with the compact summary', async (row, consumers) => {
      await openStock();
      const seen = [];
      for (const [width, height] of sizes) {
        await employee.setViewportSize({ width, height });
        await employee.locator(gridSelector).first().scrollIntoViewIfNeeded();
        const cards = await readSummaries(employee, gridSelector);
        assert.ok(cards.length > 0, `${width}: the grid has cars`);
        assert.equal(await employee.locator('.gcsp-stock-grid gcsp-vehicle-card').count(), cards.length, `${width}: every card is a car summary`);
        for (const [index, card] of cards.entries()) {
          const decision = decisions.get(card.memberId); assert.ok(decision, `${width}: card ${index} is in the actual stock response`);
          const terms = termsOf(decision.terms);
          const result = assertSummary(card, { size: 'compact', name: named(decision), level: 3, points: terms, status: '', number: decision.orderNumber,
            image: 'either' }, `${width} grid card ${index}`);
          if (index === 0) seen.push({ width, ...result });
        }
        const stale = await employee.evaluate((names) => names.filter((name) => document.querySelector(`.${name}`)), oldWrappers);
        assert.deepEqual(stale, [], `${width}: no hand-built car wrappers remain on Released cars`);
        assert.equal(await fits(employee), true, `${width}: the grid fits its viewport`);
        await suite.screenshot(employee, `f357-released-grid-${width}`);
      }
      await employee.setViewportSize({ width: 1280, height: 800 });
      consumers.releasedGrid = seen; row.cards = (await readSummaries(employee, gridSelector)).length;
    });

    await check('AC1: a failed image in the grid shows the placeholder text', async (row) => {
      const cards = await readSummaries(employee, gridSelector);
      const target = cards.find((card) => card.img);
      if (!target) {
        assert.equal(cards[0].placeholder, 'No image for this car yet', 'A real car without media already shows the placeholder');
        row.note = 'No grid car has an image, so the real missing media is the proof.'; return;
      }
      await withImageBlocked(employee, target.img.src, async () => {
        await employee.reload({ waitUntil: 'domcontentloaded' });
        await employee.locator('.gcsp-stock-grid gcsp-vehicle-card').first().waitFor();
        for (const [width, height] of sizes) {
          await employee.setViewportSize({ width, height });
          await employee.locator(`.gcsp-stock-grid [data-member-id="${target.memberId}"]`).scrollIntoViewIfNeeded();
          await until(async () => { const now = (await readSummaries(employee, gridSelector)).find((card) => card.memberId === target.memberId);
            return now && !now.img && now.placeholder; }, `${width}: the failed image falls back to the placeholder`);
          const now = (await readSummaries(employee, gridSelector)).find((card) => card.memberId === target.memberId);
          assert.equal(now.placeholder, 'No image for this car yet', `${width}: the existing placeholder text`);
          assert.equal(await fits(employee), true, `${width}: the placeholder card fits`);
          await suite.screenshot(employee, `f357-released-grid-missing-${width}`);
        }
      });
      await employee.setViewportSize({ width: 1280, height: 800 });
    });

    await check('AC1/AC2/AC3: Released cars detail uses the full summary', async (row, consumers) => {
      await openStock();
      const opener = employee.locator('.gcsp-stock-grid gcsp-vehicle-card [data-details-id]').first();
      const id = await opener.getAttribute('data-details-id'); const decision = decisions.get(id); assert.ok(decision, 'The opened car is in the stock response');
      await opener.click();
      await employee.locator('section.gcsp-stock-detail gcsp-car-summary').waitFor();
      assert.equal(await employee.locator('section.gcsp-stock-detail [data-detail-heading]').count(), 1, 'One detail heading takes focus');
      consumers.releasedDetail = await checkConsumer(suite, employee, { key: 'released-detail', selector: 'section.gcsp-stock-detail gcsp-car-summary', size: 'full', level: 2,
        name: named(decision), points: termsOf(decision.terms), status: '', number: decision.orderNumber, image: 'either' });
      await employee.getByRole('button', { name: 'Back to released cars', exact: true }).click();
      await employee.locator('.gcsp-stock-grid gcsp-vehicle-card').first().waitFor();
    });

    let car; let claim;
    await check('AC1/AC2/AC3: manual review uses the full summary with the reserved car', async (row, consumers) => {
      const card = employee.locator('.gcsp-stock-grid gcsp-vehicle-card').filter({ has: employee.locator('[data-review-id]:enabled') }).first();
      await card.waitFor();
      const orderUuid = await card.locator('[data-review-id]').getAttribute('data-review-id');
      const decision = decisions.get(orderUuid); assert.ok(decision, 'The reserved car is in the stock response'); car = decision;
      const claimed = employee.waitForResponse((res) => res.request().method() === 'POST' && new URL(res.url()).pathname.endsWith('/manual/claim'));
      await card.locator('[data-review-id]').click();
      await employee.waitForURL((url) => url.pathname === '/gcsp/manual/review');
      assert.equal((await claimed).status(), 200, 'The actual claim is acquired');
      await until(async () => await employee.locator('.manual-review').getAttribute('aria-busy') !== 'true', 'Held handover reads settle');
      const resume = employee.getByRole('button', { name: 'Continue reviewing this selection', exact: true });
      if (await resume.isVisible()) await resume.click();
      await until(() => employee.getByRole('button', { name: 'Change your details', exact: true }).isEnabled(), 'Review details are enabled');
      claim = good(await suite.call(employee, 'GET', '/manual/claim'), 'Actual claim readback');
      assert.equal(claim.quote.facts.facts.display.name?.trim(), named(decision), 'The pinned quote carries the stock name');
      assert.deepEqual(termsOf(claim.quote.terms), termsOf(decision.terms), 'The pinned quote carries the stock points and allowance');
      consumers.manualReview = await checkConsumer(suite, employee, { key: 'manual-review', selector: 'section.manual-vehicle gcsp-car-summary', size: 'full', level: 2,
        name: named(decision), points: termsOf(claim.quote.terms), status: '', number: decision.orderNumber, image: 'strict' });
    });

    await check('AC1/AC2/AC3: order summary uses the full summary and no order is submitted', async (row, consumers) => {
      const submits = []; employee.on('request', (request) => { if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/manual/order')) submits.push(request.url()); });
      const reviewed = employee.waitForResponse((res) => res.request().method() === 'POST' && new URL(res.url()).pathname.endsWith('/manual/claim/review'));
      await employee.getByRole('button', { name: 'Continue to order review', exact: true }).click();
      assert.equal((await reviewed).status(), 200, 'The actual order review begins');
      await employee.getByRole('heading', { name: 'Review your order', exact: true, level: 1 }).waitFor();
      await until(async () => await employee.locator('.manual-summary').getAttribute('aria-busy') !== 'true', 'Summary reads settle');
      const summary = good(await suite.call(employee, 'GET', '/manual/claim'), 'Actual claim in order review');
      assert.equal(summary.hold.phase, 'order-review'); assert.equal(summary.quote.orderUuid, car.orderUuid);
      consumers.manualSummary = await checkConsumer(suite, employee, { key: 'manual-summary', selector: 'section.manual-vehicle gcsp-car-summary', size: 'full', level: 2,
        name: named(car), points: termsOf(summary.quote.terms), status: '', number: car.orderNumber, image: 'strict' });
      assert.deepEqual(submits, [], 'No order is submitted');
    });
    assert.deepEqual(suite.receipt.consoleErrors, [], 'No app runtime errors in the checked flow');
    assert.ok(stage(suite).groups.every((group) => group.state === 'passed')); suite.receipt.checks.f357 = true;
  } catch (error) {
    suite.receipt.failure ??= { name: error.name, message: error.message.slice(0, 1000) }; throw error;
  }
});

test('FUCQ-357: Activity, Account home and Order progress use the shared car summary', { timeout: 540000 }, async (t) => {
  const suite = await startComposition({ caseId: 'f357-order' }); t.after(() => suite.close());
  const check = groups(suite, 'activity-account-orders');
  try {
    const employee = await suite.newPage('employee', 'demo-paula', 'account');
    const presenter = await suite.newPage('presenter', 'demo-presenter', 'presenter');
    const state = await suite.releaseMainOffer(employee, presenter);
    const quote = state.projection.quote;
    const offerName = quote.facts.display.name.trim();
    const accountReady = async (buddy) => {
      await employee.locator('.gcsp-feature gcsp-car-summary, .order-preview gcsp-car-summary').first().waitFor();
      await employee.locator(`.gcsp-buddy-tile[data-state="${buddy}"]`).waitFor();
      await until(async () => await employee.getByText('Reading your offers and orders…', { exact: true }).count() === 0, 'Account preview reads settle');
    };
    const openActivity = async () => {
      await employee.goto(`${suite.origins.web}/gcsp/activity`, { waitUntil: 'domcontentloaded' });
      await employee.locator('section.activity-offer gcsp-car-summary').waitFor();
    };

    await check('AC1/AC2/AC3: Activity draws the held offer with the full summary and its status', async (row, consumers) => {
      await openActivity();
      assert.equal((await employee.locator('#activity-offer-heading').innerText()).trim(), 'Your buddy found a car');
      const read = good(await suite.call(employee, 'GET', '/activity'), 'Actual activity'); assert.equal(read.currentOffer.state, 'active');
      consumers.activityHeld = await checkConsumer(suite, employee, { key: 'activity-held', selector: 'section.activity-offer gcsp-car-summary', size: 'full', level: 3,
        name: offerName, points: undefined, status: 'Waiting for you', image: 'either' });
    });

    await check('AC1: a failed image in Activity shows the placeholder text', async (row) => {
      const [now] = await readSummaries(employee, 'section.activity-offer gcsp-car-summary');
      if (!now.img) { assert.equal(now.placeholder, 'No image for this car yet'); row.note = 'The Activity offer has no approved image, so the real missing media is the proof.'; return; }
      await withImageBlocked(employee, now.img.src, async () => {
        await employee.reload({ waitUntil: 'domcontentloaded' });
        await employee.locator('section.activity-offer gcsp-car-summary').waitFor();
        for (const [width, height] of sizes) {
          await employee.setViewportSize({ width, height });
          await until(async () => { const [s] = await readSummaries(employee, 'section.activity-offer gcsp-car-summary'); return !s.img && s.placeholder === 'No image for this car yet'; },
            `${width}: the failed Activity image shows the placeholder`);
          assert.equal(await fits(employee), true, `${width}: fits`); await suite.screenshot(employee, `f357-activity-missing-${width}`);
        }
      });
      await employee.setViewportSize({ width: 1280, height: 800 });
    });

    await check('AC1/AC2/AC3: Account home draws the current car and the held offer drawer with the full summary', async (row, consumers) => {
      await employee.goto(`${suite.origins.web}/gcsp/account`, { waitUntil: 'domcontentloaded' }); await accountReady('active');
      assert.equal(await employee.locator('.order-preview').count(), 0, 'No new-car preview before an order exists');
      const account = good(await suite.call(employee, 'GET', '/manual/account'), 'Actual account');
      const current = (account.contracts ?? [account.currentContract].filter(Boolean))[0];
      consumers.accountCurrent = await checkConsumer(suite, employee, { key: 'account-current', selector: '.gcsp-feature gcsp-car-summary', size: 'full', level: 2, count: 'any',
        name: current?.model?.trim() || 'Your current car', kicker: 'Current car', points: undefined, status: '', image: 'either' });
      const open = employee.locator('.gcsp-buddy-tile').getByRole('button', { name: 'View held offer', exact: true });
      await open.click(); const dialog = employee.getByRole('dialog', { name: 'Your held offer', exact: true }); await dialog.waitFor();
      consumers.accountHeldOffer = await checkConsumer(suite, employee, { key: 'account-held-offer', selector: 'gcsp-activity-offer gcsp-car-summary', size: 'full', level: 4,
        name: offerName, points: undefined, status: /^Respond by .+/, image: 'either' });
      await employee.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
    });

    await check('AC3: the pending offer keeps the decision layout with the same points phrase', async () => {
      await employee.goto(`${suite.origins.web}/gcsp/offers/${encodeURIComponent(state.offer.offerRef.offerId)}`, { waitUntil: 'domcontentloaded' });
      await employee.locator('.gcsp-vehicle-focused').waitFor();
      const want = phrase(termsOf(quote.terms).points, termsOf(quote.terms).allowance);
      for (const [width, height] of sizes) {
        await employee.setViewportSize({ width, height });
        const read = await employee.locator('.gcsp-vehicle-focused').evaluate((card) => {
          const norm = (text) => (text ?? '').replace(/\s+/g, ' ').trim();
          return { name: norm(card.querySelector('.vm-card-name')?.textContent), points: norm(card.querySelector('.vm-card-terms .gcsp-points')?.textContent),
            standing: [...card.querySelectorAll('.vm-card-terms .vm-specs')].map((node) => norm(node.textContent)) };
        });
        assert.equal(read.name, offerName, `${width}: offer name`); assert.equal(read.points, want.points, `${width}: offer points`);
        assert.ok(read.standing.includes(want.standing), `${width}: offer allowance line ${want.standing}, saw ${read.standing.join(' | ')}`);
        assert.match(want.standing, knownStanding, `${width}: the one points phrase`);
        assert.equal(await fits(employee), true, `${width}: the offer fits`); await suite.screenshot(employee, `f357-offer-pending-${width}`);
      }
      await employee.setViewportSize({ width: 1280, height: 800 });
    });

    await acceptOffer(suite, employee, state);
    await employee.getByRole('heading', { name: 'Offer accepted', exact: true }).waitFor();
    const progress = good(await suite.call(employee, 'GET', '/orders/progress/all'), 'Actual orders');
    const order = progress.orders.find((entry) => entry.orderUuid === state.offer.orderUuid); assert.ok(order, 'The accepted order is listed');
    const selected = good(await suite.call(employee, 'GET', '/manual/order'), 'Actual selected order');
    const display = selected.selection.stock.facts.display; const orderNumber = order.source?.orderNumber ?? null;

    await check('AC1/AC3: Activity shows the accepted offer status', async (row, consumers) => {
      await until(async () => good(await suite.call(employee, 'GET', '/activity'), 'Actual activity').currentOffer?.state === 'accepted', 'The offer reads accepted');
      await openActivity();
      consumers.activityAccepted = await checkConsumer(suite, employee, { key: 'activity-accepted', selector: 'section.activity-offer gcsp-car-summary', size: 'full', level: 3,
        name: offerName, points: undefined, status: 'Accepted', image: 'either' });
    });

    await check('AC1/AC2/AC3: Account home draws Your new car with the full summary, step status and car order number', async (row, consumers) => {
      await employee.goto(`${suite.origins.web}/gcsp/account`, { waitUntil: 'domcontentloaded' });
      await employee.locator('.order-preview gcsp-car-summary').waitFor(); await accountReady('finished');
      const title = order.outcome === 'declined' ? 'Your order was declined' : order.outcome === 'handed-over' ? 'Your car has been handed over' : 'Your new car';
      consumers.accountNewCar = await checkConsumer(suite, employee, { key: 'account-new-car', selector: '.order-preview gcsp-car-summary', size: 'full', level: 2,
        name: display.name.trim(), kicker: title, points: undefined, status: order.currentStage ? `Current step: ${words(order.currentStage)}.` : '',
        number: orderNumber, requireNumber: Boolean(orderNumber), image: 'either' });
    });

    await check('AC1/AC2/AC3: Order progress uses the full summary with the supplied name, image and car order number', async (row, consumers) => {
      await employee.goto(`${suite.origins.web}/gcsp/orders`, { waitUntil: 'domcontentloaded' });
      await employee.locator('.gcsp-stage-list').waitFor();
      await until(async () => await employee.locator('.order-sections[aria-busy="true"]').count() === 0, 'Orders reads settle');
      assert.match(display.photo ?? '', /^(https:\/\/|\/(?!\/))/, 'The accepted order supplies a usable image');
      consumers.orderProgress = await checkConsumer(suite, employee, { key: 'order-progress', selector: '.order-summary gcsp-car-summary', size: 'full', level: 2,
        name: display.name.trim(), kicker: 'Your order', points: undefined, status: '', number: orderNumber, requireNumber: Boolean(orderNumber),
        image: 'strict', imageAttr: display.photo });
    });

    await check('AC1: a failed image on Order progress shows the placeholder text', async () => {
      const [now] = await readSummaries(employee, '.order-summary gcsp-car-summary');
      await withImageBlocked(employee, now.img.src, async () => {
        await employee.reload({ waitUntil: 'domcontentloaded' });
        await employee.locator('.order-summary gcsp-car-summary').waitFor();
        for (const [width, height] of sizes) {
          await employee.setViewportSize({ width, height });
          await until(async () => { const [s] = await readSummaries(employee, '.order-summary gcsp-car-summary'); return !s.img && s.placeholder === 'No image available for this car'; },
            `${width}: the failed Orders image shows the placeholder`);
          assert.equal(await fits(employee), true, `${width}: fits`); await suite.screenshot(employee, `f357-order-progress-missing-${width}`);
        }
      });
      await employee.setViewportSize({ width: 1280, height: 800 });
    });
    assert.deepEqual(suite.receipt.consoleErrors, [], 'No app runtime errors in the checked flow');
    assert.ok(stage(suite).groups.every((group) => group.state === 'passed')); suite.receipt.checks['f357-order'] = true;
  } catch (error) {
    suite.receipt.failure ??= { name: error.name, message: error.message.slice(0, 1000) }; throw error;
  }
});

test('FUCQ-357: the offer card uses the compact summary when ordering refuses the selection', { timeout: 540000 }, async (t) => {
  const suite = await startComposition({ caseId: 'f357-offer', ordering: 'rejected' }); t.after(() => suite.close());
  const check = groups(suite, 'offer-card');
  try {
    const employee = await suite.newPage('employee', 'demo-paula', 'account');
    const presenter = await suite.newPage('presenter', 'demo-presenter', 'presenter');
    const state = await suite.releaseMainOffer(employee, presenter);
    const quote = state.projection.quote;
    await acceptOffer(suite, employee, state);
    await employee.getByRole('heading', { name: 'Your selection was not sent to ordering', exact: true }).waitFor();
    await check('AC1/AC2/AC3: the offer card draws the compact summary with the exact points phrase and car order number', async (row, consumers) => {
      assert.equal(await employee.locator('gcsp-vehicle-decision').count(), 0, 'A refused offer has no decision layout');
      consumers.offerCard = await checkConsumer(suite, employee, { key: 'offer-card', selector: 'section[aria-label="The offered car"] gcsp-car-summary', size: 'compact', level: 2,
        name: quote.facts.display.name.trim(), points: termsOf(quote.terms), status: '', number: quote.orderNumber ?? null, requireNumber: Boolean(quote.orderNumber), image: 'either' });
    });
    assert.deepEqual(suite.receipt.consoleErrors, [], 'No app runtime errors in the checked flow');
    assert.ok(stage(suite).groups.every((group) => group.state === 'passed')); suite.receipt.checks['f357-offer'] = true;
  } catch (error) {
    suite.receipt.failure ??= { name: error.name, message: error.message.slice(0, 1000) }; throw error;
  }
});

test('FUCQ-357: Account home delivered car', {
  skip: 'The delivered car needs a handed-over order (approvals, documents, handover booking and outcome), which only the F556 lifecycle reaches and which no public presenter action here completes; the account component spec covers its summary.',
}, () => {});
