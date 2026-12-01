import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { showAdvanced, startComposition } from './composition.mjs';

// FUCQ-335: an operator client in its own browser context drives the run; audience clients in other contexts follow.
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, message, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await check()) return; await delay(100); }
  assert.fail(message);
}
const good = (response, name) => {
  assert.equal(response.status, 200, name); assert.equal(response.body.status, 'ok', name); return response.body.value;
};
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const ACTION_KEY = 'gcsp:presenter-action';
const releaseButton = (page) => page.getByRole('button', { name: /^Release (?:tomorrow|Monday|Tuesday|Wednesday|Thursday|Friday)'s cars$/ });

async function settled(page, heading, root) {
  await page.getByRole('heading', { name: heading, exact: true, level: 1 }).waitFor();
  await until(async () => await page.locator(`${root}[aria-busy="true"], ${root} [aria-busy="true"]`).count() === 0, `${heading} finishes its read`);
}
// The stock screen's own "N cars" line; absent while nothing is released.
async function shown(page) {
  const node = page.locator('.gcsp-stock div[role="status"] > p.gcsp-note').first();
  if (!await node.count()) return 0;
  const match = /^(\d+) cars?$/.exec((await node.innerText()).trim());
  return match ? Number(match[1]) : 0;
}
const held = (page) => page.getByRole('heading', { name: 'A car is held for you', exact: true }).count();
const viewOffer = (page) => page.locator('.activity-page').getByRole('link', { name: 'View offer', exact: true }).count();
// Resolves with the time the read first differs from its baseline (null if never); started before the operator acts.
async function watchChange(read, baseline, timeout = 90000) {
  const end = Date.now() + timeout;
  try { while (Date.now() < end) { if (await read() !== baseline) return Date.now(); await delay(100); } } catch { /* page closed */ }
  return null;
}
function watchStorage(page) {
  const install = () => { window.__f335Keys = []; window.addEventListener('storage', (event) => window.__f335Keys.push(event.key)); };
  return page.context().addInitScript(install).then(() => page.evaluate(install));
}
const leaked = (page) => page.evaluate((key) => ({ stored: localStorage.getItem(key), events: (window.__f335Keys ?? []).filter((item) => item === key).length }), ACTION_KEY);

// The operator's release moves the clock after this draft is saved, so pick the latest window date
// and require it to stay inside the lead window on the release day too.
function completeChoices(account, releaseAt) {
  const action = account.actions.find((value) => value.enabled && ['replace', 'order'].includes(value.action));
  assert.ok(action, 'The actual account supplies a permitted ordering journey');
  const driver = account.drivers.find((value) => value.kind === 'employee' && value.eligible?.value === true);
  assert.ok(driver, 'The actual employee driver is eligible');
  const contract = account.choices.contractOptions.find((value) => value.schemeIds.includes(action.schemeId) && value.driverKinds.includes(driver.kind));
  const location = account.choices.collectionLocations.find((value) => value.contractOptionIds.includes(contract.contractOptionId) && value.driverKinds.includes(driver.kind));
  assert.ok(contract && location, 'The actual policy supplies a contract and collection location');
  const rules = account.assumptions.find((value) => value.key === 'manual.context.v1').value;
  const window = account.contracts?.find((value) => value.contractId === action.oldContractId) ?? account.currentContract
    ?? account.slots.find((value) => value.entitlementSlotId === action.slotId);
  const day = (value) => new Date(Date.parse(value + 'T00:00:00Z'));
  const plus = (iso, days) => new Date(day(iso.slice(0, 10)).getTime() + days * 86400000).toISOString().slice(0, 10);
  const lead = [plus(account.asOf, rules.minimumLeadDays), plus(releaseAt, rules.minimumLeadDays), window?.earliestCollectionDate].filter(Boolean).sort().at(-1);
  let date = [plus(account.asOf, rules.maximumLeadDays), window?.latestCollectionDate].filter(Boolean).sort()[0];
  while (location.closedDates?.includes(date)) date = plus(date, -1);
  assert.ok(date >= lead, `Collection date ${date} stays valid from now through the release (${lead} or later)`);
  return { mode: action.action === 'replace' ? 'replacement' : 'new', oldContractId: action.oldContractId, slotId: action.slotId,
    schemeId: action.schemeId, driverId: driver.driverId, contractOptionId: contract.contractOptionId, requestedCollectionDate: date,
    collectionLocationId: location.locationId, brand: account.choices.brands[0],
    contact: { phone: account.account.contact.phone, email: account.account.contact.email },
    expectedReturnMileage: action.action === 'replace' ? 20000 : null, specialRequirements: '' };
}
// Saves the audience employee's order choices through the public API so Released cars can read stock.
async function saveDraft(suite, page) {
  const account = good(await suite.call(page, 'GET', '/manual/account'), 'Actual account');
  const prior = await suite.call(page, 'GET', '/manual/draft');
  assert.ok(['ok', 'not-found'].includes(prior.body.status), 'Draft is saved or authoritatively absent');
  good(await suite.call(page, 'POST', '/manual/draft', { commandId: randomUUID(), expectedDraftVersion: prior.body.status === 'ok' ? prior.body.value.draftVersion : 0,
    expectedContextVersion: account.contextVersion, choices: completeChoices(account, suite.input.clock.nextRelease.at) }), 'Actual complete draft');
}
async function operatorClock(suite, operator) { return good(await suite.call(operator, 'GET', '/presenter/controls'), 'Operator clock'); }

// Public Advanced controls only: Next release, then advance and Step to the exact release instant.
async function releaseAdvanced(suite, operator, clicks) {
  await showAdvanced(operator);
  const click = async (locator) => { clicks.push(Date.now()); await locator.click(); };
  let clock = await operatorClock(suite, operator); const first = clock.clockVersion;
  await click(operator.getByRole('button', { name: 'Next release', exact: true }));
  await until(async () => (clock = await operatorClock(suite, operator)).clockVersion > first, 'The public Next release completes');
  const target = suite.input.clock.nextRelease.at;
  if (Date.parse(clock.now) < Date.parse(target)) {
    const step = clock.controls.step.value; const seconds = (Date.parse(target) - Date.parse(clock.now)) / 1000 - step;
    assert.ok(Number.isSafeInteger(seconds) && seconds > 0);
    await operator.getByText('Advanced clock controls', { exact: true }).click();
    await operator.getByLabel('Seconds', { exact: true }).fill(String(seconds));
    await click(operator.getByRole('button', { name: 'Advance clock', exact: true }));
    await until(async () => Date.parse((clock = await operatorClock(suite, operator)).now) === Date.parse(target) - step * 1000, 'The public advance reaches the release minus a step');
    await click(operator.getByRole('button', { name: /^Step \d+ seconds$/ }));
    await until(async () => (clock = await operatorClock(suite, operator)).now === target, 'The public tick reaches the release');
  }
}

async function layout(suite, entries, tag) {
  for (const [width, height] of [[1280, 800], [390, 844]]) {
    for (const [name, page] of entries) {
      await page.setViewportSize({ width, height });
      await until(() => fits(page), `${name} fits ${width}px without horizontal overflow`);
      await suite.screenshot(page, `f335-${tag}-${name}-${width}`);
    }
  }
  for (const [, page] of entries) await page.setViewportSize({ width: 1280, height: 800 });
}
function scanOldRun(suite, page, label, oldRunId, hits, pending) {
  const carries = (value) => Array.isArray(value) ? value.some(carries) : value && typeof value === 'object'
    ? Object.entries(value).some(([key, item]) => key === 'runId' && item === oldRunId || carries(item)) : false;
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (url.origin !== new URL(suite.apiBase).origin || !url.pathname.startsWith('/api/gcsp/v1/')) return;
    const reading = response.json().then((body) => { if (carries(body)) hits.push({ page: label, path: url.pathname, status: response.status() }); }, () => {});
    pending.add(reading); reading.finally(() => pending.delete(reading));
  });
}

test('FUCQ-335: operator and audience clients share one run', { timeout: 540000 }, async (t) => {
  const suite = await startComposition({ caseId: 'f335' });
  const evidence = suite.receipt.operatorAudience = { views: {}, groups: [], notes: [] };
  const group = async (name, body) => {
    let failure;
    await t.test(name, async () => { try { await body(); evidence.groups.push({ name, state: 'passed' }); } catch (error) { failure = error; evidence.groups.push({ name, state: 'failed', failure: error.message.slice(0, 500) }); throw error; } });
    if (failure) throw failure;
  };
  const csp = [];
  const clicks = [];
  const hits = []; const pendingScans = new Set();
  try {
    const operator = await suite.newPage('operator', 'demo-presenter', 'presenter', { isolated: true });
    const account = await suite.newPage('audience-account', 'demo-paula', 'account', { isolated: true });
    const stock = await suite.newPage('audience-stock', 'demo-paula', 'stock', { isolated: true });
    const activity = await suite.newPage('audience-activity', 'demo-paula', 'activity', { isolated: true });
    const audience = [['account', account], ['stock', stock], ['activity', activity]];
    for (const [name, page] of [['operator', operator], ...audience]) {
      page.on('console', (message) => { if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) csp.push({ page: name, text: message.text().slice(0, 200) }); });
    }
    for (const [, page] of audience) await watchStorage(page);
    const runId = suite.receipt.composition.runId; const environmentId = suite.receipt.composition.environmentId;

    await group('AC1: operator and audience enter the same run with independent role contexts', async () => {
      const contexts = new Set([operator, account, stock, activity].map((page) => page.context()));
      assert.equal(contexts.size, 4, 'Each client has its own browser context');
      const reads = {};
      for (const [name, page] of [['operator', operator], ['account', account], ['stock', stock], ['activity', activity]]) {
        reads[name] = { context: good(await suite.call(page, 'GET', '/context'), `${name} context`), pulse: good(await suite.call(page, 'GET', '/run/pulse'), `${name} pulse`) };
        assert.equal(reads[name].context.runId, runId, `${name} is on the composition run`);
        assert.equal(reads[name].context.environmentId, environmentId);
        assert.equal(reads[name].pulse.runId, runId, `${name} pulse reports the same run`);
      }
      assert.notEqual(reads.operator.context.subject, reads.account.context.subject);
      assert.ok(reads.operator.context.roles.includes('presenter') && !reads.operator.context.roles.includes('employee'));
      assert.ok(reads.account.context.roles.includes('employee') && !reads.account.context.roles.includes('presenter'));
      assert.ok(!reads.operator.context.employeeId, 'The operator has no employee');
      assert.ok(reads.account.context.employeeId, 'The audience is an employee');
      evidence.entry = { runId, environmentId, operator: { subject: reads.operator.context.subject, roles: reads.operator.context.roles },
        audience: { subject: reads.account.context.subject, roles: reads.account.context.roles }, contexts: contexts.size };
      await suite.prepareInitialBrief(account, operator);
      await saveDraft(suite, stock);
      await stock.reload({ waitUntil: 'domcontentloaded' });
      await settled(stock, 'Released cars', '.gcsp-stock');
      await settled(account, 'Your cars', '.account-screen');
      await settled(activity, 'Your buddy', '.activity-page');
      assert.equal(await shown(stock), 0); assert.equal(await held(account), 0); assert.equal(await viewOffer(activity), 0);
      await suite.screenshot(operator, 'f335-operator-before-1280');
    });

    let offerId; let offerPath;
    await group('AC2/AC3: operator release shows on open Released cars, Your cars and Buddy activity without audience input', async () => {
      const urls = audience.map(([, page]) => page.url());
      const changes = {
        stock: watchChange(() => shown(stock), 0), account: watchChange(() => held(account), 0), activity: watchChange(() => viewOffer(activity), 0),
      };
      const started = Date.now();
      await releaseAdvanced(suite, operator, clicks);
      let current;
      await until(async () => { const read = await suite.call(stock, 'GET', '/activity'); current = read.status === 200 ? read.body.value.currentOffer : null; return current?.state === 'active'; },
        'Actual allocation produces an active offer', 30000);
      offerId = current.offerRef.offerId; offerPath = `/offers/${encodeURIComponent(offerId)}`;
      const times = Object.fromEntries(await Promise.all(Object.entries(changes).map(async ([name, pending]) => [name, await pending])));
      const truth = good(await suite.call(stock, 'GET', '/manual/stock'), 'Actual released stock');
      assert.ok(truth.decisions.length > 0, 'The operator release released cars');
      for (const [name, page] of audience) {
        const changedAt = times[name]; assert.ok(changedAt, `${name}: the open audience view changed by itself`);
        const clickAt = clicks.filter((at) => at <= changedAt).at(-1); const elapsedMs = changedAt - clickAt;
        assert.ok(elapsedMs <= 15000, `${name}: shown ${elapsedMs}ms after the operator click, well under the 30 s poll`);
        const reads = suite.receipt.requests.filter((row) => row.page === `audience-${name}` && row.at >= clickAt && row.at <= changedAt + 2000 && row.method === 'GET')
          .map((row) => ({ path: row.path, afterMs: row.at - clickAt }));
        evidence.views[name] = { refreshedAutomatically: true, elapsedMs, readsAfterClick: reads.slice(0, 12) };
      }
      assert.deepEqual(audience.map(([, page]) => page.url()), urls, 'No audience navigation happened');
      await until(async () => await shown(stock) === truth.decisions.length, 'Released cars shows the API stock count');
      evidence.release = { cars: truth.decisions.length, totalMs: Date.now() - started, offerId };
      const link = activity.locator('.activity-page').getByRole('link', { name: 'View offer', exact: true });
      assert.equal(decodeURIComponent(new URL(await link.getAttribute('href'), activity.url()).pathname), `/gcsp/offers/${offerId}`);
      await account.getByRole('heading', { name: 'A car is held for you', exact: true }).waitFor();
      evidence.otherViews = 'Offers, Your orders, Outbox, Manual review and Presenter also subscribe to the same refresh service; only Released cars, Your cars and Buddy activity are driven cross-client here.';
      for (const [, page] of audience) assert.deepEqual(await leaked(page), { stored: null, events: 0 }, 'No same-browser presenter channel reached the audience');
    });

    await group('Reconnect: reloaded audience clients come back signed in on the same run with the same state', async () => {
      const before = await shown(stock);
      for (const [name, page, heading, root] of [['stock', stock, 'Released cars', '.gcsp-stock'], ['account', account, 'Your cars', '.account-screen']]) {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await settled(page, heading, root);
        const context = good(await suite.call(page, 'GET', '/context'), `${name} context after reload`);
        assert.equal(context.runId, runId, `${name}: signed in again on the same run`);
      }
      await until(async () => await shown(stock) === before, 'Released cars reloads the same stock');
      await until(async () => await held(account) === 1, 'Your cars reloads the same held offer');
      evidence.reload = { runId, cars: before, offerHeld: true };
    });

    await group('Desktop and narrow: audience views fit and are captured with the release shown', async () => {
      await layout(suite, audience, 'released');
    });

    let newRunId;
    await group('Reset: operator Start again moves every audience client onto the new run', async () => {
      const mode = operator.locator('.gcsp-console-mode');
      if (await mode.getAttribute('aria-pressed') === 'true') await mode.click();
      await until(async () => await mode.getAttribute('aria-pressed') === 'false', 'The operator returns to Basic');
      const oldRun = (await operatorClock(suite, operator)).runId; assert.equal(oldRun, runId);
      const start = operator.getByRole('button', { name: 'Start again', exact: true });
      await until(() => start.isEnabled(), 'Start again is available');
      await start.focus(); await operator.keyboard.press('Enter');
      const confirm = operator.getByRole('group', { name: 'Start again?', exact: true }).getByRole('button', { name: 'Confirm', exact: true });
      await confirm.focus();
      const resetAt = Date.now(); await operator.keyboard.press('Enter');
      let clock;
      await until(async () => {
        const read = await suite.call(operator, 'GET', '/presenter/controls'); const current = await suite.call(operator, 'GET', '/presenter/scenarios/current');
        clock = read.body.value;
        return read.status === 200 && current.status === 200 && clock.runId !== oldRun && current.body.value.runId === clock.runId;
      }, 'The public reset prepares a new run', 40000);
      newRunId = clock.runId;
      await until(async () => await held(account) === 0 && await viewOffer(activity) === 0 && await shown(stock) === 0
        && await stock.locator('.gcsp-stock-grid gcsp-vehicle-card').count() === 0, 'Audience views drop the previous run without navigation', 30000);
      const followedMs = Date.now() - resetAt;
      for (const [name, page] of audience) {
        const context = good(await suite.call(page, 'GET', '/context'), `${name} context after reset`);
        assert.equal(context.runId, newRunId, `${name}: context follows the new run`);
        assert.equal(good(await suite.call(page, 'GET', '/run/pulse'), `${name} pulse after reset`).runId, newRunId);
        const reread = suite.receipt.requests.filter((row) => row.page === `audience-${name}` && row.path === '/context' && row.at > resetAt && row.method === 'GET');
        assert.ok(reread.length > 0, `${name}: the app re-read its own context after the reset`);
      }
      assert.equal(await account.getByRole('heading', { name: 'Your cars', exact: true, level: 1 }).count(), 1);
      assert.deepEqual(await Promise.all(audience.map(([, page]) => leaked(page))), audience.map(() => ({ stored: null, events: 0 })));
      for (const [name, page] of audience) scanOldRun(suite, page, `audience-${name}`, oldRun, hits, pendingScans);
      await suite.screenshot(account, 'f335-audience-account-after-reset-1280');
      evidence.reset = { oldRunId: oldRun, newRunId, audienceFollowedMs: followedMs };
    });

    await group('Wrong-run isolation: the previous run offer link shows nothing of the old offer', async () => {
      await account.goto(`${suite.origins.web}/gcsp${offerPath}`, { waitUntil: 'domcontentloaded' });
      await account.locator('h1').first().waitFor();
      await until(async () => await account.locator('.gcsp-offer-body[aria-busy="true"]').count() === 0, 'The old offer link read settles');
      const read = await suite.call(account, 'GET', offerPath);
      assert.notEqual(read.status, 200, 'The new run does not serve the old offer');
      assert.notEqual(read.body.status, 'ok');
      assert.equal(await account.getByRole('button', { name: 'Review & accept', exact: true }).count(), 0);
      assert.equal(await held(account), 0);
      evidence.wrongRun = { status: read.status, code: read.body.code ?? read.body.status, heading: (await account.locator('h1').first().innerText()).trim() };
      await suite.screenshot(account, 'f335-old-offer-link-1280');
      await account.setViewportSize({ width: 390, height: 844 }); assert.equal(await fits(account), true);
      await suite.screenshot(account, 'f335-old-offer-link-390');
      await account.setViewportSize({ width: 1280, height: 800 });
      await account.goto(`${suite.origins.web}/gcsp/account`, { waitUntil: 'domcontentloaded' });
      await settled(account, 'Your cars', '.account-screen');
    });

    await group('Offline: a disconnected audience catches up after it reconnects; operator uses the keyboard', async () => {
      await saveDraft(suite, stock);
      await stock.reload({ waitUntil: 'domcontentloaded' });
      await settled(stock, 'Released cars', '.gcsp-stock');
      assert.equal(await shown(stock), 0, 'The new run starts with no released cars');
      const primary = releaseButton(operator);
      await primary.waitFor({ state: 'visible' });
      await until(() => primary.isEnabled(), 'The prepared Main run enables the Basic release');
      const before = (await operatorClock(suite, operator)).clockVersion;
      await stock.context().setOffline(true);
      await primary.focus(); await operator.keyboard.press('Enter');
      let clock;
      await until(async () => { clock = await operatorClock(suite, operator); return clock.clockVersion > before && clock.lastTick?.state === 'completed'; },
        'The Basic release completes while the audience is offline');
      await delay(5000);
      assert.equal(await shown(stock), 0, 'The offline audience cannot have changed');
      const online = Date.now(); await stock.context().setOffline(false);
      await until(async () => await shown(stock) > 0, 'Released cars catches up after reconnect', 30000);
      const catchUpMs = Date.now() - online;
      const truth = good(await suite.call(stock, 'GET', '/manual/stock'), 'Actual stock after reconnect');
      assert.equal(await shown(stock), truth.decisions.length, 'Released cars shows the same stock as the API');
      const offer = good(await suite.call(account, 'GET', '/activity'), 'Actual activity').currentOffer;
      if (offer?.state === 'active') await until(async () => await held(account) === 1, 'Your cars shows the new run offer');
      evidence.offline = { cars: truth.decisions.length, catchUpMsAfterReconnect: catchUpMs, otherViewsOffer: offer?.state ?? 'none' };
      await layout(suite, [['stock', stock]], 'newrun');
      for (const [, page] of audience) assert.deepEqual(await leaked(page), { stored: null, events: 0 });
      await Promise.all([...pendingScans]);
      assert.deepEqual(hits, [], 'No audience read after the reset carried the previous run id');
    });

    assert.deepEqual(csp, [], 'No Content Security Policy violation on any client');
    assert.deepEqual(suite.receipt.consoleErrors, [], 'No checked Angular runtime errors');
  } catch (error) {
    suite.receipt.failure = { name: error.name, message: error.message.slice(0, 1000) }; throw error;
  } finally { await suite.close(); }
});
