import assert from 'node:assert/strict';
import test from 'node:test';
import { startComposition } from './composition.mjs';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, message, timeout = 30000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { if (await check()) return; await delay(200); }
  assert.fail(message);
}
const good = (response, name) => { assert.equal(response.status, 200, name); assert.equal(response.body.status, 'ok', name); return response.body.value; };
const offerPath = (id) => `/offers/${encodeURIComponent(id)}`;
async function noOverflow(page) {
  const size = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
  assert.ok(size.document <= size.viewport + 1, JSON.stringify(size));
  return size;
}

// FUCQ-539: a ready follow-up's next offer is the owner's offer read, with Node's handoff, accept and pinned quote.
test('FUCQ-539: ready follow-up supports accept with the pinned comparison and run-time freshness', { timeout: 420000 }, async (t) => {
  const suite = await startComposition({ caseId: 'f539' });
  t.after(() => suite.close());
  const evidence = suite.receipt.followupHandoff = { widths: {},
    source: 'Real Angular/Java/native PostgreSQL, signed test OIDC, actual decline, follow-up and allocation commands.' };
  const employee = await suite.newPage('f539-employee', 'demo-paula', 'account');
  const presenter = await suite.newPage('f539-presenter', 'demo-presenter', 'presenter');
  const state = await suite.releaseMainOffer(employee, presenter);
  const firstId = state.offer.offerRef.offerId;

  // Decline the first offer for its body and save the one follow-up change through the screen.
  await employee.goto(`${suite.origins.web}/gcsp/offers/${encodeURIComponent(firstId)}`, { waitUntil: 'domcontentloaded' });
  await employee.locator('[data-offer-action="decline"]').click();
  const dialog = employee.getByRole('dialog', { name: 'Decline your offer', exact: true });
  const reasons = good(await suite.call(employee, 'GET', `${offerPath(firstId)}/decision-reasons`), 'Actual decline registry');
  const body = reasons.reasons.find((reason) => reason.attribute === 'body'); assert.ok(body, 'A body reason is registered');
  const radio = dialog.getByRole('radio', { name: body.label, exact: true });
  await radio.focus(); await employee.keyboard.press('Space');
  await until(async () => await radio.getAttribute('aria-checked') === 'true', 'The decline reason renders selected');
  await dialog.getByRole('button', { name: 'Confirm decline', exact: true }).click();
  await employee.getByRole('heading', { name: 'Offer declined', exact: true }).waitFor();
  const declined = good(await suite.call(employee, 'GET', offerPath(firstId)), 'Declined offer read');
  const decisionId = declined.followup?.decisionId; assert.ok(decisionId, 'The decline exposes its follow-up');
  const followupPath = `/offer-followup?decisionId=${encodeURIComponent(decisionId)}`;
  const question = good(await suite.call(employee, 'GET', followupPath), 'Follow-up question');
  const current = Array.isArray(question.question.currentValue) ? question.question.currentValue : [question.question.currentValue];
  const option = question.question.control.options.find((item) => current.length !== 1 || item.value !== current[0]); assert.ok(option);
  const followup = employee.locator('.followup');
  const answer = followup.getByRole('radio', { name: option.label, exact: true });
  await answer.focus(); await employee.keyboard.press('Space');
  await until(async () => await answer.isChecked(), 'The follow-up answer renders selected');
  const confirmed = employee.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/offer-followup/confirm'));
  await followup.getByRole('button', { name: 'Confirm this change', exact: true }).click();
  const confirmResponse = await confirmed;
  const sent = confirmResponse.request().postDataJSON();
  const saved = good({ status: confirmResponse.status(), body: await confirmResponse.json() }, 'Saved follow-up change');
  assert.equal(saved.state, 'change-saved');

  await t.test('replay and ownership leave the saved change unchanged', async () => {
    const replay = good(await suite.call(employee, 'POST', '/offer-followup/confirm', sent), 'Same-command replay');
    assert.equal(replay.briefVersion, saved.briefVersion, 'A replay returns the saved version, not a new one');
    const greg = await suite.newPage('f539-greg', 'demo-greg', 'greg/cases');
    const foreign = await suite.call(greg, 'GET', followupPath);
    assert.equal(foreign.status, 403, 'Only the declining employee reads the follow-up');
    await greg.close();
  });

  // The next release re-evaluates Paula against her saved brief; the follow-up becomes ready with a second offer.
  const before = good(await suite.call(presenter, 'GET', '/presenter/controls'), 'Clock before the next release');
  // releaseMainOffer already took the Main release, so no later release cue may remain (Next release is then disabled); any real tick re-runs allocation.
  if (before.controls.nextRelease.status === 'available') await presenter.getByRole('button', { name: 'Next release', exact: true }).click();
  else await presenter.getByRole('button', { name: /^Step \d+ seconds$/ }).click();
  let ready;
  await until(async () => {
    const response = await suite.call(employee, 'GET', followupPath);
    evidence.lastFollowup = { status: response.status, state: response.body?.value?.state, code: response.body?.code };
    if (response.status === 200 && response.body.value.state === 'ready') ready = response.body.value;
    return Boolean(ready);
  }, 'The follow-up becomes ready after the next release', 120000);
  const clock = good(await suite.call(presenter, 'GET', '/presenter/controls'), 'Clock after the next release');
  assert.ok(clock.clockVersion > before.clockVersion);

  await t.test('the next offer carries the handoff and accept the owner read shows', async () => {
    const next = ready.comparison.next.offer;
    const read = good(await suite.call(employee, 'GET', offerPath(next.offerId)), 'Owner read of the next offer');
    assert.deepEqual(next.availableActions, ['accept', 'decline']);
    assert.ok(next.handoff && next.handoff.blocker === null, JSON.stringify(next.handoff));
    assert.deepEqual(next.handoff, read.handoff, 'The follow-up and offer screen share one handoff');
    assert.deepEqual(next.availableActions, read.availableActions);
    const previous = ready.comparison.previous.offer;
    assert.equal(previous.offerId, firstId); assert.equal(previous.handoff, null); assert.deepEqual(previous.availableActions, []);
    evidence.handoff = { mode: next.handoff.mode, blocker: next.handoff.blocker, actions: next.availableActions };
  });

  await t.test('the pinned comparison, quote revision and run-time freshness match the owner read', async () => {
    const next = ready.comparison.next.offer;
    const read = good(await suite.call(employee, 'GET', offerPath(next.offerId)), 'Owner read of the next offer');
    assert.deepEqual(next.comparison, read.comparison, 'The current-car comparison is the quote-time pin');
    assert.deepEqual(next.quote, read.quote, 'The quote, revisions included, is the pinned quote');
    assert.equal(next.quote.revisions.quote, 1, 'Quotes are immutable, so their revision is 1');
    const brief = good(await suite.call(employee, 'GET', '/brief'), 'Brief after the saved change').brief;
    assert.equal(brief.briefVersion, saved.briefVersion); assert.equal(next.quote.briefVersion, brief.briefVersion);
    assert.ok(Date.parse(next.quote.quotedAt) >= Date.parse(brief.confirmedAt), 'The quote is no older than the confirmed brief');
    assert.ok(Date.parse(brief.confirmedAt) <= Date.parse(clock.now), 'The brief was confirmed in run time, not wall time');
    evidence.freshness = { quotedAt: next.quote.quotedAt, confirmedAt: brief.confirmedAt, runNow: clock.now };
  });

  await t.test('desktop and narrow: the follow-up opens an offer that can be accepted', async () => {
    for (const [width, height] of [[1280, 800], [390, 844]]) {
      await employee.setViewportSize({ width, height });
      await employee.goto(`${suite.origins.web}/gcsp/offers/${encodeURIComponent(firstId)}`, { waitUntil: 'domcontentloaded' });
      const section = employee.locator('.followup');
      await section.getByRole('heading', { name: 'Your next car offer', exact: true }).waitFor();
      evidence.widths[width] = { followup: await noOverflow(employee) };
      await suite.screenshot(employee, `f539-followup-ready-${width}`, { fullPage: true });
      await section.getByRole('button', { name: 'Open this offer', exact: true }).click();
      const accept = employee.locator('[data-offer-action="accept"]');
      await accept.waitFor();
      assert.equal(await accept.isEnabled(), true, 'Review & accept is enabled for the next offer');
      assert.equal(await employee.locator('[data-offer-action="decline"]').isEnabled(), true);
      evidence.widths[width].offer = await noOverflow(employee);
      await suite.screenshot(employee, `f539-next-offer-${width}`, { fullPage: true });
    }
    assert.deepEqual(suite.receipt.consoleErrors, [], 'No app runtime errors in the checked flow');
  });
});
