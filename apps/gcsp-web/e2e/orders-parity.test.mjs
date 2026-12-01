import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, showAdvanced, startComposition } from './composition.mjs';

const policy = JSON.parse(readFileSync(path.join(ROOT, 'server/gcsp/policy/seed-v1.json'), 'utf8'));
const assumption = (key) => {
  const row = policy.assumptions.find((entry) => entry.key === key); assert.ok(row, key); return row.value;
};
const confirmationSeconds = assumption('lifecycle.appointments.confirmation.v1').confirmDelaySeconds;
const noShowSeconds = assumption('lifecycle.appointments.outcomeTiming.v1').noShowAfterSlotStartSeconds;
const returnOutcomeSeconds = assumption('lifecycle.return.outcome.v1').delaySecondsAfterSlotEnd;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, message, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { if (await check()) return; await delay(150); }
  assert.fail(message);
}
const good = (response, label) => {
  assert.equal(response.status, 200, label); assert.equal(response.body.status, 'ok', label); return response.body.value;
};
const nodeGood = (response, label) => { assert.equal(response.status, 'ok', label); return response.value; };
const query = (orderUuid) => `?orderUuid=${encodeURIComponent(orderUuid)}`;
const posts = (suite, suffix) => suite.receipt.requests.filter((row) => row.method === 'POST' && row.path.endsWith(suffix));
const normalize = (value) => value.replace(/\s+/g, ' ').trim();

async function read(suite, actor, route, label = route) {
  const response = await suite.call(actor, 'GET', route);
  suite.receipt.orders.reads.push({ label, response });
  return good(response, label);
}
async function command(suite, actor, route, body) {
  const response = await suite.call(actor, 'POST', route, body);
  suite.receipt.orders.commands.push({ route, body, response });
  return good(response, route);
}
async function snapshot(suite, employee, orderUuid, label) {
  const out = {};
  for (const [key, route] of Object.entries({ stages: '/orders/progress', appointment: '/appointments', returnPlan: '/return-plan' })) {
    out[key] = await read(suite, employee, route + query(orderUuid), `${label}: ${key}`);
    assert.equal(out[key].orderUuid, orderUuid, `${label}: actual ${key} order identity`);
    assert.equal(out[key].runId, suite.receipt.composition.runId, `${label}: actual ${key} run identity`);
    assert.equal(out[key].employeeId, suite.input.initialBrief.brief.employeeId, `${label}: owned ${key}`);
  }
  out.documents = await read(suite, employee, '/documents', `${label}: documents`);
  suite.receipt.orders.states[label] = out;
  return out;
}
async function openOrders(suite, page) {
  await page.goto(`${suite.origins.web}/gcsp/orders`, { waitUntil: 'domcontentloaded' });
  await page.locator('.gcsp-stage-list').waitFor();
  await until(async () => await page.locator('.order-sections[aria-busy="true"]').count() === 0, 'Orders reads settle');
}
async function refreshOrders(suite, page) {
  const refresh = page.getByRole('button', { name: 'Refresh status', exact: true });
  await until(() => refresh.isEnabled(), 'Refresh is available after command readback');
  const response = page.waitForResponse((value) => value.request().method() === 'GET'
    && new URL(value.url()).pathname.endsWith('/orders/progress/all'));
  await refresh.click();
  const actual = await response;
  const envelope = { status: actual.status(), body: await actual.json() };
  suite.receipt.orders.reads.push({ label: 'Explicit post-command Refresh status', response: envelope });
  good(envelope, 'Explicit Orders refresh reads the current owned orders');
  await page.locator('.gcsp-stage-list').waitFor();
  await until(async () => await page.locator('.order-sections[aria-busy="true"]').count() === 0,
    'Explicit refresh settles with a fresh projection and clears the previous action result');
}
async function screenshots(suite, page, label, widths = [1280, 390], beforeCapture) {
  const captures = {};
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 1280 ? 800 : width === 375 ? 812 : 844 });
    await beforeCapture?.(width);
    captures[width] = await suite.screenshot(page, `${label}-${width}`, { fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, `${label}: no horizontal overflow at ${width}`);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  return captures;
}
async function vehicleSummary(page, display, { nameSelector, imageSelector, readImage }) {
  assert.equal(typeof display.name, 'string'); assert.ok(display.name.trim(), 'The selected immutable snapshot supplies its name');
  const name = display.name.trim();
  await until(async () => normalize(await page.locator(nameSelector).innerText()) === normalize(name), 'Orders renders the supplied vehicle name');
  const photo = display.photo ?? display.images?.[0]?.src;
  assert.match(photo ?? '', /^(https:\/\/|\/(?!\/))/, 'The Main selected snapshot supplies a usable vehicle image');
  const image = page.locator(imageSelector); await image.waitFor();
  assert.equal(await image.getAttribute('src'), photo, 'The rendered photo is the selected snapshot photo');
  const observed = await readImage(image);
  assert.equal(observed.response.status, 200, 'The displayed vehicle image response succeeds');
  assert.match(observed.response.sha256 ?? '', /^[a-f0-9]{64}$/, 'Actual displayed image bytes are retained as a hash');
  assert.ok(observed.complete && observed.naturalWidth > 0 && observed.naturalHeight > 0
    && observed.renderedWidth > 0 && observed.renderedHeight > 0, 'The supplied image is loaded before capture');
  return { name, image: observed };
}
async function tracker(page, stages) {
  const root = page.locator('.gcsp-stage-tracker');
  assert.equal(await root.count(), 1);
  const actual = await root.locator('.gcsp-stage-list > .gcsp-stage').evaluateAll((rows) => rows.map((row) => ({
    label: row.querySelector('.gcsp-stage-label')?.textContent?.trim(), state: row.className,
    owner: row.querySelector('.gcsp-stage-owner')?.textContent?.trim() ?? '',
    next: row.querySelector('.gcsp-stage-next')?.textContent?.trim() ?? '',
    note: row.querySelector('.gcsp-stage-note')?.textContent?.trim() ?? '',
  })));
  assert.ok(actual.length >= stages.stages.length, 'Canonical tracker retains all actual approval stages');
  const next = actual.filter((row) => row.next);
  assert.equal(next.length, 1, 'Only the current owner supplies the Next line');
  assert.ok(next[0].owner, 'The current step has an owner');
  assert.ok(next[0].next.startsWith('Next: '));
  if (stages.blocked && stages.stages.some((row) => row.stage === stages.currentStage && row.state === 'pending')) {
    assert.ok(actual.some((row) => row.note === stages.blocked.reason && row.state.includes('is-blocked')));
  }
  return actual;
}
async function acceptOffer(suite, employee, state) {
  await employee.goto(`${suite.origins.web}/gcsp/offers/${encodeURIComponent(state.offer.offerRef.offerId)}`, { waitUntil: 'domcontentloaded' });
  return acceptOnPage(employee, async (response, sent, body) => {
    suite.receipt.orders.acceptance = { status: response.status(), sent, body };
    assert.equal(response.status(), 200); assert.equal(body.status, 'ok');
    assert.equal(sent.runId, suite.receipt.composition.runId);
    assert.equal(sent.decision, 'accept');
    assert.equal(sent.expectedOfferVersion, state.projection.offerVersion);
    assert.equal(sent.expectedHoldVersion, state.projection.holdVersion);
    assert.equal(sent.expectedQuoteVersion, state.projection.quote.revisions.quote);
  });
}
async function acceptOnPage(page, observed) {
  await page.getByRole('button', { name: 'Review & accept', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Accept your offer', exact: true });
  await dialog.waitFor();
  const mileage = dialog.getByLabel('Expected return mileage (miles)', { exact: true });
  await mileage.fill('5400'); await mileage.press('Tab');
  const checkboxes = dialog.getByRole('checkbox');
  assert.ok(await checkboxes.count() > 0, 'The actual offer supplies declarations');
  for (let index = 0; index < await checkboxes.count(); index++) {
    await checkboxes.nth(index).focus(); await page.keyboard.press('Space');
    assert.equal(await checkboxes.nth(index).isChecked(), true);
  }
  const confirm = dialog.getByRole('button', { name: 'Accept offer', exact: true });
  await until(() => confirm.isEnabled(), 'Explicit offer confirmation enables');
  const response = page.waitForResponse((value) => value.request().method() === 'POST' && new URL(value.url()).pathname.endsWith('/decision'));
  await confirm.click();
  const actual = await response; const body = await actual.json();
  await observed(actual, actual.request().postDataJSON(), body);
}
async function tick(suite, presenter, to) {
  const before = await read(suite, presenter, '/presenter/clock');
  if (to) {
    assert.ok(Date.parse(to) > Date.parse(before.now));
    await command(suite, presenter, '/presenter/clock/advance', { commandId: randomUUID(), expectedClockVersion: before.clockVersion, to });
  }
  const clock = await read(suite, presenter, '/presenter/clock');
  await command(suite, presenter, '/presenter/clock/tick', { tickId: randomUUID(), expectedClockVersion: clock.clockVersion });
  return read(suite, presenter, '/presenter/clock');
}
async function reviewedAction(suite, page, locator, title, suffix, expected) {
  const before = posts(suite, suffix).length;
  await locator.focus();
  assert.equal(await locator.evaluate((node) => node === document.activeElement), true);
  await page.keyboard.press('Enter');
  const review = page.locator('.order-review'); await review.waitFor();
  assert.equal(normalize(await review.locator('h2').innerText()), title);
  assert.equal(posts(suite, suffix).length, before, 'Keyboard selection prepares a review without writing');
  const response = page.waitForResponse((value) => value.request().method() === 'POST' && new URL(value.url()).pathname.endsWith(suffix));
  await review.getByRole('button', { name: 'Confirm', exact: true }).click();
  const actual = await response; const sent = actual.request().postDataJSON(); const body = await actual.json();
  suite.receipt.orders.uiCommands.push({ suffix, status: actual.status(), sent, body });
  assert.equal(actual.status(), 200); assert.equal(body.status, 'ok');
  for (const [key, value] of Object.entries(expected)) assert.equal(sent[key], value, `Reviewed command preserves ${key}`);
  assert.ok(sent.commandId); assert.equal(posts(suite, suffix).length, before + 1, 'One explicit confirmation sends one command');
  await until(async () => await page.locator('.order-sections[aria-busy="true"]').count() === 0, 'Command readback settles');
  await refreshOrders(suite, page);
  return body.value;
}
async function documentTasks(suite, employee, orderUuid, state) {
  const doc = state.documents.orders.find((row) => row.orderUuid === orderUuid);
  assert.ok(doc?.tasks.length, 'Real lifecycle opens employee tasks');
  const checklist = employee.locator('section.gcsp-task-list'); await checklist.waitFor();
  const groups = [{ heading: 'Your tasks', items: doc.tasks },
    { heading: 'Being handled by others', items: doc.items.filter((item) => item.owner !== 'employee') }].filter((group) => group.items.length);
  assert.deepEqual(await checklist.locator('.gcsp-task-group-heading').allTextContents(), groups.map((group) => group.heading));
  for (const group of groups) {
    const rendered = checklist.locator('.gcsp-task-group').filter({ has: employee.getByRole('heading', { name: group.heading, exact: true }) });
    assert.equal(await rendered.locator('.gcsp-task').count(), group.items.length, 'Only the actual source group rows are required');
    for (const item of group.items) {
      const row = rendered.locator('.gcsp-task').filter({ has: employee.locator('.gcsp-task-label', { hasText: item.label }) });
      assert.equal(await row.count(), 1, `Real grouped item ${item.itemId} appears once`);
      const statuses = { 'not-started': 'Not started', 'waiting-for-employee': 'Waiting for you', 'in-progress': 'In progress', complete: 'Complete', failed: 'Failed' };
      const tone = item.status === 'complete' ? 'done' : item.status === 'failed' ? 'failed' : item.overdue === true ? 'overdue' : item.status === 'in-progress' ? 'in-progress' : 'todo';
      assert.ok((await row.getAttribute('class')).split(' ').includes(`is-${tone}`), `Actual ${item.itemId} tone`);
      if (statuses[item.status]) assert.ok((await row.innerText()).includes(statuses[item.status]), `Actual ${item.itemId} status`);
      if (item.status !== 'complete' && item.dueAt) assert.match(await row.innerText(), /Due /);
    }
  }
  assert.match(await checklist.innerText(), /Acknowledgement, not a signature/);
  suite.receipt.orders.taskSurface = await checklist.innerText();
  for (const task of doc.tasks.filter((row) => row.actionable && row.status === 'waiting-for-employee')) {
    const current = await read(suite, employee, '/documents', 'Before task acknowledgement');
    const currentDoc = current.orders.find((row) => row.orderUuid === orderUuid);
    const mine = checklist.locator('.gcsp-task-group').filter({ has: employee.getByRole('heading', { name: 'Your tasks', exact: true }) });
    const row = mine.locator('.gcsp-task').filter({ has: employee.locator('.gcsp-task-label', { hasText: task.label }) });
    await reviewedAction(suite, employee, row.getByRole('button', { name: task.action, exact: true }), 'Acknowledge this task?', '/documents/tasks/acknowledge',
      { orderUuid, itemId: task.itemId, expectedDocumentsRevision: currentDoc.documentsRevision });
    const after = await read(suite, employee, '/documents', 'Acknowledged task readback');
    assert.equal(after.orders.find((entry) => entry.orderUuid === orderUuid).tasks.find((entry) => entry.itemId === task.itemId).status, 'complete');
  }
}

// FUCQ-627: starts a journey through Advanced > Scenario > Reset scenario, then returns the console to Basic.
async function startJourney(suite, presenter, scenarioId) {
  const before = (await suite.call(presenter, 'GET', '/presenter/controls')).body.value;
  await showAdvanced(presenter);
  await presenter.getByRole('combobox', { name: 'Scenario', exact: true }).selectOption(scenarioId);
  await presenter.getByRole('button', { name: 'Reset scenario', exact: true }).click();
  await presenter.getByRole('button', { name: 'Confirm reset', exact: true }).click();
  let current;
  await until(async () => {
    const response = await suite.call(presenter, 'GET', '/presenter/scenarios/current');
    current = response.body.value;
    return response.status === 200 && current.runId !== before.runId && current.currentScenario?.scenarioId === scenarioId;
  }, `The selector reset must prepare and activate ${scenarioId}`, 30000);
  const mode = presenter.locator('.gcsp-console-mode');
  if (await mode.getAttribute('aria-pressed') === 'true') await mode.click();
  await until(async () => await mode.getAttribute('aria-pressed') === 'false', 'Presenter returns to Basic after the selector reset');
  return current.runId;
}
// Releases through Advanced Next release (Basic stays "Waiting for preferences" off Main), then Paula accepts in Angular.
async function releaseAndAccept(suite, employee, presenter, runId) {
  await showAdvanced(presenter);
  const before = (await read(suite, presenter, '/presenter/controls')).clockVersion;
  const release = presenter.getByRole('button', { name: 'Next release', exact: true });
  await until(() => release.isEnabled(), 'Advanced Next release is available on the journey', 30000);
  await release.click();
  await until(async () => (await read(suite, presenter, '/presenter/controls')).clockVersion > before, 'The public Next release completes', 30000);
  let offer;
  await until(async () => {
    const activity = await suite.call(employee, 'GET', '/activity');
    offer = activity.body.value?.currentOffer;
    return activity.status === 200 && offer?.state === 'active';
  }, 'The actual release produces an active offer for Paula', 30000);
  const projection = await read(suite, employee, `/offers/${encodeURIComponent(offer.offerRef.offerId)}`, 'Actual journey offer');
  await employee.goto(`${suite.origins.web}/gcsp/offers/${encodeURIComponent(offer.offerRef.offerId)}`, { waitUntil: 'domcontentloaded' });
  await acceptOnPage(employee, async (response, sent, body) => {
    suite.receipt.orders.acceptance = { status: response.status(), sent, body };
    assert.equal(response.status(), 200); assert.equal(body.status, 'ok');
    assert.equal(sent.runId, runId); assert.equal(sent.decision, 'accept');
    assert.equal(sent.expectedOfferVersion, projection.offerVersion);
  });
  assert.equal(posts(suite, '/decision').length, 1);
  return offer.orderUuid;
}
// Real approval ticks until the actual order leaves in-progress, with the blocked variant's bound.
async function approveByTicks(suite, employee, presenter, orderUuid, runId, label) {
  const route = '/orders/progress' + query(orderUuid);
  let stages = await read(suite, employee, route, `Initial ${label} order`);
  const ticks = Object.values(assumption('lifecycle.approval.ticks.v1')).reduce((total, value) => total + value, 0) + stages.stageList.length;
  for (let count = 0; count < ticks && stages.outcome === 'in-progress'; count++) {
    const clock = await tick(suite, presenter);
    await command(suite, presenter, '/presenter/approvals/ticks', {
      commandId: randomUUID(), tickId: randomUUID(), now: clock.now, clockVersion: Number(clock.clockVersion),
    });
    stages = await read(suite, employee, route, `${label} approval tick ${count + 1}`);
  }
  suite.receipt.orders.states[label] = stages;
  assert.equal(stages.orderUuid, orderUuid); assert.equal(stages.runId, runId);
  assert.equal(stages.employeeId, suite.input.initialBrief.brief.employeeId);
  return stages;
}
async function reachableByKeyboard(page, link) {
  await link.focus();
  assert.equal(await link.evaluate((node) => node === document.activeElement), true, 'The help link is keyboard focusable');
}

test('FUCQ-556: real Orders tracker, tasks, handover keyboard booking and missed-attempt rebooking', { timeout: 300000 }, async () => {
  const suite = await startComposition({ caseId: 'f556' });
  suite.receipt.orders = { reads: [], commands: [], uiCommands: [], states: {}, pairs: {}, uncovered: [
    { state: 'human-reviewed parity', reason: 'Captured same-state pairs require a human verdict; browser assertions cannot provide it.' },
  ] };
  try {
    const employee = await suite.newPage('employee', 'demo-paula', 'account');
    const presenter = await suite.newPage('presenter', 'demo-presenter', 'presenter');
    const greg = await suite.newPage('greg', 'demo-greg', '');
    const state = await suite.releaseMainOffer(employee, presenter);
    await acceptOffer(suite, employee, state);
    assert.equal(posts(suite, '/decision').length, 1);
    const orderUuid = state.offer.orderUuid;
    const early = await snapshot(suite, employee, orderUuid, 'accepted');
    await openOrders(suite, employee);
    suite.receipt.orders.states.accepted.tracker = await tracker(employee, early.stages);
    assert.ok(early.stages.nextStep);
    assert.equal(suite.receipt.orders.states.accepted.tracker.find((row) => row.next)?.next, `Next: ${early.stages.nextStep}`);
    if (early.stages.source?.orderReference) assert.ok((await employee.locator('.orders-screen').innerText()).includes(early.stages.source.orderReference));
    assert.match(await employee.locator('.orders-screen').innerText(), /Handover times open once your order is sent to ordering/);
    let current = early;
    const approvalTicks = Object.values(assumption('lifecycle.approval.ticks.v1')).reduce((total, value) => total + value, 0);
    const progressionTicks = approvalTicks + early.stages.stageList.length;
    for (let count = 0; count < progressionTicks && current.stages.outcome !== 'sent-to-ordering'; count++) {
      await tick(suite, presenter);
      current = await snapshot(suite, employee, orderUuid, `approval-tick-${count + 1}`);
    }
    assert.equal(current.stages.outcome, 'sent-to-ordering', 'Actual approvals progress to ordering');
    await openOrders(suite, employee); await tracker(employee, current.stages);
    const orderingClock = await read(suite, presenter, '/presenter/clock', 'Actual ordering pair clock');
    const savedQuote = suite.readOfferPersistence(state.offer).quote;
    assert.equal(savedQuote.order_uuid, orderUuid); assert.equal(savedQuote.run_id, suite.receipt.composition.runId);
    const selected = await read(suite, employee, '/manual/order', 'FUCQ-593 actual selected vehicle snapshot');
    assert.equal(selected.selection.orderUuid, orderUuid); assert.equal(selected.selection.stock.orderUuid, orderUuid);
    assert.equal(selected.selection.quoteId, savedQuote.quote_id);
    const savedDisplay = savedQuote.quote.snapshot.display;
    const selectedDisplay = selected.selection.stock.facts.display;
    assert.equal(selectedDisplay.name, savedDisplay.name, 'The read projection retains the immutable accepted name');
    assert.equal(selectedDisplay.photo, savedDisplay.photo, 'The read projection retains the immutable accepted photo');
    assert.ok(!('quote' in selected.selection) && !('reviewDetails' in selected.selection), 'The display read does not expose the saved quote or review details');
    suite.receipt.orders.vehicleSummary = { orderUuid, quoteId: savedQuote.quote_id,
      immutableQuoteDisplay: savedDisplay, angular: {}, node: {} };
    suite.receipt.orders.pairs.ordering = { angular: await screenshots(suite, employee, 'angular-ordering', [1280, 390], async (width) => {
      suite.receipt.orders.vehicleSummary.angular[width] = await vehicleSummary(employee, selectedDisplay, {
        nameSelector: '#order-summary-title', imageSelector: '.order-media img', readImage: (image) => suite.readImage(employee, image) });
    }) };
    const replay = await suite.visitFrozenNode({ ...suite.receipt.offer, hold: state.hold, clock: state.clock, finalAccount: state.account }, async (source) => {
      await source.page.goto(`${source.origin}/gcsp-offer.html?offerId=${encodeURIComponent(source.offer.offerRef.offerId)}&runId=${encodeURIComponent(source.control.runId)}`, { waitUntil: 'domcontentloaded' });
      await acceptOnPage(source.page, async (response, sent, body) => {
        source.receipt.ordersAcceptance = { status: response.status(), sent, body };
        assert.equal(response.status(), 200); assert.equal(body.status, 'ok');
      });
      source.receipt.orderingTicks = [];
      const ticks = suite.receipt.orders.commands.filter((row) => row.route === '/presenter/clock/tick');
      for (const tick of ticks) {
        const clock = nodeGood(await source.runtime.clock.now(source.control), 'Frozen clock before lifecycle tick');
        const input = { eventId: tick.body.tickId, expectedClockVersion: String(clock.clockVersion),
          inputDigest: createHash('sha256').update(JSON.stringify(tick.body)).digest('hex') };
        const result = await source.runtime.clock.tick(source.control, input);
        source.receipt.orderingTicks.push({ input, result });
        nodeGood(result, 'Frozen public lifecycle clock tick');
      }
      const actual = await source.runtime.lifecycle.read(source.employee, { orderUuid });
      source.receipt.ordersAtOrdering = actual;
      source.receipt.ordersClock = await source.runtime.clock.now(source.control);
      const sourceClock = nodeGood(source.receipt.ordersClock, 'Frozen ordering clock');
      assert.equal(sourceClock.now, orderingClock.now); assert.equal(String(sourceClock.clockVersion), String(orderingClock.clockVersion));
      const stages = nodeGood(actual, 'Frozen actual ordering state');
      assert.equal(stages.orderUuid, current.stages.orderUuid); assert.equal(stages.runId, current.stages.runId);
      assert.deepEqual(stages.stages.map(({ stage, state }) => ({ stage, state })), current.stages.stages.map(({ stage, state }) => ({ stage, state })), 'Actual Node and Java sent-to-ordering approval states agree');
      assert.equal(stages.currentStage, current.stages.currentStage); assert.equal(stages.outcome, current.stages.outcome);
      const vehicleResponse = source.page.waitForResponse((response) => response.request().method() === 'GET'
        && new URL(response.url()).pathname.endsWith('/manual/order'));
      await source.page.goto(`${source.origin}/gcsp-order-progress-live.html?orderUuid=${encodeURIComponent(orderUuid)}`, { waitUntil: 'domcontentloaded' });
      await source.page.locator('.gcsp-stage-list').waitFor();
      source.receipt.ordersTracker = await tracker(source.page, stages);
      source.receipt.ordersDocuments = await source.runtime.documents.readItems(source.employee);
      source.receipt.ordersAppointment = await source.runtime.appointments.read(source.employee, { orderUuid });
      const nodeDocuments = nodeGood(source.receipt.ordersDocuments, 'Frozen actual document tasks');
      const nodeAppointment = nodeGood(source.receipt.ordersAppointment, 'Frozen offered handover slots');
      const document = nodeDocuments.orders.find((row) => row.orderUuid === orderUuid);
      const javaDocument = current.documents.orders.find((row) => row.orderUuid === orderUuid);
      assert.ok(document && javaDocument);
      // Both raw responses are retained above; Instant.toString() and Date.toISOString() differ only in fractional-zero formatting.
      const itemFacts = (rows) => rows.map(({ itemId, owner, status, dueAt }) => ({ itemId, owner, status,
        dueAt: typeof dueAt === 'string' ? new Date(dueAt).toISOString() : dueAt }));
      assert.deepEqual(itemFacts(document.items), itemFacts(javaDocument.items), 'Same actual ordering document state on both engines');
      assert.equal(nodeAppointment.state, current.appointment.state);
      assert.deepEqual(nodeAppointment.offeredSlots, current.appointment.offeredSlots, 'Same actual offered handover choices on both engines');
      await source.page.locator('section.gcsp-task-list').waitFor();
      assert.ok(await source.page.locator('ul.gcsp-slot-picker button').count() > 0);
      const immutableOrder = nodeGood(await source.runtime.manualOrder.readOrder(source.employee), 'Frozen immutable selected vehicle snapshot');
      const actualVehicleResponse = await vehicleResponse;
      assert.equal(actualVehicleResponse.status(), 200);
      const sourceOrder = nodeGood(await actualVehicleResponse.json(), 'Frozen authenticated selected vehicle response used by the page');
      assert.equal(sourceOrder.selection.stock.orderUuid, orderUuid);
      const sourceDisplay = sourceOrder.selection.stock.facts.display;
      assert.equal(sourceDisplay.name, immutableOrder.selection.stock.facts.display.name, 'Frozen HTTP retains the immutable selected name');
      assert.equal(sourceDisplay.name, selectedDisplay.name, 'The actual frozen and Java selected vehicle names agree');
      source.receipt.ordersVehicleDisplay = { orderUuid, immutableDisplay: immutableOrder.selection.stock.facts.display,
        authenticatedResponseDisplay: sourceDisplay,
        imageProjection: 'The frozen HTTP boundary maps the registered retained asset to its image-service route; raw URLs remain distinct.' };
      source.receipt.ordersScreenshots = await screenshots(suite, source.page, 'node-ordering', [1280, 390], async (width) => {
        suite.receipt.orders.vehicleSummary.node[width] = await vehicleSummary(source.page, sourceDisplay, {
          nameSelector: '.gcsp-order-car-name', imageSelector: '.gcsp-order-media img', readImage: (image) => source.images.read(image) });
      });
      suite.receipt.orders.pairs.ordering.node = source.receipt.ordersScreenshots;
      suite.receipt.orders.pairs.ordering.state = { orderUuid, runId: stages.runId, stages: stages.stages, currentStage: stages.currentStage, outcome: stages.outcome, clock: orderingClock };
    });
    assert.notEqual(replay?.state, 'unrun', 'Frozen Node replay is required for the same-state pair');
    await documentTasks(suite, employee, orderUuid, current);
    current = await snapshot(suite, employee, orderUuid, 'documents-acknowledged');
    const slot = current.appointment.offeredSlots[0]; assert.ok(slot?.slotId);
    await reviewedAction(suite, employee, employee.locator('ul.gcsp-slot-picker').first().getByRole('button').first(), 'Request this handover time?', '/appointments/request',
      { orderUuid, slotId: slot.slotId, expectedVersion: current.appointment.version });
    const requested = await read(suite, employee, '/appointments' + query(orderUuid), 'Requested handover readback');
    assert.equal(requested.state, 'requested'); assert.equal(requested.requestedSlot.slotId, slot.slotId); assert.equal(requested.booked, false);
    await tick(suite, presenter, new Date(Date.parse((await read(suite, presenter, '/presenter/clock')).now) + confirmationSeconds * 1000).toISOString());
    const booked = await read(suite, employee, '/appointments' + query(orderUuid), 'Booked handover readback');
    assert.equal(booked.state, 'scheduled'); assert.equal(booked.booked, true); assert.equal(booked.slot.slotId, slot.slotId);
    await openOrders(suite, employee);
    assert.ok(await employee.locator('.gcsp-activity-timeline').count() > 0, 'Actual multiple appointment events use the canonical timeline');
    await screenshots(suite, employee, 'angular-booked');
    const beforeNoShow = await read(suite, presenter, '/presenter/clock', 'Clock before the actual booked handover');
    const availableFrom = Date.parse(booked.slot.start) + noShowSeconds * 1000;
    suite.receipt.orders.noShowTiming = { slot: booked.slot, noShowSeconds, before: beforeNoShow, availableFrom };
    assert.ok(Number.isFinite(availableFrom), 'The actual booked slot and canonical no-show timing define an instant');
    const noShowClock = await tick(suite, presenter, Date.parse(beforeNoShow.now) < availableFrom ? new Date(availableFrom).toISOString() : undefined);
    suite.receipt.orders.noShowTiming.after = noShowClock;
    assert.ok(Date.parse(noShowClock.now) >= availableFrom, 'Greg records the no-show only once the actual booked slot is eligible');
    const atSlot = await read(suite, employee, '/appointments' + query(orderUuid), 'Handover at actual slot start');
    await command(suite, greg, '/appointments/no-show', { commandId: randomUUID(), orderUuid, expectedVersion: atSlot.version });
    const missed = await read(suite, employee, '/appointments' + query(orderUuid), 'Missed handover readback');
    assert.equal(missed.state, 'no-show'); assert.equal(missed.outcome.state, 'no-show');
    await openOrders(suite, employee);
    const next = missed.offeredSlots.find((row) => row.slotId !== slot.slotId); assert.ok(next, 'The actual service offers a fresh handover slot');
    const buttons = employee.locator('ul.gcsp-slot-picker').first().getByRole('button');
    const index = missed.offeredSlots.findIndex((row) => row.slotId === next.slotId);
    await reviewedAction(suite, employee, buttons.nth(index), 'Request this handover time?', '/appointments/request',
      { orderUuid, slotId: next.slotId, expectedVersion: missed.version });
    const rebooked = await read(suite, employee, '/appointments' + query(orderUuid), 'Rebooking retains previous missed attempt');
    assert.equal(rebooked.attempt, 2); assert.equal(rebooked.requestedSlot.slotId, next.slotId);
    assert.ok(rebooked.previousAttempts.some((attempt) => attempt.state === 'no-show' && attempt.slot.slotId === slot.slotId));
    await openOrders(suite, employee);
    assert.match(await employee.locator('.orders-screen').innerText(), /Earlier handover missed/);
    await screenshots(suite, employee, 'angular-rebooked', [1280]);
    await tick(suite, presenter, new Date(Date.parse((await read(suite, presenter, '/presenter/clock')).now) + confirmationSeconds * 1000).toISOString());
    await openOrders(suite, employee);
    const returnPlan = await read(suite, employee, '/return-plan' + query(orderUuid), 'Available old-car return choices');
    const choice = returnPlan.choices.find((row) => row.available && returnPlan.offeredSlots[row.id]?.length);
    assert.ok(choice, 'Actual booked handover exposes an available return choice');
    const returnSlot = returnPlan.offeredSlots[choice.id][0];
    const returnButton = employee.locator('ul.gcsp-slot-picker').getByRole('button', { name: /^Request return/ }).first();
    await reviewedAction(suite, employee, returnButton, 'Request this return time?', '/return-plan/request',
      { orderUuid, choice: choice.id, slotId: returnSlot.slotId, expectedVersion: returnPlan.version });
    await tick(suite, presenter, new Date(Date.parse((await read(suite, presenter, '/presenter/clock')).now) + confirmationSeconds * 1000).toISOString());
    await command(suite, presenter, '/presenter/returns/progress', { commandId: randomUUID() });
    const final = await snapshot(suite, employee, orderUuid, 'return-planned');
    assert.equal(final.returnPlan.state, 'return-scheduled'); assert.equal(final.returnPlan.scheduled, true);
    await openOrders(suite, employee); await screenshots(suite, employee, 'angular-return-planned', [1280]);
    assert.match(await employee.locator('.orders-screen').innerText(), /Return place/);
    assert.match(await employee.locator('.orders-screen').innerText(), /BCA, Blackbushe Airport, Auction Centre, Blackwater, Eversley, Camberley GU17 9LG/);
    const due = new Date(Date.parse(final.returnPlan.slot.end) + returnOutcomeSeconds * 1000).toISOString();
    await tick(suite, presenter, due);
    await command(suite, presenter, '/presenter/returns/progress', { commandId: randomUUID() });
    const returned = await snapshot(suite, employee, orderUuid, 'return-missed');
    assert.equal(returned.returnPlan.state, 'return-missed', 'The configured existing missed-return scenario reaches its actual outcome');
    await openOrders(suite, employee);
    assert.match(await employee.locator('.orders-screen').innerText(), /Return missed/);
    await screenshots(suite, employee, 'angular-return-missed', [1280]);
    assert.deepEqual(suite.receipt.consoleErrors, [], 'No app runtime errors in the checked lifecycle');
    suite.receipt.orders.observedCoverage = ['owned order / tracker owner and Next', 'early handover closed', 'grouped real document tasks / acknowledgement readback',
      'keyboard slot selection / explicit confirmation / booked readback', 'canonical actual history', 'Greg no-show / rebooking / earlier missed copy', 'real offered return choice / scheduled readback / actual missed-return outcome', 'sent-to-ordering same-order Node/Angular 1280 and 390 captures',
      'FUCQ-593 immutable selected quote / actual manual-order projection / supplied name and loaded-image DOM equality at both widths'];
    suite.receipt.checks.ordersReachableLifecycle = true;
  } catch (error) {
    suite.receipt.failure = { name: error.name, message: error.message.slice(0, 1000) }; throw error;
  } finally { await suite.close(); }
});

const frozenPairGap = (state) => ({ state, reason: 'The frozen Node reference has no declined-order or proposed-handover-time journey, and its seed keeps declineScenario and proposeChange off; rewriting frozen policy inputs is not a legitimate input.' });

test('FUCQ-556: actual declined order offers Get help', { timeout: 180000 }, async () => {
  const suite = await startComposition({ caseId: 'f556-declined' });
  suite.receipt.orders = { reads: [], commands: [], uiCommands: [], states: {}, pairs: {}, uncovered: [frozenPairGap('frozen Node declined pair')] };
  try {
    const employee = await suite.newPage('employee', 'demo-paula', 'account');
    const presenter = await suite.newPage('presenter', 'demo-presenter', 'presenter');
    const runId = await startJourney(suite, presenter, 'declined-order');
    const orderUuid = await releaseAndAccept(suite, employee, presenter, runId);
    const stages = await approveByTicks(suite, employee, presenter, orderUuid, runId, 'declined');
    assert.equal(stages.outcome, 'declined');
    assert.equal(stages.stages.find((row) => row.stage === 'sales-manager approval')?.state, 'declined');
    await openOrders(suite, employee);
    suite.receipt.orders.tracker = await tracker(employee, stages);
    const help = employee.locator('section.order-stages').getByRole('link', { name: 'Get help', exact: true });
    assert.equal(await help.count(), 1, 'The declined order offers one Get help link in Your order');
    assert.match(await help.getAttribute('href'), /\/gcsp\/help$/);
    await reachableByKeyboard(employee, help);
    suite.receipt.orders.pairs.declined = { angular: await screenshots(suite, employee, 'angular-declined-help', [1280, 375]) };
    await help.focus(); await employee.keyboard.press('Enter');
    await until(() => new URL(employee.url()).pathname.endsWith('/gcsp/help'), 'Keyboard Enter on Get help opens Help');
    assert.deepEqual(suite.receipt.consoleErrors, []);
    suite.receipt.checks['orders-declined-help'] = true;
  } catch (error) {
    suite.receipt.failure = { name: error.name, message: error.message.slice(0, 1000) }; throw error;
  } finally { await suite.close(); }
});

test('FUCQ-556: actual proposed handover time offers Can\'t make it? Get help', { timeout: 240000 }, async () => {
  const suite = await startComposition({ caseId: 'f556-proposed' });
  suite.receipt.orders = { reads: [], commands: [], uiCommands: [], states: {}, pairs: {}, uncovered: [frozenPairGap('frozen Node proposed pair')] };
  try {
    const employee = await suite.newPage('employee', 'demo-paula', 'account');
    const presenter = await suite.newPage('presenter', 'demo-presenter', 'presenter');
    const runId = await startJourney(suite, presenter, 'proposed-handover-time');
    const orderUuid = await releaseAndAccept(suite, employee, presenter, runId);
    const stages = await approveByTicks(suite, employee, presenter, orderUuid, runId, 'proposed');
    assert.equal(stages.outcome, 'sent-to-ordering');
    const open = await read(suite, employee, '/appointments' + query(orderUuid), 'Open handover');
    assert.equal(open.state, 'not-requested'); assert.equal(open.eligibility?.eligible, true);
    const slot = open.offeredSlots[0]; assert.ok(slot?.slotId);
    await openOrders(suite, employee);
    await reviewedAction(suite, employee, employee.locator('ul.gcsp-slot-picker').first().getByRole('button').first(), 'Request this handover time?', '/appointments/request',
      { orderUuid, slotId: slot.slotId, expectedVersion: open.version });
    const requested = await read(suite, employee, '/appointments' + query(orderUuid), 'Requested handover readback');
    assert.equal(requested.state, 'requested'); assert.equal(requested.requestedSlot.slotId, slot.slotId);
    await tick(suite, presenter, new Date(Date.parse((await read(suite, presenter, '/presenter/clock')).now) + confirmationSeconds * 1000).toISOString());
    const proposed = await read(suite, employee, '/appointments' + query(orderUuid), 'Proposed handover readback');
    suite.receipt.orders.states.proposedAppointment = proposed;
    assert.equal(proposed.state, 'change-proposed'); assert.equal(proposed.booked, false);
    assert.notEqual(proposed.proposedSlot.slotId, slot.slotId, 'The proposal differs from the requested slot');
    assert.equal(proposed.owner, 'employee');
    assert.equal(proposed.orderUuid, orderUuid); assert.equal(proposed.runId, runId);
    await openOrders(suite, employee);
    const handover = employee.locator('section[aria-labelledby="handover-title"]');
    assert.match(await handover.innerText(), /New time proposed:/);
    const help = handover.getByRole('link', { name: 'Can\'t make it? Get help', exact: true });
    assert.equal(await help.count(), 1, 'The proposed time offers one Can\'t make it? Get help link in Handover');
    assert.match(await help.getAttribute('href'), /\/gcsp\/help$/);
    await reachableByKeyboard(employee, help);
    const accept = handover.getByRole('button', { name: 'Accept new handover time', exact: true });
    suite.receipt.orders.acceptButtonPresent = await accept.count() === 1;
    if (proposed.proposalId) { assert.equal(await accept.count(), 1); await reachableByKeyboard(employee, accept); }
    suite.receipt.orders.pairs.proposed = { angular: await screenshots(suite, employee, 'angular-proposed-help', [1280, 375]) };
    assert.deepEqual(suite.receipt.consoleErrors, []);
    suite.receipt.checks['orders-proposed-help'] = true;
  } catch (error) {
    suite.receipt.failure = { name: error.name, message: error.message.slice(0, 1000) }; throw error;
  } finally { await suite.close(); }
});

for (const variant of ['blocked']) {
  test(`FUCQ-556: actual ${variant} approval offers its source Orders treatment`, { timeout: 120000 }, async () => {
    const suite = await startComposition({ caseId: `f556-${variant}` });
    suite.receipt.orders = { reads: [], commands: [], uiCommands: [], states: {}, pairs: {}, uncovered: [] };
    try {
      const employee = await suite.newPage('employee', 'demo-paula', 'account');
      const presenter = await suite.newPage('presenter', 'demo-presenter', 'presenter');
      const state = await suite.releaseMainOffer(employee, presenter);
      await acceptOffer(suite, employee, state);
      const route = '/orders/progress' + query(state.offer.orderUuid);
      let stages = await read(suite, employee, route, `Initial ${variant} scenario order`);
      const ticks = Object.values(assumption('lifecycle.approval.ticks.v1')).reduce((total, value) => total + value, 0) + stages.stageList.length;
      const reached = () => Boolean(stages.blocked);
      for (let count = 0; count < ticks && !reached(); count++) {
        const clock = await tick(suite, presenter);
        await command(suite, presenter, '/presenter/approvals/ticks', {
          commandId: randomUUID(), tickId: randomUUID(), now: clock.now, clockVersion: Number(clock.clockVersion),
        });
        stages = await read(suite, employee, route, `${variant} approval tick ${count + 1}`);
      }
      suite.receipt.orders.states[variant] = stages;
      assert.equal(stages.orderUuid, state.offer.orderUuid); assert.equal(stages.runId, suite.receipt.composition.runId);
      assert.equal(stages.employeeId, suite.input.initialBrief.brief.employeeId);
      await openOrders(suite, employee);
      suite.receipt.orders.tracker = await tracker(employee, stages);
      assert.equal(stages.provider.mode, 'none');
      assert.equal(stages.outcome, 'in-progress');
      assert.ok(stages.stages.some((row) => row.stage === stages.currentStage && row.state === 'pending'));
      assert.ok(stages.blocked?.reason, 'The existing unconfigured approval path supplies its actual blocked note');
      assert.equal(normalize(await employee.locator('.gcsp-stage.is-blocked .gcsp-stage-note').innerText()), stages.blocked.reason);
      suite.receipt.orders.screenshot = await suite.screenshot(employee, `angular-${variant}-1280`, { fullPage: true });
      assert.deepEqual(suite.receipt.consoleErrors, []);
      suite.receipt.checks[`orders-${variant}`] = true;
    } catch (error) {
      suite.receipt.failure = { name: error.name, message: error.message.slice(0, 1000) }; throw error;
    } finally { await suite.close(); }
  });
}
