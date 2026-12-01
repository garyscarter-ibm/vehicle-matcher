#!/usr/bin/env python3
VERSION = "1.0.0"      # first, so the update check finds it within its first lines, ahead of the long docstring
__doc__ = """dep_diff.py -- list the dependencies a branch adds that the project's dependency register does not list.
Vendored into a project's `_tools/` by project-scaffolding. Code review runs it (see the design-with-drawio skill's
build-vs-adopt.md, sections 5 and 6).

  python3 -B _tools/dep_diff.py [--root DIR] --base <git ref> [--head <git ref>] [--json]

--head defaults to the working tree (tracked changes and new untracked files). For every dependency manifest that differs
between base and head, the direct dependency names are read at both ends (a manifest missing at one end counts as having none)
and the names present only at head are the added ones. Each is looked up in the register, docs/design/dependencies.md under
--root: a markdown table whose first column is the name (a missing file is an empty register). Names match case-insensitively;
for Python manifests (requirements*.txt, pyproject.toml) both sides are normalised per PEP 503 (lowercase, runs of - _ . become -).

Output, one line per added dependency, sorted:
  UNREGISTERED <manifest>: <name>
  REGISTERED <manifest>: <name>
  UNREADABLE <manifest>: <why>          (a manifest that could not be parsed; it needs a human look, never counts as a pass)
then `N added, M unregistered` (with `, K unreadable` appended when K is not 0). --json prints the same facts as one object.
Exit 0 when nothing needs review, 1 when any dependency is unregistered or any manifest is unreadable, 2 on a usage or git
error (message on stderr). Reads git and the files only: never touches the network, never modifies anything.

Manifests (matched by file name, in any folder except node_modules) and what each reader takes:
  package.json                  dependencies, devDependencies, peerDependencies, optionalDependencies (the keys).
  requirements*.txt             the name before any extras, version specifier, marker or `@ url`. Skips blank lines, comments
                                and option lines (-r, -e, -c, --index-url ...). A bare URL or path line is UNREADABLE (no name).
  pyproject.toml                PEP 621 [project] dependencies and [project.optional-dependencies], PEP 735 [dependency-groups]
                                (string entries only), and Poetry [tool.poetry.dependencies], dev-dependencies and
                                [tool.poetry.group.<g>.dependencies] (keys, minus `python`).
  pom.xml                       groupId:artifactId of each <dependency>, except those under <dependencyManagement>.
  build.gradle, build.gradle.kts  string coordinates "group:name[:version]" on implementation, api, compileOnly, runtimeOnly,
                                annotationProcessor, kapt and the test* variants of those, and the group:/name: map form.
  go.mod                        module paths in `require` lines and blocks, except those marked `// indirect`.
  Cargo.toml                    keys of [dependencies], [dev-dependencies], [build-dependencies], [workspace.dependencies],
                                [target.<cfg>.*dependencies] and the [dependencies.<name>] sub-table form.
  Gemfile                       `gem 'name'` lines.

What the TOML reader does not handle (Python 3.9 has no tomllib, so it is a small line-based reader, not a TOML parser): it
sees `[table]` headers and `key = value` entries, joins values that span lines by counting brackets, and skips comments and
multi-line strings. It does not handle [[array.of.tables]] contents, dotted keys at the file root (`project.dependencies = [...]`),
an inline `optional-dependencies = { ... }` table inside [project], Cargo `package = "real-name"` renames (the alias is reported),
Poetry `{ include = ... }` forms, or invalid TOML (it may misread it rather than refuse). The Gradle reader does not follow version
catalogs (`libs.foo`), `project(":x")` references or dependencies built in code. The Gemfile reader ignores `gemspec`. None of the
readers resolve transitive dependencies, lock files or variables (`${...}` in a pom stays as written).

Standard library only; Python 3.9 compatible.
"""
import argparse, fnmatch, json, os, re, subprocess, sys
import xml.etree.ElementTree as ET

REGISTER = os.path.join("docs", "design", "dependencies.md")
PYTHON = ("requirements", "pyproject")        # kinds whose names are PEP 503 normalised
GRADLE_CONFIGS = ("implementation", "api", "compileOnly", "runtimeOnly", "annotationProcessor", "kapt",
                  "testImplementation", "testCompileOnly", "testRuntimeOnly", "testAnnotationProcessor", "testApi")


class Usage(Exception):
    """A usage or git error: reported on stderr, exit 2."""


# ---------------------------------------------------------------- git
def git(root, *args, check=True):
    """The stdout bytes of `git <args>` run in root; with check, a failure is a Usage error carrying git's message."""
    try:
        p = subprocess.run(["git", "--no-optional-locks"] + list(args), cwd=root, stdout=subprocess.PIPE,
                           stderr=subprocess.PIPE)
    except OSError as e:
        raise Usage("cannot run git: %s" % e)
    if p.returncode != 0 and check:
        raise Usage("git %s failed: %s" % (" ".join(args[:2]), p.stderr.decode("utf-8", "replace").strip()))
    return p.stdout if p.returncode == 0 else None


def check_ref(root, ref):
    """Fail with a Usage error unless ref names a commit in the repository around root."""
    if ref.startswith("-"):
        raise Usage("not a git ref: %s" % ref)
    if git(root, "rev-parse", "--verify", "--quiet", ref + "^{commit}", check=False) is None:
        raise Usage("not a commit in this repository: %s" % ref)


def changed_manifests(root, base, head):
    """Paths (relative to root, / separated) of dependency manifests that differ between base and head; the working tree
    also counts new untracked files. Renames are reported as a delete plus an add, so a moved manifest is read at both ends."""
    cmd = ["diff", "--name-only", "--no-renames", "--relative", "-z", base] + ([head] if head else []) + ["--"]
    names = git(root, *cmd).split(b"\0")
    if not head:
        names += git(root, "ls-files", "--others", "--exclude-standard", "-z").split(b"\0")
    paths = sorted({n.decode("utf-8", "replace") for n in names if n})
    return [p for p in paths if kind_of(p)]


def read_at(root, ref, path):
    """The text of path at ref (None for the working tree), or None when it does not exist there."""
    if ref is None:
        full = os.path.join(root, path)
        if not os.path.isfile(full):
            return None
        with open(full, "rb") as f:
            return f.read().decode("utf-8", "replace")
    data = git(root, "show", "%s:./%s" % (ref, path), check=False)
    return None if data is None else data.decode("utf-8", "replace")


# ---------------------------------------------------------------- manifests
def kind_of(path):
    """Which reader a path needs, or None when it is not a dependency manifest."""
    parts = path.split("/")
    if "node_modules" in parts[:-1]:
        return None
    name = parts[-1]
    if name == "package.json":
        return "package.json"
    if fnmatch.fnmatchcase(name, "requirements*.txt"):
        return "requirements"
    simple = {"pyproject.toml": "pyproject", "pom.xml": "pom", "go.mod": "go", "Cargo.toml": "cargo", "Gemfile": "gemfile"}
    if name in simple:
        return simple[name]
    if name in ("build.gradle", "build.gradle.kts"):
        return "gradle"
    return None


def parse_package_json(text):
    """The keys of the four dependency objects. Invalid JSON raises ValueError."""
    data = json.loads(text)
    if not isinstance(data, dict):
        raise ValueError("top level is not an object")
    names = []
    for section in ("dependencies", "devDependencies", "peerDependencies", "optionalDependencies"):
        if isinstance(data.get(section), dict):
            names += list(data[section])
    return names


PY_NAME = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?")


def py_requirement_name(spec):
    """The project name at the start of a PEP 508 string ("Foo[x]>=1; python_version<'3'" is "Foo"), or None."""
    m = PY_NAME.match(spec.strip())
    return m.group(0) if m else None


def parse_requirements(text):
    """Names from a pip requirements file. A backslash joins the next line; ` #` starts a comment; lines starting with `-`
    (options, -r, -e) are skipped; a bare URL or path line has no name and raises ValueError."""
    names = []
    lines = text.replace("\r\n", "\n").split("\n")
    i = 0
    while i < len(lines):
        start, line = i + 1, lines[i]
        while line.rstrip().endswith("\\") and i + 1 < len(lines):
            i += 1
            line = line.rstrip()[:-1] + " " + lines[i]
        i += 1
        line = re.sub(r"(^|\s+)#.*$", "", line).strip()
        if not line or line.startswith("-"):
            continue
        if re.match(r"^(\.|/|~|[A-Za-z][A-Za-z0-9+.-]*://)", line):
            raise ValueError("line %d is a bare URL or path with no project name" % start)
        name = py_requirement_name(line)
        if name:
            names.append(name)
    return names


# --- a minimal TOML reader (see the docstring for what it does not handle)
KEY_RE = re.compile(r"^(\x00\d+\x00|[A-Za-z0-9_.-]+)\s*=(.*)$")
PLACEHOLDER = re.compile(r"\x00(\d+)\x00")


def _scan_line(raw, strs, ml):
    """One line of TOML with comments removed and every string replaced by a placeholder \\x00<n>\\x00 indexing into strs
    (strings are appended there). ml is the open multi-line string delimiter carried in from the previous line, or None.
    Returns (code, ml). Multi-line string contents are dropped."""
    code, i, n = [], 0, len(raw)
    while i < n:
        if ml:
            j = raw.find(ml, i)
            if j < 0:
                break
            i, ml = j + 3, None
            continue
        c = raw[i]
        if c == "#":
            break
        if raw.startswith('"""', i) or raw.startswith("'''", i):
            ml, i = raw[i:i + 3], i + 3
            continue
        if c in "\"'":
            j = i + 1
            while j < n and raw[j] != c:
                j += 2 if (c == '"' and raw[j] == "\\") else 1
            strs.append(raw[i + 1:j])
            code.append("\x00%d\x00" % (len(strs) - 1))
            i = j + 1
            continue
        code.append(c)
        i += 1
    return "".join(code), ml


def toml_entries(text):
    """(entries, headers, strs) from a TOML file. entries are (table, key, value_code) for each `key = value` (a value spanning
    lines is joined once its brackets balance); headers are the dotted names of every [table] and [[table]]; strs holds the
    strings that the \\x00<n>\\x00 placeholders in value_code index. Bare dotted keys keep only their first segment."""
    entries, headers, strs, table, pend, ml = [], [], [], "", None, None
    for raw in text.splitlines():
        code, ml = _scan_line(raw, strs, ml)
        line = code.strip()
        if pend is None:
            if not line:
                continue
            if line.startswith("["):
                m = re.match(r"^\[\[?\s*(.*?)\s*\]\]?$", line)
                if m:
                    table = ".".join(PLACEHOLDER.sub(lambda p: strs[int(p.group(1))], seg.strip())
                                     for seg in m.group(1).split("."))     # a placeholder holds no dot, so this is safe
                    headers.append(table)
                continue
            m = KEY_RE.match(line)
            if not m:
                continue
            key = m.group(1)
            key = strs[int(PLACEHOLDER.match(key).group(1))] if key.startswith("\x00") else key.split(".")[0]
            pend = [table, key, m.group(2)]
        else:
            pend[2] += " " + line
        flat = PLACEHOLDER.sub("", pend[2])
        if flat.count("[") + flat.count("{") <= flat.count("]") + flat.count("}"):
            entries.append(tuple(pend))
            pend = None
    if pend:
        entries.append(tuple(pend))
    return entries, headers, strs


def array_strings(code, strs):
    """The strings sitting directly in an array value (not inside an inline { } table)."""
    out, depth, pos = [], 0, 0
    for m in PLACEHOLDER.finditer(code):
        depth += code[pos:m.start()].count("{") - code[pos:m.start()].count("}")
        pos = m.start()
        if depth <= 0:
            out.append(strs[int(m.group(1))])
    return out


def parse_pyproject(text):
    """PEP 621 and PEP 735 requirement strings, plus Poetry dependency keys (never `python`)."""
    entries, headers, strs = toml_entries(text)
    names = []
    poetry = re.compile(r"^tool\.poetry\.(?:dependencies|dev-dependencies|group\.[^.]+\.dependencies)$")
    for table, key, code in entries:
        if (table == "project" and key == "dependencies") or table in ("project.optional-dependencies", "dependency-groups"):
            names += [py_requirement_name(s) for s in array_strings(code, strs)]
        elif poetry.match(table):
            names.append(key)
    for h in headers:      # the sub-table form: [tool.poetry.dependencies.requests]
        m = re.match(r"^tool\.poetry\.(?:dependencies|dev-dependencies|group\.[^.]+\.dependencies)\.([^.]+)$", h)
        if m:
            names.append(m.group(1))
    return [n for n in names if n and n.lower() != "python"]


def parse_cargo(text):
    """Keys of the Cargo dependency tables and the names of [dependencies.<name>] sub-tables."""
    entries, headers, _ = toml_entries(text)
    table_re = r"(?:target\.[^.]+\.|workspace\.)?(?:dev-|build-)?dependencies"
    names = [key for table, key, _c in entries if re.match("^" + table_re + "$", table)]
    for h in headers:
        m = re.match("^" + table_re + r"\.([^.]+)$", h)
        if m:
            names.append(m.group(1))
    return names


def parse_pom(text):
    """groupId:artifactId of every <dependency> outside <dependencyManagement>. Invalid XML raises ValueError."""
    try:
        root = ET.fromstring(text)
    except ET.ParseError as e:
        raise ValueError("invalid XML: %s" % e)
    local = lambda el: el.tag.rsplit("}", 1)[-1]
    names = []

    def walk(el):
        for child in el:
            tag = local(child)
            if tag == "dependencyManagement":
                continue
            if tag == "dependency":
                parts = {local(c): (c.text or "").strip() for c in child}
                if parts.get("artifactId"):
                    names.append("%s:%s" % (parts.get("groupId", ""), parts["artifactId"]))
            else:
                walk(child)
    walk(root)
    return names


def parse_gradle(text):
    """group:name for each string coordinate (or group:/name: map) on a dependency configuration line."""
    names = []
    cfg = "|".join(GRADLE_CONFIGS)
    coord = re.compile(r"""^\s*(?:%s)\b\s*\(?\s*(?:(?:enforcedPlatform|platform)\s*\(\s*)?["']([^:"'\s]+):([^:"'\s]+)""" % cfg)
    mapped = re.compile(r"""^\s*(?:%s)\b\s*\(?\s*group\s*[:=]\s*["']([^"']+)["']\s*,\s*name\s*[:=]\s*["']([^"']+)["']""" % cfg)
    for line in text.splitlines():
        line = re.sub(r"(^|\s)//.*$", "", line)
        m = coord.match(line) or mapped.match(line)
        if m:
            names.append("%s:%s" % (m.group(1), m.group(2)))
    return names


def parse_gomod(text):
    """Module paths of `require` lines and blocks, skipping those the file marks `// indirect`."""
    names, in_block = [], False
    for line in text.splitlines():
        indirect = bool(re.search(r"//\s*indirect\b", line))
        line = line.split("//")[0].strip()
        if in_block:
            if line == ")":
                in_block = False
            elif line and not indirect:
                names.append(line.split()[0])
        elif re.match(r"^require\s*\($", line):
            in_block = True
        else:
            m = re.match(r"^require\s+(\S+)\s+\S+", line)
            if m and not indirect:
                names.append(m.group(1))
    return names


def parse_gemfile(text):
    """Names from `gem 'name'` or `gem "name"` lines."""
    return [m.group(1) for m in re.finditer(r"""(?m)^\s*gem\s*\(?\s*["']([^"']+)["']""", text)]


PARSERS = {"package.json": parse_package_json, "requirements": parse_requirements, "pyproject": parse_pyproject,
           "pom": parse_pom, "gradle": parse_gradle, "go": parse_gomod, "cargo": parse_cargo, "gemfile": parse_gemfile}


def normalise(name, kind):
    """The comparison form of a dependency name: PEP 503 for Python manifests, lowercase for everything else."""
    name = name.strip().lower()
    return re.sub(r"[-_.]+", "-", name) if kind in PYTHON else name


def read_names(text, kind):
    """{normalised name: name as written} for one manifest's text (None, a missing file, has no names)."""
    if text is None:
        return {}
    return {normalise(n, kind): n for n in PARSERS[kind](text)}


# ---------------------------------------------------------------- register
def read_register(root):
    """The lowercased names in the first column of the register's markdown table(s); empty when the file is missing."""
    try:
        with open(os.path.join(root, REGISTER), encoding="utf-8", errors="replace") as f:
            lines = f.read().splitlines()
    except OSError:
        return set()
    names = set()
    for line in lines:
        line = line.strip()
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        name = cells[0].strip("`*_ ").strip() if cells else ""
        if not name or set(name) <= set("-: ") or name.lower() == "name":
            continue
        names.add(name.lower())
    return names


def is_registered(name, kind, register):
    """Whether a register name matches (PEP 503 for Python manifests, plain lowercase otherwise)."""
    if kind in PYTHON:
        return normalise(name, kind) in {normalise(r, kind) for r in register}
    return name.lower() in register


# ---------------------------------------------------------------- the report
def run(root, base, head):
    """The report dict: added [{manifest, name, registered}], unreadable [{manifest, why}], and the two counts."""
    check_ref(root, base)
    if head:
        check_ref(root, head)
    register = read_register(root)
    added, unreadable = [], []
    for path in changed_manifests(root, base, head):
        kind = kind_of(path)
        try:
            before = read_names(read_at(root, base, path), kind)
        except (ValueError, UnicodeError) as e:
            unreadable.append({"manifest": path, "why": "at base: %s" % e})
            continue
        try:
            after = read_names(read_at(root, head, path), kind)
        except (ValueError, UnicodeError) as e:
            unreadable.append({"manifest": path, "why": str(e)})
            continue
        for key in sorted(set(after) - set(before)):
            added.append({"manifest": path, "name": after[key], "registered": is_registered(after[key], kind, register)})
    return {"base": base, "head": head or "working tree", "added": added, "unreadable": unreadable,
            "added_count": len(added), "unregistered_count": sum(1 for a in added if not a["registered"]),
            "unreadable_count": len(unreadable)}


def render(report):
    """The text report: one line per added dependency, one per unreadable manifest, then the summary."""
    lines = ["%s %s: %s" % ("REGISTERED" if a["registered"] else "UNREGISTERED", a["manifest"], a["name"])
             for a in report["added"]]
    lines += ["UNREADABLE %s: %s" % (u["manifest"], u["why"]) for u in report["unreadable"]]
    tail = ", %d unreadable" % report["unreadable_count"] if report["unreadable_count"] else ""
    lines.append("%d added, %d unregistered%s" % (report["added_count"], report["unregistered_count"], tail))
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(prog="dep_diff.py", description="List dependencies a branch adds that the register lacks.")
    ap.add_argument("--root", default=".", help="the project (git working tree) folder; default the current folder")
    ap.add_argument("--base", required=True, help="the git ref to compare against")
    ap.add_argument("--head", help="the git ref to compare; default the working tree")
    ap.add_argument("--json", action="store_true", help="print the report as a JSON object")
    try:
        args = ap.parse_args(argv)
    except SystemExit as e:
        return 2 if e.code else 0
    root = os.path.abspath(args.root)
    try:
        if not os.path.isdir(root):
            raise Usage("not a folder: %s" % root)
        report = run(root, args.base, args.head)
    except Usage as e:
        print("dep_diff.py: %s" % e, file=sys.stderr)
        return 2
    print(json.dumps(report, indent=2) if args.json else render(report))
    return 1 if report["unregistered_count"] or report["unreadable_count"] else 0


if __name__ == "__main__":
    sys.exit(main())
