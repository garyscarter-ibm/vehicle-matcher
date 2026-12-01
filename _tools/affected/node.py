"""affected/node.py -- test_stamp.py's Node plug-in: which workspace packages a change affects, and a bounded npm/pnpm/yarn runner.
Loaded by path from test_stamp.py for `"language": "node"` (affected/<language>.py next to it); it is not a command. It
implements the language plug-in contract written down in test_stamp.py's docstring and references/extensions.md.

Settings (the "node" block of "tests" in .claude/scaffolding.json; all optional)
  manager  null (default: detected, see Decisions), "npm", "pnpm" or "yarn" (yarn 2 or later; yarn 1 is run with npm).
  script   the package script to run, default "test" (a non-empty string).
  args     extra arguments for the script, after it (a list of non-empty strings), default [].
  exe      the package-manager executable; default the manager's name from PATH.
  tests.command should be the same npm/pnpm/yarn command: this plug-in drives the run when the command mentions npm, pnpm
  or yarn and --command was not given, and then builds its own command from these settings; the configured command
  itself is what a fallback to the full suite runs.

Packages
  The units are the workspace packages, as folders relative to `cwd` (what the manager's selectors take), sorted. The
  definition is `<cwd>/pnpm-workspace.yaml` when there is one (pnpm ignores package.json "workspaces"), else the
  "workspaces" of `<cwd>/package.json` (a list, or an object with a "packages" list). Patterns: a leading ./ and a trailing /
  are dropped, `!pattern` excludes, `*` and `?` match inside one path segment, `**` matches any number of segments. A
  folder is a package only when it holds a package.json; node_modules, .git and symlinked folders are not searched, and
  the root is not a package when workspaces are declared. With no definition at all a root package.json is one package, ".",
  which is the whole suite. With no package.json there are no packages.
  Package A depends on B when B's package.json "name" is a key of A's dependencies, devDependencies, peerDependencies or
  optionalDependencies (the name only; a spec such as `workspace:*` is not read).

Affected (conservative: when unsure, run more)
  A changed file belongs to the package whose folder is its longest folder prefix; that package is affected, and so is
  every package that depends on it, transitively.
  - kind "none": only T0 paths changed.
  - kind "full": a changed path is outside the test folder (cwd) and outside the T0 paths; or it is a lockfile
    (package-lock.json, npm-shrinkwrap.json, pnpm-lock.yaml, yarn.lock), the root package.json, pnpm-workspace.yaml,
    .nvmrc or .node-version, or a tsconfig*.json that is in no package (a shared base): each changes every package.
  - kind "unknown": a package.json that was deleted, a manifest that cannot be read, or a file in no workspace package.
    test_stamp runs the full suite and says that this plug-in could not tell.

The command (build_command), ids sorted
  npm    run <script> --if-present --workspace <id> ... [-- <args>]    (all: --workspaces)
  pnpm   --filter ./<id> ... run --if-present <script> [-- <args>]     (all: -r run --if-present <script> ...)
  yarn   workspaces foreach --all --include <name> ... run <script> <args>   (all: no --include)
  A single-package project (ids ["."]) runs `run <script> [-- <args>]` (yarn: `run <script> <args>`).
  We compute the dependents ourselves, so the plan is printable and the same set is chunked by the resource contract.

Decisions
  Manager detection: package.json "packageManager" (pnpm@ is pnpm, npm@ is npm, yarn@1 is npm, yarn@2 or later is yarn);
  else pnpm-lock.yaml or pnpm-workspace.yaml is pnpm; else .yarnrc.yml is yarn; else npm. A yarn.lock without .yarnrc.yml is
  yarn classic, whose "workspaces" npm reads the same way, so it is run with npm.
  pnpm-workspace.yaml is read narrowly, with no YAML library: the top-level `packages:` block sequence of quoted or plain
  scalars (a trailing # comment is allowed), other top-level keys are ignored. Anything else under it (a flow list,
  anchors or aliases, tags, block scalars, a nested mapping, a multi-line item) or no `packages:` key is an error that says
  so, never a guess.
  yarn selects by package name, so a selected package with no name in its package.json is an error.

Bounded runs
  Each package is one unit of the resource plan (tests.resources: estimates, chunk_seconds, scratch and RAM budgets, the
  checkpoint and --resume); packages are packed into runs that fit the budget, and one run is started at a time.
  Output goes to a log in log_dir; a passing run's log is deleted, a failing one's is kept. The counts come from the
  test runners' own summaries (jest, vitest, node --test, mocha) summed over the log; the exit code decides OK or FAILED.
  A run that exits 0 but prints no summary this plug-in knows is INCOMPLETE, never a silent pass.

Standard library only."""
import importlib.util
import json
import os
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True

DEFAULTS = {"manager": None, "script": "test", "args": [], "exe": None}
MANAGERS = ("npm", "pnpm", "yarn")
NOT_USED = "the node affected-test plug-in drives npm, pnpm or yarn only and the test command does not use any of them"
SKIP_DIRS = {"node_modules", ".git"}
LOCKFILES = ("package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock")
DEP_FIELDS = ("dependencies", "devDependencies", "peerDependencies", "optionalDependencies")
ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]")
JEST_RE = re.compile(r"^\s*Tests:\s+(.*)$")
VITEST_RE = re.compile(r"^\s*Tests\s+(?!:)(.*?)\((\d+)\)\s*$")
NODE_RE = re.compile(r"^\s*(?:#|ℹ)\s+(tests|skipped|todo)\s+(\d+)\s*$")
MOCHA_RE = re.compile(r"^\s*(\d+) (passing|pending|failing)\b")
BAD_RE = re.compile(r"^(FAIL |not ok |✖ |\d+\) )")


def helper(name):
    path = Path(__file__).resolve().parent.parent / (name + ".py")
    spec = importlib.util.spec_from_file_location("test_stamp_" + name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def applies(st, command_overridden):
    """The plug-in drives the suite when the test command is an npm, pnpm or yarn command and --command did not replace it."""
    return not command_overridden and re.search(r"\b(npm|pnpm|yarn)\b", st.command) is not None


def settings(raw):
    """The node block with defaults applied and the types checked. Raises ValueError with a plain message."""
    raw = raw or {}
    if not isinstance(raw, dict):
        raise ValueError('"node" must be an object')
    cfg = dict(DEFAULTS)
    cfg.update(raw)
    if cfg["manager"] is not None and cfg["manager"] not in MANAGERS:
        raise ValueError('"node.manager" must be null, "npm", "pnpm" or "yarn"')
    if not isinstance(cfg["script"], str) or not cfg["script"].strip():
        raise ValueError('"node.script" must be a non-empty string')
    if not (isinstance(cfg["args"], list) and all(isinstance(a, str) and a for a in cfg["args"])):
        raise ValueError('"node.args" must be a list of non-empty strings')
    if cfg["exe"] is not None and (not isinstance(cfg["exe"], str) or not cfg["exe"]):
        raise ValueError('"node.exe" must be a non-empty string')
    return cfg


# ---------------------------------------------------------------- the workspace

def _read_json(path):
    """The JSON object in `path`; ValueError (naming the file) when it is not one, OSError when unreadable."""
    try:
        with open(path, encoding="utf-8") as handle:
            data = json.load(handle)
    except ValueError as error:
        raise ValueError("%s is not valid JSON: %s" % (path, error))
    if not isinstance(data, dict):
        raise ValueError("%s is not a JSON object" % path)
    return data


def _unsupported(what):
    return ValueError("pnpm-workspace.yaml: %s is not supported by the narrow reader" % what)


def _scalar(rest):
    """The value of one `- <scalar>` item of pnpm-workspace.yaml: single-quoted, double-quoted or plain."""
    rest = rest.strip()
    if not rest or rest.startswith("#"):
        raise _unsupported("an empty or multi-line item")
    first = rest[0]
    if first in "&*":
        raise _unsupported("an anchor or alias (%s)" % rest)
    if first == "!":
        raise _unsupported("a tag (%s; quote a negated pattern)" % rest)
    if first in "|>":
        raise _unsupported("a block scalar (%s)" % rest)
    if first in "[{":
        raise _unsupported("a flow collection (%s)" % rest)
    if first == "'":
        i, out = 1, []
        while i < len(rest):
            if rest[i] == "'":
                if rest[i + 1:i + 2] == "'":
                    out.append("'")
                    i += 2
                    continue
                break
            out.append(rest[i])
            i += 1
        else:
            raise _unsupported("an unterminated quoted item (%s)" % rest)
        tail = rest[i + 1:].strip()
    elif first == '"':
        i = 1
        while i < len(rest) and rest[i] != '"':
            i += 2 if rest[i] == "\\" else 1
        if i >= len(rest):
            raise _unsupported("an unterminated quoted item (%s)" % rest)
        try:
            out = [json.loads(rest[:i + 1])]
        except ValueError:
            raise _unsupported("a double-quoted item with an escape it cannot read (%s)" % rest)
        tail = rest[i + 1:].strip()
    else:
        plain = re.sub(r"\s+#.*$", "", rest).strip()
        if re.match(r"-(\s|$)", plain):
            raise _unsupported("a nested sequence (%s)" % rest)
        if ": " in plain or plain.endswith(":"):
            raise _unsupported("a mapping item (%s)" % rest)
        return plain
    if tail and not tail.startswith("#"):
        raise _unsupported("text after a quoted item (%s)" % rest)
    return "".join(out)


def read_pnpm_workspace(text):
    """The `packages:` patterns of a pnpm-workspace.yaml, read narrowly (see the docstring). ValueError when it is not
    in the supported shape."""
    lines = text.splitlines()
    for start, line in enumerate(lines):
        found = re.match(r"packages\s*:(.*)$", line)
        if found:
            break
    else:
        raise _unsupported("a file with no top-level `packages:` key")
    rest = found.group(1).strip()
    if rest and not rest.startswith("#"):
        raise _unsupported("a value on the packages: line (%s)" % rest if not rest.startswith(("[", "{")) else
                           "a flow list (packages: %s)" % rest)
    patterns = []
    for line in lines[start + 1:]:
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        item = re.match(r"\s*-(\s+(.*))?$", line)
        if not item:
            if not line[0].isspace():
                break               # the next top-level key
            raise _unsupported("a nested mapping or multi-line item under packages: (%s)" % stripped)
        patterns.append(_scalar(item.group(2) or ""))
    return patterns


def workspace_patterns(cwd):
    """(patterns, source) of the workspace definition under cwd, or (None, None) when there is none."""
    yaml_path = os.path.join(cwd, "pnpm-workspace.yaml")
    if os.path.isfile(yaml_path):
        with open(yaml_path, encoding="utf-8") as handle:
            return read_pnpm_workspace(handle.read()), "pnpm-workspace.yaml"
    manifest = os.path.join(cwd, "package.json")
    if not os.path.isfile(manifest):
        return None, None
    declared = _read_json(manifest).get("workspaces")
    if declared is None:
        return None, None
    if isinstance(declared, dict):
        declared = declared.get("packages")
    if not (isinstance(declared, list) and all(isinstance(p, str) for p in declared)):
        raise ValueError('%s: "workspaces" must be a list of strings or an object with a "packages" list' % manifest)
    return declared, "package.json"


def _segment(pattern):
    return re.compile("".join("[^/]*" if c == "*" else "[^/]" if c == "?" else re.escape(c) for c in pattern))


def _matches(pattern, parts):
    """Whether the path segments `parts` match the pattern segments `pattern` (`**` is any number of segments)."""
    if not pattern:
        return not parts
    if pattern[0] == "**":
        return any(_matches(pattern[1:], parts[i:]) for i in range(len(parts) + 1))
    return bool(parts) and _segment(pattern[0]).fullmatch(parts[0]) is not None and _matches(pattern[1:], parts[1:])


def _clean(pattern):
    pattern = pattern.strip()
    while pattern.startswith("./"):
        pattern = pattern[2:]
    return pattern.rstrip("/")


def discover_modules(cwd, cfg):
    """The workspace packages (folders relative to cwd, "." for a single-package project), sorted."""
    patterns, _source = workspace_patterns(cwd)
    if patterns is None:
        return ["."] if os.path.isfile(os.path.join(cwd, "package.json")) else []
    include = [_clean(p).split("/") for p in patterns if _clean(p) and not p.strip().startswith("!")]
    exclude = [_clean(p[1:] if p.strip().startswith("!") else p).split("/") for p in patterns if p.strip().startswith("!")]
    found = []
    for folder, dirs, files in os.walk(cwd):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and not os.path.islink(os.path.join(folder, d)))
        rel = os.path.relpath(folder, cwd).replace(os.sep, "/")
        if rel == "." or "package.json" not in files:
            continue
        parts = rel.split("/")
        if any(_matches(p, parts) for p in include) and not any(_matches(p, parts) for p in exclude):
            found.append(rel)
    return sorted(found)


def graph(cwd, modules):
    """({id: package name}, {id: set of ids that depend on it, directly}); ValueError/OSError when a manifest cannot be read."""
    names, deps = {}, {}
    for module in modules:
        manifest = _read_json(os.path.join(cwd, module, "package.json"))
        names[module] = manifest.get("name") if isinstance(manifest.get("name"), str) else ""
        wanted = set()
        for field in DEP_FIELDS:
            block = manifest.get(field)
            if isinstance(block, dict):
                wanted.update(block)
        deps[module] = wanted
    by_name = {}
    for module, name in names.items():
        if name:
            by_name.setdefault(name, []).append(module)
    users = {module: set() for module in modules}
    for module, wanted in deps.items():
        for name in wanted:
            for upstream in by_name.get(name, []):
                if upstream != module:
                    users[upstream].add(module)
    return names, users


# ---------------------------------------------------------------- affected

def _owner(rel, modules):
    """The longest module id that is a folder prefix of `rel` (folder boundary, not string prefix); None when none is."""
    best = None
    for module in modules:
        if (rel == module or rel.startswith(module + "/")) and (best is None or len(module) > len(best)):
            best = module
    return best


def select_affected(cwd, cwd_rel, cfg, changed, is_t0, modules):
    """Which packages a change set affects: the changed packages and everything that depends on them, transitively.
    Returns (kind, ids, notes): "none" (T0 only), "some", "full" (notes[0] says why) or "unknown" (notes[0] says why)."""
    prefix = "" if cwd_rel in ("", ".") else cwd_rel.rstrip("/") + "/"
    try:
        _patterns, source = workspace_patterns(cwd)
    except (ValueError, OSError) as error:
        return "unknown", [], ["cannot read the Node workspace under %s: %s" % (cwd, error)]
    where = "pnpm-workspace.yaml" if source == "pnpm-workspace.yaml" else cwd_rel + "/package.json"
    single = list(modules) == ["."]
    hit, t0 = {}, []
    for path in sorted(set(changed)):
        if is_t0(path):
            t0.append(path)
            continue
        if not path.startswith(prefix):
            return "full", [], ["%s is outside the test folder %s and outside the T0 paths" % (path, cwd_rel)]
        rel = path[len(prefix):]
        base = rel.rsplit("/", 1)[-1]
        if base in LOCKFILES:
            return "full", [], ["%s is a lockfile: it changes the installed dependencies of every package" % path]
        if rel == "package.json":
            return "full", [], ["%s is the root package.json: it changes the workspace, scripts and dependencies of every package" % path]
        if rel == "pnpm-workspace.yaml":
            return "full", [], ["%s defines the workspace: it changes which packages exist" % path]
        if base in (".nvmrc", ".node-version"):
            return "full", [], ["%s changes the Node version every package runs on" % path]
        owner = "." if single else _owner(rel, modules)
        if re.fullmatch(r"tsconfig.*\.json", base) and owner is None:
            return "full", [], ["%s is a tsconfig outside every package (a shared base): it changes how every package compiles" % path]
        if base == "package.json" and not os.path.exists(os.path.join(cwd, rel)):
            return "unknown", [], ["%s was deleted, so the packages that depended on it cannot be found" % path]
        if owner is None:
            return "unknown", [], ["%s is in no workspace package of %s" % (path, where)]
        hit.setdefault(owner, []).append(path)
    if not hit:
        return "none", [], ["T0 only: " + ", ".join(t0)] if t0 else ["nothing changed"]
    try:
        _names, users = graph(cwd, modules)
    except (ValueError, OSError) as error:
        return "unknown", [], ["cannot read the Node workspace under %s: %s" % (cwd, error)]
    chosen, queue = set(hit), list(hit)
    while queue:
        for user in sorted(users[queue.pop()]):
            if user not in chosen:
                chosen.add(user)
                queue.append(user)
    notes = []
    for module in sorted(hit):
        extra = sorted(chosen & _closure(users, module) - {module})
        notes.append("%s -> package %s%s" % (", ".join(hit[module]), module,
                                            " (+ dependents: %s)" % ", ".join(extra) if extra else ""))
    return "some", sorted(chosen), notes


def _closure(users, module):
    seen, queue = set(), [module]
    while queue:
        for user in users[queue.pop()]:
            if user not in seen:
                seen.add(user)
                queue.append(user)
    return seen


# ---------------------------------------------------------------- running

def detect_manager(cwd, cfg):
    """tests.node.manager, else detected from the files under cwd (see the docstring)."""
    if cfg["manager"]:
        return cfg["manager"]
    manifest = os.path.join(cwd, "package.json")
    if os.path.isfile(manifest):
        declared = _read_json(manifest).get("packageManager")
        found = re.match(r"(npm|pnpm|yarn)@(\d+)", declared) if isinstance(declared, str) else None
        if found:
            if found.group(1) == "yarn":
                return "npm" if int(found.group(2)) < 2 else "yarn"
            return found.group(1)
    if os.path.isfile(os.path.join(cwd, "pnpm-lock.yaml")) or os.path.isfile(os.path.join(cwd, "pnpm-workspace.yaml")):
        return "pnpm"
    if os.path.isfile(os.path.join(cwd, ".yarnrc.yml")):
        return "yarn"
    return "npm"


def build_command(cwd, cfg, ids, all_ids):
    """The command line that runs the packages `ids` with the detected manager (see the docstring)."""
    manager = detect_manager(cwd, cfg)
    exe, script, args = cfg["exe"] or manager, cfg["script"], list(cfg["args"])
    ids = sorted(ids)
    passed = args if manager == "yarn" else (["--"] + args if args else [])
    if ids == ["."]:
        return [exe, "run", script] + passed
    everything = set(ids) == set(all_ids)
    if manager == "npm":
        select = ["--workspaces"] if everything else [a for i in ids for a in ("--workspace", i)]
        return [exe, "run", script, "--if-present"] + select + passed
    if manager == "pnpm":
        if everything:
            return [exe, "-r", "run", "--if-present", script] + passed
        return [exe] + [a for i in ids for a in ("--filter", "./" + i)] + ["run", "--if-present", script] + passed
    command = [exe, "workspaces", "foreach", "--all"]
    if not everything:
        names, _users = graph(cwd, ids)
        for i in ids:
            if not names[i]:
                raise ValueError("package %s has no name in its package.json; yarn selects packages by name" % i)
            command += ["--include", names[i]]
    return command + ["run", script] + passed


def parse_log(text):
    """From a run's output: ran, skipped, status (always None here: the exit code decides) and the first failing lines.
    Sums the jest, vitest, node --test and mocha summaries; ran is None when none was recognised."""
    plain = ANSI_RE.sub("", text)
    ran = skipped = 0
    seen, bad = False, []
    for line in plain.splitlines():
        found = JEST_RE.match(line)
        if found:
            total = re.search(r"(\d+) total", found.group(1))
            if total:
                seen = True
                ran += int(total.group(1))
                skipped += sum(int(n) for n in re.findall(r"(\d+) (?:skipped|todo)", found.group(1)))
            continue
        found = VITEST_RE.match(line)
        if found:
            seen = True
            ran += int(found.group(2))
            skipped += sum(int(n) for n in re.findall(r"(\d+) (?:skipped|todo)", found.group(1)))
            continue
        found = NODE_RE.match(line)
        if found:
            if found.group(1) == "tests":
                seen = True
                ran += int(found.group(2))
            else:
                skipped += int(found.group(2))
            continue
        found = MOCHA_RE.match(line)
        if found:
            seen = True
            ran += int(found.group(1))
            if found.group(2) == "pending":
                skipped += int(found.group(1))
        if len(bad) < 10 and BAD_RE.match(line.lstrip()):
            bad.append(line.strip())
    return {"ran": ran if seen else None, "skipped": skipped, "status": None, "bad": bad}


def run_bounded(cwd, cfg, modules, jobs, rdir, log_dir, env, say, dry_run, identity, resources_raw=None,
                resume=False, project=None, runner=None):
    """Resource-aware execution used by test_stamp. `runner` replaces test_resources.run_process (tests inject one).
    Returns None for a dry run, else (ok, ran, skipped, wall). One manager run at a time whatever `jobs` says."""
    resources = helper("test_resources")
    policy = resources.Policy(resources_raw)
    everything = discover_modules(cwd, cfg)
    manager = detect_manager(cwd, cfg)
    units = []
    for module in modules:
        estimate = policy.estimates.get(module, {})
        units.append({"id": module, "seconds": float(estimate.get("seconds", 30)),
                      "disk": int(estimate.get("scratch_mib", policy.unit_scratch_mib) * resources.MIB),
                      "ram": int(estimate.get("ram_mib", policy.unit_ram_mib) * resources.MIB)})
    say("plan: %d package%s, one %s run at a time; bounded chunks" % (
        len(modules), "" if len(modules) == 1 else "s", manager))
    say("command: " + " ".join(build_command(cwd, cfg, modules, everything)))
    if dry_run:
        return None

    def launch(chunk, scratch, log, disk_limit, ram_limit, timeout, host, cancel):
        ids = [u["id"] for u in chunk]
        command = build_command(cwd, cfg, ids, everything)
        result = (runner or resources.run_process)(command, cwd, env, log, scratch, policy, disk_limit, ram_limit,
                                                   timeout, host, cancel)
        result.update(parse_log(Path(log).read_text(encoding="utf-8", errors="replace")))
        result["status"] = "OK" if result["rc"] == 0 else "FAILED"
        if result["rc"] == 0 and result["ran"] is None:
            result["issue"] = result.get("issue") or (
                "%s exited 0 but no test summary was recognised (jest, vitest, node --test or mocha); "
                "cannot count the tests" % manager)
        result.update(ids=ids, command=command, planned=sum(u["seconds"] for u in chunk))
        result["log_retained"] = bool(result["rc"] or result.get("issue"))
        if not result["log_retained"]:
            Path(log).unlink()
        return result

    data = resources.execute(units, identity, project or cwd, rdir, log_dir, policy, 1, launch, resume=resume, say=say)
    results = [c["result"] for c in data["completed"].values()]
    ran = sum(r["ran"] or 0 for r in results)
    skipped = sum(r["skipped"] for r in results)
    ok = data["state"] == "complete" and all(r["status"] == "OK" and r["rc"] == 0 for r in results)
    say("Ran %d tests in %d %s run%s, %s%s, wall %.1fs" % (
        ran, len(results), manager, "" if len(results) == 1 else "s", "INCOMPLETE" if data["state"] != "complete" else
        "OK" if ok else "FAILED", " (skipped=%d)" % skipped if skipped else "", data["wall"]))
    for r in results:
        if r["status"] != "OK" or r["rc"] != 0:
            for line in r["bad"]:
                say("  " + line)
            say("  %s exit %d; see %s" % (manager, r["rc"], r["log"]))
    if data["state"] != "complete":
        done = {i for c in data["completed"].values() for i in c["ids"]}
        say("INCOMPLETE: %d planned unit(s) still need validation; resume with --resume" %
            len([u for u in data["units"] if u["id"] not in done]))
        ok = False
    say("logs: %s" % log_dir)
    return ok, ran, skipped, data["wall"]
