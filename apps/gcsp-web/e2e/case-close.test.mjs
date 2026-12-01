import assert from 'node:assert/strict';
import test from 'node:test';
import { performance } from 'node:perf_hooks';
import { startComposition } from './composition.mjs';

const reason = 'My replacement needs a charging check.';
const closing = 'Closing: the employee no longer needs a replacement.';
const good = (response, label) => {
  const key = value => typeof value === 'string' && /^[a-zA-Z0-9_.-]{1,96}$/.test(value) ? value : undefined;
  const diagnostic = JSON.stringify({ httpStatus: response.status, status: key(response.body?.status), code: key(response.body?.code) });
  assert.equal(response.status, 200, `${label}: ${diagnostic}`);
  assert.equal(response.body?.status, 'ok', `${label}: ${diagnostic}`);
  return response.body.value;
};
async function until(check, message) {
  const end = performance.now() + 15000;
  while (performance.now() < end) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.fail(message);
}
const labels = async locator => (await locator.locator('dt').allTextContents()).map(text => text.trim());
async function noOverflow(page) {
  const dimensions = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
  assert.ok(dimensions.document <= dimensions.viewport + 1, JSON.stringify(dimensions));
  return dimensions;
}
// The history entries are the list items whose Status fact matches; each is a fact list.
async function entryLabels(entries, status) {
  const found = [];
  for (const entry of await entries.all()) {
    const facts = await entry.locator('dl > div').evaluateAll(nodes => nodes.map(node => [node.querySelector('dt')?.textContent.trim(), node.querySelector('dd')?.textContent.trim()]));
    if (facts.some(([label, value]) => label === 'Status' && value === status)) found.push(facts.map(([label]) => label));
  }
  return found;
}
const setStatus = (greg, label) => greg.getByLabel('Next status', { exact: true }).selectOption({ label });

async function assertGregClosed(greg, caseId) {
  const row = greg.locator(`tr:has(button[data-row-id="${caseId}"])`);
  // A column with one value on every row is lifted above the table, so read the cell or the lifted fact.
  const queueFact = async label => {
    const cell = row.locator(`td[data-label="${label}"]`);
    if (await cell.count()) return (await cell.textContent()).trim();
    return (await greg.locator('.case-queue > gcsp-fact-list .vm-fact').filter({ has: greg.getByText(label, { exact: true }) }).locator('dd').textContent())?.trim();
  };
  await until(async () => (await queueFact('Status')) === 'Closed', 'The queue shows the closed status');
  assert.equal(await queueFact('Due'), '', 'A closed case has an empty Due cell');
  const detail = greg.locator('.case-detail');
  if (await detail.count()) { await greg.getByRole('button', { name: 'Close case', exact: true }).click(); await until(async () => await detail.count() === 0, 'The detail closes'); }
  await greg.getByRole('button', { name: /^Open case for Paula/ }).click();
  await detail.locator('h2[data-case-heading]').waitFor();
  await detail.getByText('No further status changes are permitted for this case.').waitFor();
  const facts = await labels(detail.locator('> gcsp-fact-list'));
  assert.ok(facts.includes('Case reference') && facts.includes('Renewal deadline (calendar date)'), JSON.stringify(facts));
  for (const label of ['Next action', 'Due (UTC)']) assert.ok(!facts.includes(label), `Closed case facts omit ${label}`);
  const history = detail.locator('.case-history li');
  const closed = await entryLabels(history, 'Closed');
  assert.equal(closed.length, 1, 'One closed history entry');
  for (const label of ['Next action', 'Due (UTC)']) assert.ok(!closed[0].includes(label), `The closed entry omits ${label}`);
  const opened = await entryLabels(history, 'Open');
  assert.ok(opened.length >= 1, 'At least one Open history entry');
  assert.ok(opened.every(e => e.includes('Next action') && e.includes('Due (UTC)')), 'Every open entry keeps both');
}

async function assertHelpClosed(paula, caseId) {
  const article = paula.locator(`.help-cases article[data-case-id="${caseId}"]`);
  await article.waitFor();
  assert.equal((await article.locator('.help-heading').first().textContent()).trim(), 'Closed');
  const facts = await labels(article.locator('> gcsp-fact-list'));
  assert.ok(facts.includes('Case reference'), JSON.stringify(facts));
  for (const label of ['Next action', 'Due', 'Due (UTC)']) assert.ok(!facts.includes(label), `Paula's closed case omits ${label}`);
  const closed = await entryLabels(article.locator('.help-event'), 'Closed');
  assert.equal(closed.length, 1, 'One closed history entry for Paula');
  for (const label of ['Next action', 'Due', 'Due (UTC)']) assert.ok(!closed[0].includes(label), `Paula's closed entry omits ${label}`);
}

test('FUCQ-266: closing a case asks for no next action or due time and shows none',
  { timeout: 300000 }, async t => {
    const suite = await startComposition({ caseId: 'f557' });
    t.after(() => suite.close());
    const evidence = suite.receipt.caseClose = { widths: {}, source: 'Real Angular/Java/native PostgreSQL, signed test OIDC, real case commands.' };
    const paula = await suite.newPage('f266-paula', 'demo-paula', 'help');
    const greg = await suite.newPage('f266-greg', 'demo-greg', 'greg/cases');
    const gregCall = (method, suffix, body) => suite.call(greg, method, suffix, body);
    const opened = good(await suite.call(paula, 'POST', '/cases', { commandId: 'f266-paula-help', reason }), 'Open the actual Paula case').case;
    const caseId = opened.caseId;
    await greg.getByRole('button', { name: 'Refresh cases', exact: true }).click();
    const open = greg.getByRole('button', { name: /^Open case for Paula/ });
    await open.waitFor();
    assert.equal(await open.getAttribute('data-row-id'), caseId);

    await t.test('closing form, review and recorded update at 1280', async () => {
      await greg.setViewportSize({ width: 1280, height: 800 });
      await open.click();
      const detail = greg.locator('.case-detail');
      await detail.locator('form[data-case-editor]').waitFor();
      const nextAction = greg.getByLabel('Next action', { exact: true });
      const dueAt = greg.getByLabel('Due date and time (UTC)', { exact: true });
      await setStatus(greg, 'Closed');
      await until(async () => await nextAction.count() === 0 && await dueAt.count() === 0, 'Closed hides Next action and Due');
      await setStatus(greg, 'In progress');
      await until(async () => await nextAction.count() === 1 && await dueAt.count() === 1, 'In progress asks for Next action and Due');
      await setStatus(greg, 'Closed');
      await until(async () => await nextAction.count() === 0 && await dueAt.count() === 0, 'Closed hides both again');
      await greg.getByLabel('Reason for this update', { exact: true }).fill(closing);
      evidence.widths[1280] = { form: await noOverflow(greg) };
      await suite.screenshot(greg, 'f266-closing-form-1280', { fullPage: true });
      await greg.getByRole('button', { name: 'Review case update', exact: true }).click();
      const review = greg.locator('.case-confirmation');
      await review.locator('h3[data-case-review]').waitFor();
      const facts = await labels(review);
      assert.ok(facts.includes('Status') && facts.includes('Reason'), JSON.stringify(facts));
      for (const label of ['Next action', 'Due (UTC)']) assert.ok(!facts.includes(label), `The review omits ${label}`);
      assert.match(await review.textContent(), /Closed/);
      await suite.screenshot(greg, 'f266-review-1280', { fullPage: true });
      await greg.getByRole('button', { name: 'Confirm case update', exact: true }).click();
      await until(async () => await review.count() === 0, 'The confirmed update leaves review');

      const queue = good(await gregCall('GET', '/scheme-team/cases'), 'Read the actual queue after closing');
      const row = queue.cases.find(item => item.caseId === caseId);
      assert.equal(row.status, 'closed');
      assert.equal(row.nextAction, null, 'The recorded closed case has no next action');
      assert.equal(row.dueAt, null, 'The recorded closed case has no due time');
      await assertGregClosed(greg, caseId);
      evidence.widths[1280].final = await noOverflow(greg);
      await suite.screenshot(greg, 'f266-closed-queue-1280', { fullPage: true });
    });

    await t.test('final views at 1280 and 375', async () => {
      for (const [width, height] of [[1280, 800], [375, 812]]) {
        await greg.setViewportSize({ width, height });
        await assertGregClosed(greg, caseId);
        evidence.widths[width] = { ...evidence.widths[width], greg: await noOverflow(greg) };
        if (width === 375) await suite.screenshot(greg, 'f266-closed-queue-375', { fullPage: true });
        await paula.setViewportSize({ width, height });
        await paula.goto(suite.origins.web + '/gcsp/help', { waitUntil: 'domcontentloaded' });
        await assertHelpClosed(paula, caseId);
        evidence.widths[width].paula = await noOverflow(paula);
        await suite.screenshot(paula, `f266-help-closed-${width}`, { fullPage: true });
      }
    });
  });
