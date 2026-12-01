// Writes the synthetic demo preparation file (FUCQ-479) from the Node fixtures. Offline only: switchPrincipal is
// never used at runtime. Run: see services/gcsp-api/README.md. Needs no node_modules (pg is stubbed).
import { writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import '../node-baseline/pg-stub.mjs';
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const m = (p) => import(root + p);
const { createMemoryRepository, createMemoryStore } = await m('server/gcsp/repository/index.js');
const { createPolicyService } = await m('server/gcsp/policy/index.js');
const { createDemoRuntime } = await m('server/gcsp/clock/index.js');
const { seedManualDemoContext } = await m('server/gcsp/manual-context/fixtures.js');
const { loadDemoPrincipalSeed } = await m('server/gcsp/fixtures/principals.js');
const { loadScenarioCatalogue } = await m('server/gcsp/fixtures/scenarios/index.js');
const out = process.argv[2];
const instant = '2026-11-05T09:00:00.000Z';
const policy = createPolicyService();
const repository = createMemoryRepository({ store: createMemoryStore(), now: () => instant }); await repository.open();
const runtime = await createDemoRuntime({ repository, policy, environmentId: 'scenario-baseline', environmentKind: 'synthetic',
  policyAsOf: instant, commandId: 'bootstrap', sessionNow: () => instant });
const { identity } = runtime.value; const clock = runtime.value.clock;
const presenter = (await identity.createPresenterSession('presenter')).value.context;
const run = (await repository.currentRun('scenario-baseline')).value;
const read = { runId: run.runId, asOf: instant, policyVersion: run.policyVersion };
const seed = await loadDemoPrincipalSeed(policy, read);
const principals = [];
// FUCQ-528: Sam gets a plug-in essential no released car meets and a renewal moved to 2027-03-16, so Greg's plan
// orders for him while the run date is 2026-11-17 to 2027-01-19 (horizon 120d, lead 56d; DemoOrderWindowGuardTest).
const ORDERABLE = 'employee-sam';
const later = (date) => new Date(Date.parse(date) + 105 * 86400000).toISOString().slice(0, date.length);
const laterContract = (c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k,
  /Date$/.test(k) && k !== 'returnedDate' && typeof v === 'string' ? later(v) : v]));
const withOrderableNeed = (employeeId, record) => {
  if (employeeId !== ORDERABLE) return record;
  const own = record.drivers.find((d) => d.kind === 'employee' && d.employeeId === employeeId);
  const current = record.contracts.find((c) => c.status === 'current');
  const fuel = { value: 'phev', operator: 'equals', unit: null, state: 'confirmed', source: own.eligible.provenance.sourceRef,
    confirmedAt: own.eligible.provenance.observedAt };
  const facts = record.employeeFacts;
  return { ...record,
    employeeFacts: { ...facts, essentials: { ...facts.essentials, fuel },
      requiredBy: { ...facts.requiredBy, value: later(facts.requiredBy.value) } },
    contracts: record.contracts.map((c) => (c === current ? laterContract(c) : c)),
    histories: record.histories.map((h) => ({ ...h, entries: h.entries.map((e) => (e.contractId === current.contractId ? laterContract(e) : e)) })) };
};
for (const p of seed.value.principals.filter((x) => x.roles.includes('employee'))) {
  const context = (await identity.switchPrincipal(presenter, p.principalId, `switch-${p.principalId}`)).value.context;
  await seedManualDemoContext({ repository, policy, clock, identity, context });
  const employee = (await repository.read(context, { table: 'employees', key: { runId: run.runId, employeeId: p.employeeId } })).value;
  const slots = (await repository.query(context, 'entitlement_slots', { employeeId: p.employeeId })).value;
  const attributes = ({ employeeId, entitlementSlotId, capacity, runId, version, createdAt, updatedAt, ...rest }) => rest;
  principals.push({ employeeId: p.employeeId, name: p.name, roles: p.roles, companyId: p.companyId, schemeId: p.schemeId,
    gradeId: p.gradeId, entitlementSlotId: p.entitlementSlotId, record: withOrderableNeed(p.employeeId, employee.contract.manualContext), recordVersion: employee.version,
    slots: slots.map((s) => ({ slotId: s.entitlementSlotId, capacity: s.capacity, attributes: attributes(s), version: s.version })) });
}
// FUCQ-350: 14 non-login employees whose confirmed, non-engaged briefs lift every Greg demand row to 5 or more, Paula's included.
// Renewals sit far past the order horizon, so Greg's order plan excludes them and is unchanged.
const COHORT = [
  ['Oliver', 'Hartley', null, 'estate', null], ['Priya', 'Nair', null, 'estate', null],
  ['Callum', 'Fraser', null, 'estate', null], ['Megan', 'Doyle', null, 'estate', null],
  ['Imogen', 'Brooks', 'U11 X1', 'suv', 'diesel'], ['Tariq', 'Mahmood', 'U11 X1', 'suv', 'diesel'],
  ['Rebecca', 'Sutton', 'U11 X1', 'suv', 'diesel'], ['Lewis', 'Carmichael', 'U11 X1', 'suv', 'diesel'],
  ['Niamh', 'Gallagher', 'U11 X1', 'suv', 'diesel'], ['Harvey', 'Whitlock', 'G42 Coupe', 'coupe', 'petrol'],
  ['Zoe', 'Pritchard', 'G42 Coupe', 'coupe', 'petrol'], ['Dev', 'Kapoor', 'G42 Coupe', 'coupe', 'petrol'],
  ['Eilidh', 'Rutherford', 'G42 Coupe', 'coupe', 'petrol'], ['Samir', 'Aziz', 'G42 Coupe', 'coupe', 'petrol']];
const GRADES = ['G7', 'G1-6'];
const paula = principals.find((x) => x.employeeId === 'employee-paula');
const cohort = COHORT.map(([first, last, modelLine, body, fuel], i) => {
  const n = String(i + 1).padStart(2, '0'); const id = `employee-cohort-${n}`; const name = `${first} ${last}`;
  const key = last.toUpperCase().slice(0, 5).padEnd(5, '9');
  const swaps = [['employee-paula', id], ['slot-paula', `slot-cohort-${n}`], ['Paula Mason', name], ['E749057', `E81${n}00`],
    ['MASON900000PM9XX', `${key}9000${n}${first[0]}9XX`], ['WARD9900000CW9XX', `PARTN9000${n}XX9XX`], ['Casey Ward', `Jamie ${last}`],
    ['27 Ashdown Road', `${20 + i} Ashdown Road`], ['paula.mason@gcsp-demo.com', `${first}.${last}@gcsp-demo.com`.toLowerCase()],
    ['01632 960000', `01632 960${n}0`]];
  const text = swaps.reduce((t, [from, to]) => t.split(from).join(to), JSON.stringify({ record: paula.record, slots: paula.slots }));
  if (/paula|mason|casey|ward\b/i.test(text)) throw new Error('cohort template still names Paula');
  const { record, slots } = JSON.parse(text);
  const gradeId = GRADES[i % GRADES.length]; record.account.gradeId = gradeId;
  const own = { actualCollectionDate: '2025-03-31', contractEndDate: '2028-03-31', earliestCollectionDate: '2028-03-12',
    latestCollectionDate: '2028-03-31', months: 36, currentOdometer: { value: 21000, unit: 'mi' } };
  record.contracts = record.contracts.map((c) => (c.status === 'current' ? { ...c, ...own } : c));
  record.histories = record.histories.map((h) => ({ ...h, entries: h.entries.map((e) => (e.status === 'current' ? { ...e, ...own } : e)) }));
  record.employeeFacts.requiredBy.value = '2028-03-31T23:59:59.999Z';
  const brief = { preferences: { body: { value: body, importance: 60 + (i * 7) % 40 },
    ...(fuel ? { fuel: { value: fuel, importance: 50 + (i * 11) % 40 } } : {}) },
    essentials: { seats: 5, charging: 'not-ready', ...(modelLine ? { modelLine } : {}) }, consent: { search: false, hold: false } };
  return { employeeId: id, name, companyId: paula.companyId, schemeId: paula.schemeId, gradeId, entitlementSlotId: `slot-cohort-${n}`,
    record, recordVersion: paula.recordVersion, slots, brief };
});
const catalogue = (await loadScenarioCatalogue({ policy, read })).value;
const keep = ['scenarioId', 'name', 'kind', 'ownerStory', 'epics', 'stories', 'scenarioVersion', 'fixtureVersion', 'principalIds', 'requiredCapabilities', 'steps', 'variants', 'inputs'];
const everyone = seed.value.principals.map(({ principalId, employeeId, name, roles }) => ({ principalId, employeeId, name, roles }));
writeFileSync(out, JSON.stringify({ schemaVersion: 1, preparationVersion: 'demo-preparation-v2',
  label: 'Synthetic demo preparation, fictional people',
  generatedFrom: { generator: 'services/gcsp-api/tools/scenario-baseline/generate.mjs', policyVersion: run.policyVersion,
    sourceCommit: execSync('git rev-parse HEAD', { cwd: root }).toString().trim() },
  capacity: seed.value.capacity, principals, cohort,
  catalogue: { catalogueVersion: catalogue.catalogueVersion, directory: everyone,
    scenarios: catalogue.scenarios.map((s) => Object.fromEntries(keep.map((k) => [k, s[k]]))) } }, null, 1) + '\n');
console.log('principals', principals.length, 'cohort', cohort.length, 'scenarios', catalogue.scenarios.length);
