// FUCQ-321: painted Paula and Greg copy and emails never read as a demo or as synthetic data.
// Only painted text and visible attributes are checked, never identifiers, provenance or basis prose.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';
const BANNED = /\b(?:demos?|demonstrations?|synthetic|fictional|made[- ]up|examples?|samples?|not real|invented|pretend(?:ed)?)\b|\.invalid\b|@example\.|example\.com/gi;
// FUCQ-373: car images carry no representative-image disclaimer either.
const DISCLAIMER = /\brepresentative\b|\bimage disclaimer\b|\bimage,? not (?:this|your)\b|\bnot (?:this|your) exact car\b/gi;
// The collaborator-approved account domain is allowed only inside a complete email address.
const EMAIL = /[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+(?![a-z0-9_@-])/gi;
const ATTRIBUTES = ['title', 'aria-label', 'aria-description', 'placeholder', 'alt'];
const covered = []; let assertions = 0;
const seed = JSON.parse(readFileSync(new URL('../gcsp/policy/seed-v1.json', import.meta.url), 'utf8'));
const assumption = (key) => seed.assumptions.find((row) => row.key === key).value;
const principals = assumption('identity.demo.principals');

const jsdomErrors = []; // Any uncaught page error fails the run; nothing is swallowed.
const virtualConsole = new VirtualConsole(); virtualConsole.on('jsdomError', (error) => jsdomErrors.push(error));
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://painted.test/', pretendToBeVisual: true, virtualConsole });
const { window } = dom;
for (const name of ['window', 'document', 'HTMLElement', 'Node', 'CustomEvent', 'customElements', 'DOMException', 'location']) {
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true });
}
after(() => window.close());
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const settle = async () => { for (let i = 0; i < 4; i += 1) await tick(); };
const host = () => { const node = document.createElement('div'); document.body.append(node); return node; };

/** Painted words in a text blob, with a little context for the failure message. */
function words(text) {
  const source = String(text);
  const scanned = source.replace(EMAIL, (email) => email.slice(email.lastIndexOf('@') + 1).toLowerCase() === 'gcsp-demo.com' ? ' '.repeat(email.length) : email);
  return [...scanned.matchAll(BANNED), ...scanned.matchAll(DISCLAIMER)].map((m) => `"${source.slice(Math.max(0, m.index - 25), m.index + m[0].length + 25).replace(/\s+/g, ' ')}"`);
}
/** Painted text: text nodes joined by spaces, skipping hidden, script and style subtrees. */
function visibleText(node, parts = []) {
  if (node.nodeType === 3) parts.push(node.nodeValue);
  else if (node.nodeType === 1 || node.nodeType === 11) {
    if (node.nodeType === 1 && (node.hasAttribute('hidden') || ['SCRIPT', 'STYLE', 'TEMPLATE'].includes(node.tagName))) return parts;
    for (const child of node.childNodes) visibleText(child, parts);
  }
  return parts;
}
/** Visible text plus every visible attribute value under (and including) a root. */
function painted(root) {
  const found = [{ where: 'text', text: visibleText(root).join(' ') }];
  const shown = (node) => !node.closest('[hidden]');
  for (const node of [root, ...root.querySelectorAll('*')].filter(shown)) {
    for (const name of ATTRIBUTES) if (node.hasAttribute?.(name)) found.push({ where: `[${name}]`, text: node.getAttribute(name) });
    const type = node.getAttribute?.('type');
    if (node.tagName === 'BUTTON' || (node.tagName === 'INPUT' && ['button', 'submit', 'reset'].includes(type))) {
      if (node.value) found.push({ where: '[value]', text: node.value });
    }
  }
  return found;
}
function check(view, root, expected) {
  covered.push(view);
  if (expected) assert.match(root.textContent, expected, `${view} did not render the expected view`);
  const hits = painted(root).flatMap(({ where, text }) => words(text).map((hit) => `${where} ${hit}`));
  assertions += 1;
  assert.deepEqual(hits, [], `${view} paints demo or synthetic wording`);
}
function checkText(view, text) {
  covered.push(view); assertions += 1;
  assert.deepEqual(words(text), [], `${view} paints demo or synthetic wording`);
}

// ---------------------------------------------------------------------------------------------
// Real service data for Paula: names, sites and scheme labels come from the seed, not from a fixture.
const [{ createMemoryRepository, createMemoryStore }, { createPolicyService }, { createDemoRuntime }, manualContext, { seedManualDemoContext }] = await Promise.all([
  import('../gcsp/repository/index.js'), import('../gcsp/policy/index.js'), import('../gcsp/clock/index.js'),
  import('../gcsp/manual-context/index.js'), import('../gcsp/manual-context/fixtures.js')]);
const INSTANT = '2026-11-05T09:00:00.000Z';
async function paulaService(principal = 'demo-paula') {
  const repository = createMemoryRepository({ store: createMemoryStore(), now: () => INSTANT }); await repository.open();
  const policy = createPolicyService();
  const runtime = await createDemoRuntime({ repository, policy, environmentId: 'painted-copy', environmentKind: 'synthetic',
    policyAsOf: INSTANT, commandId: 'bootstrap', sessionNow: () => INSTANT });
  const { clock, identity } = runtime.value;
  const presenter = await identity.createPresenterSession('presenter');
  const acting = await identity.switchPrincipal(presenter.value.context, principal, 'painted-copy');
  const f = { repository, policy, clock, identity, presenter, acting, context: acting.value.context };
  await seedManualDemoContext(f);
  f.service = new manualContext.ManualContextService({ ...f, ports: manualContext.createRepositoryManualPorts(f) });
  return f;
}

// ---------------------------------------------------------------------------------------------
// Run-restarted, access and stale-page screens from the kit
const kit = await import('../../blocks/gcsp/kit/run-restarted.js');
test('the restarted, access-needed and stale-page screens paint no demo or run wording', () => {
  for (const [name, screen] of [['screen', kit.runRestartedScreen()], ['notice', kit.runRestartedNotice().root], ['access lapsed', kit.accessLapsedScreen()]]) {
    const root = host(); root.append(screen); check(`kit restarted ${name}`, root); root.remove();
  }
});

const stripTags = (html) => html.replace(/<(style|script|title)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');

// ---------------------------------------------------------------------------------------------
// Order progress
const { orderProgressBody } = await import('../../blocks/gcsp/order-progress/order-progress-body.js');
const orderFixtures = (await import('../../blocks/gcsp/order-progress/fixtures.js')).orderProgressFixtures();
test('order progress paints no demo or synthetic wording in any of its states', () => {
  for (const name of Object.keys(orderFixtures.states)) {
    const node = orderProgressBody({ progress: structuredClone(orderFixtures.states[name]), car: orderFixtures.car });
    const root = host(); root.append(node); check(`order progress:${name}`, root, /\S/); root.remove();
  }
  const pending = orderProgressBody({ progress: structuredClone(orderFixtures.states['appointment-requested']), car: orderFixtures.car, pending: true, message: 'Saving' });
  const root = host(); root.append(pending); check('order progress:pending', root); root.remove();
});

// ---------------------------------------------------------------------------------------------
// Greg: order plan, publish, route comparison
const planFixtures = await import('../../blocks/gcsp/greg/plan/fixtures.js');
const { mountGregOrderPlan } = await import('../../blocks/gcsp/greg/plan/panel.js');
const { driveToState } = await import('../../blocks/gcsp/greg/plan/gallery.js');
const { galleryPolicy, galleryPreview } = await import('../../blocks/gcsp/greg/publish/gallery.js');
const { mountGregComparison } = await import('../../blocks/gcsp/greg/comparison/panel.js');
const comparisonFixtures = await import('../../blocks/gcsp/greg/comparison/fixtures.js');
const { outcomeToState } = await import('../../blocks/gcsp/greg/comparison/http-adapter.js');
const openAll = (root) => root.querySelectorAll('details').forEach((node) => { node.open = true; });
const stored = JSON.parse(readFileSync(new URL('./fixtures/gcsp-comparison-process-result.json', import.meta.url), 'utf8')).storedResult;
// Only a shown, enabled button is pressed, as a user could; hidden or disabled ones fail the test.
const click = (root, label) => {
  const node = [...root.querySelectorAll('button')].find((b) => b.textContent === label || b.textContent.startsWith(label));
  assert.ok(node && !node.closest('[hidden]') && !node.disabled, `${label} is not reachable`); node.click();
};
const until = async (done, what) => { for (let i = 0; i < 100 && !done(); i += 1) await tick(10); assert.ok(done(), what); };

test('the order plan paints no demo or synthetic wording in any plan state', async () => {
  for (const name of planFixtures.FIXTURE_NAMES) {
    const root = host(); root.className = 'gcsp';
    const destroy = mountGregOrderPlan(root, { adapter: planFixtures.planFixtureAdapter(name), commandId: () => 'plan-command' });
    await settle(); driveToState(root, name); await tick(300); await settle(); openAll(root); check(`order plan:${name}`, root); destroy(); root.remove();
  }
});

test('the route comparison paints no demo or synthetic wording, with assumptions and experiments expanded', async () => {
  const adapters = [...comparisonFixtures.FIXTURE_NAMES.map((name) => [name, comparisonFixtures.comparisonFixtureAdapter(name)]),
    ['stored process result', { load: async () => outcomeToState(200, { status: 'ok', value: stored }) }],
    ...comparisonFixtures.EXPERIMENT_FIXTURE_NAMES.map((name) => [name, comparisonFixtures.experimentFixtureAdapter(name)])];
  for (const [name, adapter] of adapters) {
    const root = host(); root.className = 'gcsp'; const destroy = mountGregComparison(root, { adapter, pollMs: 0 }); await settle(); openAll(root);
    check(`comparison:${name}`, root, /\S/);
    for (const option of root.querySelectorAll('.gcsp-comparison-picker [data-value]')) { option.click(); await settle(); openAll(root); check(`comparison:${name}, ${option.dataset.value}`, root); }
    destroy(); root.remove();
  }
});

// ---------------------------------------------------------------------------------------------
// Presenter strip and the captured email viewer
const { mountPresenterControls } = await import('../../blocks/gcsp/presenter-controls/controls.js');
const { messageList } = await import('../../blocks/gcsp/presenter/message-list.js');
const outboxFixtures = await import('../../blocks/gcsp/presenter/fixtures.js');
const { createScenarioService } = await import('../gcsp/scenarios/index.js');
const { createPresenterControlsService } = await import('../gcsp/presenter-controls/index.js');

test('the presenter strip paints no demo or synthetic wording, with its principals and scenarios from the real services', async () => {
  const f = await paulaService(); const scenarios = createScenarioService({ repository: f.repository, policy: f.policy, clock: f.clock, identity: f.identity });
  const controls = createPresenterControlsService({ clock: f.clock, identity: f.identity, scenarios });
  const presenter = f.presenter.value.context;
  const ok = (value) => ({ status: 'ok', value });
  const adapter = { readControls: () => controls.readState(presenter), readScenarios: () => scenarios.readCatalogue(presenter),
    readContext: async () => ok({ principalId: 'demo-presenter', name: 'Presenter', roles: ['presenter'] }),
    tick: (input) => controls.tick(presenter, input), reset: async () => ({ status: 'unavailable' }), switchPrincipal: async () => ({ status: 'unavailable' }) };
  const catalogue = await scenarios.readCatalogue(presenter); assert.equal(catalogue.status, 'ok');
  const mount = (use) => { const root = host(); return { root, control: mountPresenterControls(root, { adapter: use, commandId: () => 'strip-command' }) }; };
  const ready = async (root) => { const note = () => root.querySelector('.gcsp-presenter-controls .gcsp-note[role=status]').textContent;
    await until(() => note() === 'Presenter controls ready', 'the strip never reported ready'); await settle(); };
  const shown = (root) => { assert.equal(root.querySelector('.gcsp-presenter-controls').closest('[hidden]'), null, 'the strip is hidden'); };

  // Real services: the visible strip lists the real scenario catalogue and the seed principals, then Tick runs.
  { const { root, control } = mount(adapter); await ready(root); control.root.open = true; shown(root);
    const picked = (label) => [...root.querySelectorAll(`fieldset:has(legend) [data-value]`)].filter((n) => n.closest('fieldset').querySelector('legend').textContent === label);
    assert.deepEqual(picked('Scenario').map((n) => n.dataset.value), catalogue.value.scenarios.map((row) => row.scenarioId), 'the real catalogue is not mounted');
    assert.ok(picked('Acting principal').length >= principals.length, 'the seed principals are not mounted');
    check('presenter strip:real services', root, /Tick/);
    for (const row of catalogue.value.scenarios) assert.ok(root.textContent.includes(row.name), `${row.name} is not painted`);
    click(root, 'Tick'); await settle(); await tick(50); shown(root); check('presenter strip:real services, after Tick', root); control.destroy(); root.remove(); }

  // Refused Tick: a forbidden reply after a successful load paints its message.
  { const { root, control } = mount({ ...adapter, tick: async () => ({ status: 'forbidden' }) }); await ready(root); control.root.open = true; shown(root);
    click(root, 'Tick'); await until(() => /Action not completed/.test(root.textContent), 'the refusal is not painted'); check('presenter strip:tick refused', root, /Not permitted/); control.destroy(); root.remove(); }

  // Stale run and unavailable controls start from a successful visible load; a visible Refresh then meets the failure.
  for (const [name, reply, expected] of [['stale run', { status: 'stale-run' }, /Reload/], ['controls unavailable', { status: 'unavailable' }, /Readback unavailable/]]) {
    let fail = false; const { root, control } = mount({ ...adapter, readControls: async () => (fail ? reply : adapter.readControls()) });
    await ready(root); control.root.open = true; shown(root); fail = true; click(root, 'Refresh readback');
    await until(() => expected.test(root.textContent), `${name} did not paint its message`); shown(root); check(`presenter strip:${name}`, root, expected); control.destroy(); root.remove();
  }

  // Controls that are unavailable from the start stay hidden and are never activated.
  for (const [name, reply] of [['stale run', { status: 'stale-run' }], ['controls unavailable', { status: 'unavailable' }]]) {
    const { root, control } = mount({ ...adapter, readControls: async () => reply }); await settle(); await tick(50);
    assert.equal(control.root.hidden, true, `${name} from the start must stay hidden`); assert.deepEqual(painted(root), [{ where: 'text', text: '' }], `${name} paints nothing`);
    covered.push(`presenter strip:${name}, hidden from the start`); control.destroy(); root.remove();
  }
  assert.deepEqual(jsdomErrors.map(String), [], 'unexpected JSDOM errors');
});

test('the captured email list paints no demo or synthetic wording, including the open message', async () => {
  for (const name of ['messages', 'retrying', 'failed']) {
    const { messages } = await outboxFixtures.fixtureAdapter(name).loadMessages();
    const root = host(); const handle = messageList({ messages }); root.append(handle.root);
    check(`outbox:${name}`, root, /Captured|Retrying|Failed/);
    for (let i = 0; i < Math.min(4, messages.length); i += 1) {
      handle.select(messages[i].jobId);
      check(`outbox:${name}, message ${i + 1}`, root); const frame = root.querySelector('iframe'); if (frame?.srcdoc) checkText(`outbox:${name}, message ${i + 1} body`, stripTags(frame.srcdoc));
    }
    handle.destroy(); root.remove();
  }
});

// ---------------------------------------------------------------------------------------------
// Emails
const { renderOfferMessage } = await import('../gcsp/notify/templates.js');
const { renderCaseMessage } = await import('../gcsp/cases/notification.js');

test('the offer and renewal case emails paint no demo or synthetic wording', () => {
  const paula = principals.find((p) => p.principalId === 'demo-paula');
  const employee = { employeeId: paula.employeeId, name: paula.name };
  const now = '2026-11-05T09:00:00.000Z'; const link = '/gcsp/offer?offer=o-1';
  const quote = { facts: { display: { name: 'BMW 320i Touring' } }, terms: { points: { value: 1100, unit: 'points' } } };
  const offers = [renderOfferMessage({ offer: { expiresAt: '2026-11-05T11:00:00.000Z', state: 'active' }, quote, employee, offerLink: link, now }),
    renderOfferMessage({ offer: { expiresAt: '2026-11-05T11:00:00.000Z', state: 'expired' }, quote, employee, offerLink: link, now }),
    renderOfferMessage({ offer: { expiresAt: '2026-11-05T11:00:00.000Z', state: 'active' }, employee: { employeeId: 'e' }, offerLink: link, now })];
  const update = { employeeId: paula.employeeId, caseId: 'case-1', caseVersion: 1, status: 'open', owner: { name: 'Scheme team', role: 'scheme-team' },
    reason: 'My replacement may miss my contract end.', nextAction: 'Review the renewal options.', dueAt: '2026-11-06T12:00:00.000Z', occurredAt: now };
  const cases = [renderCaseMessage({ update, employee }), renderCaseMessage({ update, employee: { employeeId: paula.employeeId } })];
  offers.forEach((m, i) => { checkText(`offer email ${i + 1} subject`, m.subject); checkText(`offer email ${i + 1} text`, m.textBody);
    checkText(`offer email ${i + 1} html`, stripTags(m.htmlBody)); checkText(`offer email ${i + 1} recipient`, m.recipient.name); });
  cases.forEach((m, i) => { checkText(`case email ${i + 1} subject`, m.subject); checkText(`case email ${i + 1} text`, m.textBody);
    checkText(`case email ${i + 1} html`, stripTags(m.htmlBody)); checkText(`case email ${i + 1} recipient`, m.recipient.name); });
});

// ---------------------------------------------------------------------------------------------
// Seed display values
test('the policy seed display values that reach the screen carry no demo or synthetic wording', () => {
  const terms = assumption('ordering.terms.v1'); const manual = assumption('manual.context.v1');
  const catalog = assumption('orderPlan.catalog.v1');
  const painted = [
    ...principals.map((p) => [`principal ${p.principalId}`, p.name]),
    ...manual.locations.map((l) => [`site ${l.locationId}`, l.label]),
    ['terms wording', terms.wording], ...Object.entries(terms.wordingByMode ?? {}).map(([mode, text]) => [`terms wording ${mode}`, text]),
    ...terms.declarations.map((d) => [`declaration ${d.id}`, d.label]),
    ...assumption('ordering.approvalStages.v1').map((stage) => [`approval stage ${stage}`, stage]),
    ...catalog.derivatives.flatMap((d) => [[`catalog ${d.derivativeId} model`, d.production.model], [`catalog ${d.derivativeId} derivative`, d.production.derivative]]),
    ['policy version', seed.policyVersion],
    ['decline reason', assumption('lifecycle.approval.declineScenario.v1').reason],
    ['document failure reason', assumption('lifecycle.documents.scenario.v1').failureReason],
    ['appointment proposal reason', assumption('lifecycle.appointments.scenario.v1').proposalReason],
  ];
  for (const [label, text] of painted) checkText(`seed ${label}`, String(text ?? ''));
});

test('the matcher sees visible attributes, shown addresses and glued words, and ignores hidden text', () => {
  const root = host();
  root.innerHTML = '<p>Run <b>demo-1</b></p><button aria-label="Demo mode">Go</button><a title="made up">x</a><p>mail a@b.invalid</p><p hidden>synthetic</p><span>Examples</span>';
  const hits = painted(root).flatMap(({ where, text }) => words(text).map((hit) => `${where} ${hit}`));
  assert.equal(hits.length, 5, hits.join(' | ')); assert.ok(!hits.some((hit) => /synthetic/.test(hit)));
  root.remove();
});

test('the matcher exempts only complete emails at the approved gcsp-demo.com domain', () => {
  for (const text of ['paula.mason@gcsp-demo.com', 'Contact <Greg.Lawson@GCSP-DEMO.COM>.', 'Email paula.mason@gcsp-demo.com.']) {
    assert.deepEqual(words(text), [], text);
  }
  assert.equal(words('demo paula.mason@gcsp-demo.com demo').length, 2, 'surrounding demo prose stays banned');
  for (const text of ['gcsp-demo.com', 'paula.mason@gcsp-demo.com.invalid', 'paula.mason@gcsp-demo.com.evil', 'paula.mason@gcsp-demo.com_evil', 'paula.mason@other-demo.com', 'paula.mason@example.com', 'synthetic']) {
    assert.ok(words(text).length > 0, text);
  }
});

test('coverage summary', () => { assert.deepEqual(jsdomErrors.map(String), [], 'unexpected JSDOM errors'); console.log(`painted-copy views checked: ${covered.length}; assertions: ${assertions}`); assert.ok(covered.length > 0); });
