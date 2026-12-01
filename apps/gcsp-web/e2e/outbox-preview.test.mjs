import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { startComposition } from './composition.mjs';

const HOST = 'https://f524-hostile.invalid';
const SOURCE = readFileSync(new URL('../src/app/kit/mail-preview.ts', import.meta.url), 'utf8');
const POLICY = SOURCE.match(/PREVIEW_POLICY = "([^"]+)"/)?.[1];
const prefix = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${POLICY}">`;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, message, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await check()) return; await delay(100); }
  assert.fail(message);
}
const hostile = `<base href="${HOST}/base/"><h1 id="m">f524 hostile</h1>
<script>window.ran = 1; document.title = 'ran'; parent.f524 = 1;</script>
<img src="missing-f524.png" onerror="window.ran = 2; document.title = 'ran'; parent.f524 = 2">
<a id="js" href="javascript:window.ran=3;document.title='ran';parent.f524=3">js</a>
<a id="top" target="_top" href="${HOST}/top">top</a><a id="blank" target="_blank" href="${HOST}/blank">blank</a>
<a id="rel" href="rel-f524">relative</a>
<form action="${HOST}/form" method="post"><input name="a" value="1"><button id="send" type="submit">send</button></form>`;
const refresh = `<meta http-equiv="refresh" content="0;url=${HOST}/refresh">`;

async function styles(mail) {
  return mail.locator('h1').evaluate((h1) => {
    const doc = h1.ownerDocument; const css = (node) => getComputedStyle(node);
    const link = [...doc.querySelectorAll('a')].find((item) => item.textContent.trim() === 'View offer');
    return { title: doc.title, firstLine: doc.body.innerText.split('\n').find((line) => line.trim()), heading: h1.innerText,
      font: css(doc.body).fontFamily, h1: css(h1).fontSize, main: css(doc.querySelector('main')).padding,
      link: link && { background: css(link).backgroundColor, color: css(link).color, padding: css(link).padding,
        underline: css(link).textDecorationLine } };
  });
}
function assertStyles(actual, subject) {
  assert.equal(actual.title, subject);
  assert.equal(actual.firstLine, actual.heading); assert.match(actual.heading, /your vehicle offer/);
  assert.match(actual.font, /Arial/); assert.equal(actual.h1, '26px'); assert.equal(actual.main, '24px');
  assert.deepEqual(actual.link, { background: 'rgb(3, 116, 147)', color: 'rgb(255, 255, 255)', padding: '12px 24px', underline: 'none' });
}

test('FUCQ-524: captured offer email keeps its formatting inside an isolated preview frame',
  { timeout: 420000 }, async (t) => {
    assert.ok(POLICY, 'The preview policy is read from mail-preview.ts');
    const suite = await startComposition({ caseId: 'f524' });
    t.after(() => suite.close());
    const employee = await suite.newPage('employee', 'demo-paula', 'account');
    const presenter = await suite.newPage('presenter', 'demo-presenter', 'presenter');
    await suite.releaseMainOffer(employee, presenter);
    await presenter.getByRole('link', { name: 'Outbox', exact: true }).click();
    await presenter.getByRole('heading', { name: 'Captured emails', exact: true, level: 1 }).waitFor();
    const outbox = (await suite.call(presenter, 'GET', '/presenter/outbox')).body.value.messages;
    const real = outbox.find((message) => message.htmlBody && message.subject?.startsWith('Your vehicle offer'));
    assert.ok(real, 'The actual release captured an offer email');
    await presenter.locator('.gcsp-mail-row').filter({ hasText: real.subject }).first().click();
    const frameEl = presenter.locator('iframe.gcsp-mail-frame');
    const mail = presenter.frameLocator('iframe.gcsp-mail-frame');
    await mail.getByRole('link', { name: 'View offer' }).waitFor();
    const realDoc = await frameEl.getAttribute('srcdoc');
    const evidence = suite.receipt.checks.outboxPreview = { subject: real.subject, styles: {} };

    await t.test('formatting is recognisable at 1280 and 375', async () => {
      for (const width of [1280, 375]) {
        await presenter.setViewportSize({ width, height: width === 1280 ? 800 : 812 });
        await mail.getByRole('link', { name: 'View offer' }).waitFor();
        evidence.styles[width] = await styles(mail);
        assertStyles(evidence.styles[width], real.subject);
        const fit = await presenter.evaluate(() => ({ w: innerWidth, d: document.documentElement.scrollWidth }));
        assert.ok(fit.d <= fit.w + 1, `The ${width}px page fits its viewport`);
        await frameEl.scrollIntoViewIfNeeded();
        await suite.screenshot(presenter, `outbox-preview-${width}`);
      }
      await presenter.setViewportSize({ width: 1280, height: 800 });
    });

    await t.test('the frame is isolated and starts with the preview policy', async () => {
      assert.equal(await frameEl.getAttribute('sandbox'), '');
      assert.equal(await frameEl.getAttribute('referrerpolicy'), 'no-referrer');
      assert.ok(realDoc.startsWith(prefix), 'The srcdoc starts with the preview CSP meta');
      assert.match(prefix, /form-action 'none'/); assert.match(prefix, /base-uri 'none'/);
    });

    await t.test('surrounding controls, keyboard and disclosures still work', async () => {
      const open = presenter.getByRole('link', { name: /^Open the offer/ });
      assert.equal(await open.getAttribute('target'), '_blank');
      assert.match(await open.getAttribute('rel'), /noopener/);
      assert.equal(await open.evaluate((node) => node.closest('iframe') === null && !!node.closest('.gcsp-mail-detail')), true);
      await open.focus();
      await presenter.keyboard.press('Tab');
      assert.equal(await presenter.evaluate(() => document.activeElement?.matches('iframe.gcsp-mail-frame')), true,
        'Tab from the offer control reaches the preview frame');
      assert.notEqual(await frameEl.evaluate((node) => getComputedStyle(node.parentElement).outlineStyle), 'none',
        'The frame wrapper shows the focus outline while focus is in the frame');
      const row = presenter.locator('.gcsp-mail-row').filter({ hasText: real.subject }).first();
      assert.equal(await row.getAttribute('aria-current'), 'true');
      await presenter.getByText('Plain-text version', { exact: true }).click();
      assert.match(await presenter.locator('.gcsp-mail-text').innerText(), /Review your offer: /);
      await presenter.getByText('Delivery attempts', { exact: true }).click();
      await presenter.getByText('Attempts', { exact: true }).waitFor();
      assert.equal(await mail.getByRole('link', { name: 'View offer' }).count(), 1, 'The frame still shows after the disclosures open');
    });

    await t.test('hostile content stays inert in the real browser', async () => {
      const seen = []; const opened = []; const dialogs = [];
      await presenter.context().route(`${HOST}/**`, (route) => { seen.push(route.request().url()); return route.fulfill({ status: 200, body: 'hostile' }); });
      const relative = [];
      presenter.on('request', (request) => { const url = request.url(); if (new URL(url).hostname === 'f524-hostile.invalid') seen.push('event ' + url);
        if (url.endsWith('rel-f524')) relative.push(url); });
      presenter.on('dialog', (dialog) => { dialogs.push(dialog.message()); dialog.dismiss(); });
      presenter.context().on('page', (page) => opened.push(page.url()));
      const url = presenter.url(); const frames = presenter.frames().length; const pages = presenter.context().pages().length;
      const load = async () => {
        await frameEl.evaluate((node, doc) => { node.srcdoc = doc; }, prefix + hostile);
        await mail.locator('#m').waitFor();
      };
      // Markers are set before any parent write, which throws from the opaque origin and would hide a run.
      const ran = () => mail.locator('#m').evaluate(() => ({ ran: window.ran ?? null, title: document.title, base: document.baseURI }));
      const inert = async (label) => { const state = await ran(); assert.equal(state.ran, null, label); assert.notEqual(state.title, 'ran', label); };
      await load();
      await inert('The inline script and onerror handler did not run in the frame');
      assert.ok(!(await ran()).base.includes('f524-hostile'), 'The base element is not honoured');
      for (const id of ['js', 'top', 'blank', 'rel', 'send']) {
        await load();
        await mail.locator(`#${id}`).click({ timeout: 5000, noWaitAfter: true });
        await delay(500);
        const frame = presenter.frames().find((item) => item.parentFrame() === presenter.mainFrame());
        assert.ok(!frame.url().includes('f524'), `${id}: the frame did not navigate to ${frame.url()}`);
        if (frame.url() === 'about:srcdoc') await inert(`${id}: no script ran after the click`);
      }
      assert.deepEqual(relative, [], 'The relative link made no request');
      await load();
      await mail.locator('#send').focus(); await presenter.keyboard.press('Enter');
      await delay(1000);
      assert.equal(await presenter.evaluate(() => ({ p: window.f524 ?? null, t: top.f524 ?? null })).then((v) => JSON.stringify(v)), '{"p":null,"t":null}');
      await load();
      await inert('No script ran after keyboard submit');
      await frameEl.evaluate((node, doc) => { node.srcdoc = doc; }, prefix + refresh + '<p id="m">refresh</p>');
      await delay(1500);
      assert.equal(presenter.url(), url); assert.equal(opened.length, 0); assert.equal(presenter.context().pages().length, pages);
      assert.equal(presenter.frames().length, frames); assert.deepEqual(dialogs, []);
      assert.deepEqual(seen, [], 'No request reached the hostile host');
      evidence.hostile = { requestsToHostileHost: seen.length, newPages: opened.length, frames: presenter.frames().length };
      await frameEl.evaluate((node, doc) => { node.srcdoc = doc; }, realDoc);
      await mail.getByRole('link', { name: 'View offer' }).waitFor();
      assertStyles(await styles(mail), real.subject);
    });
    assert.deepEqual(suite.receipt.consoleErrors, []);
  });
