import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile, mkdir, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { PUBLIC_ENV_KEYS, validateRuntimeConfig, runtimeConfigFromEnv, contentSecurityPolicy } from '../../scripts/gcsp-runtime-config.mjs';
import { assembleGcspStatic, GCSP_FIXED_ROUTES, GCSP_DYNAMIC_ROUTES } from '../../scripts/build-gcsp-static.mjs';

// FUCQ-533: one Blueprint per environment; each file asserts its own names and branch.
const BLUEPRINTS = [{ file: 'render.gcsp-buddy.yaml', prefix: 'gcsp-buddy', branch: 'gcsp-poc' },
  { file: 'render.gcsp-buddy-dev.yaml', prefix: 'gcsp-buddy-dev', branch: 'gcsp-poc-dev' }];
const readBlueprint = (file) => readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
const producer = fileURLToPath(new URL('../../scripts/gcsp-runtime-config.mjs', import.meta.url));
const config = (id = 'isolated-dev') => ({
  schemaVersion: 1, environmentId: id, apiBaseUrl: `https://${id}-api.example/api/gcsp/v1`,
  oidc: { authority: `https://${id}-identity.example/realms/gcsp`, clientId: `${id}-public-client`, scope: 'openid profile email',
    redirectUri: `https://${id}-web.example/gcsp/auth/callback`, postLogoutRedirectUri: `https://${id}-web.example/gcsp/` },
});
const envFor = (value) => Object.fromEntries(Object.entries(PUBLIC_ENV_KEYS).map(([field, key]) => [key, value[field] ?? value.oidc[field]]));

test('runtime: two public environments map exactly and leave their inputs unchanged', () => {
  for (const id of ['isolated-dev', 'second-dev']) {
    const value = config(id); value.oidc.scope = 'openid profile gcsp-api';
    const original = structuredClone(value);
    const parsed = runtimeConfigFromEnv({ ...envFor(value), DATABASE_PASSWORD: 'never-public', GCSP_CLIENT_SECRET: 'never-public',
      GCSP_IDENTITY_PROVIDER: 'oidc', GCSP_OIDC_ISSUER: value.oidc.authority,
      GCSP_OIDC_JWKS_URI: `${value.oidc.authority}/protocol/openid-connect/certs`,
      GCSP_OIDC_AUDIENCE: 'backend-only-audience', GCSP_OIDC_AUTHORIZED_PARTY: value.oidc.clientId,
      GCSP_OIDC_REQUIRED_SCOPES: 'gcsp-api', GCSP_OIDC_ROLE_CLAIM: 'realm_access.roles',
      GCSP_OIDC_ACCOUNTS: '[{"subject":"backend-only-subject","roles":["greg"]}]',
      GCSP_ENVIRONMENT_ID: id, GCSP_RUN_ID: 'backend-only-run', GCSP_POLICY_VERSION: 'backend-only-policy' });
    assert.deepEqual(parsed, value);
    assert.deepEqual(validateRuntimeConfig(value), value);
    assert.deepEqual(value, original);
    assert.notEqual(parsed.oidc, value.oidc);
    assert.doesNotMatch(JSON.stringify(parsed), /never-public|PASSWORD|SECRET|backend-only|GCSP_OIDC|realm_access/u);
  }
  const missing = envFor(config()); delete missing.GCSP_PUBLIC_OIDC_CLIENT_ID;
  assert.throws(() => runtimeConfigFromEnv(missing), /GCSP_PUBLIC_OIDC_CLIENT_ID is required/u);
});

test('runtime: local HTTP is explicit and restricted to loopback URLs', () => {
  for (const hostname of ['localhost', '127.0.0.1', '[::1]']) {
    const value = config();
    value.apiBaseUrl = `http://${hostname}:8080/api/gcsp/v1`;
    value.oidc.authority = `http://${hostname}:9000/realms/local`;
    value.oidc.redirectUri = `http://${hostname}:4200/gcsp/auth/callback`;
    value.oidc.postLogoutRedirectUri = `http://${hostname}:4200/gcsp/`;
    assert.deepEqual(validateRuntimeConfig(value, { environment: 'local' }), value);
    assert.throws(() => validateRuntimeConfig(value), /requires HTTPS/u);
    assert.match(contentSecurityPolicy(value, { environment: 'local' }), /connect-src 'self' http:/u);
  }
  assert.throws(() => validateRuntimeConfig(config(), { environment: 'production' }), /must be local or deployed/u);
});

test('runtime: unsupported and secret-bearing configuration fields fail closed', () => {
  for (const field of ['clientSecret', 'accessToken', 'refreshToken', 'databaseUrl', 'audience', 'jwksUri', 'accounts', 'roleClaim', 'unexpected']) {
    for (const target of ['root', 'oidc']) {
      const value = config(); (target === 'root' ? value : value.oidc)[field] = 'sensitive-value';
      assert.throws(() => validateRuntimeConfig(value), (error) => /unsupported field/u.test(error.message) && !error.message.includes('sensitive-value'));
    }
  }
  for (const value of [null, [], 'config', { ...config(), schemaVersion: '1' }]) assert.throws(() => validateRuntimeConfig(value));
  const missing = config(); delete missing.oidc.authority;
  assert.throws(() => validateRuntimeConfig(missing), /oidc.authority is required/u);
  for (const bad of ['', ' ', '\nvalue', 'value\u0000', ' value', 'value ']) {
    const value = config(); value.environmentId = bad;
    assert.throws(() => validateRuntimeConfig(value), /environmentId/u);
    value.environmentId = 'dev'; value.oidc.clientId = bad;
    assert.throws(() => validateRuntimeConfig(value), /oidc.clientId/u);
  }
});

test('runtime: every URL rejects unsafe schemes, remote HTTP, credentials, query and fragment', () => {
  const fields = ['apiBaseUrl', 'authority', 'redirectUri', 'postLogoutRedirectUri'];
  for (const field of fields) {
    for (const bad of ['javascript:alert(1)', '//host.example/path', 'http://remote.example/path', 'http://localhost.evil.example/path',
      'https://user:password@host.example/path', 'https://host.example/path?x=1', 'https://host.example/path?',
      'https://host.example/path#secret', 'https://host.example/path#', 'https://host.example/with space', 'https://host.example\\path',
      'https://host.example/\npath']) {
      const value = config(); (field === 'apiBaseUrl' ? value : value.oidc)[field] = bad;
      assert.throws(() => validateRuntimeConfig(value, { environment: 'local' }), undefined, `${field}: ${bad}`);
    }
  }
});

test('runtime: versioned API and registered frontend callback paths and scopes are required', () => {
  for (const bad of ['https://api.example', 'https://api.example/api/gcsp/v1/', 'https://api.example/api/gcsp/v2']) {
    const value = config(); value.apiBaseUrl = bad;
    assert.throws(() => validateRuntimeConfig(value), /must end with \/api\/gcsp\/v1/u);
  }
  for (const [field, bad] of [['redirectUri', 'https://isolated-dev-web.example/other'],
    ['postLogoutRedirectUri', 'https://isolated-dev-web.example/gcsp'], ['postLogoutRedirectUri', 'https://other.example/gcsp/']]) {
    const value = config(); value.oidc[field] = bad; assert.throws(() => validateRuntimeConfig(value));
  }
  for (const bad of ['profile', 'notopenid', 'openid-extra profile', 'profile\topenid', 'openid "bad"', 'openid \\bad']) {
    const value = config(); value.oidc.scope = bad; assert.throws(() => validateRuntimeConfig(value), /oidc.scope/u);
  }
  const minimal = config(); minimal.oidc.scope = 'openid'; assert.deepEqual(validateRuntimeConfig(minimal), minimal);
});

test('runtime: CSP admits only configured API/OIDC connection origins and supported static resources', () => {
  const value = config(); const csp = contentSecurityPolicy(value);
  const directives = Object.fromEntries(csp.split('; ').map((entry) => { const [name, ...sources] = entry.split(' '); return [name, sources]; }));
  assert.deepEqual(directives['connect-src'], ["'self'", 'https://isolated-dev-api.example', 'https://isolated-dev-identity.example']);
  assert.deepEqual(directives['frame-src'], ["'none'"]);
  assert.deepEqual(directives['form-action'], ["'self'"]);
  assert.deepEqual(directives['script-src'], ["'self'"]);
  assert.deepEqual(directives['style-src'], ["'self'", "'unsafe-inline'"]);
  assert.deepEqual(directives['font-src'], ["'self'"]);
  assert.deepEqual(directives['img-src'], ["'self'", 'data:', 'blob:', 'https:']);
  assert.deepEqual(directives['base-uri'], ["'self'"]);
  assert.deepEqual(directives['object-src'], ["'none'"]);
  assert.equal(directives['frame-ancestors'], undefined);
  assert.doesNotMatch(csp, /unsafe-eval|\*|realms\/gcsp/u);
  const second = contentSecurityPolicy(config('second-dev'));
  assert.doesNotMatch(second, /isolated-dev/u);
  assert.match(second, /https:\/\/second-dev-identity.example/u);
});

test('runtime: schema keeps exact public field shape and useful string/URL/scope constraints', async () => {
  const schema = JSON.parse(await readFile(new URL('../../_config/gcsp-runtime-config.schema.json', import.meta.url), 'utf8'));
  const value = config();
  for (const [shape, input] of [[schema, value], [schema.properties.oidc, value.oidc]]) {
    assert.equal(shape.additionalProperties, false);
    assert.deepEqual([...shape.required].sort(), Object.keys(input).sort());
    assert.deepEqual(Object.keys(shape.properties).sort(), Object.keys(input).sort());
  }
  assert.equal(schema.properties.schemaVersion.const, 1);
  const string = new RegExp(schema.$defs.publicString.pattern, 'u');
  const url = new RegExp(schema.$defs.publicUrl.pattern, 'u');
  for (const good of ['a', 'environment-dev', 'public client']) assert.ok(string.test(good));
  for (const bad of ['', ' x', 'x ', 'x\n', 'x\u0000']) assert.equal(string.test(bad), false);
  for (const good of [value.apiBaseUrl, value.oidc.authority, 'http://[::1]:4200/gcsp/']) assert.ok(url.test(good));
  for (const bad of ['//host/path', 'https://user@host/path', 'https://host/path?x', 'https://host/path#x', 'https://host/path\\x']) assert.equal(url.test(bad), false);
  for (const field of ['apiBaseUrl', 'redirectUri', 'postLogoutRedirectUri', 'scope']) {
    const definition = field === 'apiBaseUrl' ? schema.properties[field] : schema.properties.oidc.properties[field];
    for (const rule of definition.allOf.filter((item) => item.pattern)) assert.ok(new RegExp(rule.pattern, 'u').test(value[field] ?? value.oidc[field]));
  }
});

test('runtime: CLI validates before writing and writes public JSON without modifying its input', async () => {
  const root = await mkdtemp(join(tmpdir(), 'gcsp-runtime-'));
  try {
    const input = join(root, 'input.json'); const output = join(root, 'runtime-config.json');
    const value = config(); const text = JSON.stringify(value);
    await writeFile(input, text);
    const run = (args, env = process.env) => spawnSync(process.execPath, [producer, ...args], { encoding: 'utf8', env, timeout: 10000, maxBuffer: 64 * 1024 });
    const failure = run(['--output', output, '--environment', 'deployed'], {});
    assert.equal(failure.status, 1); assert.match(failure.stderr, /GCSP_PUBLIC_ENVIRONMENT_ID is required/u);
    await assert.rejects(readFile(output), { code: 'ENOENT' });
    await writeFile(input, '{"clientSecret":"never-echo-this" malformed');
    const malformed = run(['--output', output, '--environment', 'deployed', '--config', input]);
    assert.equal(malformed.status, 1); assert.match(malformed.stderr, /must contain valid public configuration JSON/u);
    assert.doesNotMatch(malformed.stderr, /never-echo-this/u);
    await assert.rejects(readFile(output), { code: 'ENOENT' });
    await writeFile(input, text);
    const success = run(['--output', output, '--environment', 'deployed', '--config', input]);
    assert.equal(success.status, 0, success.stderr); assert.equal(success.stdout, '');
    assert.deepEqual(JSON.parse(await readFile(output, 'utf8')), value);
    assert.equal(await readFile(input, 'utf8'), text);
    const duplicate = run(['--output', output, '--environment', 'deployed', '--config', input]);
    assert.equal(duplicate.status, 1); assert.match(duplicate.stderr, /EEXIST/u);
    const envOutput = join(root, 'env-runtime.json');
    const envRun = run(['--output', envOutput, '--environment', 'deployed'], envFor(config('second-dev')));
    assert.equal(envRun.status, 0, envRun.stderr);
    assert.deepEqual(JSON.parse(await readFile(envOutput, 'utf8')), config('second-dev'));
  } finally { await rm(root, { recursive: true, force: true }); }
});

async function compiledFixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'gcsp-artifact-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const browser = join(root, 'browser'); const appRoot = join(root, 'app');
  await mkdir(join(browser, 'media'), { recursive: true });
  await mkdir(join(browser, 'assets/brand-logos'), { recursive: true }); await mkdir(appRoot);
  const entries = {
    'index.html': '<!doctype html><html><head><base href="/gcsp/"><link rel="stylesheet" href="styles-ABCDEF12.css"></head><body><link rel="modulepreload" href="chunk-ABCDEF12.js"><script type="module" src="main-ABCDEF12.js"></script></body></html>',
    'main-ABCDEF12.js': 'import "./chunk-ABCDEF12.js"; export const gallery = () => import("./lazy-ABCDEF12.js");',
    'chunk-ABCDEF12.js': 'export const angularFixture = true;', 'lazy-ABCDEF12.js': 'export const galleryFixture = true;',
    'styles-ABCDEF12.css': '@font-face{font-family:Fixture;src:url("./media/font-ABCDEF12.woff2")}body{font-family:Fixture}',
    'media/font-ABCDEF12.woff2': Buffer.from([0, 1, 2, 3, 255]),
    'assets/brand-logos/bmwgroup-bmw-mini.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
  };
  for (const [file, bytes] of Object.entries(entries)) await writeFile(join(browser, file), bytes);
  const pkg = { engines: { node: 'test-node', npm: 'test-npm' }, dependencies: { '@angular/core': 'test-angular' }, devDependencies: { '@angular/build': 'test-builder' } };
  for (const [file, value] of Object.entries({ 'package.json': pkg, 'package-lock.json': { lockfileVersion: 3, fixture: true }, 'angular.json': { fixture: true } })) await writeFile(join(appRoot, file), JSON.stringify(value));
  return { root, browser, appRoot, entries, revision: 'fixture-source-revision', compilerTools: { node: 'fixture-node', npm: 'fixture-npm' }, config: config() };
}

test('artifact: same compiled bytes assemble deterministically with two public configurations', async (t) => {
  const fixture = await compiledFixture(t);
  const first = await assembleGcspStatic({ ...fixture, output: join(fixture.root, 'first') });
  const repeat = await assembleGcspStatic({ ...fixture, output: join(fixture.root, 'repeat') });
  assert.deepEqual(first, repeat);
  const secondConfig = config('second-dev');
  const second = await assembleGcspStatic({ ...fixture, output: join(fixture.root, 'second'), config: secondConfig });
  assert.deepEqual(first.compiledInputs, second.compiledInputs);
  assert.deepEqual(first.compiler, second.compiler);
  assert.deepEqual(first.compiler.tools, { node: 'fixture-node', npm: 'fixture-npm' });
  assert.equal(first.compiler.inputs.length, 3);
  assert.ok(first.compiler.inputs.every((input) => /^[a-f0-9]{64}$/u.test(input.sha256)));
  assert.equal(first.sourceRevision, 'fixture-source-revision');
  for (const [file, bytes] of Object.entries(fixture.entries)) {
    assert.deepEqual(await readFile(join(fixture.browser, file)), Buffer.from(bytes), `${file}: input unchanged`);
    if (file !== 'index.html') {
      for (const variant of ['first', 'second']) assert.deepEqual(await readFile(join(fixture.root, variant, 'gcsp', file)), Buffer.from(bytes), file);
      assert.equal(first.files.find((entry) => entry.path === `gcsp/${file}`).sha256, second.files.find((entry) => entry.path === `gcsp/${file}`).sha256);
    }
  }
  const html = await readFile(join(fixture.root, 'second/gcsp/index.html'), 'utf8');
  const meta = html.indexOf('http-equiv="Content-Security-Policy"');
  assert.ok(meta > 0 && meta < html.indexOf('<link') && meta < html.indexOf('<script'));
  assert.match(html, /<base href="\/gcsp\/">/u);
  assert.match(html, /https:\/\/second-dev-api.example/u); assert.doesNotMatch(html, /isolated-dev-api/u);
  assert.deepEqual(JSON.parse(await readFile(join(fixture.root, 'second/gcsp/runtime-config.json'), 'utf8')), secondConfig);
  assert.equal(first.files.length, Object.keys(fixture.entries).length + 1);
});

test('artifact: missing initial/lazy scripts, styles, fonts and logo fail before output is written', async (t) => {
  const fixture = await compiledFixture(t);
  for (const file of ['main-ABCDEF12.js', 'lazy-ABCDEF12.js', 'styles-ABCDEF12.css', 'media/font-ABCDEF12.woff2', 'assets/brand-logos/bmwgroup-bmw-mini.svg']) {
    await rm(join(fixture.browser, file));
    const output = join(fixture.root, 'missing');
    await assert.rejects(assembleGcspStatic({ ...fixture, output }), /Missing (?:compiled dependency|required compiled brand logo)/u, file);
    await assert.rejects(readFile(join(output, 'gcsp/index.html')), { code: 'ENOENT' });
    await writeFile(join(fixture.browser, file), fixture.entries[file]);
  }
});

test('artifact: incorrect base, inline scripts, unsafe dependencies and unhashed caches fail closed', async (t) => {
  const fixture = await compiledFixture(t); const index = fixture.entries['index.html'];
  for (const [html, message] of [[index.replace('/gcsp/', '/other/'), /base href/u],
    [index.replace('</head>', '<script>alert(1)</script></head>'), /external-script CSP/u],
    [index.replace('styles-ABCDEF12.css', '../outside.css'), /escapes \/gcsp\//u]]) {
    await writeFile(join(fixture.browser, 'index.html'), html);
    await assert.rejects(assembleGcspStatic({ ...fixture, output: join(fixture.root, 'invalid') }), message);
  }
  await writeFile(join(fixture.browser, 'index.html'), index);
  await writeFile(join(fixture.browser, 'unhashed.js'), 'export const stale = true;');
  await assert.rejects(assembleGcspStatic({ ...fixture, output: join(fixture.root, 'invalid') }), /must be hashed/u);
  await rm(join(fixture.browser, 'unhashed.js'));
  await symlink(join(fixture.browser, 'main-ABCDEF12.js'), join(fixture.browser, 'linked-ABCDEF12.js'));
  await assert.rejects(assembleGcspStatic({ ...fixture, output: join(fixture.root, 'invalid') }), /must not contain symlinks/u);
});

test('artifact: output ownership and source/compiler identity are explicit', async (t) => {
  const fixture = await compiledFixture(t); const output = join(fixture.root, 'nonempty');
  await mkdir(output); await writeFile(join(output, 'preserved'), 'keep');
  await assert.rejects(assembleGcspStatic({ ...fixture, output }), /new or empty directory/u);
  assert.equal(await readFile(join(output, 'preserved'), 'utf8'), 'keep');
  await assert.rejects(assembleGcspStatic({ ...fixture, output: fixture.browser }), /separate from/u);
  const link = join(fixture.root, 'link-to-browser'); await symlink(fixture.browser, link);
  const rootLink = join(fixture.root, 'link-to-root'); await symlink(fixture.root, rootLink);
  for (const out of [join(fixture.browser, 'new'), join(link, 'new'), fixture.root, rootLink, join(rootLink, 'browser')]) {
    await assert.rejects(assembleGcspStatic({ ...fixture, output: out }), /separate from/u, out);
  }
  await assert.rejects(assembleGcspStatic({ ...fixture, output: link }), /separate from/u);
  await assert.rejects(assembleGcspStatic({ ...fixture, output: join(fixture.root, 'new'), revision: '' }), /source revision/u);
  await assert.rejects(assembleGcspStatic({ ...fixture, output: join(fixture.root, 'new'), compilerTools: undefined }), /toolchain versions/u);
});

test('artifact: incomplete producer output cannot omit bootstrap, stylesheet or font declarations', async (t) => {
  const fixture = await compiledFixture(t); const index = fixture.entries['index.html'];
  for (const html of [index.replace(/<script[^>]*><\/script>/u, ''), index.replace(/<link rel="stylesheet"[^>]*>/u, '')]) {
    await writeFile(join(fixture.browser, 'index.html'), html);
    await assert.rejects(assembleGcspStatic({ ...fixture, output: join(fixture.root, 'invalid') }), /requires a packaged module script and stylesheet/u);
  }
  await writeFile(join(fixture.browser, 'index.html'), index);
  await writeFile(join(fixture.browser, 'styles-ABCDEF12.css'), 'body{color:black}');
  await assert.rejects(assembleGcspStatic({ ...fixture, output: join(fixture.root, 'invalid') }), /requires a packaged WOFF\/WOFF2 font/u);
});

test('artifact: Java image packages only the active and recovery evidence as root-owned read-only files', async () => {
  const dockerfile = await readFile(new URL('../../services/gcsp-api/Dockerfile', import.meta.url), 'utf8');
  const ignore = await readFile(new URL('../../services/gcsp-api/Dockerfile.dockerignore', import.meta.url), 'utf8');
  const root = 'server/data/gcsp/vehicle-evidence'; const store = `${root}/fleet-source.v1`;
  const active = JSON.parse(await readFile(new URL(`../../${store}/active.json`, import.meta.url), 'utf8'));
  const lastGood = JSON.parse(await readFile(new URL(`../../${store}/last-good.json`, import.meta.url), 'utf8'));
  assert.deepEqual(active.previous, lastGood.selected, 'the recovery copy follows the retained last-good pointer');
  const expected = [
    ...['active.json', 'last-good.json', 'identity-inventory.json'].map((file) => `${store}/${file}`),
    ...[active.selected, active.previous].map((pointer) => `${store}/versions/${pointer.directory}/`),
    // Generated stock (100 cars a release) reads the 7-line demo fleet and its plan.
    `${root}/demo-fleet.v1/`, `${root}/fleet-plan.json`,
    `${root}/display-images.v1.json`, `${root}/configuration-definitions.v1.json`, 'assets/gcsp-vehicle-evidence/',
  ];
  const copies = [...dockerfile.matchAll(/^COPY (?:--chown=(\S+) )?((?:services|server|assets|docs)\/\S+(?: \S+)*) (\S+)$/gmu)];
  const evidence = copies.filter(([, , input]) => input.startsWith(root) || input.startsWith('assets/'));
  assert.deepEqual(evidence.map(([, , input]) => input), expected, 'no whole corpus or extra versions enter the image');
  const runtime = dockerfile.lastIndexOf('\nFROM '); const user = dockerfile.indexOf('\nUSER 1001');
  for (const copy of evidence) {
    const [, owner, input, destination] = copy;
    assert.equal(owner, '0:0', `${input} stays root-owned`);
    assert.equal(destination, input.replace(root, '/app/data/vehicle-evidence').replace(/^assets\//u, '/app/assets/'));
    assert.ok(copy.index > runtime && copy.index < user, `${input} is copied only into the final image before USER 1001`);
  }
  const allowlist = ignore.split('\n').filter((line) => line.startsWith('!')).map((line) => line.slice(1));
  assert.deepEqual(allowlist.sort(), copies.flatMap(([, , inputs]) => inputs.split(' ').map((input) => input.replace(/\/$/u, ''))).sort(),
    'the Dockerfile-specific context allowlist includes exactly the build inputs');
  assert.ok(ignore.split('\n').includes('**'), 'unlisted repository files stay excluded');
  const directories = dockerfile.indexOf('find /app/data/vehicle-evidence /app/assets/gcsp-vehicle-evidence -type d -exec chmod 0555 {} +');
  const files = dockerfile.indexOf('find /app/data/vehicle-evidence /app/assets/gcsp-vehicle-evidence -type f -exec chmod 0444 {} +');
  assert.ok(directories > evidence.at(-1).index && files > directories && files < user,
    'only evidence roots receive readable, non-writable permissions before the runtime user is selected');
});

for (const { file, prefix, branch } of BLUEPRINTS) test(`artifact: ${file} preserves independent Java build and runtime contracts`, async () => {
  const yaml = await readBlueprint(file);
  const proposed = await readFile(new URL('../../services/gcsp-api/render-service.proposed.yaml', import.meta.url), 'utf8');
  const java = yaml.slice(yaml.indexOf(`  - type: web\n    name: ${prefix}-api\n`), yaml.indexOf(`  - type: web\n    name: ${prefix}-web\n`));
  const foundation = proposed.slice(proposed.indexOf('  - type: web'), proposed.indexOf('    buildFilter:'))
    .replaceAll('gcsp-buddy-dev', prefix).replaceAll('gcsp-poc-dev', branch);
  assert.ok(java.startsWith(foundation), 'supplied Java build/runtime foundation is preserved');
  assert.match(java, /^    dockerContext: \.\s*(?:#.*)?$/mu);
  const dockerfile = await readFile(new URL('../../services/gcsp-api/Dockerfile', import.meta.url), 'utf8');
  const contextInputs = [...dockerfile.matchAll(/^COPY (?:--chown=\S+ )?((?:services|server|assets|docs)\/\S+(?: \S+)*) \S+$/gmu)]
    .flatMap((match) => match[1].split(' '));
  assert.ok(contextInputs.length > 0, 'the current Java image consumes repository inputs');
  for (const input of contextInputs) {
    const filter = input.startsWith('services/gcsp-api/') ? 'services/gcsp-api/**' : input.endsWith('/') ? `${input}**` : input;
    assert.ok(java.includes(`        - ${filter}\n`), `${input}: changed image input triggers a Java rebuild`);
  }
  const javaKeys = [...java.matchAll(/^      - key: (GCSP_[A-Z_]+|JAVA_OPTS)$/gmu)].map((match) => match[1]);
  assert.equal(new Set(javaKeys).size, javaKeys.length, 'identity and persistence share one environment setting');
  const proposedIdentityKeys = [...proposed.matchAll(/^      # - key: (GCSP_(?:OIDC_[A-Z_]+|ENVIRONMENT_ID|RUN_ID|POLICY_VERSION))$/gmu)].map((match) => match[1]);
  assert.equal(proposedIdentityKeys.length, 10, 'inspect a changed authoritative identity contract before updating the blueprint');
  // FUCQ-532: the demo issuer commits the identity values; only the three environment-context keys stay deployment-supplied.
  for (const key of ['GCSP_IDENTITY_PROVIDER', ...proposedIdentityKeys]) {
    const context = ['GCSP_ENVIRONMENT_ID', 'GCSP_RUN_ID', 'GCSP_POLICY_VERSION'].includes(key);
    assert.match(java, new RegExp(`- key: ${key}\\n\\s+${context ? 'sync: false' : 'value: \\S'}`, 'u'), `${key} ${context ? 'remains deployment-supplied' : 'is committed for the demo issuer'}`);
  }
  assert.match(java, new RegExp(`^    branch: ${branch}$`, 'mu'));
  assert.match(java, /^    plan: standard\b/mu);
  assert.doesNotMatch(java, /fromDatabase:|name: gcsp-db\b|apps\/gcsp-web|gcsp:compile/mu);
  for (const key of ['GCSP_DATABASE_URL', 'GCSP_DATABASE_USER', 'GCSP_DATABASE_PASSWORD', 'GCSP_EXPECTED_DATABASE', 'GCSP_ENVIRONMENT_ID']) {
    assert.match(java, new RegExp(`- key: ${key}\\n\\s+sync: false`, 'u'), `${key} must be supplied for the isolated Java database`);
  }
  assert.match(java, /- key: GCSP_RESET_ALLOWED\n\s+value: "true"/u);
  assert.match(java, /- key: GCSP_DATABASE_POOL_SIZE\n\s+value: "10"/u);
  const demoValues = { GCSP_SUPPLY_PROVIDER: 'generated-stock', GCSP_ACCOUNT_PROVIDER: 'repository', GCSP_DOCUMENTS_PROVIDER: 'synthetic', GCSP_APPROVALS_PROVIDER: 'synthetic',
    GCSP_VEHICLE_EVIDENCE_PROVIDER: 'lookup', GCSP_APPOINTMENTS_PROVIDER: 'synthetic', GCSP_RETURNS_PROVIDER: 'synthetic' };
  for (const [key, want] of Object.entries(demoValues)) {
    assert.match(java, new RegExp(`- key: ${key}\\n\\s+value: ${want}\\b`, 'u'), `${key} carries the FUCQ-482 demo composition`);
  }
  for (const key of ['GCSP_SUPPLY_TRANCHE_PLAN_FILE', 'GCSP_SUPPLY_POLICY_FILE', 'GCSP_ACCOUNT_HR_SNAPSHOT_PATH', 'GCSP_APPROVALS_POLICY_FILE', 'GCSP_VEHICLE_EVIDENCE_ALTERNATE_FILE', 'GCSP_RETURNS_POLICY_FILE']) {
    assert.doesNotMatch(java, new RegExp(`^      - key: ${key}$`, 'mu'), `${key} is not a required deployment input`);
    assert.match(java, new RegExp(`^      # - key: ${key}\\n      #   sync: false$`, 'mu'), `${key} is documented for optional deployment configuration`);
  }
  const proposedMailKeys = [...proposed.matchAll(/^      # - key: (GCSP_(?:MAIL_[A-Z_]+|PUBLIC_BASE_URL|BREVO_API_KEY))$/gmu)].map((match) => match[1]);
  assert.deepEqual(proposedMailKeys, ['GCSP_MAIL_TRANSPORT', 'GCSP_PUBLIC_BASE_URL', 'GCSP_MAIL_FROM', 'GCSP_MAIL_FROM_NAME', 'GCSP_BREVO_API_KEY']);
  // FUCQ-482: hosted dev sends real test email, so the mail keys are deployment-supplied, never committed.
  for (const key of proposedMailKeys) {
    assert.match(java, new RegExp(`^      - key: ${key}\\n\\s+sync: false`, 'mu'), `${key} is deployment-supplied`);
  }
  assert.ok(!javaKeys.includes('GCSP_NOTIFY_DRAIN_INTERVAL'), 'GCSP_NOTIFY_DRAIN_INTERVAL remains an unselected option');
  assert.match(java, /Angular HTTPS base serving \/gcsp\/offers\/:offerId, not the API host/u);
  assert.match(java, /^      # - key: GCSP_NOTIFY_DRAIN_INTERVAL\n      #   value: 5s$/mu);
  const properties = await readFile(new URL('../../services/gcsp-api/src/main/resources/application.properties', import.meta.url), 'utf8');
  assert.match(properties, /^gcsp\.documents\.provider=\$\{GCSP_DOCUMENTS_PROVIDER:none\}$/mu);
  assert.match(properties, /^gcsp\.mail\.transport=\$\{GCSP_MAIL_TRANSPORT:\}$/mu);
  assert.match(properties, /^gcsp\.notify\.drain-interval=\$\{GCSP_NOTIFY_DRAIN_INTERVAL:5s\}$/mu);
  assert.match(properties, /^gcsp\.approvals\.provider=\$\{GCSP_APPROVALS_PROVIDER:none\}$/mu);
  assert.match(properties, /^gcsp\.approvals\.policy-file=\$\{GCSP_APPROVALS_POLICY_FILE:\}$/mu);
  for (const [key, value] of Object.entries({
    GCSP_VEHICLE_EVIDENCE_STORE: '/app/data/vehicle-evidence/demo-fleet.v1',
    GCSP_VEHICLE_EVIDENCE_REFERENCE_DIR: '/app/data/vehicle-evidence', GCSP_VEHICLE_ASSETS_ROOT: '/app',
    GCSP_VEHICLE_IMAGES_PUBLIC: '"false"',
  })) assert.ok(java.includes(`- key: ${key}\n        value: ${value}`), `${key} matches the packaged image`);
  for (const [property, binding] of Object.entries({
    'gcsp.evidence.provider': 'GCSP_VEHICLE_EVIDENCE_PROVIDER:none',
    'gcsp.evidence.store': 'GCSP_VEHICLE_EVIDENCE_STORE:',
    'gcsp.evidence.reference-dir': 'GCSP_VEHICLE_EVIDENCE_REFERENCE_DIR:',
    'gcsp.evidence.assets-root': 'GCSP_VEHICLE_ASSETS_ROOT:',
    'gcsp.evidence.alternate-file': 'GCSP_VEHICLE_EVIDENCE_ALTERNATE_FILE:',
    'gcsp.evidence.images-public': 'GCSP_VEHICLE_IMAGES_PUBLIC:false',
    'gcsp.appointments.provider': 'GCSP_APPOINTMENTS_PROVIDER:none',
    'gcsp.returns.provider': 'GCSP_RETURNS_PROVIDER:none', 'gcsp.returns.policy-file': 'GCSP_RETURNS_POLICY_FILE:',
  })) assert.ok(properties.split('\n').includes(`${property}=\${${binding}}`), `${property} retains the Java source contract`);
});

for (const { file, prefix, branch } of BLUEPRINTS) test(`artifact: ${file} static site recovers unknown routes while preserving resource failures and cache policies`, async () => {
  const yaml = await readBlueprint(file);
  const site = yaml.slice(yaml.indexOf(`  - type: web\n    name: ${prefix}-web\n`));
  assert.match(site, new RegExp(`^    branch: ${branch}$`, 'mu')); assert.doesNotMatch(site, /^\s+plan:/mu); assert.match(site, /value: "24\.22\.3"/u);
  assert.match(site, /npm install --global npm@11\.19\.1/u);
  assert.match(site, /- key: SKIP_INSTALL_DEPS\n\s+value: "true"/u);
  assert.match(site, /npm run gcsp:compile/u); assert.match(site, /npm run gcsp:assemble/u);
  assert.doesNotMatch(site, /gradle|mvn|docker|services\/gcsp-api/u);
  const rewrites = [...site.matchAll(/- type: rewrite\n\s+source: (\S+)\n\s+destination: (\S+)/gu)];
  assert.ok(GCSP_FIXED_ROUTES.includes('/gcsp/comparison'), 'comparison supports direct entry and refresh');
  assert.deepEqual(GCSP_DYNAMIC_ROUTES, ['/gcsp/offers/:offerId']);
  const resourceSources = ['/gcsp/assets/*', '/gcsp/media/*', '/gcsp/api/*', '/gcsp/*.*'];
  assert.deepEqual(rewrites.map((match) => match[1]), [...GCSP_FIXED_ROUTES, ...GCSP_DYNAMIC_ROUTES, ...resourceSources, '/gcsp/*']);
  assert.ok(rewrites.slice(0, GCSP_FIXED_ROUTES.length + GCSP_DYNAMIC_ROUTES.length).every((match) => match[2] === '/gcsp/index.html'));
  assert.ok(rewrites.filter((match) => resourceSources.includes(match[1])).every((match) => match[2] === '/gcsp-static-resource-not-found'));
  assert.equal(rewrites.at(-1)[2], '/gcsp/index.html');
  assert.ok(GCSP_FIXED_ROUTES.every((route) => !route.includes(':')));
  // Model the documented first-match wildcard/whole-segment placeholder rules.
  // This checks our blueprint contract; a local matcher is not a Render deployment.
  const destination = (pathname) => rewrites.find(([, source]) => {
    const pattern = source.split('/').map((part) => part.startsWith(':') ? '[^/]+'
      : part.split('*').map((literal) => literal.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')).join('.*')).join('/');
    return new RegExp(`^${pattern}$`, 'u').test(pathname);
  })?.[2];
  for (const pathname of ['/gcsp/offers/offer-123', '/gcsp/offers/123e4567-e89b-12d3-a456-426614174000',
    '/gcsp/unknown', '/gcsp/unknown/nested', '/gcsp/offers/', '/gcsp/offers/offer-123/unknown']) {
    assert.equal(destination(pathname), '/gcsp/index.html', pathname);
  }
  for (const pathname of ['/gcsp/runtime-config.json', '/gcsp/static-manifest.json', '/gcsp/missing.js', '/gcsp/missing.css',
    '/gcsp/missing.html', '/gcsp/media/missing.woff2', '/gcsp/assets/missing.svg', '/gcsp/assets/missing', '/gcsp/api/context']) {
    assert.equal(destination(pathname), '/gcsp-static-resource-not-found', pathname);
  }
  for (const pathname of ['/api/gcsp/v1/context', '/gcsp-static-resource-not-found', '/used-cars']) assert.equal(destination(pathname), undefined, pathname);
  assert.equal(destination('/gcsp/offers/missing.js'), '/gcsp/index.html', 'a named offer placeholder retains the existing unrestricted ID contract');
  const headers = [...site.matchAll(/- path: (\S+)\n\s+name: (\S+)\n\s+value: ([^\n]+)/gu)].map(([, path, name, value]) => ({ path, name, value }));
  const caches = headers.filter((header) => header.name === 'Cache-Control');
  assert.equal(new Set(caches.map((header) => header.path)).size, caches.length);
  for (const path of ['/gcsp/index.html', '/gcsp/runtime-config.json', ...GCSP_FIXED_ROUTES]) assert.equal(caches.find((header) => header.path === path)?.value, 'no-store');
  assert.equal(caches.find((header) => header.path === '/gcsp/offers/*')?.value, 'no-store');
  for (const path of ['/gcsp/*.js', '/gcsp/*.css', '/gcsp/media/*']) assert.equal(caches.find((header) => header.path === path)?.value, 'public, max-age=31536000, immutable');
  assert.equal(caches.find((header) => header.path === '/gcsp/assets/*')?.value, 'no-cache');
  assert.ok(headers.some((header) => header.name === 'Content-Security-Policy' && header.value === '"frame-ancestors \'none\'"'));
  assert.ok(headers.some((header) => header.name === 'Referrer-Policy' && header.value === 'no-referrer'));
  // FUCQ-532: the demo issuer commits the public sign-in values; only the environment id is deployment-supplied.
  for (const key of Object.values(PUBLIC_ENV_KEYS)) assert.match(site, new RegExp(`- key: ${key}\\n\\s+${key === PUBLIC_ENV_KEYS.environmentId ? 'sync: false' : 'value: \\S'}`, 'u'));
  for (const input of ['apps/gcsp-web/**', 'blocks/gcsp/shell/**', 'designs/**', 'scripts/build-gcsp-static.mjs', 'scripts/assemble-site.mjs', 'scripts/gcsp-runtime-config.mjs', '_config/gcsp-runtime-config.schema.json', 'package.json', 'package-lock.json', file]) assert.ok(site.includes(`- ${input}\n`), input);
  const pkg = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts['gcsp:compile'], /npm --prefix apps\/gcsp-web run build/u);
  assert.equal(pkg.scripts['gcsp:assemble'], 'node scripts/build-gcsp-static.mjs');
});

for (const { file, prefix } of BLUEPRINTS) test(`artifact: ${file} Angular routes, static rewrites and security headers agree with the identity flow`, async () => {
  const routes = await readFile(new URL('../../apps/gcsp-web/src/app/routes.ts', import.meta.url), 'utf8');
  const angular = [...routes.matchAll(/(?:path: |feature\()'([^']*)'/gu)].map((match) => match[1]).filter((path) => path !== '**');
  assert.deepEqual(angular.map((path) => `/gcsp/${path}`).sort(), [...GCSP_FIXED_ROUTES, ...GCSP_DYNAMIC_ROUTES].sort());
  const yaml = await readBlueprint(file);
  const site = yaml.slice(yaml.indexOf(`  - type: web\n    name: ${prefix}-web\n`));
  const headers = [...site.matchAll(/- path: (\S+)\n\s+name: (\S+)\n\s+value: ([^\n]+)/gu)].map(([, path, name, value]) => ({ path, name, value }));
  assert.ok(headers.every((header) => header.path === '/gcsp' || header.path.startsWith('/gcsp/')));
  // One /gcsp/* rule per security header covers every route, asset and the OIDC callback.
  for (const [name, value] of [['Content-Security-Policy', '"frame-ancestors \'none\'"'], ['Referrer-Policy', 'no-referrer'], ['X-Content-Type-Options', 'nosniff']]) {
    assert.deepEqual(headers.filter((header) => header.name === name).map(({ path, value: v }) => [path, v]), [['/gcsp/*', value]], name);
  }
  // Connection origins come from the per-environment meta CSP, so the header must not narrow them.
  assert.doesNotMatch(headers.find((header) => header.name === 'Content-Security-Policy').value, /connect-src|default-src/u);
  const value = config();
  const connect = contentSecurityPolicy(value).split('; ').find((entry) => entry.startsWith('connect-src '));
  for (const url of [value.apiBaseUrl, value.oidc.authority]) assert.ok(connect.split(' ').includes(new URL(url).origin), url);
  const noStore = new Set(headers.filter((header) => header.name === 'Cache-Control' && header.value === 'no-store').map((header) => header.path));
  for (const url of [value.oidc.redirectUri, value.oidc.postLogoutRedirectUri]) {
    const { pathname } = new URL(url);
    assert.ok(GCSP_FIXED_ROUTES.includes(pathname) && noStore.has(pathname), `${pathname} is a supported, uncached identity route`);
  }
});
