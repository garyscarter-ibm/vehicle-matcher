import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { startComposition } from './composition.mjs';

const good = (response, name) => {
  assert.equal(response.status, 200, name); assert.equal(response.body.status, 'ok', name); return response.body.value;
};
async function until(check, message, timeout = 20000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 150)); }
  assert.fail(message);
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

const apiPath = (request) => new URL(request.url()).pathname.replace('/api/gcsp/v1', '');
const manualWrites = ['/manual/claim', '/manual/claim/review', '/manual/claim/release', '/manual/order', '/manual/review-details'];
const primaries = (page, root) => page.locator(`${root} button.gcsp-button:not(.gcsp-button-ghost)`).allInnerTexts().then((rows) => rows.map((row) => row.trim()));
const sizes = [[1280, 800], [390, 844]];
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

test('FUCQ-355: released cars as one list and the manual route as rows at 1280 and 390', { timeout: 540000 }, async (t) => {
  const suite = await startComposition({ caseId: 'f355' }); t.after(() => suite.close());
  const evidence = suite.receipt.f355 = { groups: [] };
  async function check(name, run) {
    const row = { name, state: 'running' }; evidence.groups.push(row);
    try { await run(row); row.state = 'passed'; } catch (error) { row.state = 'failed'; row.failure = error.message.slice(0, 600); throw error; }
  }
  try {
    const employee = await suite.newPage('employee', 'demo-paula', 'account');
    const presenter = await suite.newPage('presenter', 'demo-presenter', 'presenter');
    const stock = await releaseStock(suite, employee, presenter);
    assert.equal(stock.heldOffer ?? null, null, 'No held offer blocks review');
    const blockedDecisions = stock.decisions.filter((row) => row.gateStatus === 'ineligible');

    await check('AC1: released cars are one list with ineligible cars collapsed and action-free', async (row) => {
      await employee.goto(`${suite.origins.web}/gcsp/stock`, { waitUntil: 'domcontentloaded' });
      await employee.locator('.gcsp-stock-grid gcsp-vehicle-card').first().waitFor();
      row.ineligibleInStock = blockedDecisions.length;
      for (const [width, height] of sizes) {
        await employee.setViewportSize({ width, height });
        const text = await employee.locator('main, body').first().innerText();
        for (const absent of ['Release history', 'Latest visible release']) assert.ok(!text.includes(absent), `${width}: no "${absent}"`);
        assert.ok(!/eligible matching/i.test(text), `${width}: no "eligible matching" count`);
        const count = (await employee.locator('[role="status"] > p.gcsp-note').first().innerText()).trim();
        assert.match(count, /^(1 car|\d+ cars)$/, `${width}: one result count line, saw "${count}"`);
        const grid = employee.locator('.gcsp-stock-grid');
        assert.equal(await grid.locator('[data-gate="ineligible"]').count(), 0, `${width}: the main grid holds no ineligible car`);
        const blocked = employee.locator('details.gcsp-stock-blocked');
        if (!blockedDecisions.length) {
          assert.equal(await blocked.count(), 0, `${width}: no collapsed block when no car is ineligible`);
          row.note = 'The released stock has no ineligible car for this employee, so the collapsed block is absent as expected.';
        } else {
          const n = blockedDecisions.length;
          assert.equal(await blocked.count(), 1, `${width}: one collapsed block`);
          assert.equal(await blocked.evaluate((node) => node.open), false, `${width}: the block starts collapsed`);
          assert.equal((await blocked.locator(':scope > summary').innerText()).trim(), `${n} ${n === 1 ? 'car' : 'cars'} you can't choose`, `${width}: summary names the count`);
          await blocked.locator(':scope > summary').click();
          const cards = blocked.locator('gcsp-vehicle-card');
          assert.equal(await cards.count(), n, `${width}: every ineligible car is in the block`);
          for (let i = 0; i < n; i += 1) {
            const card = cards.nth(i);
            assert.equal(await card.locator('button, [role="button"], a[href]').count(), 0, `${width}: blocked card ${i} has no action`);
            assert.equal(await card.locator('.vm-card-gate').count(), 1, `${width}: blocked card ${i} has one reason line`);
            assert.ok((await card.locator('.vm-card-gate').innerText()).trim().length > 0, `${width}: blocked card ${i} reason is not empty`);
          }
        }
        assert.equal(await fits(employee), true, `${width}: the stock page fits its viewport`);
        await suite.screenshot(employee, `f355-stock-${width}`);
        if (blockedDecisions.length) await employee.locator('details.gcsp-stock-blocked > summary').click();
      }
      await employee.setViewportSize({ width: 1280, height: 800 });
    });

    // The submit outcome view is covered by unit specs; no order is placed here.
    const writes = []; employee.on('request', (request) => { if (request.method() === 'POST' && manualWrites.includes(apiPath(request))) writes.push({ path: apiPath(request), at: Date.now() }); });
    let setupDetails;
    await check('AC2: review reads as rows, not cards', async (row) => {
      await employee.goto(`${suite.origins.web}/gcsp/stock`, { waitUntil: 'domcontentloaded' });
      const card = employee.locator('.vm-card').filter({ has: employee.locator('[data-review-id]:enabled') }).first();
      await card.waitFor();
      const claimed = employee.waitForResponse((res) => res.request().method() === 'POST' && new URL(res.url()).pathname.endsWith('/manual/claim'));
      await card.locator('[data-review-id]').click();
      await employee.waitForURL((url) => url.pathname === '/gcsp/manual/review');
      assert.equal((await claimed).status(), 200, 'The actual claim is acquired');
      await until(async () => await employee.locator('.manual-review').getAttribute('aria-busy') !== 'true', 'Held handover reads settle');
      const resume = employee.getByRole('button', { name: 'Continue reviewing this selection', exact: true });
      if (await resume.isVisible()) await resume.click();
      await until(() => employee.getByRole('button', { name: 'Change your details', exact: true }).isEnabled(), 'Review details are enabled');
      for (const [width, height] of sizes) {
        await employee.setViewportSize({ width, height });
        assert.equal(await employee.locator('.manual-review .gcsp-card, .manual-review .gcsp-panel').count(), 0, `${width}: no card or panel in the review`);
        assert.ok(await employee.locator('.manual-review .manual-row').count() > 0, `${width}: the review is made of rows`);
        assert.equal(await fits(employee), true, `${width}: the review fits its viewport`);
        await suite.screenshot(employee, `f355-review-${width}`);
      }
      await employee.setViewportSize({ width: 1280, height: 800 });
    });

    await check('AC3 and AC4: review shows one Your details row, no form until Change, and one primary exit', async (row) => {
      setupDetails = good(await suite.call(employee, 'GET', '/manual/review-details'), 'Review details before Continue');
      assert.equal(setupDetails.reviewDetailsVersion, 0, 'Nothing is saved until Continue');
      for (const [width, height] of sizes) {
        await employee.setViewportSize({ width, height });
        assert.equal(await employee.locator('.manual-review [data-card="details"]').count(), 1, `${width}: one Your details row`);
        assert.equal((await employee.locator('.manual-review [data-card="details"] h2').innerText()).trim(), 'Your details', `${width}: row heading`);
        assert.equal(await employee.locator('#manual-contact-phone').count(), 0, `${width}: no contact field before Change`);
        assert.deepEqual(await primaries(employee, '.manual-review'), ['Continue to order review'], `${width}: one primary exit`);
        const change = employee.getByRole('button', { name: 'Change your details', exact: true });
        await change.click(); await employee.locator('#manual-contact-phone').waitFor();
        for (const id of ['#manual-contact-email', '#manual-return-mileage', '#manual-special-requirements']) assert.equal(await employee.locator(id).count(), 1, `${width}: ${id} opens inline`);
        assert.equal(await fits(employee), true, `${width}: the open details fit their viewport`);
        await suite.screenshot(employee, `f355-details-open-${width}`);
        await change.click(); await until(async () => await employee.locator('#manual-contact-phone').count() === 0, `${width}: Change closes the fields again`);
      }
      await employee.setViewportSize({ width: 1280, height: 800 });
      row.setup = { contact: setupDetails.details.contact };
    });

    await check('AC3: Continue saves the setup details and reaches the summary without a separate save', async () => {
      const before = writes.length;
      const reviewed = employee.waitForResponse((res) => res.request().method() === 'POST' && new URL(res.url()).pathname.endsWith('/manual/claim/review'));
      await employee.getByRole('button', { name: 'Continue to order review', exact: true }).click();
      assert.equal((await reviewed).status(), 200, 'The actual order review begins');
      await employee.getByRole('heading', { name: 'Review your order', exact: true, level: 1 }).waitFor();
      await until(async () => await employee.locator('.manual-summary').getAttribute('aria-busy') !== 'true', 'Summary reads settle');
      assert.deepEqual(writes.slice(before).map((write) => write.path), ['/manual/review-details', '/manual/claim/review'], 'Continue saves once, then begins review');
      const saved = good(await suite.call(employee, 'GET', '/manual/review-details'), 'Review details after Continue');
      assert.ok(saved.reviewDetailsVersion >= 1, 'The details are now saved');
      assert.deepEqual(saved.details.contact, setupDetails.details.contact, 'The saved contact is the setup contact');
    });

    await check('AC2: order summary reads as rows with Your details in place of the contact card', async () => {
      for (const [width, height] of sizes) {
        await employee.setViewportSize({ width, height });
        assert.equal(await employee.locator('.manual-summary .gcsp-card, .manual-summary .gcsp-panel').count(), 0, `${width}: no card or panel in the summary`);
        const sections = employee.locator('.manual-summary .gcsp-summary-section[data-card]');
        assert.deepEqual(await sections.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-card'))), ['order', 'driver', 'points', 'collection', 'details', 'return'], `${width}: five rows plus Your details`);
        for (let i = 0; i < 6; i += 1) {
          const section = sections.nth(i); const key = await section.getAttribute('data-card');
          assert.ok(await section.getByRole('heading').count() >= 1, `${width}: summary row ${key} has a heading`);
          const change = section.getByRole('button');
          assert.equal(await change.count(), key === 'return' ? 0 : 1, `${width}: summary row ${key} Change button count`);
          if (key !== 'return') assert.match((await change.innerText()).trim(), /^Change/, `${width}: summary row ${key} button reads Change`);
        }
        assert.ok(!(await employee.locator('[data-card="return"]').innerText()).includes('Expected return mileage'), `${width}: return mileage lives in Your details`);
        assert.equal(await fits(employee), true, `${width}: the summary fits its viewport`);
        await suite.screenshot(employee, `f355-summary-${width}`);
      }
      await employee.setViewportSize({ width: 1280, height: 800 });
    });

    await check('AC3 and AC4: Change your details edits inline on the summary, keeps the hold and has one primary exit', async () => {
      const before = good(await suite.call(employee, 'GET', '/manual/claim'), 'Summary claim before the edit');
      assert.equal(before.hold.phase, 'order-review');
      for (const [width, height] of sizes) {
        await employee.setViewportSize({ width, height });
        assert.deepEqual(await primaries(employee, '.manual-summary'), ['Submit order'], `${width}: one primary exit`);
      }
      await employee.setViewportSize({ width: 1280, height: 800 });
      const releases = writes.filter((write) => write.path === '/manual/claim/release').length; const reserves = writes.filter((write) => write.path === '/manual/claim').length;
      await employee.getByRole('button', { name: 'Change your details', exact: true }).click();
      const phone = employee.locator('#manual-contact-phone'); await phone.waitFor();
      const edited = '07700 900456'; await phone.fill(edited);
      const saved = employee.waitForResponse((res) => res.request().method() === 'POST' && new URL(res.url()).pathname.endsWith('/manual/review-details'));
      await employee.getByRole('button', { name: 'Save review details', exact: true }).click();
      assert.equal((await saved).status(), 200, 'The inline edit saves');
      await until(async () => (await employee.locator('[data-card="details"]').innerText()).includes(edited), 'Your details shows the new phone');
      const after = good(await suite.call(employee, 'GET', '/manual/claim'), 'Summary claim after the edit');
      assert.equal(after.hold.holdId, before.hold.holdId, 'Same hold'); assert.equal(after.hold.expiresAt, before.hold.expiresAt, 'Same deadline');
      assert.equal(after.hold.phase, 'order-review', 'Still on order review');
      assert.equal(writes.filter((write) => write.path === '/manual/claim/release').length, releases, 'No release command was sent');
      assert.equal(writes.filter((write) => write.path === '/manual/claim').length, reserves, 'No new reserve was sent');
      assert.equal(await employee.getByRole('heading', { name: 'Review your order', exact: true, level: 1 }).count(), 1, 'Still on the summary');
      await employee.locator('[id^="manual-declaration-"]:checked').count().then((n) => assert.equal(n, 0, 'Editing leaves every declaration unticked'));
    });
    assert.deepEqual(suite.receipt.consoleErrors, [], 'No app runtime errors in the checked flow');
    suite.receipt.checks.f355 = true;
  } catch (error) {
    suite.receipt.failure = { name: error.name, message: error.message.slice(0, 1000) }; throw error;
  }
});
