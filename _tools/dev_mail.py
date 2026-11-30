#!/usr/bin/env python3
VERSION = "1.21.0"
"""dev_mail.py: the dev mailbox between Cowork and Claude Code, and between the pollers of a team, for this project, and the
guard that stops it looping (the rules for Cowork are in the managed `dev-inbox` skill).

Cowork -> Code: a user story in _dev/code-inbox/ (written by Cowork).
Everything else is a thread in _dev/cowork-inbox/MSG-<date>-<nnn>.md (MSG-<date>-<PFX>-<nnn> in team mode), opened and moved only by
this tool. One route for every message: a poller asks a peer, tells all its peers, hands work over, or asks Cowork, the same way.
Header fields: id, kind, to, from, topic, story, chain, depth, status, opened, needs, counter_questions_used, acks, tried_by, lease,
spawned, subject, closed (a thread written before 1.12.0 has no `to`/`from`/`topic`: it reads as to any, from the id's owner,
technical).
  kind   question  needs an answer (a reply format is required)
         job       needs doing ("the route is done, now load all the data")
         note      needs only an acknowledgement (`ack`); the only kind that may go to `all`
  to     <login>   that member's poller only; nobody else may ack, claim or answer it
         any       every poller but the one that opened the thread (1.17.0: another poller of the opener's own login counts, told apart
                   by its actor `<login>-<name>`, the first turn's `from:`; an unnamed process of the opener's login cannot be told
                   apart from the opener, so it is not offered the thread). The first to `ack` takes the thread lease (the git
                   tool's thread_claim), so one works it. A `job` on `any` is different: EVERY poller may take it, the opener's own
                   too, so a lone poller finds its own jobs in its `inbox` on a later pass (the lease stops two doing one).
         all       every other member's poller (notes only): it closes when the last of them has acked
         cowork    RETIRED 2026-11-23: `open --to cowork` is refused, because no poller ever claimed a `cowork` thread and the
                   owner's overnight job sat. A thread written with `to: cowork`, or with no `to`, reads as `any`, unchanged on disk.
  topic  technical (default; the poller answers itself) | business (the poller hands it to the business-analyst agent)
  status awaiting-reply (the addressee's turn) | awaiting-opener (a counter-question came back) | answered | closed.
         The older awaiting-cowork and awaiting-code read as the first two; every write uses the new names.
A question or job may have `--story none` (its chain is the thread id and its depth 0; the per-story limits do not apply).
Who may do what (team mode; single-player lets every command through): the opener (the thread's `from` login) closes, withdraws and
answers a counter-question (`--as opener`, alias `code`); the addressee (`--as addressee`, alias `cowork`: the named login, the lease
holder on `any`, any other member on `all`) acks, answers, declines, counter-questions once or throws back. A throw-back (only on
`any`) releases the lease, adds the thrower's ACTOR to `tried_by` and returns the thread to awaiting-reply; the thrower's inbox no
longer offers it (its login's other pollers still see it; an old login-only `tried_by` entry hides it from every poller of that
login). The opener's inbox shows `ALERT <id> nobody could do it` when no one has acked and every member login that may take the
thread (every other member, or every member for a job; with no such member, any throw-back at all) has had a poller throw it back.
Single-player (no `team` block): `inbox` also offers an `any` thread to a named poller that did not open it (a job to every poller),
and `ack` takes the thread lease when the project has a remote and the git tool has thread_claim.
Every write (open, ack, reply, close, spawn-story) then commits its paths and pushes them through the project's git tool
(commit_paths, push; on a refused push, pull and push once more) when the project has a remote and this is not Cowork's VM; any
failure prints `NOTE not pushed: ...` on stderr and the command still succeeds. A git tool without thread leases means no lease
(`NOTE` says so).
Cowork may spawn a user story from a thread it is working (a bug the job surfaced); the tool stamps it.

Every post goes through this tool, and the tool enforces the limits in _config/dev-mail.json, so neither side can
loop the other by choice or by mistake. The limits (change a number there to change the rule, no code):
  max_question_rounds_per_story         question threads one story may open (a round = one question and its answer)
  max_counter_questions_per_question    times the addressee's reply may ask back; terse, and it must say the reply format
  max_counter_question_chars            the length cap on a counter-question
  max_body_chars                        the length cap on every other turn
  max_jobs_per_story                    follow-on jobs one story may open
  max_chain_depth                       root story 0, a job from it 1, a story spawned from that job 2. Deeper is refused
  max_stories_spawned_per_thread        stories Cowork may spawn from one thread
  max_posts_per_day                     threads opened plus stories spawned in one day, a backstop
  stale_after_days                      `list` flags a thread older than this, so a poller that isn't running shows
  ack_alert_hours (optional, 24)        an unacknowledged thread older than this is an ALERT in its opener's `inbox`
  thread_lease_minutes (optional, 240)  how long `ack` holds the thread lease on an `any` thread
  (max_open_threads and max_chats_per_day are gone: a config that still has them loads, and the keys are ignored.)
Structural rules (not numbers): only a person starts a chain; one open question per story; an addressee's reply is an
answer and never a question after its one counter-question; a thread has one status that moves forward; a refusal is final, not retried (the
caller records it under "for <owner>" in the story's result block; the owner is `inbox.owner` in .claude/scaffolding.json).
Story fields (stories dated 2026-10-27 or later): a story carries `epic: none | B-<nnn>` (an item in backlog/), `priority: P<1-5>`
with `priority_reason: <rubric line>`, `size: XS|S|M|L|XL` and `depends_on: none | <story ids, comma separated>` (conditions that
aren't stories go in the optional `preconditions:`); its `title:` is 80 characters or fewer, no backticks, not starting `Site:` or
a story id. Earlier stories keep `priority: P<1-5>, <reason>` and `depends_on: <ids> [free text]`. Cowork may add
`expedite: <date>, by <owner>: <why>` (the owner's alone). `queue` ranks the waiting stories (expedite, then blockers, then
priority with ageing, then size) and holds the ones that can't be taken.

Team mode (optional; absent means single-player, everything as above). `team` in .claude/scaffolding.json lists the members by login
({"mode": "team", "members": {"<login>": {"name": "Russell", "prefix": ""}, ...}, "data_writers": ["<login>", ...], "owner": "<login>"});
a prefix is "" for at most one member (the owner, who keeps unprefixed ids) or 2-4 capital letters. `data_writers` are the members whose
Macs may change the model (the old string `data_writer` still reads as a one-item list; an empty list means nobody); with two or more they
take turns holding the pen (scaffold_git.py pen; `team` prints its state, read through the project's git tool). `owner` defaults to the empty-prefix member, else the first member listed, and alone may
`team --grant-writer LOGIN` / `--revoke-writer LOGIN`, which rewrite `data_writers` in scaffolding.json (commit and push it after). The git-ignored .claude/member.json ({"login": ...}) says which
member this machine is (`team --me LOGIN` writes it). Ids then carry the minter's prefix (DEV-<date>-GC-<nnn>, MSG-<date>-GC-<nnn>; a poller's name follows it, see Poller names),
numbered among that prefix's ids only, so two machines never mint the same id. A story or thread belongs to the member whose prefix its
id carries (unprefixed: the owner); `list --for code` shows only your own threads (`from` your login) and `inbox` what is waiting on you; `check-story` wants the owner member's name on the
`requested:` line. The story queue is shared (Russell, 2026-10-28): `queue` shows every member's waiting stories, and a claim takes a
lease on origin (scaffold_git.py claim), so the first Mac to claim a story builds it. A claimed story belongs to its `claimed_by:` member
(claimer_of), else the id's. A story with `needs: data-writer` is left out of the queue on a Mac that is not a data writer.

Jira mode (the record's backlog.backend is "jira"; the story sync is _tools/jira_sync.py, and this tool never calls Jira): an
imported story carries a `jira: <KEY>` line. For such a story `check-story` also wants every field in STORY_FIELDS, accepts
`priority_reason: set in Jira (<KEY>)` at any level P1-P5 (Jira owns priority), and takes `requested: <date>, by <name> via Jira <KEY>`
as its lineage (the person who filed it is the requester). `epic:` takes a key of backlog.project (`SCAF-3`) in place of
`B-<nnn>`; it is not looked up (this tool cannot read Jira), but another project's key is refused. `epics` then reports items
by Jira key from the stories alone (status is unknown; the verdict says what it should be), `waits_on` does not apply, and
`epics --sync` refuses (use jira_sync.py push).
A project that moved its file backlog to Jira (the backlog skill's migrate.py) keeps <root>/backlog/MIGRATED.json, {"B-007": "SCAF-12"}.
In Jira mode a story's `epic: B-007` (or a B- id found the old ways, in requested, title or priority_reason) resolves through it to
SCAF-12: `check-story` accepts it without a backlog/B-007.md, `queue` no longer holds the story for that, and `epics` reports the
stories under SCAF-12 (`epics --id B-007` works too). `epics` resolves closed stories too, so an item's last merge still counts. A B-
id that is not in the map keeps its old refusal ("epic: B-007 is not in backlog/"), which now names MIGRATED.json. The map is only
read; no story is rewritten.

A story that names a backlog item in `requested:` (or as `priority_reason: from B-<nnn>`) must carry that item as its `epic:`, or the
check refuses it. `epics` reads which stories belong to which backlog item (story_epic) and keeps each item's status in step.

Poller names (1.13.0; Russell, 2026-11-19; docs/design/2026-11-19-poller-names.md). A member login is a person, and a person can run
several pollers (Claude and Codex, two sessions). A poller picks a short name (a lowercase letter, then 1 to 15 lowercase letters or
digits) and gives it as the top-level `--poller NAME` (before the subcommand) or as $SCAFFOLD_POLLER; the flag wins and is exported, so
the git tool sees it too. `poller start NAME` takes the name's lease through the git tool (poller_claim, in team mode or with a remote):
CLAIMED, RESUMED (the same login, clone and harness coming back) or TAKEN (exit 2: pick another name); `poller stop NAME` releases it,
`poller status NAME` reads it. `inbox` renews the lease once per call and never fails on it. A poller is `<login>-<name>`: the ACTOR.
  Ids carry the name after the member prefix: MSG-<date>[-<PFX>][-<name>]-<nnn>, DEV-... the same (MSG-2026-11-19-imhotep-001, DEV-2026-11-19-GC-chad-002),
  numbered among ids with that exact prefix and name only. Old ids parse; the owner of an id comes from its capital prefix and the name is ignored.
  The ACTOR (`<login>-<name>`, else the login) is what a turn's `from:`, an `acks:` entry, the `lease:` line, a chat's `from:` and file name,
  chat read marks (.claude/mail-read.json) and the mail commit message record. The LOGIN (the person) stays what every permission check
  uses (who is the addressee, the opener, who threw a thread back) and what the thread header's `from:`/`to:`/`tried_by:` hold, so either
  poller of one login may answer, close or throw back a thread. An `all` note closes when every addressee login has acked through any of
  its pollers (an ack key `X` or `X-<name>` counts as X; the longest member login matches first, since logins may hold hyphens).
  Without a name everything works as in 1.12; in team mode `inbox` and every write print `NOTE no poller name: ...` on stderr, once.

Commands (exit 0 done, 1 error, 2 refused by a limit or by who may do it):
  limits                                          print the limits
  budget --story ID                               what ID may still open
  inbox                                           the one call a poller makes every session and every pass: for this machine's member,
        `REPLY <id> <kind> <topic> to=<to> from=<login> | <subject>` (waiting on you), `ANSWERED ...` and `COUNTER ...` (your own
        threads to close or answer back), `ALERT <id> <why> | <subject>` (your own, unacknowledged past ack_alert_hours or thrown back
        by everyone); `NOTHING` when there is none. A business REPLY carries `business` so it goes to the business-analyst.
  list --for code|cowork                          code: your own threads waiting on you (opener side); cowork (the address is retired:
        a first `NOTE ...` line says so): the `any` threads awaiting a reply plus anything addressed to this member, read-only;
        `NOTHING` when none
  show THREAD
  chat [--to LOGIN|all] (--body T | --body-file F|-)   banter for the other pollers, one file in _dev/chat/<yyyy-mm>/, committed and
        pushed; never an instruction. `chat --read` prints unread chat (to you or
        all, from others) and marks it read in the git-ignored .claude/mail-read.json; `inbox` lists it as `CHAT <name> ...`
  open --kind question|job|note --story ID|none [--to LOGIN|any|all] [--topic business|technical] --subject S
        (--body T | --body-file F|-) [--reply-format R] [--after-merge]   (default: --to any --topic technical)
        --after-merge (jobs): the addressee's list hides the job until the story is in done/ (the route is on master)
  ack THREAD                                      the addressee records it has read the thread (`acks:`); on `any` it takes the thread
        lease (TAKEN, exit 2, when another holds it live); on `all` the last member's ack closes the note
  reply THREAD --as addressee|opener --type answer|cannot-answer|counter-question|done|declined|throw-back
        (--body T | --body-file F|-) [--reply-format R]     (--as cowork = addressee, --as code = opener)
  close THREAD [--withdraw]                       the opener's alone: file an answered thread; --withdraw drops one still waiting
  spawn-story --thread THREAD --file DRAFT.md     (Cowork) write a stamped story into _dev/code-inbox/
  check-story ID                                  verify a story before building it (Code, at claim): its lineage (who asked),
        a ui story's `ui:` line (when the components piece or inbox.require_ui is on), and for new stories the epic, priority, size, depends_on, title and expedite lines; XL is a warning,
        and so is a parity criterion with no screen, state, scenario or viewport (1.14.0), and a story with no `adoption:` line (build vs adopt, 1.21.0; the adoption kit plugin). The ui, security and parity checks are
        kit plugins (plugins/dev_mail/, 1.20.0, SCAF-72) and a project may add checks (_tools/ext/dev_mail/; extensions.md): they only add
  queue [--stats]                                 the waiting stories in claim order, then `held` lines and ALERT lines; `NOTHING`
        when none is ready; --stats adds the counts and how well sizes matched story points
        a migration's retirement story (retires: <id>) is held until parity sign-off covers every screen (1.15.0)
        a migration's screen-port story (ports_screen: <id>, <screen>) other than the first screen is held until that first
        screen's early parity review is signed off (1.16.0)
  epics [--id B-nnn|KEY] [--sync] [--json]        per backlog item: its stories (done, open, rejected), the things it waits on (its
        `waits_on` header) and what its status should be (`ok`, `set In Progress`, `set In Review`, `awaiting review`, `waiting on <entries>`); --sync
        writes status, status_changed and status_note (and drops waits_on once the item goes In Review) in backlog/; without it
        nothing is written. STALE and UNKNOWN lines follow the items. `NOTHING` when no item has stories or waits_on.
        A Rejected item is never changed. --json prints the same data as a JSON list. In Jira mode the items are Jira
        keys, status is `unknown`, waits_on is empty and --sync is refused (exit 2)
  next-story-id                                   the next free DEV id for today, across inbox, in-progress, done, staged (any subfolder)
  team [--me LOGIN]                               team mode: print the members and who owns each in-progress story (`mode single` when
        off); --me writes .claude/member.json to say which member this machine is and keeps it out of git
        (the git tool's ensure_ignored, else a line in .git/info/exclude)
  poller start|stop|status NAME                   take, release or read the poller lease of NAME (see Poller names); TAKEN exits 2
  poller list                                     list live peers on this remote; --poller NAME omits our own lease; NOTHING when none
  version                                         print the version of this tool

waits_on (backlog header): `; `-separated entries, each `action:<id>` (a model action object), `MSG-...` (a thread), `DEV-...` (a
story that must be done first) or `<text> (since YYYY-MM-DD)`. `epics` resolves each to open, closed or unknown: a thread is closed
when its status is closed, a story when it is done or rejected, an action when `action_status(id)` says done or dropped (the Mail
argument, else `action_status(root, id)` in <root>/_tools/backlog_waits.py if that file exists; otherwise unknown), free text is
always open and goes stale after `stale_after_days`. An item with an open or unknown entry never goes In Review. `epics` never sets Done: a finished item goes In Review, and
only the owner moves it on (Done when accepted, In Progress when sent back; Russell, 2026-10-27).

The git tool: team-mode state (the pen) and the next-step hints come from the project's scaffold_git.py, the file named by `inbox.git_tool`
in .claude/scaffolding.json (a path from the project root; default _tools/scaffold_git.py). It is loaded by path, never through sys.path. When it
is missing or will not load, `team` says `pen: unknown (<tool> not found: run inbox_setup.py update)` and carries on. No other module of the
project is imported.

Run it from any checkout or worktree: the root is the project, found from this file's location (<root>/_tools/dev_mail.py).
"""
import argparse, datetime, fnmatch, glob, hashlib, importlib.util, json, os, re, subprocess, sys


CONFIG_REL = os.path.join("_config", "dev-mail.json")
LIMIT_MIN = {
    "max_question_rounds_per_story": 0, "max_counter_questions_per_question": 0, "max_counter_question_chars": 1,
    "max_body_chars": 1, "max_jobs_per_story": 0, "max_chain_depth": 0, "max_stories_spawned_per_thread": 0,
    "max_posts_per_day": 1, "stale_after_days": 1,
}
OPTIONAL_LIMITS = {"ack_alert_hours": (24, 1), "thread_lease_minutes": (240, 1)}   # key: (default, minimum)
# Gone, and dropped when a config still has them: max_open_threads in 1.12.0, max_chats_per_day in 1.12.1. Neither was
# chosen by the owner, and both refused work (ruled 2026-11-18 and 2026-11-19).
IGNORED_KEYS = ("max_open_threads", "max_chats_per_day")
STORY_FIELDS = ["title", "kind", "design_impact", "requested", "goal", "acceptance", "files_or_areas", "decided",
                "out_of_scope", "validate"]
HEAD_ORDER = ["id", "kind", "to", "from", "topic", "story", "chain", "depth", "status", "opened", "needs", "counter_questions_used",
              "acks", "tried_by", "lease", "spawned", "subject", "closed"]
KINDS = ("question", "job", "note")
ADDRESSEE_TYPES = {"question": ("answer", "cannot-answer", "counter-question"), "job": ("done", "declined"), "note": ("answer",)}
TOPICS = ("technical", "business")
ROLES = {"addressee": "addressee", "cowork": "addressee", "opener": "opener", "code": "opener"}   # --as, with the old names as aliases
STATUS_NAMES = {"awaiting-cowork": "awaiting-reply", "awaiting-code": "awaiting-opener"}          # read as; every write uses the right-hand names
THREAD_UNUSED = "THREAD lease not used"    # the start of the git tool's answer when the project has no remote (no thread leases)
STORY_RE = re.compile(r"^DEV-\d{4}-\d{2}-\d{2}(?:-[A-Z]{2,4})?(?:-[a-z][a-z0-9]{1,15})?-\d{3}$")
PRIORITY_FROM = "2026-10-27"   # stories with ids dated before this carry no priority/size/depends_on rules
FIELDS_FROM = "2026-10-27"     # from this day a story keeps epic, priority, priority_reason, depends_on and title to one form each;
                               # ids dated earlier keep the older forms (combined `priority: P3, default`, depends_on with text, no epic)
SIZES = ("XS", "S", "M", "L", "XL")
SIZE_BANDS = {"XS": (1, 2), "S": (3, 3), "M": (5, 5), "L": (8, 8), "XL": (13, None)}   # story points each size means
AGE_DAYS = 7                   # a waiting story rises one priority level per 7 full days, never above P1
DEFAULT_PRIORITY, DEFAULT_SIZE = 3, "M"   # what the queue reads for a story with no (valid) line
ID = r"DEV-\d{4}-\d{2}-\d{2}(?:-[A-Z]{2,4})?(?:-[a-z][a-z0-9]{1,15})?-\d{3}"   # STORY_RE is this anchored; use ID inside other patterns (the optional parts are a team member's prefix and a poller name)
CLOSED_REJECTED_RE = re.compile(r"^\d{4}-\d{2}-\d{2}\s*[,;:]?\s*rejected\b", re.I)   # the dev board's rule for a rejected story
THREAD_RE = re.compile(r"^MSG-\d{4}-\d{2}-\d{2}(?:-[A-Z]{2,4})?(?:-[a-z][a-z0-9]{1,15})?-\d{3}$")
ID_POLLER_RE = re.compile(r"^MSG-\d{4}-\d{2}-\d{2}(?:-[A-Z]{2,4})?-([a-z][a-z0-9]{1,15})-\d{3}$")   # a thread id that carries its opener's poller name
ID_PREFIX_RE = re.compile(r"^(?:DEV|MSG)-\d{4}-\d{2}-\d{2}-(?:([A-Z]{2,4})-)?(?:[a-z][a-z0-9]{1,15}-)?\d{3}$")   # the poller name is ignored: the owner comes from the capital prefix
POLLER_NAME = re.compile(r"^[a-z][a-z0-9]{1,15}$")     # same rule as scaffold_git.py: lowercase keeps a name apart from a member prefix
POLLER_ENV = "SCAFFOLD_POLLER"
COWORK_RETIRED_NOTE = "NOTE the Cowork address was retired on 2026-11-23: pollers take every thread (dev-inbox code-poller step A)"


class MailError(Exception):
    exit_code = 1


class Refused(MailError):
    exit_code = 2


class ModeRefused(Refused):
    """A command the project's backlog mode does not support (epics --sync in Jira mode): refused (exit 2), not a limit."""


class TeamRefused(Refused):
    """A team-config change this machine may not make: refused (exit 2), but not a limit, so no "record it for the owner" line."""


def poller_name():
    """This process's poller name: $SCAFFOLD_POLLER (the --poller flag sets it), or None when unset or empty. Mirrors
    scaffold_git.poller_name (this tool must work without that file); a bad value is a MailError."""
    raw = os.environ.get(POLLER_ENV, "").strip()
    if not raw:
        return None
    if not POLLER_NAME.match(raw):
        raise MailError(f"{POLLER_ENV} {raw!r} is not a poller name: a lowercase letter, then 1 to 15 lowercase letters or digits "
                        "(e.g. imhotep)")
    return raw


def default_root():
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    marker = os.sep + os.path.join(".claude", "worktrees") + os.sep
    return here.split(marker)[0]


def load_config(path):
    try:
        with open(path, encoding="utf-8") as f:
            cfg = json.load(f)
    except FileNotFoundError:
        raise MailError(f"{path} is missing: it holds the mailbox limits")
    cfg = {k: v for k, v in cfg.items() if k not in IGNORED_KEYS}
    bad = sorted((set(cfg) - set(LIMIT_MIN) - set(OPTIONAL_LIMITS)) | (set(LIMIT_MIN) - set(cfg)))
    if bad:
        raise MailError(f"{path}: unknown or missing keys {bad}")
    for k, (default, _) in OPTIONAL_LIMITS.items():
        cfg.setdefault(k, default)
    for k, lo in dict(LIMIT_MIN, **{k: lo for k, (_, lo) in OPTIONAL_LIMITS.items()}).items():
        if not isinstance(cfg[k], int) or isinstance(cfg[k], bool) or cfg[k] < lo:
            raise MailError(f"{path}: {k} must be a whole number >= {lo}")
    return cfg


def _read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def _unlink_quietly(path):
    try:
        os.remove(path)
    except OSError:
        pass  # a mount that refuses unlink (Cowork's VM) leaves a stray *.tmp; readers only look at *.md


def _publish(path, text):
    """Write text so a reader never sees half a file, and never overwrite: False if path already exists.
    Falls back to an exclusive create where the mount refuses hard links."""
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text)
    try:
        os.link(tmp, path)
        return True
    except FileExistsError:
        return False
    except OSError:
        try:
            with open(path, "x", encoding="utf-8") as f:
                f.write(text)
            return True
        except FileExistsError:
            return False
    finally:
        _unlink_quietly(tmp)


def _replace(path, text):
    tmp = f"{path}.{os.getpid()}.tmp"
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(text)
        os.replace(tmp, path)
    except OSError:
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
        _unlink_quietly(tmp)


def _clean(body):
    return re.sub(r"(?m)^## Turn", " ## Turn", body.strip("\n"))


def parse_thread(text):
    head, *rest = re.split(r"(?m)^## Turn (\d+)\n", text)
    h = {}
    for line in head.splitlines():
        k, sep, v = line.partition(":")
        if sep:
            h[k.strip()] = v.strip()
    turns = []
    for i in range(0, len(rest), 2):
        hdr, _, body = rest[i + 1].partition("\n\n")
        t = {"body": body.strip("\n")}
        for line in hdr.splitlines():
            k, sep, v = line.partition(":")
            if sep:
                t[k.strip()] = v.strip()
        turns.append(t)
    return h, turns


def render_thread(h, turns):
    keys = [k for k in HEAD_ORDER if k in h] + [k for k in h if k not in HEAD_ORDER]
    out = [f"{k}: {h[k]}" for k in keys]
    for n, t in enumerate(turns, 1):
        out.append(f"\n## Turn {n}\nfrom: {t['from']}\ntype: {t['type']}\nat: {t['at']}")
        if t.get("reply_format"):
            out.append(f"reply_format: {t['reply_format']}")
        out.append(f"\n{t['body']}")
    return "\n".join(out) + "\n"


def story_header(text):
    top = text.split("\n## Result")[0]
    return {m.group(1): m.group(2).strip() for m in re.finditer(r"(?m)^(id|origin|chain|depth|spawned):[ \t]*(.*)$", top)}


# ---------------------------------------------------------------- the story-check hook point (kit_ext.py, SCAF-72)
# The kit's own ui, security and parity checks are default plugins (plugins/dev_mail/<name>.py, ALWAYS_ON), loaded by the
# shared loader kit_ext.py: found next to this file in a project (_tools/kit_ext.py, _tools/plugins/), or in the kit at
# plugin/project/_tools/ (this file is plugin/skills/dev-inbox/scripts/). A project adds checks as extensions
# (_tools/ext/dev_mail/<name>.py, listed in .claude/scaffolding.json extensions.dev_mail); they only ADD problems and
# warnings. The core checks (field_problems and the rest) always run, and an extension cannot shadow a kit plugin. ui and
# security are gates: when kit_ext.py or either plugin is missing or broken, check-story reports that as a problem, so a
# story is never passed unchecked; parity only warns, so a missing parity plugin is a warning.
KIT_CHECKS = ("security", "ui")       # check-story problems; a plugin that cannot run is itself a problem
KIT_WARNINGS = ("parity", "adoption")  # check-story warnings
_HERE = os.path.dirname(os.path.abspath(__file__))
_KIT_EXT = []
_HOOKS = {}


class KitCheckUnavailable(MailError):
    pass


def _kit_ext():
    """(kit_ext module, '') or (None, why): kit_ext.py beside this file (a project's _tools/), else the kit's
    plugin/project/_tools/kit_ext.py. Loaded by path; sys.path is not touched."""
    if not _KIT_EXT:
        mod, why = None, "is missing (looked beside dev_mail.py and in plugin/project/_tools/)"
        for path in (os.path.join(_HERE, "kit_ext.py"),
                     os.path.normpath(os.path.join(_HERE, "..", "..", "..", "project", "_tools", "kit_ext.py"))):
            if not os.path.isfile(path):
                continue
            try:
                spec = importlib.util.spec_from_file_location("kit_ext_for_dev_mail", path)
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                for needed in ("HookPoint", "run", "plan", "load"):
                    if not hasattr(mod, needed):
                        raise AttributeError("no %s" % needed)
                mod.__dict__["_dev_mail_path"] = path
                why = ""
                break
            except (Exception, SystemExit) as e:
                mod, why = None, "could not be loaded (%s: %s)" % (type(e).__name__, " ".join(str(e).split()))
        _KIT_EXT.append((mod, why))
    return _KIT_EXT[0]


def _defaults_root():
    """The folder whose _tools/plugins/dev_mail holds the kit's default plugins: the one beside kit_ext.py, or None."""
    ke, _ = _kit_ext()
    if ke is None:
        return None
    tools = os.path.dirname(ke._dev_mail_path)
    if os.path.basename(tools) == "_tools" and os.path.isdir(os.path.join(tools, "plugins", "dev_mail")):
        return os.path.dirname(tools)
    return None


def _list_of_strings(answer):
    if answer is None or (isinstance(answer, (list, tuple)) and all(isinstance(a, str) for a in answer)):
        return None
    return "not a list of strings"


def _hook(name):
    if name not in _HOOKS:
        ke, _ = _kit_ext()
        args = {"story_check": ("root", "stage", "fields", "sid", "text"), "story_warnings": ("root", "fields"),
                "story_required_fields": ("root", "fields", "sid")}[name]
        _HOOKS[name] = ke.HookPoint("dev_mail", name, args, _list_of_strings, "skip",
                                    doc="a list of strings: problems, warnings or required field names, [] or None")
    return _HOOKS[name]


def _run_hook(root, name, *args):
    """([(plugin name, answer)], {plugin name: why it failed}, why kit_ext is unusable or ''). The kit's default plugins run
    first, then the project's enabled extensions; a plugin that failed is skipped (kit_ext warns once on stderr). Never raises."""
    ke, why = _kit_ext()
    if ke is None:
        return [], {}, "kit_ext.py " + why
    results, failed, seen = [], {}, set()
    roots = [r for r in (_defaults_root(), os.path.abspath(root) if root else None) if r]
    for r in dict.fromkeys(roots):
        try:
            res = ke.run(r, _hook(name), root or r, *args)
        except Exception as e:      # kit_ext.py older than this tool, or broken: report it, never let it stop a check
            return results, failed, "kit_ext.py failed (%s: %s)" % (type(e).__name__, " ".join(str(e).split()))
        kind_of = getattr(res, "kind_of", lambda _name: None)
        for plugin, answer in res:
            if plugin in KIT_CHECKS + KIT_WARNINGS and kind_of(plugin) != "kit":
                # A project extension named like a kit check can never stand in for it: the kit check counts as not run.
                failed.setdefault(plugin, "answered by a project extension, not the kit's plugin")
                continue
            if plugin not in seen:
                seen.add(plugin)
                results.append((plugin, answer))
        for f in res.failures:
            failed.setdefault(f.name or "(record)", f.message)
    return results, failed, ""


def _kit_module(name):
    """The default plugin module `name`, or raise KitCheckUnavailable saying why."""
    ke, why = _kit_ext()
    if ke is None:
        raise KitCheckUnavailable("kit check %s cannot run: kit_ext.py %s" % (name, why))
    droot = _defaults_root()
    entries = [e for e in ke.plan(droot, "dev_mail", []).entries if e["name"] == name] if droot else []
    mod = ke.load(droot, entries[0], lambda line: sys.stderr.write(line + "\n")) if entries else None
    if mod is None:
        raise KitCheckUnavailable("kit check %s cannot run: plugins/dev_mail/%s.py is missing or broken (run inbox_setup.py update)"
                                  % (name, name))
    return mod


def _unavailable(name, failed, why):
    return "kit check %s did not run (%s): the story is not passed unchecked; run inbox_setup.py update" % (
        name, why or failed.get(name) or "plugins/dev_mail/%s.py is missing" % name)


def story_check_problems(root, stage, fields, sid, text=None):
    """[(plugin name, problem)] from the dev_mail story_check hook, in plugin order (the kit's defaults first) and from the
    story_required_fields hook (each field name an extension requires that the story lacks or leaves empty). stage is "fields"
    (field_problems: the queue, spawn-story, check-story) or "check" (check-story only, with the story's text). Only at "check"
    is a missing or broken ui or security plugin itself a problem (named for that plugin)."""
    results, failed, why = _run_hook(root, "story_check", stage, fields, sid, text)
    out = [(n, t) for n, answer in results for t in (answer or [])]
    if stage == "fields":
        required, _, _ = _run_hook(root, "story_required_fields", fields, sid)
        out += [(n, "%s: missing (required by extension dev_mail/%s)" % (f, n)) for n, names in required for f in (names or [])
                if not (fields.get(f) or "").strip()]
    if stage == "check":
        done = {n for n, _ in results}
        out += [(n, _unavailable(n, failed, why)) for n in KIT_CHECKS if n not in done]
    return out


def story_warning_lines(root, fields):
    """Warnings from the dev_mail story_warnings hook (parity, then the project's); a missing parity plugin is a warning."""
    results, failed, why = _run_hook(root, "story_warnings", fields)
    out = [t for _, answer in results for t in (answer or [])]
    done = {n for n, _ in results}
    return out + [_unavailable(n, failed, why) for n in KIT_WARNINGS if n not in done]


# Names the checks had in this file before they became plugins (1.20.0); kept so callers and tests keep working.
def security_problem(fields, root):
    return _kit_module("security").security_problem(fields, root)


def ui_required(root):
    return _kit_module("ui").ui_required(root)


def ui_problem(text, sid=None, components=False):
    return _kit_module("ui").ui_problem(text, sid, components)


def acceptance_items(value):
    return _kit_module("parity").acceptance_items(value)


def parity_warnings(fields):
    return _kit_module("parity").parity_warnings(fields)


def load_owner(root):
    """inbox.owner from <root>/.claude/scaffolding.json, stripped; None if the file, key or JSON is missing or bad."""
    try:
        with open(os.path.join(root, ".claude", "scaffolding.json"), encoding="utf-8") as f:
            owner = json.load(f)["inbox"]["owner"]
    except (OSError, ValueError, KeyError, TypeError):
        return None
    return owner.strip() or None if isinstance(owner, str) else None


JIRA_KEY = r"[A-Z][A-Z0-9]+-\d+"
JIRA_KEY_RE = re.compile(rf"^{JIRA_KEY}$")


def jira_project(root):
    """The Jira project key (backlog.project) when <root>/.claude/scaffolding.json has backlog.backend "jira", else None
    (file mode; also for a missing or bad file or block, which is not this tool's to judge)."""
    try:
        with open(os.path.join(root, ".claude", "scaffolding.json"), encoding="utf-8") as f:
            b = json.load(f)["backlog"]
        project = b["project"] if b["backend"] == "jira" else None
    except (OSError, ValueError, KeyError, TypeError):
        return None
    return project if isinstance(project, str) and re.match(r"^[A-Z][A-Z0-9]+$", project) else None


def story_jira_key(fields):
    """The Jira key on a story's `jira:` line, or None."""
    m = re.match(rf"^\s*({JIRA_KEY})\b", fields.get("jira") or "")
    return m.group(1) if m else None


NO_NAME_NOTE = "NOTE no poller name: ids and leases use the login only (run poller start <name>)"
NO_MEMBER = "this machine has no team member set: run dev_mail.py team --me <login>"


def load_team(root):
    """The `team` block of <root>/.claude/scaffolding.json as {"members": {login: {"name", "prefix"}}, "data_writers": [login],
    "owner": login} (the legacy string `data_writer` reads as a one-item list; `owner` defaults to the empty-prefix member, else the
    first listed), or None when there is none (single-player). A bad block is a MailError naming the problem."""
    try:
        with open(os.path.join(root, ".claude", "scaffolding.json"), encoding="utf-8") as f:
            team = json.load(f).get("team")
    except (OSError, ValueError, AttributeError):
        return None
    if team is None or (isinstance(team, dict) and team.get("mode") == "single"):
        return None
    where = "scaffolding.json team"
    if not isinstance(team, dict) or team.get("mode") != "team":
        raise MailError(f"{where}: mode must be 'team' (or 'single')")
    raw = team.get("members")
    if not isinstance(raw, dict) or not raw:
        raise MailError(f"{where}: members must be an object of login -> {{name, prefix}}")
    members, seen = {}, {}
    for login, m in raw.items():
        name = m.get("name") if isinstance(m, dict) else None
        pfx = m.get("prefix") if isinstance(m, dict) else None
        if not isinstance(name, str) or not name.strip():
            raise MailError(f"{where}: member {login} needs a name")
        if not isinstance(pfx, str) or not re.fullmatch(r"(?:[A-Z]{2,4})?", pfx):
            raise MailError(f"{where}: member {login} prefix must be '' or 2-4 capital letters, not {pfx!r}")
        if pfx in seen:
            raise MailError(f"{where}: members {seen[pfx]} and {login} share the prefix {pfx!r}"
                            if pfx else f"{where}: only one member may have an empty prefix ({seen[pfx]} and {login} do)")
        seen[pfx] = login
        members[login] = {"name": name.strip(), "prefix": pfx}
    writers = team.get("data_writers", team.get("data_writer"))
    writers = [] if writers is None else [writers] if isinstance(writers, str) else writers
    if not isinstance(writers, list) or not all(isinstance(w, str) for w in writers):
        raise MailError(f"{where}: data_writers must be a list of member logins")
    for w in writers:
        if w not in members:
            raise MailError(f"{where}: data_writer {w!r} is not a member")
    dup = sorted({w for w in writers if writers.count(w) > 1})
    if dup:
        raise MailError(f"{where}: data_writers lists {', '.join(dup)} more than once")
    owner = team.get("owner")
    if owner is None:
        owner = seen.get("") or next(iter(members))
    elif owner not in members:
        raise MailError(f"{where}: owner {owner!r} is not a member")
    return {"members": members, "data_writers": writers, "owner": owner}


DEFAULT_GIT_TOOL = "_tools/scaffold_git.py"
LOCAL_FILES = (".claude/member.json", ".claude/pen.json", ".claude/pen.json.released", ".claude/pen-wanted.json",
               ".claude/jira-sync.json", ".claude/mail-read.json")   # the per-machine files scaffold_git.py keeps out of git (its LOCAL_FILES)


def git_tool_rel(root):
    """inbox.git_tool from <root>/.claude/scaffolding.json (a path from the project root), else DEFAULT_GIT_TOOL."""
    try:
        with open(os.path.join(root, ".claude", "scaffolding.json"), encoding="utf-8") as f:
            tool = json.load(f)["inbox"]["git_tool"]
    except (OSError, ValueError, KeyError, TypeError):
        return DEFAULT_GIT_TOOL
    return tool.strip() if isinstance(tool, str) and tool.strip() else DEFAULT_GIT_TOOL


def load_git_tool(root):
    """(module, rel): the project's scaffold_git.py, loaded by path (sys.path is left alone). The module is None when the
    file is missing or will not load."""
    rel = git_tool_rel(root)
    path = os.path.join(root, rel)
    if not os.path.isfile(path):
        return None, rel
    try:
        spec = importlib.util.spec_from_file_location("_scaffold_git_" + str(abs(hash(path))), path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
    except BaseException:
        return None, rel
    return mod, rel


def pen_state(root):
    """The `team` listing's pen line, from the project's git tool; never raises."""
    mod, rel = load_git_tool(root)
    if mod is None:
        return f"pen: unknown ({rel} not found: run inbox_setup.py update)"
    try:
        return mod.pen_line(root)
    except Exception as e:
        return f"pen: unknown ({rel} could not read the pen: {e}; run inbox_setup.py update)"


def keep_ignored(root):
    """Keep the per-machine .claude files (member.json first) out of git: the git tool's ensure_ignored when it loads, else
    the same names appended to the shared checkout's .git/info/exclude here. Best effort; True when covered."""
    mod, _ = load_git_tool(root)
    if mod is not None and hasattr(mod, "ensure_ignored"):
        try:
            return bool(mod.ensure_ignored(root))
        except Exception:
            pass
    try:
        r = subprocess.run(["git", "-C", root, "rev-parse", "--git-path", "info/exclude"], capture_output=True, text=True)
        if r.returncode != 0 or not r.stdout.strip():
            return False
        path = os.path.join(root, r.stdout.strip())
        try:
            with open(path, encoding="utf-8") as f:
                text = f.read()
        except FileNotFoundError:
            text = ""
        have = {l.strip().lstrip("/") for l in text.splitlines()}
        missing = [n for n in LOCAL_FILES if n not in have]
        if missing:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "a", encoding="utf-8") as f:
                f.write(("\n" if text and not text.endswith("\n") else "") + "".join(n + "\n" for n in missing))
        return True
    except OSError:
        return False


def whoami(root, team):
    """This machine's member login from <root>/.claude/member.json; None when not in team mode, or the file is missing, bad
    or names someone who is not a member."""
    if not team:
        return None
    try:
        with open(os.path.join(root, ".claude", "member.json"), encoding="utf-8") as f:
            login = json.load(f)["login"]
    except (OSError, ValueError, KeyError, TypeError):
        return None
    return login if isinstance(login, str) and login in team["members"] else None


def claimer_of(text):
    """The `claimed_by:` login of a claimed story's file (before `## Result`), or None for a story claimed before claims named one."""
    m = re.search(r"(?m)^claimed_by:[ \t]*(\S+)", text.split("\n## Result")[0])
    return m.group(1) if m else None


def owner_of(xid, team):
    """The member login whose prefix the story or thread id carries (unprefixed: the team's owner);
    None when there is no team, the id does not parse, or its prefix is nobody's."""
    m = ID_PREFIX_RE.match(xid or "")
    if not team or not m:
        return None
    pfx = m.group(1) or ""
    for login, mem in team["members"].items():
        if mem["prefix"] == pfx:
            return login
    return team["owner"] if not pfx else None


# --- story priority: the fields a story carries, and the queue they make -----------------------------------------
def story_fields(text):
    """Every top-level `key: value` before `## Result`; a value runs on to the next key line (the dev board's rule)."""
    fields, key, buf = {}, None, []
    for line in text.split("\n## Result")[0].split("\n"):
        km = re.match(r"^([a-z_]+):(.*)$", line)
        if km:
            if key is not None:
                fields[key] = "\n".join(buf).strip()
            key, buf = km.group(1), [km.group(2)]
        elif key is not None:
            buf.append(line.rstrip())
    if key is not None:
        fields[key] = "\n".join(buf).strip()
    return fields


def story_day(sid):
    m = re.match(r"DEV-(\d{4})-(\d{2})-(\d{2})(?:-[A-Z]{2,4})?(?:-[a-z][a-z0-9]{1,15})?-\d{3}$", sid or "")
    try:
        return datetime.date(*map(int, m.groups())) if m else None
    except ValueError:
        return None


def is_new(sid):
    day = story_day(sid)
    return day is not None and day >= datetime.date.fromisoformat(PRIORITY_FROM)


def fields_new(sid):
    day = story_day(sid)
    return day is not None and day >= datetime.date.fromisoformat(FIELDS_FROM)


def _working_days(a, b):
    n = 0
    while a < b:
        a += datetime.timedelta(days=1)
        n += a.weekday() < 5
    return n


def _due_best(day, due):
    """The best (lowest) level a `due` date allows: P1 within 5 working days of the story's date, P2 within 28 days, else P3."""
    days = (due - day).days
    if days <= 0 or _working_days(day, due) <= 5:
        return 1
    return 2 if days <= 28 else 3


PRIORITY_FORMS = ("broken for a user: <what> | due <yyyy-mm-dd>: <what> | waiting: <who> needs it for <what> | default | "
                  "polish | idea | from B-<nnn> | by <name>: <why>")


def parse_priority(value, sid, owner=None, spawned=False, backlog_priority=None):
    """(level, None) if the combined `priority: P<n>, <reason>` value (stories dated before FIELDS_FROM) is valid, else (None, problem)."""
    first = (value or "").split("\n")[0].strip()
    m = re.match(r"^P([1-5])\s*,\s*(\S.*)$", first)
    if not m:
        return None, f"priority: write 'P<1-5>, <reason>' with a reason of the form {PRIORITY_FORMS}"
    return check_reason(int(m.group(1)), m.group(2), sid, owner, spawned, backlog_priority)


def parse_priority_split(level_value, reason_value, sid, owner=None, spawned=False, backlog_priority=None, jira_key=None):
    """(level, None) for the pair `priority: P<n>` and `priority_reason: <rubric line>`, else (None, problem)."""
    m = re.match(r"^P([1-5])$", (level_value or "").split("\n")[0].strip())
    if not m:
        return None, "priority: write the level alone, 'P<1-5>'; the rubric line goes in 'priority_reason:'"
    why = (reason_value or "").split("\n")[0].strip()
    if not why:
        return None, f"priority_reason: missing (write the rubric line, one of {PRIORITY_FORMS})"
    return check_reason(int(m.group(1)), why, sid, owner, spawned, backlog_priority, jira_key)


def priority_of(fields, sid, owner=None, spawned=False, backlog_priority=None):
    """(level, problem) from a story's fields: the split form when `priority_reason` is present, else the combined form."""
    if "priority_reason" in fields:
        return parse_priority_split(fields.get("priority"), fields["priority_reason"], sid, owner, spawned, backlog_priority,
                                    story_jira_key(fields))
    return parse_priority(fields.get("priority"), sid, owner, spawned, backlog_priority)


def check_reason(level, why, sid, owner=None, spawned=False, backlog_priority=None, jira_key=None):
    """(level, None) if the rubric line `why` allows `level`, else (None, problem). `jira_key` is the story's `jira:` key:
    `set in Jira (<KEY>)` is allowed at any level when it names that key (Jira owns a Jira story's priority)."""
    best, name = None, None
    jm = re.match(rf"set in jira\s*\(\s*({JIRA_KEY})\s*\)\s*$", why, re.I)
    if jm:
        if jira_key and jm.group(1) == jira_key:
            return level, None
        return None, (f"priority: 'set in Jira ({jm.group(1)})' needs a 'jira: {jm.group(1)}' line in the story"
                      if not jira_key else f"priority: 'set in Jira ({jm.group(1)})' does not match the story's jira: {jira_key}")
    if re.match(r"broken for a user\s*:\s*\S", why, re.I):
        best, name = 1, "broken for a user"
    elif re.match(r"due\b", why, re.I):
        d = re.match(r"due\s+(\d{4}-\d{2}-\d{2})\s*:\s*\S", why, re.I)
        try:
            due = datetime.date.fromisoformat(d.group(1)) if d else None
        except ValueError:
            due = None
        if due is None:
            return None, "priority: 'due' needs a real date and what is due: 'due <yyyy-mm-dd>: <what>'"
        day = story_day(sid)
        best, name = (_due_best(day, due) if day else 1), f"due {due.isoformat()}"
    elif re.match(r"waiting\s*:\s*\S", why, re.I):
        best, name = 2, "waiting"
    elif re.match(r"default\s*(:.*)?$", why, re.I):
        best, name = 3, "default"
    elif re.match(r"polish\s*(:.*)?$", why, re.I):
        best, name = 4, "polish"
    elif re.match(r"idea\s*(:.*)?$", why, re.I):
        best, name = 5, "idea"
    elif re.match(r"from\s+B-\d+\b", why, re.I):
        bid = "B-" + re.search(r"\d+", why).group(0)
        bp = backlog_priority(bid) if backlog_priority else None
        if bp is not None and bp != level:
            return None, f"priority: {bid} is P{bp}; the story says P{level}: use the item's level, or a rubric line"
        return level, None
    elif re.match(r"by\s+[^:]+?\s*:\s*\S", why, re.I):
        who = re.match(r"by\s+([^:]+?)\s*:", why, re.I).group(1)
        if spawned:
            return None, "priority: 'by <name>' is the owner's own ruling and not allowed in a spawned story"
        if owner and owner.lower() not in who.lower():
            return None, f"priority: 'by {who}' is not {owner}: only the owner can rule a level"
        return level, None
    else:
        return None, f"priority: unknown reason {why[:40]!r}; use one of {PRIORITY_FORMS}"
    if level < best:
        return None, f"priority: P{level} is higher than a '{name}' reason allows (P{best} at best)"
    return level, None


SIZE_ALIASES = {"amoeba": "XS", "mouse": "S", "dog": "M", "horse": "L", "elephant": "XL"}   # the triage scale, read as the size on its right


def _size_word(value):
    """The size word a `size:` value starts with, as written, or None."""
    m = re.match(r"^(XS|S|M|L|XL|" + "|".join(SIZE_ALIASES) + r")\b", (value or "").split("\n")[0].strip(), re.I)
    return m.group(1) if m else None


def parse_size(value):
    word = _size_word(value)
    if word:
        return SIZE_ALIASES.get(word.lower(), word.upper()), None
    return None, "size: write one of XS, S, M, L, XL, or amoeba, mouse, dog, horse, elephant (optionally ', <note>')"


def depends_on(value):
    """(ids, ok): ids the leading list names; ok = the value starts with `none` or an id list (else it is free text)."""
    v = value or ""
    if re.match(r"\s*none\b", v, re.I):
        return [], True
    m = re.match(rf"^\s*({ID}(?:\s*(?:,|and|&)\s*{ID})*)", v)
    return (re.findall(ID, m.group(1)), True) if m else ([], False)


def parse_expedite(value, owner=None, spawned=False):
    """((date, name, why), None) if valid, else (None, problem)."""
    m = re.match(r"^(\d{4}-\d{2}-\d{2}),\s*by\s+([^:]+?)\s*:\s*(\S.*)$", (value or "").split("\n")[0].strip())
    try:
        datetime.date.fromisoformat(m.group(1)) if m else None
    except ValueError:
        m = None
    if not m:
        return None, "expedite: write 'expedite: <yyyy-mm-dd>, by <owner>: <why>'"
    if spawned:
        return None, "expedite: is the owner's alone and not allowed in a spawned story"
    if owner and owner.lower() not in m.group(2).lower():
        return None, f"expedite: 'by {m.group(2)}' is not {owner}: it is the owner's alone"
    return m.groups(), None


EPIC_ID_RE = re.compile(r"B-\d+")
FROM_EPIC_RE = re.compile(r"\bfrom\s+(B-\d+)")
EPIC_NONE_RE = re.compile(r"^\s*none\b", re.I)
REASON_AFTER_LEVEL_RE = re.compile(r"^P[1-5]\b(.*)$", re.S)
LEAD_PUNCT_RE = re.compile(r"^[\s,;:.\-\u2013\u2014]+")
COMBINED_PRIORITY_RE = re.compile(r"^(P[1-5])\s*,\s*(\S.*)$")
DEPENDS_IDS_RE = re.compile(rf"^{ID}(?:\s*,\s*{ID})*$")
TITLE_RULE = 'see "Titles" in _skill/dev-requests.md (generic: the dev-inbox skill\'s references/cowork.md)'


def _priority_reason_text(fields):
    """The `priority_reason:` field, else the text after the level in an older combined `priority: P2, from B-014` line
    (the dev board's rule); '' when there is nothing."""
    own = (fields.get("priority_reason") or "").strip()
    if own:
        return own
    m = REASON_AFTER_LEVEL_RE.match((fields.get("priority") or "").strip())
    return LEAD_PUNCT_RE.sub("", m.group(1)).strip() if m else ""


VIA_JIRA_RE = re.compile(rf"\bvia\s+Jira\s+{JIRA_KEY}\b", re.I)


def _requested_text(fields, jira=None):
    """The `requested:` text to look for backlog items in. In Jira mode a `via Jira <KEY>` is where the story came from, not an epic."""
    text = fields.get("requested", "")
    return VIA_JIRA_RE.sub("via Jira", text) if jira else text


def epic_regexes(jira=None):
    """(id, from) patterns for a backlog item named in a story: B-<nnn>, and in Jira mode (`jira` = the project key) also
    <PROJECT>-<n>. `from` captures the id after 'from'."""
    if not jira:
        return EPIC_ID_RE, FROM_EPIC_RE
    ident = rf"(?:B-\d+|{re.escape(jira)}-\d+)"
    return re.compile(rf"\b{ident}\b"), re.compile(rf"\bfrom\s+({ident})\b")


def load_migrated(root, jira):
    """In Jira mode, {B-id: Jira key} from <root>/backlog/MIGRATED.json (written by the backlog skill's migrate.py); keys that are
    not B-<nnn>, values that are not keys of `jira`, and values two entries share are dropped. Anything else (no Jira mode, no file, a bad file): {}."""
    if not jira:
        return {}
    try:
        with open(os.path.join(root, "backlog", "MIGRATED.json"), encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        return {}
    if not isinstance(data, dict):
        return {}
    good = {k: v for k, v in data.items()
            if isinstance(k, str) and isinstance(v, str) and re.match(r"^B-\d+$", k) and re.match(rf"^{re.escape(jira)}-\d+$", v)}
    seen = [v for v in good.values()]
    return {k: v for k, v in good.items() if seen.count(v) == 1}      # a key two items share would merge them: use neither


def story_epic(fields, jira=None, migrated=None):
    """The backlog item id a story belongs to, or None: the `epic:` field (`none` gives None), else for older stories the first
    B-<nnn> in `requested`, then in `title`, then a `from B-<nnn>` in the priority reason. The dev board's epic_of agrees
    (it also drops an id with no backlog file; this does not look at backlog/). In Jira mode (`jira` = the project key) an id may
    also be a key of that project (`SCAF-3`); the story's own `jira:` key is never taken for its epic. `migrated` ({B-id: key},
    see load_migrated) turns a B- id into the Jira key its item moved to."""
    id_re, from_re = epic_regexes(jira)
    own = story_jira_key(fields)
    migrated = migrated or {}
    if "epic" in fields:
        v = fields["epic"]
        m = None if EPIC_NONE_RE.match(v) else id_re.search(v)
        return migrated.get(m.group(0), m.group(0)) if m else None
    for text, rx in ((_requested_text(fields, jira), id_re), (fields.get("title", ""), id_re),
                     (_priority_reason_text(fields), from_re)):
        for m in rx.finditer(text):
            found = m.group(1) if rx is from_re else m.group(0)
            if found != own:
                return migrated.get(found, found)
    return None


def _named_epic_problems(fields, epic, has_backlog, jira=None, migrated=None):
    """A new story whose `requested` (any B-<nnn> in it) or `priority_reason` (`from B-<nnn>`) names a backlog item must have
    that item as its epic; with several named in requested, any one will do."""
    out = []
    migrated = migrated or {}
    canon = lambda x: migrated.get(x, x)         # a migrated B- id and its Jira key are the same item
    id_re, from_re = epic_regexes(jira)
    own = story_jira_key(fields)
    for where, text, rx in (("requested", _requested_text(fields, jira), re.compile(r"\b(?:B-\d{3}|%s)\b" % (re.escape(jira) + r"-\d+" if jira else r"(?!)"))),
                            ("priority_reason", _priority_reason_text(fields), from_re)):
        named = []
        for m in rx.finditer(text):
            bid = m.group(1) if rx is from_re else m.group(0)
            if bid == own:
                continue
            if bid not in named and (has_backlog is None or not bid.startswith("B-") or has_backlog(bid)):
                named.append(bid)
        if named and canon(epic) not in [canon(n) for n in named]:
            first = named[0]
            others = f" (or {' or '.join(named[1:])})" if named[1:] else ""
            out.append(f"epic: {where} names {', '.join(named)} but epic is {epic}: write 'epic: {first}'{others}, "
                       f"or take {first if not named[1:] else 'them'} out of {where} if the story is not part of it")
    return out


def _new_epic_priority_problems(fields, sid, owner, spawned, backlog_priority, has_backlog, jira=None, migrated=None):
    """Rules for stories dated from FIELDS_FROM: epic, then priority + priority_reason. `jira`: the Jira project key in Jira
    mode, where `epic:` also takes a key of that project (not looked up: this tool cannot read Jira)."""
    out = []
    epic = fields.get("epic", "").strip()
    form = "epic: write 'epic: none' or 'epic: B-<nnn>' naming an item in backlog/"
    if jira:
        form = f"epic: write 'epic: none' or 'epic: {jira}-<n>' naming a {jira} epic in Jira"
    ok = rf"^(none|B-\d+|{re.escape(jira)}-\d+)$" if jira else r"^(none|B-\d+)$"
    other = JIRA_KEY_RE.match(epic) if jira else None
    if "epic" not in fields:
        out.append(form.replace("epic: write", "epic: missing, write", 1))
    elif other and not epic.startswith(jira + "-"):
        out.append(f"epic: {epic} is a key of project {epic.rsplit('-', 1)[0]}, but this project's Jira project is {jira}: "
                   f"{form[len('epic: '):]}")
    elif not re.match(ok, epic):
        out.append(f"{form} (got {epic[:40]!r})")
    elif epic.startswith("B-") and has_backlog is not None and not has_backlog(epic):
        out.append(f"epic: {epic} is not in backlog/ (no backlog/{epic}.md"
                   + (", and not in backlog/MIGRATED.json" if jira else "") + f"): {form[len('epic: '):]}")
    if re.match(ok, epic):
        out += _named_epic_problems(fields, epic, has_backlog, jira, migrated)
    if "priority" not in fields:
        out.append("priority: missing (write e.g. 'priority: P3' and 'priority_reason: default'; the rubric is in dev-requests.md)")
    elif "priority_reason" in fields:
        out += [p] if (p := parse_priority_split(fields["priority"], fields["priority_reason"], sid, owner, spawned, backlog_priority,
                                                 story_jira_key(fields))[1]) else []
    else:
        first = fields["priority"].split("\n")[0].strip()
        m = COMBINED_PRIORITY_RE.match(first)
        if m:
            out.append(f"priority: from {FIELDS_FROM} the level and the reason are separate fields: write 'priority: {m.group(1)}' "
                       f"and 'priority_reason: {m.group(2)}'")
        elif re.match(r"^P[1-5]$", first):
            out.append(f"priority_reason: missing (write the rubric line, one of {PRIORITY_FORMS})")
        else:
            out.append("priority: write the level alone, 'P<1-5>'; the rubric line goes in 'priority_reason:'")
    return out


def _new_depends_title_problems(fields):
    out = []
    if "depends_on" not in fields:
        out.append("depends_on: missing (write 'depends_on: none', or the story ids it needs)")
    else:
        v = fields["depends_on"].strip()
        if not (v.lower() == "none" or DEPENDS_IDS_RE.match(v)):
            out.append("depends_on: write 'none', or story ids separated by commas, nothing else "
                       "(e.g. 'DEV-2026-10-27-001, DEV-2026-10-27-002'); put conditions that aren't stories in `preconditions:`")
    if "title" in fields:
        t = fields["title"].strip()
        why = ("is over 80 characters" if len(t) > 80 else "has a backtick" if "`" in t
               else "starts with 'Site:'" if re.match(r"site:", t, re.I) else "starts with a story id" if re.match(r"DEV-", t, re.I) else None)
        if why:
            out.append(f"title: {why} (80 characters or fewer, no backticks, not starting 'Site:' or a story id): {TITLE_RULE}")
    return out


def work_item_type(fields):
    """Legacy records are Stories. `kind` still describes the affected area."""
    return fields.get("work_item_type", "story").strip().lower()


def root_requester(fields, sid, owner=None, team=None):
    """Validate root intake identity without needing an enabled mailbox or its config."""
    requested = (fields.get("requested") or "").split("\n")[0]
    line = requested.lower()
    member = owner_of(sid, team)
    asker = team["members"][member]["name"] if member else owner
    key = story_jira_key(fields)
    via = re.search(rf"\bby\s+\S.*?\s+via\s+jira\s+({JIRA_KEY})\b", requested, re.I)
    if via and key and via.group(1).upper() == key and "spawned" not in line:
        return f"root story (filed in Jira as {key}; the person who filed it is the requester)"
    if "by " not in line or "spawned" in line or (asker and asker.lower() not in line):
        who = f"name {asker} and " if asker else ""
        raise MailError(f"{sid} has no origin thread and its 'requested' line does not {who}say who asked ('by <name>', "
                        "without 'spawned'): a story that answers an inbox thread must be made with spawn-story")
    return f"root story (written for {asker or 'the owner'}'s request)"


def evidence_problems(fields, sid=None, root=None):
    """Check stable image metadata, and local bytes when a checkout is available."""
    try:
        entries = json.loads(fields.get("evidence", ""))
    except (TypeError, ValueError):
        return ["evidence: write a JSON array (or [] when there are no screenshots)"]
    if not isinstance(entries, list):
        return ["evidence: write a JSON array"]
    out, seen = [], set()
    for entry in entries:
        if not isinstance(entry, dict):
            out.append("evidence: each image must be an object")
            continue
        name, mime = entry.get("filename"), entry.get("mime_type")
        if (not isinstance(name, str) or not name.strip() or name in (".", "..") or
                any(c in name for c in ("/", "\\", "\n", "\r", "\0"))):
            out.append("evidence: filename must be a plain filename")
        if mime not in ("image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp"):
            out.append("evidence: mime_type must name a supported raster image")
        if set(entry) - {"filename", "mime_type", "path", "sha256", "attachment_id", "size"}:
            out.append("evidence: use stable metadata only; URLs and unknown fields are not stored")
        if "size" in entry and (type(entry["size"]) is not int or entry["size"] < 0):
            out.append("evidence: size must be a non-negative integer")
        if "attachment_id" in entry:
            aid = entry["attachment_id"]
            if not isinstance(aid, str) or not re.fullmatch(r"[0-9]+", aid):
                out.append("evidence: attachment_id must be a numeric string")
            if "path" in entry or "sha256" in entry:
                out.append("evidence: Jira images use attachment_id; cache paths stay outside the report")
            identity = ("jira", str(aid))
        else:
            path, digest = entry.get("path"), entry.get("sha256")
            parts = path.split("/") if isinstance(path, str) else []
            if (len(parts) < 4 or parts[:2] != ["_dev", "attachments"] or
                    any(p in ("", ".", "..") for p in parts) or "\\" in str(path) or
                    any(ord(c) < 32 for c in str(path)) or
                    (sid and parts[2] != sid)):
                out.append("evidence: path must be under _dev/attachments/<id>/ without traversal")
                path = None
            if not isinstance(digest, str) or not re.fullmatch(r"[a-f0-9]{64}", digest):
                out.append("evidence: file image needs its sha256")
            if root and path:
                dest = os.path.join(root, *parts)
                walks = [os.path.join(root, *parts[:n]) for n in range(1, len(parts) + 1)]
                if any(os.path.islink(p) for p in walks) or not os.path.isfile(dest):
                    out.append("evidence: missing or symlink image " + path)
                else:
                    with open(dest, "rb") as f:
                        actual = hashlib.sha256(f.read()).hexdigest()
                    if actual != digest:
                        out.append("evidence: image checksum differs: " + path)
            identity = ("file", str(path))
        if identity in seen:
            out.append("evidence: duplicate image reference")
        seen.add(identity)
    return out


def defect_of(fields):
    """`product` or `test`. A Bug is `product` unless its defect line says `test`: absent or any other value is the safe default."""
    return "test" if (fields.get("defect") or "").strip().lower() == "test" else "product"


def _bug_problems(fields, sid, jira=None):
    typ = work_item_type(fields)
    if typ not in ("story", "bug"):
        return ["work_item_type: write story or bug"]
    if typ != "bug":
        return []
    out = []
    if "defect" in fields and (fields["defect"] or "").strip().lower() not in ("product", "test"):
        out.append("defect: write product or test")
    for key in ("related_story", "story_link_basis", "reproduction_steps", "expected_behaviour", "actual_behaviour"):
        value = fields.get(key, "").strip()
        if not value or value.lower().startswith("unresolved:"):
            out.append(key + ": unresolved; investigate and record verified detail before implementation")
    related = fields.get("related_story", "").strip()
    if related and not related.lower().startswith("unresolved:"):
        if related == sid or not (STORY_RE.fullmatch(related) or
                (jira and re.fullmatch(re.escape(jira) + r"-\d+", related))):
            out.append("related_story: name the originating DEV Story (or same-project Jira Story), not this Bug")
    return out + evidence_problems(fields, sid)


def _related_story_problems(fields, sid, stories):
    if work_item_type(fields) != "bug":
        return []
    related = fields.get("related_story", "").strip()
    if STORY_RE.fullmatch(related):
        origin = next((s for s in stories if s["id"] == related), None)
        if not origin or origin["id"] == sid or work_item_type(origin.get("fields") or {}) != "story":
            return ["related_story: " + related + " must name a known Story, including the closed archive"]
    else:
        origin = next((s for s in stories if story_jira_key(s.get("fields") or {}) == related), None)
        if origin and work_item_type(origin.get("fields") or {}) != "story":
            return ["related_story: " + related + " is a Bug, not a Story"]
    return []


def field_problems(fields, sid, owner=None, spawned=False, backlog_priority=None, has_backlog=None, jira=None, migrated=None, root=None):
    """Problems with a story's epic, priority, size, depends_on, title and expedite lines. New stories (see PRIORITY_FROM) must carry
    priority, size and depends_on; stories dated from FIELDS_FROM also carry epic and priority_reason and keep each field to its one form.
    has_backlog: bid -> bool, to check that an epic names a backlog item; None skips that check. jira: the Jira project key
    in Jira mode (epic may then be a key of that project, never looked up), else None. root: the project, to run its dev_mail
    story_check extensions (they only add problems, after these); None runs the core checks alone."""
    new, out = is_new(sid), _bug_problems(fields, sid, jira)
    if fields_new(sid):
        out += _new_epic_priority_problems(fields, sid, owner, spawned, backlog_priority, has_backlog, jira, migrated)
    elif "priority" in fields:
        out += [p] if (p := priority_of(fields, sid, owner, spawned, backlog_priority)[1]) else []
    elif new:
        out.append("priority: missing (write e.g. 'priority: P3, default'; the rubric is in dev-requests.md)")
    if "size" in fields:
        out += [p] if (p := parse_size(fields["size"])[1]) else []
    elif new:
        out.append("size: missing (write e.g. 'size: M'; XS, S, M, L or XL)")
    if fields_new(sid):
        out += _new_depends_title_problems(fields)
    elif new:
        if "depends_on" not in fields:
            out.append("depends_on: missing (write 'depends_on: none', or the story ids it needs)")
        elif not depends_on(fields["depends_on"])[1]:
            out.append("depends_on: must start with `none` or the story ids it needs, e.g. "
                       "`depends_on: DEV-2026-10-27-001, DEV-2026-10-27-002 merged to master`")
    if "expedite" in fields:
        out += [p] if (p := parse_expedite(fields["expedite"], owner, spawned)[1]) else []
    if root:
        out += [t for _, t in story_check_problems(root, "fields", fields, sid)]
    return out


def field_warnings(fields, root=None):
    size = ["size XL: cut it into smaller stories before posting (13+ points)"] if parse_size(fields.get("size"))[0] == "XL" else []
    return size + story_warning_lines(root, fields)


def _problems(s, owner, backlog_priority, has_backlog=None, jira=None, migrated=None, root=None):
    f = s.get("fields") or {}
    return field_problems(f, s["id"], owner, "origin" in f, backlog_priority, has_backlog, jira, migrated, root)


def open_expedites(stories, owner=None, backlog_priority=None, has_backlog=None, jira=None, migrated=None, root=None):
    """[(date, id)] of the open expedite stories, first to go first: waiting ones, and claimed ones not blocked or failed.
    A story whose file has problems is held for those, so it doesn't count."""
    out = []
    for s in stories:
        f = s.get("fields") or {}
        if "expedite" not in f:
            continue
        if s["where"] == "in-progress":
            if s.get("status") in ("blocked", "failed"):
                continue
        elif s["where"] != "code-inbox" or "paused" in f:
            continue
        ex = parse_expedite(f["expedite"], owner, "origin" in f)[0]
        if (ex and not _problems(s, owner, backlog_priority, has_backlog, jira, migrated, root) and
                not _related_story_problems(f, s["id"], stories)):
            out.append((ex[0], s["id"]))
    return sorted(out)


# ---------------------------------------------------------------- migration retirement holds (1.15.0; SCAF-43)

def load_migrations(root):
    """The `migrations` block of <root>/.claude/scaffolding.json as {id: record}; {} when the file, the block or the JSON is missing or bad."""
    try:
        with open(os.path.join(root, ".claude", "scaffolding.json"), encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        return {}
    m = data.get("migrations") if isinstance(data, dict) else None
    return m if isinstance(m, dict) else {}


def _real_date(v):
    """Whether v is an ISO date string that datetime.date.fromisoformat accepts: a real calendar day."""
    try:
        datetime.date.fromisoformat(v)
    except (ValueError, TypeError):
        return False
    return True


def _signed_off(v):
    """Whether a screen of the migration record is signed off: its `signed_off` has a non-empty `by` and `source` and a real
    `date`. The rule scaffold_git.py's migration guard uses, copied rather than imported; anything else is no sign-off."""
    so = v.get("signed_off") if isinstance(v, dict) else None
    if not isinstance(so, dict):
        return False
    by, source = so.get("by"), so.get("source")
    return (isinstance(by, str) and bool(by.strip()) and isinstance(source, str) and bool(source.strip())
            and _real_date(so.get("date")))


def retirement_hold(fields, sid, migrations):
    """Why a retirement story waits, or None when it may go. A story with `retires: <migration id>` in its header waits until
    every screen of that migration is signed off, or a recorded retirement decision names the story in its `stories`
    (references/migration-parity.md: the old implementation stays runnable until then). A story with no `retires` line is never held."""
    if "retires" not in fields or not fields["retires"].strip():
        return None
    mid = fields["retires"].strip()
    m = migrations.get(mid)
    if not isinstance(m, dict):
        return (f"retirement: {mid} is not a migration in .claude/scaffolding.json; this story waits until it is recorded "
                "and parity is signed off")
    decisions = m.get("retirement_decisions")
    for d in (decisions if isinstance(decisions, list) else []):
        if (isinstance(d, dict) and all(isinstance(d.get(k), str) and d[k] for k in ("by", "reason", "source"))
                and _real_date(d.get("date")) and isinstance(d.get("stories"), list) and sid in d["stories"]):
            return None
    screens = m.get("screens")
    if not isinstance(screens, dict) or not screens:
        return f"retirement: no screens are recorded in migrations.{mid}.screens, so parity can't be signed off yet"
    unsigned = sorted(n for n, v in screens.items() if not _signed_off(v))
    if not unsigned:
        return None
    return (f"retirement: parity for migration {mid} is not signed off; waiting for " + ", ".join(unsigned)
            + " (references/migration-parity.md: the old implementation stays runnable until every screen is signed off "
            "or a human records a retirement decision)")


# ---------------------------------------------------------------- migration first-screen review holds (1.16.0; SCAF-44)

def _human_decision(d, keys=("by", "reason", "source", "phase")):
    """Whether d is a recorded human decision: every key a non-empty string and a real `date`."""
    return (isinstance(d, dict) and all(isinstance(d.get(k), str) and d[k].strip() for k in keys)
            and _real_date(d.get("date")))


def early_review_hold(fields, sid, migrations):
    """Why a screen-port story waits for its migration's early parity review, or None when it may go. A story with
    `ports_screen: <migration id>, <screen>` in its header ports one screen. The screen named in
    migrations.<id>.early_review.screen goes first; every other screen-port story waits until that screen is signed off
    (the same `screens.<screen>.signed_off` signal retirement_hold reads), or a human decision recorded in
    early_review.decision (by, date, reason, source and phase) lifts the hold for that epic. A migration with one recorded
    screen holds nothing, and a story with no `ports_screen` line is never held (references/migration-parity.md,
    "First-screen review")."""
    if "ports_screen" not in fields or not fields["ports_screen"].strip():
        return None
    mid, _, screen = (part.strip() for part in fields["ports_screen"].partition(","))
    m = migrations.get(mid)
    if not isinstance(m, dict):
        return (f"early parity review: {mid} is not a migration in .claude/scaffolding.json; this screen-port story waits "
                "until it is recorded and its first screen is reviewed")
    er = m.get("early_review") if isinstance(m.get("early_review"), dict) else {}
    first = er.get("screen").strip() if isinstance(er.get("screen"), str) else ""
    screens = m.get("screens") if isinstance(m.get("screens"), dict) else {}
    if not screen:
        return (f"early parity review: ports_screen names no screen; write `ports_screen: {mid}, <screen>` with the "
                "inventory's screen name")
    if screen == first or (len(screens) == 1 and screen in screens) or _human_decision(er.get("decision")):
        return None
    if not first:
        return (f"early parity review: no first screen is chosen in migrations.{mid}.early_review.screen; the epic "
                "chooses the screen that is ported and reviewed first")
    if _signed_off(screens.get(first)):
        return None
    thread = er.get("thread").strip() if isinstance(er.get("thread"), str) and er["thread"].strip() else "(not requested yet)"
    return (f"early parity review {thread}: the first screen, {first}, of migration {mid} is not signed off yet "
            "(references/migration-parity.md, \"First-screen review\": the other screens are ported after a human has "
            "reviewed the first)")


def rank(stories, today, owner=None, backlog_priority=None, has_backlog=None, jira=None, migrated=None, migrations=None, root=None):
    """stories: [{"id", "where": "code-inbox"|"in-progress"|"done"|"staged", "fields": dict, "rejected": bool,
                  "status": str|None}]  # status: the Result block's `- status:` word, if known (built|partial|blocked|failed|waiting)
    Duplicates are resolved by the caller. `migrations` is load_migrations' {id: record}: a story with a `retires:` line is held
    by retirement_hold until its migration's parity is signed off, and one with a `ports_screen:` line by early_review_hold
    until its migration's first screen is signed off. Returns {"order": [ready ids in claim order], "held": [(id, why)],
    "info": {id: {priority, priority_now, size, expedite, deps, waits_for, blocks, state, why, age_days, problems}},
    "alerts": [str]}."""
    state, info, deps = {}, {}, {}
    for s in stories:
        f = s.get("fields") or {}
        if s["where"] == "done" or s["where"] == "staged":
            state[s["id"]] = "rejected" if s.get("rejected") else ("merged" if s["where"] == "done" else "staged")
        elif s["where"] == "in-progress":
            state[s["id"]] = "claimed"
        else:
            state[s["id"]] = "paused" if "paused" in f else "waiting"
    waiting = sorted(i for i, st in state.items() if st == "waiting")
    for s in stories:
        sid, f = s["id"], s.get("fields") or {}
        spawned = "origin" in f
        deps[sid] = depends_on(f.get("depends_on"))[0]
        pr = priority_of(f, sid, owner, spawned, backlog_priority)[0] if "priority" in f else None
        sz = parse_size(f["size"])[0] if "size" in f else None
        age = max(0, (today - story_day(sid)).days) if state[sid] in ("waiting", "paused") and story_day(sid) else None
        now = max(1, (pr or DEFAULT_PRIORITY) - (age or 0) // AGE_DAYS) if state[sid] in ("waiting", "paused") else pr
        info[sid] = {"priority": pr, "priority_now": now, "size": sz,
                     "expedite": "expedite" in f and parse_expedite(f["expedite"], owner, spawned)[0] is not None,
                     "deps": deps[sid], "waits_for": [d for d in deps[sid] if state.get(d) != "merged"], "blocks": 0,
                     "state": state[sid], "why": None, "age_days": age,
                     "problems": [] if state[sid] in ("merged", "rejected") else _problems(s, owner, backlog_priority, has_backlog, jira, migrated, root)}
        if state[sid] not in ("merged", "rejected"):
            info[sid]["problems"] += _related_story_problems(f, sid, stories)
        if work_item_type(f) == "bug":
            info[sid]["work_item_type"] = "bug"
            info[sid]["defect"] = defect_of(f)
        info[sid]["size_word"] = _size_word(f.get("size"))
    closure = {}
    for sid in state:
        seen, stack = set(), list(deps[sid])
        while stack:
            d = stack.pop()
            if d in seen or d not in state or state[d] == "merged":
                continue
            seen.add(d)
            stack.extend(deps[d])
        closure[sid] = seen
    for y in waiting:
        for x in closure[y] - {y}:
            info[x]["blocks"] += 1
    exp = open_expedites(stories, owner, backlog_priority, has_backlog, jira, migrated, root)
    first = exp[0] if exp else None
    held, alerts, cycles = {}, [], set()
    fixes, seconds = [], []
    stories_by_id = {s["id"]: s.get("fields") or {} for s in stories}
    retire = {sid: retirement_hold(stories_by_id[sid], sid, migrations or {}) for sid in waiting}
    early = {sid: early_review_hold(stories_by_id[sid], sid, migrations or {}) for sid in waiting}
    for sid in waiting:
        if info[sid]["problems"]:
            held[sid] = "fix: " + "; ".join(info[sid]["problems"])
            fixes.append(f"{sid} is held until its file is fixed: " + "; ".join(info[sid]["problems"]))
        elif first and sid in [i for _, i in exp] and sid != first[1]:
            held[sid] = f"second expedite: {first[1]} has it; this one goes when that is merged, or remove its expedite line"
            seconds.append(f"{sid} carries a second expedite while {first[1]} has one")
        elif sid in closure[sid]:
            ring = sorted({z for z in closure[sid] if sid in closure[z]} | {sid})
            held[sid] = "dependency cycle through " + ", ".join(ring)
            cycles.add(tuple(ring))
        elif retire[sid]:
            held[sid] = retire[sid]
        elif early[sid]:
            held[sid] = early[sid]
        elif info[sid]["size"] == "XL":
            held[sid] = f"size {info[sid]['size_word']}: split before claim"
        elif info[sid]["waits_for"]:
            held[sid] = ""
    words = {"claimed": "in progress", "staged": "staged", "rejected": "rejected", "paused": "paused"}
    for sid in waiting:
        if held.get(sid) == "":
            held[sid] = "needs " + ", ".join(
                f"{d} ({words.get(state.get(d), 'held' if d in held else 'waiting') if d in state else 'not found'})"
                for d in info[sid]["waits_for"])
    alerts += fixes + seconds + ["dependency cycle: " + ", ".join(c) for c in sorted(cycles)]
    for sid in waiting:
        for d in info[sid]["deps"]:
            if d not in state or state[d] == "rejected":
                alerts.append(f"{sid} needs {d}, which " + ("isn't on the board" if d not in state else "was rejected"))
    p1 = sum(1 for i in waiting if info[i]["priority"] == 1)
    if len(waiting) >= 3 and 3 * p1 > len(waiting):
        alerts.append(f"{p1} of {len(waiting)} waiting stories are P1 (over a third): tell {owner or 'the owner'}, once a day")
    for sid in waiting:
        info[sid]["state"] = "held" if sid in held else "ready"
        info[sid]["why"] = held.get(sid)

    # A `defect: test` Bug (the product is right, a test went stale) ranks as an ordinary Story, unless it holds a built story:
    # a story with a built Result names it in depends_on, or its `holds:` line names a built story. Its ready prerequisites
    # get no group 1 from it either. (SCAF test-proportion, Russell 2026-11-24; unknown defect = product.)
    built = {s["id"] for s in stories if state[s["id"]] == "claimed" and s.get("status") == "built"}
    bug_work = set()
    for sid in waiting:
        if info[sid].get("work_item_type") == "bug" and not info[sid]["problems"]:
            if info[sid]["defect"] == "test":
                holds = set(re.findall(ID, stories_by_id[sid].get("holds") or ""))
                if not (holds & built or any(sid in deps[b] for b in built)):
                    continue
            bug_work.update(closure[sid] | {sid})

    def key(sid):
        i = info[sid]
        group = 0 if i["expedite"] else (1 if sid in bug_work else (2 if i["blocks"] > 0 else 3))
        return (group, -i["blocks"] if group in (1, 2) else 0, i["priority_now"], SIZES.index(i["size"] or DEFAULT_SIZE), sid)
    return {"order": sorted((i for i in waiting if i not in held), key=key),
            "held": [(i, held[i]) for i in waiting if i in held], "info": info, "alerts": alerts}


# ---------------------------------------------------------------- stopped-batch alarm
BATCH_STALE_HOURS = 24   # 24 h: one missed daily run (the step E "has not run today" trigger) — chosen by Russell 2026-11-24 after batch runs silently stopped 18–23 Nov
BATCH_LINE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})(?: UTC)? \| ([^|]*?) \|")


def batch_suites(root):
    """[(name, [path globs])] from .claude/scaffolding.json inbox.suites; no list means one suite, `main`, with no paths."""
    try:
        with open(os.path.join(root, ".claude", "scaffolding.json"), encoding="utf-8") as f:
            listed = json.load(f)["inbox"]["suites"]
    except (OSError, ValueError, KeyError, TypeError):
        listed = None
    out = []
    for s in listed if isinstance(listed, list) else []:
        if isinstance(s, dict) and isinstance(s.get("name"), str) and s["name"].strip():
            paths = s.get("paths") or []
            paths = [paths] if isinstance(paths, str) else [p for p in paths if isinstance(p, str)] if isinstance(paths, list) else []
            out.append((s["name"].strip(), paths))
    return out or [("main", [])]


def batch_last_runs(text):
    """{suite: datetime (UTC, naive)} of the latest line per suite in batches.md; prose and other lines that do not parse are ignored."""
    last = {}
    for line in text.split("\n"):
        m = BATCH_LINE_RE.match(line)
        if not m:
            continue
        try:
            at = datetime.datetime.strptime(m.group(1) + " " + m.group(2), "%Y-%m-%d %H:%M")
        except ValueError:
            continue
        name = m.group(3).strip()
        if name and (name not in last or at > last[name]):
            last[name] = at
    return last


def path_matches(path, patterns):
    """No patterns: any path. Else a pattern ending in / is a directory prefix; others are fnmatch globs (`**` reads as `*`,
    which already crosses `/`; `a/**/b` also matches `a/b`), as test_stamp.py reads its tier patterns."""
    if not patterns:
        return True
    for pat in patterns:
        if pat.endswith("/"):
            if path.startswith(pat):
                return True
        elif any(fnmatch.fnmatchcase(path, p) for p in {pat, pat.replace("**/", "")}):
            return True
    return False


def batch_base(root):
    """The base branch: git tool's base_branch, else the record's base_branch, else main, else master; None if none exists."""
    mod = load_git_tool(root)[0]
    try:
        if mod is not None and hasattr(mod, "base_branch"):
            return mod.base_branch(root)
    except Exception:   # a project's git tool that can't answer falls back to the record and the usual names
        pass
    try:
        with open(os.path.join(root, ".claude", "scaffolding.json"), encoding="utf-8") as f:
            named = json.load(f).get("base_branch")
    except (OSError, ValueError, AttributeError):
        named = None
    for cand in ([named] if isinstance(named, str) and named else []) + ["main", "master"]:
        r = subprocess.run(["git", "-C", root, "rev-parse", "--verify", "-q", "refs/heads/" + cand],
                           capture_output=True, text=True, timeout=20)
        if r.returncode == 0:
            return cand
    return None


def batch_alerts(root, now):
    """`ALERT` texts for each suite whose last line in _dev/batches.md is over BATCH_STALE_HOURS old (or that has none) while
    a first-parent merge into the base branch since then changed a path its `paths` match (no paths: any merge). `now` is a
    naive UTC datetime. A flag only, never a refusal; any git or file trouble yields nothing."""
    try:
        try:
            with open(os.path.join(root, "_dev", "batches.md"), encoding="utf-8") as f:
                last = batch_last_runs(f.read())
        except OSError:
            return []
        stale_before = now - datetime.timedelta(hours=BATCH_STALE_HOURS)
        suites = [(n, p) for n, p in batch_suites(root) if last.get(n, datetime.datetime.min) < stale_before]
        if not suites:
            return []
        base = batch_base(root)
        if not base:
            return []
        epoch = lambda d: d.replace(tzinfo=datetime.timezone.utc).timestamp()
        # no line at all: the window is the last 24 h; otherwise it starts at that suite's last line
        since = min(last.get(n, stale_before) for n, _ in suites)
        r = subprocess.run(["git", "-C", root, "log", "--first-parent", "--merges", "-m", "--name-only",
                            "--format=%x01%ct", "--since=@%d" % int(epoch(since)), base],
                           capture_output=True, text=True, timeout=30)
        if r.returncode != 0:
            return []
        merges = []   # (commit time, [paths])
        for chunk in r.stdout.split("\x01")[1:]:
            head, _, rest = chunk.partition("\n")
            merges.append((int(head), [p for p in rest.split("\n") if p.strip()]))
        out = []
        for name, patterns in suites:
            after = epoch(last.get(name, stale_before))
            n = sum(1 for t, paths in merges if t > after and any(path_matches(p, patterns) for p in paths))
            if n:
                when = "since " + last[name].strftime("%Y-%m-%d %H:%M") if name in last else None
                out.append(f"batch {name} " + (f"has not run {when}" if when else "has never run") + f", {n} merge{'' if n == 1 else 's'} uncovered; run step E before claiming")
        return out
    except (OSError, ValueError, subprocess.SubprocessError):
        return []


WAIT_ACTION_RE = re.compile(r"^action:[A-Za-z0-9][A-Za-z0-9._\-]*$")
WAIT_TEXT_RE = re.compile(r"^(?P<text>\S(?:.*\S)?) \(since (?P<date>\d{4}-\d{2}-\d{2})\)$")


def parse_waits_on(value):
    """A backlog item's `waits_on` value as [(kind, ref)]: ('action', id), ('msg', MSG id), ('story', DEV id) and
    ('text', (text, datetime.date)). Entries are separated by `; `. Raises ValueError naming the first bad entry."""
    out = []
    for entry in value.split("; "):
        m = WAIT_TEXT_RE.match(entry)
        if WAIT_ACTION_RE.match(entry):
            out.append(("action", entry[len("action:"):]))
        elif THREAD_RE.match(entry):
            out.append(("msg", entry))
        elif STORY_RE.match(entry):
            out.append(("story", entry))
        elif m and ";" not in m.group("text"):
            try:
                out.append(("text", (m.group("text"), datetime.date.fromisoformat(m.group("date")))))
            except ValueError:
                raise ValueError(f"waits_on entry has a date that is not real: {entry!r}")
        else:
            raise ValueError(f"waits_on entry is not action:<id>, MSG-..., DEV-... or '<text> (since YYYY-MM-DD)' "
                             f"(no ';' in the text): {entry!r}")
    return out


def _requester(requested):
    m = re.search(r"\bby\s+(.+?)(?:\s+via\b|\s+from\b|[,;(]|$)", requested or "", re.I)
    return m.group(1).strip() if m else "unknown"


def format_queue(stories, result, stats=False):
    """The `queue` command's output lines."""
    titles = {s["id"]: (s.get("fields") or {}).get("title", "") for s in stories}
    info, out = result["info"], []
    for sid in result["order"]:
        i = info[sid]
        tags = ["expedite"] if i["expedite"] else ([f"blocks {i['blocks']}"] if i["blocks"] else [])
        if i.get("work_item_type") == "bug":
            tags.insert(0, "bug(test)" if i.get("defect") == "test" else "bug")
        now, w, d = i["priority_now"], i["priority"], i["age_days"]
        aged = d is not None and d >= AGE_DAYS
        if w is None:
            tags.append(f"P{now} (no priority line{f', waiting {d} days' if aged else ''})")
        else:
            tags.append(f"P{now}" if now == w else f"P{now} (written P{w}, waiting {d} days)")
        tags.append(i["size"] or f"{DEFAULT_SIZE} (no size line)")
        out.append(f"{sid} | {' · '.join(tags)} | {titles[sid]}")
    if not result["order"]:
        out.insert(0, "NOTHING")
    out += [f"held {sid} | {why} | {titles[sid]}" for sid, why in result["held"]]
    out += ["ALERT: " + a for a in result["alerts"]]
    if stats:
        wait = [i for i in info.values() if i["state"] in ("ready", "held")]
        pr, now = ({k: sum(1 for i in wait if i[f] == k) for k in [*range(1, 6), None]} for f in ("priority", "priority_now"))
        sz = {k: sum(1 for i in wait if i["size"] == k) for k in [*SIZES, None]}
        out.append(f"stats: {len(wait)} waiting: {len(result['order'])} ready, {len(result['held'])} held; "
                   f"{sum(1 for i in info.values() if i['state'] == 'paused')} paused; {sum(1 for i in wait if i['expedite'])} expedite; "
                   f"{sum(1 for i in wait if i['blocks'])} blocking others")
        out.append("stats: priority as written: " + ", ".join(f"P{k} {pr[k]}" for k in range(1, 6)) + f", none {pr[None]}; now: "
                   + ", ".join(f"P{k} {now[k]}" for k in range(1, 6)))
        out.append("stats: size: " + ", ".join(f"{k} {sz[k]}" for k in SIZES) + f", none {sz[None]}")
        by = {}
        for s in stories:
            f, i = s.get("fields") or {}, info[s["id"]]
            pts = re.search(r"\d+", f.get("story_points", ""))
            if i["state"] == "merged" and i["size"] and pts:
                by.setdefault(_requester(f.get("requested")), []).append((i["size"], int(pts.group(0))))
        parts = []
        for name in sorted(by):
            ok = sum(1 for size, p in by[name] if SIZE_BANDS[size][0] <= p and (SIZE_BANDS[size][1] is None or p <= SIZE_BANDS[size][1]))
            seen = "; ".join(f"{z} " + ",".join(str(p) for p in sorted({p for s, p in by[name] if s == z})) for z in SIZES
                             if any(s == z for s, _ in by[name]))
            parts.append(f"{name} {ok} of {len(by[name])} in band ({seen})")
        out.append("stats: sizing, merged stories: " + ("; ".join(parts) if parts else "none has both a size and story points yet"))
    return out


def format_epics(items):
    lines, notes = [], []
    for it in items:
        counts = f"done {len(it['done'])}, open {len(it['open'])}, rejected {len(it['rejected'])}"
        lines.append(f"{it['id']} {it['status']} | {counts} | {it['verdict']}")
        if it["changed"]:
            lines.append(f"CHANGED {it['id']} {it['status']} -> {it['new_status']}")
        notes += it["notes"]
    return lines + [n for n in notes if n.startswith("STALE")] + [n for n in notes if n.startswith("UNKNOWN")]


BACKLOG_STATUSES = ("To Do", "In Progress", "In Review", "Done", "Rejected")
EPICS_JSON_KEYS = ("id", "status", "done", "open", "rejected", "waits_on", "verdict", "changed")


class Mail:
    def __init__(self, root, today=None, action_status=None, now=None):
        self.root = root
        self._clock = now                    # a datetime for tests; else the real time
        self.notes = []                      # NOTE lines for stderr (a git step that did not happen); the command still succeeds
        self._git_cache = None
        self._warned = set()
        self._holders = None                 # {id: holder} from one thread_holders read, False when unusable
        self._action_status = action_status   # id -> "open"|"done"|"dropped"|None; else the project's _tools/backlog_waits.py
        self._hook = None
        self.today = today or datetime.date.today()
        self.dev = os.path.join(root, "_dev")
        self.box = os.path.join(self.dev, "cowork-inbox")
        self.closed_dir = os.path.join(self.box, "closed")
        self.stories_dir = os.path.join(self.dev, "code-inbox")
        self.cfg = load_config(os.path.join(root, CONFIG_REL))
        self.owner = load_owner(root)
        self.team = load_team(root)
        self.me = whoami(root, self.team)
        self.jira = jira_project(root)       # the Jira project key in Jira mode, else None
        self.poller = poller_name()          # this poller's name ($SCAFFOLD_POLLER), or None; a bad value stops here

    # --- team mode -----------------------------------------------------------------------------------------
    def _need_me(self):
        if self.team and not self.me:
            raise MailError(NO_MEMBER)

    def _id_tag(self):
        """What goes between the date and the number: the member's prefix ('GC-', none for the empty-prefix member or in
        single-player) then the poller's name ('imhotep-'), so `GC-imhotep-`, `imhotep-`, `GC-` or ''."""
        tag = ""
        if self.team:
            self._need_me()
            pfx = self.team["members"][self.me]["prefix"]
            tag = pfx + "-" if pfx else ""
        return tag + (self.poller + "-" if self.poller else "")

    def _mine(self, xid):
        return not self.team or owner_of(xid, self.team) == self.me

    def _set_writers(self, writers):
        """Rewrite team.data_writers in scaffolding.json, dropping the legacy `data_writer` (kept at its key's place) and every other
        key as it was, in the file's own indent (2 today; the first of 2, 1, 4 that reproduces the file as read)."""
        path = os.path.join(self.root, ".claude", "scaffolding.json")
        text = _read(path)
        rec = json.loads(text)
        indent = next((n for n in (2, 1, 4) if json.dumps(rec, indent=n) + "\n" == text), 2)
        team, out = rec["team"], {}
        for k, v in team.items():
            if k == "data_writer":
                continue
            out[k] = v
            if k == "members":
                out["data_writers"] = writers
        out["data_writers"] = writers
        rec["team"] = out
        with open(path, "w", encoding="utf-8") as f:
            f.write(json.dumps(rec, indent=indent) + "\n")
        self.team = load_team(self.root)

    def grant_or_revoke(self, login, grant):
        """`team --grant-writer|--revoke-writer LOGIN`: the owner's alone. Returns the lines to print (a NOOP changes nothing)."""
        if not self.team:
            raise MailError("no team is set in .claude/scaffolding.json")
        t = self.team
        if self.me != t["owner"]:
            raise TeamRefused(f"only the owner ({t['owner']}) grants or revokes data writers; this machine is {self.me or 'no member'}")
        if login not in t["members"]:
            raise TeamRefused(f"{login!r} is not a team member (members: {', '.join(t['members'])})")
        has = login in t["data_writers"]
        if has == grant:
            return [f"NOOP {login} {'already writes' if grant else 'is not a data writer'}"] + self.team_lines()
        writers = t["data_writers"] + [login] if grant else [w for w in t["data_writers"] if w != login]
        self._set_writers(writers)
        out = [f"{'GRANTED' if grant else 'REVOKED'} {login}"]
        if not writers:
            out.append("WARNING: nobody is a data writer now; no Mac can change the model until the owner grants one")
        return out + self.team_lines() + [
            f"NEXT: commit .claude/scaffolding.json with {git_tool_rel(self.root)} (commit --paths .claude/scaffolding.json) and push, "
            "so the other Macs see it"]

    def team_lines(self, me=None):
        """The `team` command's output; with `me`, first records this machine's member."""
        if not self.team:
            if me:
                raise MailError("no team is set in .claude/scaffolding.json")
            return ["mode single"]
        if me:
            if me not in self.team["members"]:
                raise MailError(f"{me!r} is not a team member (members: {', '.join(self.team['members'])})")
            os.makedirs(os.path.join(self.root, ".claude"), exist_ok=True)
            with open(os.path.join(self.root, ".claude", "member.json"), "w", encoding="utf-8") as f:
                json.dump({"login": me}, f)
                f.write("\n")
            keep_ignored(self.root)
            self.me = me
            return [f"ME {me}"]
        pf = lambda login: self.team["members"][login]["prefix"] or "-"
        out = ["mode team", f"me {self.me} prefix {pf(self.me)}" if self.me else "me none"]
        out += [f"member {login} {m['name']} prefix {pf(login)}" + (" data-writer" if login in self.team["data_writers"] else "") + (" owner" if login == self.team["owner"] else "")
                for login, m in self.team["members"].items()]
        out.append(pen_state(self.root))
        for p in sorted(glob.glob(os.path.join(self.dev, "in-progress", "DEV-*.md"))):
            sid = os.path.basename(p)[:-3]
            who = claimer_of(_read(p)) or owner_of(sid, self.team)
            out.append(f"in-progress {sid} " + ("mine" if who and who == self.me else who or "unknown"))
        return out

    # --- reading -------------------------------------------------------------------------------------------
    def _thread_files(self):
        return sorted(glob.glob(os.path.join(self.box, "MSG-*.md")) + glob.glob(os.path.join(self.closed_dir, "*", "MSG-*.md")))

    def threads(self):
        for p in self._thread_files():
            h, turns = parse_thread(_read(p))
            yield h, turns, p

    def load(self, tid):
        if not THREAD_RE.match(tid):
            raise MailError(f"{tid!r} is not a thread id")
        for h, turns, p in self.threads():
            if h.get("id") == tid:
                return h, turns, p
        raise MailError(f"no thread {tid}")

    def story_files(self):
        pats = [os.path.join(self.dev, d, "DEV-*.md") for d in ("code-inbox", "in-progress")]
        pats.append(os.path.join(self.dev, "done", "*", "DEV-*.md"))
        return sorted(f for p in pats for f in glob.glob(p))

    def find_story(self, sid, active_only=False):
        if not STORY_RE.match(sid):
            raise MailError(f"{sid!r} is not a story id")
        for p in self.story_files():
            if os.path.basename(p) == sid + ".md":
                if active_only and f"{os.sep}done{os.sep}" in p:
                    break
                hd = story_header(_read(p))
                return {"path": p, "chain": hd.get("chain", sid), "depth": int(hd.get("depth", "0") or 0),
                        "origin": hd.get("origin")}
        raise MailError(f"no {'active ' if active_only else ''}story {sid} (code-inbox, in-progress{'' if active_only else ', done'})")

    def posts_today(self):
        day = self.today.isoformat()
        n = sum(1 for h, _, _ in self.threads() if h.get("opened") == day)
        n += sum(1 for p in self.story_files() if story_header(_read(p)).get("spawned") == day)
        return n

    def _used(self, story, kind):
        return sum(1 for h, _, _ in self.threads() if h.get("story") == story and h.get("kind") == kind)

    def _need_room(self):
        if self.posts_today() >= self.cfg["max_posts_per_day"]:
            raise Refused(f"today's posting cap is reached (max_posts_per_day {self.cfg['max_posts_per_day']})")

    def _now_dt(self):
        return self._clock or datetime.datetime.now()

    def _now(self):
        return self._now_dt().strftime("%Y-%m-%dT%H:%M")

    def _check_body(self, body, limit_key="max_body_chars"):
        if not body or not body.strip():
            raise MailError("the body is empty")
        if len(body.strip()) > self.cfg[limit_key]:
            raise MailError(f"the body is {len(body.strip())} characters; {limit_key} is {self.cfg[limit_key]}. Make it terser")

    def _next_id(self, prefix, names):
        day, tag = self.today.isoformat(), self._id_tag()
        used = [int(m.group(1)) for n in names for m in [re.match(rf"{prefix}-{day}-{re.escape(tag)}(\d{{3}})", n)] if m]
        return max(used, default=0) + 1

    def next_story_id(self):
        names = [os.path.basename(p) for p in glob.glob(os.path.join(self.dev, "**", "DEV-*.md"), recursive=True)]
        names += [os.path.basename(p) for p in glob.glob(os.path.join(self.root, "_design", "staged-stories", "**", "DEV-*.md"), recursive=True)]
        n = self._next_id('DEV', names)
        return f"DEV-{self.today.isoformat()}-{self._id_tag()}{n:03d}"

    # --- budget --------------------------------------------------------------------------------------------
    def budget(self, story):
        s = self.find_story(story, active_only=True)
        c = self.cfg
        return {"story": story, "chain": s["chain"], "depth": s["depth"], "max_chain_depth": c["max_chain_depth"],
                "question_rounds_left": max(0, c["max_question_rounds_per_story"] - self._used(story, "question")),
                "jobs_left": 0 if s["depth"] + 1 > c["max_chain_depth"] else max(0, c["max_jobs_per_story"] - self._used(story, "job"))}

    # --- who is who: identity, addressing, git -------------------------------------------------------------
    def _login(self):
        """This machine's member login; in single-player the owner or `local` (no permission is checked there)."""
        if self.team:
            self._need_me()
            return self.me
        return self.owner or "local"

    def _actor(self):
        """Who acts: `<login>-<name>` when this process has a poller name, else the login. It is what a turn's `from:`, an
        `acks:` entry, the `lease:` line, chat and the mail commit message record; every permission check uses the login."""
        login = self._login()
        return f"{login}-{self.poller}" if self.poller else login

    def _ack_login(self, key):
        """The member login an `acks:`/`lease:` key stands for: the key itself, or the key without its `-<name>`. The longest
        login that matches wins, because a login may hold hyphens (garyscarter-ibm, garyscarter-ibm-chad)."""
        logins = sorted(self.team["members"] if self.team else [self._login()], key=len, reverse=True)
        return next((l for l in logins if key == l or key.startswith(l + "-")), key)

    def _acked(self, hn):
        """The member logins that have acked, through any of their pollers."""
        return {self._ack_login(k) for k in hn["acks"]}

    def _no_name_note(self):
        """In team mode, one NOTE per command when this process has no poller name."""
        if self.team and not self.poller and "no poller name" not in self._warned:
            self._warned.add("no poller name")
            self.notes.append(NO_NAME_NOTE)

    def _norm(self, h, turns=None):
        """A thread's header as it reads now: to, from, topic, status, kind, opener (the opener's actor), acks {actor: time},
        tried_by [actor or login]. A thread written before 1.12.0 has no `to`/`from`/`topic` (it reads as to any, from the id's
        owner, technical) and may carry the older status names; `to: cowork` (retired 2026-11-23) reads as `any` too. The file
        is not rewritten on read."""
        frm = h.get("from") or (owner_of(h.get("id"), self.team) if self.team else (self.owner or "local")) or ""
        acks = {}
        for part in (h.get("acks") or "").split(","):
            who, _, at = part.strip().partition(" ")
            if who and who != "none":
                acks[who] = at.strip()
        tried = [t.strip() for t in (h.get("tried_by") or "").split(",") if t.strip() and t.strip() != "none"]
        to = h.get("to") or "any"
        return {"to": "any" if to == "cowork" else to, "from": frm, "topic": h.get("topic") or "technical",
                "status": STATUS_NAMES.get(h.get("status"), h.get("status")), "acks": acks, "tried_by": tried,
                "kind": h.get("kind"), "opener": self._opener_actor(h, turns, frm)}

    def _opener_actor(self, h, turns, frm):
        """The actor that opened the thread: the first turn's `from:` in team mode (`<login>-<name>`, else the login), else
        the opener's login plus the poller name its id carries (single-player turns say `code`; a thread older than poller
        names says just the login)."""
        first = (turns[0].get("from") or "") if turns else ""
        if self.team and first and first not in ("code", "cowork"):
            return first
        m = ID_POLLER_RE.match(h.get("id") or "")
        return f"{frm}-{m.group(1)}" if m else frm

    def _addressees(self, hn):
        """Team mode: the logins that may act as the addressee of a named-login or `all` thread (`all` is every member but the
        opener). An `any` thread is not decided by login: see _may_take_any."""
        if hn["to"] in ("any", "all"):
            return [m for m in self.team["members"] if m != hn["from"]]
        return [hn["to"]]

    def _may_take_any(self, hn):
        """May this process act as the addressee of an `any` thread? A job: every poller, the opener's own included. A question
        or note: every poller but the one that opened it, compared by actor: another login always may, and a process of the
        opener's login may when it has a poller name and its actor is not the opener's (an unnamed same-login process cannot be
        told apart from the opener)."""
        if hn["kind"] == "job" or self._login() != hn["from"]:
            return True
        return bool(self.poller) and self._actor() != hn["opener"]

    def _tried_by_me(self, hn):
        """This process threw the thread back: its actor is in `tried_by`, or an old login-only entry names its login."""
        return self._actor() in hn["tried_by"] or self._login() in hn["tried_by"]

    def _is_addressee(self, hn, login):
        if not self.team:
            return True
        return self._may_take_any(hn) if hn["to"] == "any" else login in self._addressees(hn)

    def _is_opener(self, hn, login):
        return not self.team or hn["from"] == login

    def _need_addressee(self, tid, hn, login):
        if not self._is_addressee(hn, login):
            why = (" (an any question or note goes to every poller but the one that opened it, and this process has no poller name "
                   "to tell it apart: start one)") if hn["to"] == "any" else ""
            raise TeamRefused(f"{tid} is not addressed to {login} (to {hn['to']}, from {hn['from']}): only the addressee may do this{why}")
        if self.team and hn["to"] == "any" and self._tried_by_me(hn):
            raise TeamRefused(f"{self._actor()} threw {tid} back: it is not offered to {self._actor()} again")

    def _need_opener(self, tid, hn, login):
        if not self._is_opener(hn, login):
            raise TeamRefused(f"{tid} was opened by {hn['from']}, not {login}: only the opener may do this")

    def _turn_from(self, role, login):
        return self._actor() if self.team else ("cowork" if role == "addressee" else "code")

    # --- the poller name and its lease -----------------------------------------------------------------------
    def _poller_wanted(self):
        """The poller lease is used in team mode or when the project has a remote."""
        return bool(self.team) or self._has_remote()

    def poller_cmd(self, action, name):
        """`poller list` lists live peers; `poller start|stop|status NAME` sets the name, then claims, releases or reads its lease through
        the git tool (team mode, or a project with a remote). Returns the line to print. TAKEN is a TeamRefused (exit 2): the
        poller picks another name. A git tool without poller_claim leaves a NOTE and succeeds."""
        if action == "list":
            if name is not None:
                raise MailError("poller list takes no name; use --poller NAME to omit your own lease")
            if self.team:
                self._need_me()
            mod = self._tool_with("poller_list", "active pollers not listed")
            if mod is None:
                return "NOTHING"
            try:
                rc, msg, peers = mod.poller_list(self.root, self.poller)
            except Exception as e:
                raise MailError(f"could not list active pollers: {e}")
            if rc != 0:
                raise MailError(f"could not list active pollers: {msg}")
            if msg:
                self.notes.append(f"NOTE active pollers not listed: {msg}")
            return "\n".join(f"POLLER {h['login']}-{h['poller']} host={h.get('host', '?')} "
                             f"harness={h.get('harness', '?')} until={h['expires']}" for h in peers) or "NOTHING"
        if not isinstance(name, str) or not POLLER_NAME.match(name):
            raise MailError(f"{name!r} is not a poller name: a lowercase letter, then 1 to 15 lowercase letters or digits (e.g. imhotep)")
        if self.team:
            self._need_me()
        os.environ[POLLER_ENV] = name
        self.poller = name
        label = self._actor()
        if not self._poller_wanted():
            return f"POLLER {name} (no remote: no lease)"
        fn = {"start": "poller_claim", "stop": "poller_release", "status": "poller_status"}[action]
        mod = self._tool_with(fn, "poller lease not used")
        if mod is None:
            return f"POLLER {label} (no lease)"
        try:
            rc, msg = getattr(mod, fn)(self.root, name)
        except Exception as e:
            raise MailError(f"poller {action} {name}: {e}")
        if rc == 2:
            raise TeamRefused(msg)
        if rc != 0:
            raise MailError(msg)
        return msg

    def poller_renew(self):
        """`inbox`: renew this poller's lease once per call (never fails the inbox: a problem is a NOTE), or, in team mode with
        no poller name, say once that ids and leases use the login only."""
        if not self.poller:
            self._no_name_note()
            return
        if not self._poller_wanted():
            return
        mod = self._tool_with("poller_claim", "poller lease not used")
        if mod is None:
            return
        try:
            rc, msg = mod.poller_claim(self.root, self.poller)
        except Exception as e:
            rc, msg = 3, str(e)
        if rc != 0:
            self.notes.append(f"NOTE poller lease not renewed: {msg}")

    # --- git: the thread lease and the commit-and-push of every write --------------------------------------
    def _git(self):
        if self._git_cache is None:
            self._git_cache = load_git_tool(self.root)
        return self._git_cache

    def _tool_with(self, attr, what):
        """The git tool module when it has `attr`, else None with one NOTE line saying `what` is not done."""
        mod, rel = self._git()
        if mod is not None and hasattr(mod, attr):
            return mod
        if what not in self._warned:
            self._warned.add(what)
            self.notes.append(f"NOTE {what}: {rel} {'not found' if mod is None else 'has no ' + attr}")
        return None

    def _claim(self, tid):
        """Take the thread lease (ttl thread_lease_minutes). Returns the lease line's expiry, or None when there is no lease
        system (no remote, or no git tool). TAKEN by a live holder is a TeamRefused naming the holder."""
        mod = self._tool_with("thread_claim", "thread lease not used")
        if mod is None:
            return None
        try:
            self._holders = None
            rc, msg = mod.thread_claim(self.root, tid, self.cfg["thread_lease_minutes"] * 60)
        except Exception as e:
            raise MailError(f"could not take the lease of {tid}: {e}")
        if rc == 0:
            m = re.search(r"until (\S+)", msg or "")
            return None if (msg or "").startswith(THREAD_UNUSED) or not m else m.group(1)
        if rc == 2:
            raise TeamRefused(f"{tid} is TAKEN: {msg}")
        raise MailError(f"could not take the lease of {tid}: {msg}")

    def _holder(self, tid):
        """(usable, holder): the thread lease's live-or-expired holder from the git tool. Not usable when there is no lease
        system or the read failed. Within one command, every lease is read once (thread_holders) where the tool has it."""
        if self._holders is None:
            mod, _ = self._git()
            self._holders = False
            if mod is not None and hasattr(mod, "thread_holders"):
                try:
                    rc, msg, found = mod.thread_holders(self.root)
                    if rc == 0 and not (msg or "").startswith(THREAD_UNUSED):
                        self._holders = found
                except Exception:
                    pass
        if self._holders is not False:
            return True, self._holders.get(tid)
        mod = self._tool_with("thread_holder", "thread lease not used")
        if mod is None:
            return False, None
        try:
            rc, msg, holder = mod.thread_holder(self.root, tid)
        except Exception:
            return False, None
        return (rc == 0 and not (msg or "").startswith(THREAD_UNUSED)), (holder if rc == 0 else None)

    def _release(self, tid):
        mod = self._tool_with("thread_release", "thread lease not released")
        if mod is None:
            return
        try:
            self._holders = None
            rc, msg = mod.thread_release(self.root, tid)
        except Exception as e:
            rc, msg = 3, str(e)
        if rc == 3:
            self.notes.append(f"NOTE thread lease not released: {msg}")

    def _has_remote(self):
        try:
            r = subprocess.run(["git", "-C", self.root, "remote"], capture_output=True, text=True, timeout=20)
        except (OSError, subprocess.SubprocessError):
            return False
        return r.returncode == 0 and bool(r.stdout.strip())

    def _sync(self, verb, tid, paths):
        """Commit `paths` (absolute) and push them through the project's git tool. Skipped without a remote, and in Cowork's VM.
        Any failure becomes a NOTE and never fails the command: the poller's next pass pushes."""
        if not self._has_remote():
            return
        mod, rel = self._git()
        if mod is None or not all(hasattr(mod, a) for a in ("commit_paths", "push", "pull")):
            self.notes.append(f"NOTE not pushed: {rel} {'not found' if mod is None else 'lacks commit_paths, push or pull'}")
            return
        try:
            if hasattr(mod, "in_cowork_vm") and mod.in_cowork_vm(self.root):
                self.notes.append("NOTE not committed (Cowork VM)")
                return
            rels = []
            for p in paths:
                r = os.path.relpath(p, self.root).replace(os.sep, "/")
                if r not in rels:
                    rels.append(r)
            rc, msg = mod.commit_paths(self.root, f"mail: {verb} {tid} ({self._actor()})", rels)
            if rc != 0:
                self.notes.append(f"NOTE not pushed: {msg}")
                return
            rc, msg = mod.push(self.root)
            if rc == 2:
                rc, msg = mod.pull(self.root)
                if rc == 0:
                    rc, msg = mod.push(self.root)
            if rc != 0:
                self.notes.append(f"NOTE not pushed: {msg}")
        except Exception as e:
            self.notes.append(f"NOTE not pushed: {e}")

    # --- opening a thread -----------------------------------------------------------------------------------
    def open(self, kind, story, subject, body, reply_format=None, after_merge=False, to="any", topic="technical"):
        if kind not in KINDS:
            raise MailError(f"kind must be question, job or note, not {kind!r}")
        if topic not in TOPICS:
            raise MailError(f"topic must be business or technical, not {topic!r}")
        if after_merge and kind != "job":
            raise MailError("--after-merge is for jobs only")
        no_story = story == "none"
        if after_merge and no_story:
            raise MailError("--after-merge needs a story")
        if to == "cowork":
            raise MailError("--to cowork: the Cowork address was retired on 2026-11-23, because no poller claimed a thread sent to it; "
                            "use --to any (a poller takes it; for business or product-owner work add --topic business)")
        login = self._login()
        self._no_name_note()
        if to == "all" and kind != "note":
            raise MailError("only a note may go to all: a question or a job goes to one poller (--to any or a login)")
        if self.team:
            others = [m for m in self.team["members"] if m != login]
            if (to == "all" or (to == "any" and kind != "job")) and not others:
                raise MailError(f"--to {to} needs another team member, and {login} is the only one")
            if to not in ("any", "all") and to not in self.team["members"]:
                raise MailError(f"--to {to!r}: not a team member (members: {', '.join(self.team['members'])}; or any, all)")
            if to == login:
                raise MailError(f"--to {to}: that is this member; use --to any (a job on any goes to every poller, yours included)")
        elif to != "any":
            raise MailError("this project has no team: --to is any")
        c = self.cfg
        s = None if no_story else self.find_story(story, active_only=True)
        self._check_body(body)
        subject = " ".join(subject.split())
        if not subject:
            raise MailError("a thread needs a subject")
        depth = 0 if no_story else s["depth"]
        if kind == "question":
            if not reply_format:
                raise MailError("a question must say the reply format it needs (--reply-format), e.g. 'one of A | B' or 'a date'")
            if not no_story:
                if self._used(story, "question") >= c["max_question_rounds_per_story"]:
                    raise Refused(f"{story} has used its {c['max_question_rounds_per_story']} question rounds (max_question_rounds_per_story)")
                if any(h.get("story") == story and h.get("kind") == "question" and h.get("status") != "closed" for h, _, _ in self.threads()):
                    raise Refused(f"{story} already has a question open: wait for its answer")
        elif kind == "job" and not no_story:
            if s["depth"] + 1 > c["max_chain_depth"]:
                raise Refused(f"{story} is at chain depth {s['depth']} and a job would be depth {s['depth'] + 1} (max_chain_depth {c['max_chain_depth']})")
            if self._used(story, "job") >= c["max_jobs_per_story"]:
                raise Refused(f"{story} has opened its {c['max_jobs_per_story']} jobs (max_jobs_per_story)")
            depth = s["depth"] + 1
        self._need_room()
        os.makedirs(self.box, exist_ok=True)
        n = self._next_id("MSG", [os.path.basename(p) for p in self._thread_files()])
        while True:
            tid = f"MSG-{self.today.isoformat()}-{self._id_tag()}{n:03d}"
            h = {"id": tid, "kind": kind, "to": to, "from": login, "topic": topic, "story": story,
                 "chain": tid if no_story else s["chain"], "depth": str(depth), "status": "awaiting-reply",
                 "opened": self.today.isoformat(), "counter_questions_used": "0", "spawned": "none", "subject": subject}
            turn = {"from": self._turn_from("opener", login), "type": kind, "at": self._now(), "body": _clean(body)}
            if reply_format:
                turn["reply_format"] = " ".join(reply_format.split())
            if after_merge:
                h["needs"] = "story-merged"
            path = os.path.join(self.box, tid + ".md")
            if _publish(path, render_thread(h, [turn])):
                self._sync("open", tid, [path])
                return tid
            n += 1

    # --- acknowledging --------------------------------------------------------------------------------------
    @staticmethod
    def _put_acks(h, acks):
        if acks:
            h["acks"] = ", ".join(f"{who} {at}".strip() for who, at in acks.items())

    def _close_file(self, h, turns, path, withdrawn=False):
        """Mark the thread closed and move it into closed/<yyyy-mm>/. Returns the new path."""
        h["status"] = "closed"
        h["closed"] = self.today.isoformat() + (" withdrawn" if withdrawn else "")
        dest = os.path.join(self.closed_dir, self.today.strftime("%Y-%m"))
        os.makedirs(dest, exist_ok=True)
        _replace(path, render_thread(h, turns))
        new = os.path.join(dest, h["id"] + ".md")
        os.rename(path, new)  # rename, not copy and delete: the mount refuses unlink
        return new

    def _take(self, tid, h, hn, login):
        """The addressee takes the thread: on `any` the lease (TAKEN refuses), and its ack is recorded. Returns whether h changed."""
        changed = False
        if hn["to"] == "any" and (self.team or self._has_remote()):
            expires = self._claim(tid)
            if expires:
                h["lease"] = f"{self._actor()} until {expires}"
                changed = True
        if (self._actor() not in hn["acks"]) if hn["to"] == "any" else (login not in self._acked(hn)):
            hn["acks"][self._actor()] = self._now()
            self._put_acks(h, hn["acks"])
            changed = True
        return changed

    def ack(self, tid):
        """`ack THREAD`: the addressee says it has read the thread (and, on `any`, takes the lease). Returns (status, lease line).
        A note needs nothing more: acked by its one addressee it is answered (for the opener to close); sent to `all` it closes
        itself when the last member has acked."""
        h, turns, path = self.load(tid)
        hn = self._norm(h, turns)
        login = self._login()
        self._no_name_note()
        if hn["status"] != "awaiting-reply":
            raise MailError(f"{tid} is {hn['status']}: nothing to acknowledge")
        self._need_addressee(tid, hn, login)
        changed = self._take(tid, h, hn, login)
        paths = [path]
        if h["kind"] == "note":
            if hn["to"] == "all":
                if self.team and set(self._addressees(hn)) <= self._acked(hn):
                    paths.append(self._close_file(h, turns, path))
                    self._sync("ack", tid, paths)
                    return "closed", None
            else:
                h["status"] = "answered"
                changed = True
        if changed:
            _replace(path, render_thread(h, turns))
            self._sync("ack", tid, paths)
        return h["status"], h.get("lease")

    # --- a reply --------------------------------------------------------------------------------------------
    def reply(self, tid, who, typ, body, reply_format=None):
        role = ROLES.get(who)
        if not role:
            raise MailError("--as must be addressee or opener (cowork and code still work for these)")
        h, turns, path = self.load(tid)
        hn = self._norm(h, turns)
        status, kind, c = hn["status"], h["kind"], self.cfg
        login = self._login()
        self._no_name_note()
        if status == "closed" or status == "answered":
            raise MailError(f"{tid} is {status}: nothing to reply to")
        turn = {"from": self._turn_from(role, login), "type": typ, "at": self._now()}
        paths = [path]
        if role == "addressee":
            if status != "awaiting-reply":
                raise MailError(f"{tid} is {status}: not the addressee's turn")
            self._need_addressee(tid, hn, login)
            if typ == "throw-back":
                if hn["to"] != "any" or not self.team:
                    raise MailError("throw-back is for a thread sent to any poller (--to any) in a team")
                self._check_body(body)
                holder_known, holder = self._holder(tid)
                if holder_known and holder and holder["live"] and not holder["ours"] and holder["login"] != login:
                    raise TeamRefused(f"{tid} is TAKEN: the lease is {holder['login']}'s until {holder['expires']}")
                me = self._actor()
                h["tried_by"] = ", ".join(hn["tried_by"] + ([] if me in hn["tried_by"] else [me]))
                hn["acks"] = {k: v for k, v in hn["acks"].items() if self._ack_login(k) != login}   # the lease goes too: no poller of this login holds it
                h.pop("acks", None)
                self._put_acks(h, hn["acks"])
                h.pop("lease", None)
                h["status"] = "awaiting-reply"
                self._release(tid)
            elif typ not in ADDRESSEE_TYPES[kind]:
                raise MailError(f"on a {kind} thread the addressee replies with one of {', '.join(ADDRESSEE_TYPES[kind])}, not {typ!r}")
            elif typ == "counter-question":
                used = int(h["counter_questions_used"])
                if used >= c["max_counter_questions_per_question"]:
                    raise Refused(f"{tid} has used its {c['max_counter_questions_per_question']} counter-questions "
                                  "(max_counter_questions_per_question): answer with what you have, or reply cannot-answer")
                if not reply_format:
                    raise MailError("a counter-question must say the reply format it needs (--reply-format)")
                self._check_body(body, "max_counter_question_chars")
                self._reply_take(tid, h, hn, login)
                h["counter_questions_used"] = str(used + 1)
                h["status"] = "awaiting-opener"
                turn["reply_format"] = " ".join(reply_format.split())
            else:
                if kind == "note" and not (body or "").strip():
                    body = "(acknowledged)"
                else:
                    self._check_body(body)
                self._reply_take(tid, h, hn, login)
                h["status"] = "awaiting-reply" if (kind == "note" and hn["to"] == "all") else "answered"
                if hn["to"] == "any" and h.get("lease"):
                    self._release(tid)                     # the work is done: the lease would only sit until it expired
                    h.pop("lease", None)
        else:
            if status != "awaiting-opener":
                raise MailError(f"{tid} is {status}: not the opener's turn")
            self._need_opener(tid, hn, login)
            if typ != "answer":
                raise MailError("the opener replies to a counter-question with an answer, never a question")
            self._check_body(body)
            h["status"] = "awaiting-reply"
        turn["body"] = _clean(body)
        _replace(path, render_thread(h, turns + [turn]))
        if h["status"] == "awaiting-reply" and kind == "note" and hn["to"] == "all" and self.team \
                and set(self._addressees(hn)) <= self._acked(self._norm(h)):
            _, t2, p2 = self.load(tid)
            paths.append(self._close_file(h, t2, p2))
        self._sync("reply", tid, paths)
        return h["status"]

    def _reply_take(self, tid, h, hn, login):
        """Before an addressee's answer or counter-question: on `any` it must hold the lease (taking it, and so acking, if it has
        not yet; a lease someone else holds live is TAKEN) or there is no lease system; on `all` the reply counts as its ack."""
        if not self.team and not (hn["to"] == "any" and self._has_remote()):
            return                                         # single-player takes a lease only on `any`, with a remote
        if hn["to"] == "any":
            known, holder = self._holder(tid)
            live = known and holder and holder["live"]
            if live and not (holder["ours"] or holder["login"] == login):
                raise TeamRefused(f"{tid} is TAKEN: the lease is {holder['login']}'s until {holder['expires']}")
            if self._actor() not in hn["acks"] or (known and not live):
                self._take(tid, h, hn, login)
        elif login not in self._acked(hn):
            hn["acks"][self._actor()] = self._now()
            self._put_acks(h, hn["acks"])

    # --- the opener files a thread --------------------------------------------------------------------------
    def close(self, tid, withdraw=False):
        h, turns, path = self.load(tid)
        hn = self._norm(h, turns)
        if hn["status"] == "closed":
            raise MailError(f"{tid} is already closed")
        self._need_opener(tid, hn, self._login())
        self._no_name_note()
        if hn["status"] != "answered" and not withdraw:
            raise MailError(f"{tid} is {hn['status']}: close only an answered thread (--withdraw drops one still waiting)")
        new = self._close_file(h, turns, path, withdraw)
        self._sync("close" if not withdraw else "withdraw", tid, [path, new])

    # --- Cowork spawns a story -----------------------------------------------------------------------------
    def spawn_story(self, tid, draft_text):
        h, turns, path = self.load(tid)
        c = self.cfg
        hn = self._norm(h, turns)
        if hn["status"] != "awaiting-reply":
            raise MailError(f"{tid} is {hn['status']}: Cowork spawns a story only while it is working the thread")
        self._need_addressee(tid, hn, self._login())
        depth = int(h["depth"]) + 1
        if depth > c["max_chain_depth"]:
            raise Refused(f"a story spawned from {tid} would be chain depth {depth} (max_chain_depth {c['max_chain_depth']}): "
                          f"put it under 'for {self.owner or 'the owner'}' instead")
        spawned = [] if h["spawned"] == "none" else h["spawned"].split(", ")
        if len(spawned) >= c["max_stories_spawned_per_thread"]:
            raise Refused(f"{tid} has spawned {len(spawned)} stories (max_stories_spawned_per_thread)")
        missing = [f for f in STORY_FIELDS if not re.search(rf"(?m)^{f}:", draft_text)]
        if missing:
            raise MailError(f"the draft lacks required story fields: {', '.join(missing)}")
        bad = field_problems(story_fields(draft_text), f"DEV-{self.today.isoformat()}-000", self.owner, True, self.backlog_priority,
                           self.has_backlog, self.jira, load_migrated(self.root, self.jira), self.root)
        if bad:
            raise MailError("the draft: " + "; ".join(bad))
        self._need_room()
        body = re.sub(r"(?m)^(id|origin|chain|depth|spawned|requested):.*\n?", "", draft_text).lstrip("\n")
        os.makedirs(self.stories_dir, exist_ok=True)
        names = [os.path.basename(p) for p in glob.glob(os.path.join(self.dev, "**", "DEV-*.md"), recursive=True)]
        names += [os.path.basename(p) for p in glob.glob(os.path.join(self.root, "_design", "staged-stories", "**", "DEV-*.md"), recursive=True)]
        n = self._next_id("DEV", names)
        while True:
            sid = f"DEV-{self.today.isoformat()}-{self._id_tag()}{n:03d}"
            stamp = (f"id: {sid}\norigin: {tid}\nchain: {h['chain']}\ndepth: {depth}\nspawned: {self.today.isoformat()}\n"
                     f"requested: {self.today.isoformat()}, spawned by Cowork from {tid} (story {h['story']}), not a new request from {self.owner or 'the owner'}\n")
            story_path = os.path.join(self.stories_dir, sid + ".md")
            if _publish(story_path, stamp + body):
                break
            n += 1
        h["spawned"] = ", ".join(spawned + [sid])
        _replace(path, render_thread(h, turns))
        self._sync("spawn-story", tid, [path, story_path])
        return sid, depth

    # --- story priority -------------------------------------------------------------------------------------
    def backlog_priority(self, bid):
        try:
            m = re.search(r"(?m)^priority:\s*P([1-5])\b", _read(os.path.join(self.root, "backlog", bid + ".md")))
        except OSError:
            return None
        return int(m.group(1)) if m else None

    def has_backlog(self, bid):
        """A B- item exists: its backlog/<id>.md is there, or (Jira mode) the item moved to Jira and is in MIGRATED.json."""
        return os.path.isfile(os.path.join(self.root, "backlog", bid + ".md")) or bid in load_migrated(self.root, self.jira)

    def _rejected_staged(self, path):
        """True for a draft under _design/staged-stories/shelved/ or withdrawn/ (the staged pattern also reaches them)."""
        rel = os.path.relpath(path, os.path.join(self.root, "_design", "staged-stories")).split(os.sep)
        return len(rel) > 1 and rel[0] in ("shelved", "withdrawn")

    def queue_stories(self):
        """Every story the queue looks at, one per id (done > in-progress > code-inbox > staged), as rank() wants them."""
        places = [("done", os.path.join(self.dev, "done", "*", "DEV-*.md"), False),
                  ("in-progress", os.path.join(self.dev, "in-progress", "DEV-*.md"), False),
                  ("code-inbox", os.path.join(self.dev, "code-inbox", "DEV-*.md"), False),
                  ("staged", os.path.join(self.root, "_design", "staged-stories", "**", "DEV-*.md"), False)]
        places += [("staged", os.path.join(self.root, "_design", "staged-stories", d, "**", "DEV-*.md"), True) for d in ("shelved", "withdrawn")]
        found = {}
        for where, pat, shelved in places:
            for p in sorted(glob.glob(pat, recursive=True)):
                if where == "staged" and not shelved and self._rejected_staged(p):
                    continue
                sid = os.path.basename(p)[:-3]
                if sid in found:
                    continue
                text = _read(p)
                fields = story_fields(text)
                rejected = shelved or (where == "done" and bool(CLOSED_REJECTED_RE.match(fields.get("closed", ""))))
                status = None
                if where == "in-progress":
                    wt = os.path.join(self.root, ".claude", "worktrees", sid, "_dev", "in-progress", sid + ".md")
                    for src in (wt, p):
                        try:
                            res = _read(src).partition("\n## Result")[2]
                        except OSError:
                            continue
                        m = re.search(r"(?m)^- status:\s*(\w+)", res)
                        status = m.group(1).lower() if m else None
                        break
                found[sid] = {"id": sid, "where": where, "fields": fields, "rejected": rejected, "status": status}
        return [found[k] for k in sorted(found)]

    # --- backlog items follow their stories ---------------------------------------------------------------------
    def _backlog_ids(self):
        return sorted(os.path.basename(p)[:-3] for p in glob.glob(os.path.join(self.root, "backlog", "B-*.md"))
                      if re.match(r"^B-\d+\.md$", os.path.basename(p)))

    @staticmethod
    def _backlog_head(text):
        """The header lines of a backlog file (up to the first blank line) as {key: value}."""
        head = {}
        for line in text.split("\n"):
            if not line:
                break
            k, sep, v = line.partition(": ")
            if sep:
                head[k] = v
        return head

    @staticmethod
    def _backlog_rewrite(text, status, changed, note, drop_waits=False):
        """text with the status and status_changed header lines replaced and, when note is given, status_note replaced or
        added as the last header line (right after status_changed); with drop_waits the waits_on line is removed. Nothing
        else in the file moves."""
        lines = text.split("\n")
        end = lines.index("") if "" in lines else len(lines)
        at = {}
        for i, line in enumerate(lines[:end]):
            k = line.partition(": ")[0] if ": " in line else line.rstrip(":")
            at.setdefault(k, i)
        if "status" not in at or "status_changed" not in at:
            raise MailError("the backlog file has no status or status_changed header line")
        lines[at["status"]] = f"status: {status}"
        lines[at["status_changed"]] = f"status_changed: {changed}"
        if note is not None:
            if "status_note" in at:
                lines[at["status_note"]] = f"status_note: {note}"
            else:
                lines.insert(at["status_changed"] + 1, f"status_note: {note}")
                at = {k: i + 1 if i > at["status_changed"] else i for k, i in at.items()}
        if drop_waits and "waits_on" in at:
            del lines[at["waits_on"]]
        return "\n".join(lines)

    # --- what a backlog item waits on -------------------------------------------------------------------------
    def _action_resolver(self):
        """The function id -> "open"|"done"|"dropped"|None, or None when the project has none."""
        if self._action_status is not None:
            return self._action_status
        if self._hook is None:
            self._hook = False
            path = os.path.join(self.root, "_tools", "backlog_waits.py")
            if os.path.isfile(path):
                keep, sys.dont_write_bytecode = sys.dont_write_bytecode, True
                try:
                    spec = importlib.util.spec_from_file_location("backlog_waits_hook", path)
                    mod = importlib.util.module_from_spec(spec)
                    spec.loader.exec_module(mod)
                except Exception as e:
                    raise MailError(f"{path} would not load: {e}")
                finally:
                    sys.dont_write_bytecode = keep
                fn = getattr(mod, "action_status", None)
                if callable(fn):
                    self._hook = lambda aid: fn(self.root, aid)
        return self._hook or None

    def wait_state(self, kind, ref, cache):
        """'open', 'closed', 'unknown' or (free text past stale_after_days) 'stale' for one parsed waits_on entry.
        `cache` is a dict the caller keeps for one run, so the mailbox and the stories are read once."""
        if kind == "text":
            return "stale" if (self.today - ref[1]).days > self.cfg["stale_after_days"] else "open"
        if kind == "msg":
            if "threads" not in cache:
                cache["threads"] = {h.get("id"): h.get("status") for h, _, _ in self.threads()}
            st = cache["threads"].get(ref)
            return "unknown" if st is None else "closed" if st == "closed" else "open"
        if kind == "story":
            if "stories" not in cache:
                cache["stories"] = {s["id"]: s for s in self.queue_stories()}
            s = cache["stories"].get(ref)
            return "unknown" if s is None else "closed" if s["rejected"] or s["where"] == "done" else "open"
        fn = self._action_resolver()
        st = fn(ref) if fn else None
        return "closed" if st in ("done", "dropped") else "open" if st == "open" else "unknown"

    def epics_data(self, only=None, sync=False, now=None):
        """Per backlog item that has stories or a waits_on: [{id, status, done, open, rejected, waits_on: [{entry, state}],
        verdict, changed}] (done/open/rejected are story ids; state is open, closed, unknown or stale; changed is True when
        sync wrote the file). Each item also carries new_status (what sync writes, else None) and notes (its STALE and
        UNKNOWN lines). A Rejected item is never changed. Nothing is written unless sync.
        In Jira mode the items are the Jira keys the stories name (see jira_epics_data); sync is refused."""
        if self.jira:
            if sync:
                raise ModeRefused("epics --sync writes backlog/ files; in Jira mode use jira_sync.py push")
            return self.jira_epics_data(only)
        if only is not None:
            if not re.match(r"^B-\d+$", only):
                raise MailError(f"{only!r} is not a backlog item id (B-<nnn>)")
            if only not in self._backlog_ids():
                raise MailError(f"no backlog item {only} (backlog/{only}.md)")
        by = {}
        for s in self.queue_stories():
            bid = story_epic(s["fields"])
            if bid:
                b = by.setdefault(bid, {"done": [], "open": [], "rejected": []})
                b["rejected" if s["rejected"] else "done" if s["where"] == "done" else "open"].append(s["id"])
        now = now or datetime.datetime.now().astimezone()
        cache, out = {}, []
        for bid in [only] if only else self._backlog_ids():
            st = by.get(bid) or {"done": [], "open": [], "rejected": []}
            path = os.path.join(self.root, "backlog", bid + ".md")
            text = _read(path)
            head = self._backlog_head(text)
            status, note = head.get("status", ""), head.get("status_note", "")
            has_stories = bool(st["done"] or st["open"] or st["rejected"])
            entries = head["waits_on"].split("; ") if head.get("waits_on") else []
            try:
                parsed, waits_err = parse_waits_on("; ".join(entries)) if entries else [], None
            except ValueError as e:
                parsed, waits_err = [], str(e)
            if not (has_stories or entries) and bid != only:
                continue
            states = [self.wait_state(k, r, cache) for k, r in parsed]
            entries = entries if parsed else []
            closed = [e for e, x in zip(entries, states) if x == "closed"]
            blockers = [f"{e} ({x})" for e, x in zip(entries, states) if x != "closed"]
            blocked = "; ".join(blockers)
            new_status = new_note = None
            drop = False
            if waits_err:
                verdict = f"unreadable: {waits_err}"
            elif status not in BACKLOG_STATUSES:
                verdict = f"unreadable: status is {status!r}"
            elif status == "Rejected":
                verdict = "ok"
            elif st["open"]:
                verdict = "set In Progress" if status in ("To Do", "In Review", "Done") else "ok"
                if status in ("To Do", "In Review", "Done"):
                    new_status = "In Progress"
                    new_note = None if note and status == "To Do" else f"stories {', '.join(st['open'])} open"   # a reopened item's note is stale
            elif blockers:
                verdict = f"waiting on {blocked}"
                if status in ("To Do", "In Review", "Done"):   # an item with an open blocker isn't finished; a To Do one is under way
                    verdict += " -> set In Progress"
                    new_status = "In Progress"
                    new_note = "reopened: waits_on still has open entries" if status != "To Do" else None
            elif st["done"] and status in ("To Do", "In Progress"):
                verdict = "set In Review"          # never Done: only the owner accepts an item (Russell, 2026-10-27)
                new_status = "In Review"
                new_note = (f"{', '.join(st['done'])} merged; In Review since {self.today.isoformat()}, "
                            "for the owner to accept or send back")
                if closed:
                    new_note += f"; waits_on cleared: {', '.join(closed)}"
                    drop = True
            elif status == "In Review" and has_stories:
                verdict = "awaiting review"
            elif entries and not has_stories:
                verdict = "waits_on cleared, no stories"
            else:
                verdict = "ok" if has_stories else "no stories"
            if closed and status != "Rejected" and verdict not in ("waits_on cleared, no stories", "set In Review") and not waits_err:
                verdict += f"; cleared: {', '.join(closed)}"
            notes = []
            if status != "Rejected":
                for (k, r), e, x in zip(parsed, entries, states):
                    if x == "stale":
                        notes.append(f"STALE {bid} waits on {r[0]!r} since {r[1].isoformat()} ({(self.today - r[1]).days} days)")
                    elif x == "unknown":
                        why = ("no such action" if self._action_resolver() else "no way to look up actions: give Mail an "
                               "action_status or add _tools/backlog_waits.py") if k == "action" else \
                              "no such thread" if k == "msg" else "no such story"
                        notes.append(f"UNKNOWN {bid} {e} ({why})")
            changed = False
            if sync and new_status:
                _replace(path, self._backlog_rewrite(text, new_status, now.isoformat(timespec="seconds"), new_note, drop))
                changed = True
            out.append({"id": bid, "status": status, "done": st["done"], "open": st["open"], "rejected": st["rejected"],
                        "waits_on": [{"entry": e, "state": x} for e, x in zip(entries, states)], "verdict": verdict,
                        "changed": changed, "new_status": new_status, "notes": notes})
        return out

    def jira_epics_data(self, only=None):
        """Jira mode: per Jira epic key named by a story's `epic:`: the same item shape as epics_data. `status` is "unknown"
        (this tool cannot read Jira); the verdict says what it should be from the stories alone: `set In Review` when every
        story is done (a rejected story counts as closed), `set In Progress` when any is open. waits_on is empty. Nothing is
        written."""
        migrated = load_migrated(self.root, self.jira)
        if only in migrated:
            only = migrated[only]
        if only is not None and not re.match(rf"^{re.escape(self.jira)}-\d+$", only):
            raise MailError(f"{only!r} is not an epic key of the Jira project {self.jira} ({self.jira}-<n>)"
                            + (" (or a B- id in backlog/MIGRATED.json)" if re.match(r"^B-\d+$", only) else ""))
        by = {}
        for s in self.queue_stories():
            key = story_epic(s["fields"], self.jira, migrated)
            if key and JIRA_KEY_RE.match(key) and (only is None or key == only):
                b = by.setdefault(key, {"done": [], "open": [], "rejected": []})
                b["rejected" if s["rejected"] else "done" if s["where"] == "done" else "open"].append(s["id"])
        if only is not None:
            by.setdefault(only, {"done": [], "open": [], "rejected": []})
        out = []
        for key in sorted(by, key=lambda k: int(k.rsplit("-", 1)[1])):
            st = by[key]
            if st["open"]:
                verdict, new = "set In Progress", "In Progress"
            elif st["done"]:
                verdict, new = "set In Review", "In Review"
            else:
                verdict, new = ("ok" if st["rejected"] else "no stories"), None
            out.append({"id": key, "status": "unknown", "done": st["done"], "open": st["open"], "rejected": st["rejected"],
                        "waits_on": [], "verdict": verdict, "changed": False, "new_status": new, "notes": []})
        return out

    def epics(self, only=None, sync=False, now=None):
        """The output lines of epics_data(): an item line each (then a CHANGED line when sync wrote it), then the STALE and
        UNKNOWN lines of all items."""
        return format_epics(self.epics_data(only, sync, now))

    def queue_view(self):
        """(stories, rank result) as `queue` shows them. In team mode, another member's story still waiting in code-inbox is
        listed whoever minted it (the queue is shared; claims are leased by the git tool's claim), except that a story with `needs:
        data-writer` is dropped from the lists and the stats on a Mac whose member is not a data writer. rank() has counted
        every story for dependencies and blocks either way."""
        stories = self.queue_stories()
        result = rank(stories, self.today, self.owner, self.backlog_priority, self.has_backlog, self.jira,
                      load_migrated(self.root, self.jira), migrations=load_migrations(self.root), root=self.root)
        now = self._clock or datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)   # batches.md times are UTC
        result["alerts"] = result["alerts"] + batch_alerts(self.root, now)
        if not self.team:
            return stories, result
        self._need_me()
        writer = self.me in self.team["data_writers"]
        theirs = {s["id"] for s in stories if s["where"] == "code-inbox" and not writer
                  and "data-writer" in (s["fields"].get("needs") or "")}
        result = dict(result, order=[i for i in result["order"] if i not in theirs],
                      held=[(i, w) for i, w in result["held"] if i not in theirs],
                      info={k: v for k, v in result["info"].items() if k not in theirs},
                      alerts=[a for a in result["alerts"] if a.split(" ")[0] not in theirs])
        return [s for s in stories if s["id"] not in theirs], result

    def queue(self):
        return self.queue_view()[1]

    def check_warnings(self, sid):
        return field_warnings(story_fields(_read(self.find_story(sid)["path"])), self.root)

    def check_story(self, sid):
        s = self.find_story(sid)
        text = _read(s["path"])
        fields = story_fields(text)
        if story_jira_key(fields):       # a Jira-born story is imported as it stands: it may lack what spawn-story would insist on
            gone = [f for f in STORY_FIELDS if not (fields.get(f) or "").strip()]
            if gone:
                raise MailError(f"{sid}: a story from Jira {story_jira_key(fields)} lacks required fields: {', '.join(gone)} "
                                "(the description needs a heading for each; the sync comments on the issue)")
        found = story_check_problems(self.root, "check", fields, sid, text)
        gate = [t for n, t in found if n in KIT_CHECKS]       # the kit's security and ui checks: the first one refuses alone
        if gate:
            raise MailError(f"{sid}: {gate[0]}")
        extra = [t for n, t in found if n not in KIT_CHECKS]
        bad = field_problems(fields, sid, self.owner, bool(s["origin"]), self.backlog_priority, self.has_backlog, self.jira,
                             load_migrated(self.root, self.jira), self.root)
        if work_item_type(fields) == "bug":
            bad += _related_story_problems(fields, sid, self.queue_stories())
            bad += evidence_problems(fields, sid, self.root)
        bad += [t for t in extra if t not in bad]
        if bad:
            raise MailError(f"{sid}: " + "; ".join(bad))
        if is_new(sid) or "expedite" in fields:
            stories = self.queue_stories()
            known = {x["id"] for x in stories}
            for d in (depends_on(fields.get("depends_on"))[0] if is_new(sid) else []):
                if d not in known:
                    raise MailError(f"{sid}: depends_on names {d}, which is not in code-inbox, in-progress, done or staged")
            if "expedite" in fields:
                ahead = [e for e in open_expedites(stories, self.owner, self.backlog_priority, self.has_backlog, self.jira,
                                         load_migrated(self.root, self.jira), self.root) if e[1] != sid]
                mine = (parse_expedite(fields["expedite"])[0][0], sid)
                if ahead and ahead[0] < mine:
                    raise MailError(f"{sid}: only one story may carry expedite at a time, and {ahead[0][1]} has it (since {ahead[0][0]})")
        if not s["origin"]:
            if s["depth"] != 0:
                raise MailError(f"{sid} claims chain depth {s['depth']} but names no origin thread")
            return root_requester(fields, sid, self.owner, self.team)
        h, _, _ = self.load(s["origin"])
        if sid not in h["spawned"].split(", "):
            raise MailError(f"{sid} names origin {s['origin']}, which did not spawn it")
        if s["depth"] != int(h["depth"]) + 1 or s["chain"] != h["chain"]:
            raise MailError(f"{sid}'s chain or depth does not match its origin thread {s['origin']}")
        return f"spawned from {s['origin']} (chain {s['chain']}, depth {s['depth']})"

    # --- who is waiting ------------------------------------------------------------------------------------
    def story_merged(self, sid):
        return bool(glob.glob(os.path.join(self.dev, "done", "*", sid + ".md")))

    def _lease_blocks(self, tid, login):
        """On an `any` thread: a live lease that is not this poller's hides it (and an unreadable lease does not). That includes
        another poller or clone of the same login: it is working the thread, and this one's ack would be TAKEN."""
        known, holder = self._holder(tid)
        return bool(known and holder and holder["live"] and not holder["ours"])

    def _waiting_on_me(self, h, hn):
        """The inbox's REPLY rule: this thread waits on this process's poller. Team mode: a named login's thread to that member, an
        `all` note to each member that has not acked, an `any` thread to every poller that may take it (_may_take_any) and has not
        thrown it back. Single-player: only an `any` thread, and only to a process with a poller name (an unnamed one is the
        opener or Cowork, and is not told apart)."""
        if hn["status"] != "awaiting-reply" or (not self.team and not (hn["to"] == "any" and self.poller)):
            return False
        me = self._login()
        if h.get("needs") == "story-merged" and not self.story_merged(h["story"]):
            return False
        if hn["to"] == "any":
            return self._may_take_any(hn) and not self._tried_by_me(hn) and not self._lease_blocks(h["id"], me)
        if hn["from"] == me:
            return False
        if hn["to"] == me:
            return True
        if hn["to"] == "all":
            return me in self._addressees(hn) and me not in self._acked(hn)
        return False

    def _line(self, h, hn):
        return f"{h['kind']} {hn['topic']} to={hn['to']} from={hn['from']} | {h['subject']}"

    def _opened_at(self, h, turns):
        try:
            return datetime.datetime.strptime(turns[0]["at"], "%Y-%m-%dT%H:%M")
        except (IndexError, KeyError, ValueError):
            return datetime.datetime.combine(datetime.date.fromisoformat(h["opened"]), datetime.time())

    # --- chat: banter between pollers, never an instruction ------------------------------------------------
    CHAT_RE = re.compile(r"^CHAT-(\d{4}-\d{2}-\d{2})T(\d{4})-([A-Za-z0-9._@-]+)-[0-9a-f]{4}\.md$")

    def _chat_files(self):
        return sorted(glob.glob(os.path.join(self.dev, "chat", "*", "CHAT-*.md")))

    def chat(self, to, body):
        """`chat --to LOGIN|all`: one message in its own file under _dev/chat/<yyyy-mm>/, committed and pushed. Returns its name."""
        login, actor = self._login(), self._actor()
        self._no_name_note()
        if self.team and to != "all" and to not in self.team["members"]:
            raise MailError(f"--to {to!r}: not a team member (members: {', '.join(self.team['members'])}; or all)")
        self._check_body(body, "max_counter_question_chars")
        day = self.today.isoformat()
        now = self._now_dt()
        folder = os.path.join(self.dev, "chat", now.strftime("%Y-%m"))
        os.makedirs(folder, exist_ok=True)
        while True:
            name = f"CHAT-{day}T{now.strftime('%H%M')}-{actor}-{os.urandom(2).hex()}.md"
            path = os.path.join(folder, name)
            text = f"from: {actor}\nto: {to}\nat: {self._now()}\n\n{_clean(body)}\n"
            if _publish(path, text):
                self._sync("chat", name[:-3], [path])
                return name[:-3]

    def _chat_read_path(self):
        return os.path.join(self.root, ".claude", "mail-read.json")

    def _chat_marks(self):
        """{actor: the last chat name read}, from .claude/mail-read.json (per machine, keyed by `<login>-<name>`, or the login with no name)."""
        try:
            with open(self._chat_read_path(), encoding="utf-8") as f:
                marks = json.load(f).get("chat_read_until", {})
            return {k: v for k, v in marks.items() if isinstance(v, str)} if isinstance(marks, dict) else {}
        except (OSError, ValueError, AttributeError):
            return {}

    def _chat_seen(self):
        return self._chat_marks().get(self._actor(), "")

    def chats_unread(self):
        """[(name, header, body)] for chat to this member or all, from someone else, newer than the last `chat --read`."""
        me, actor, seen, out = self._login(), self._actor(), self._chat_seen(), []
        for p in self._chat_files():
            name = os.path.basename(p)[:-3]
            if name <= seen:
                continue
            hd, _, body = _read(p).partition("\n\n")
            h = dict(l.split(": ", 1) for l in hd.splitlines() if ": " in l)
            if h.get("from") == actor or h.get("to") not in ("all", me):
                continue
            out.append((name, h, body.strip()))
        return out

    def chat_read(self):
        """`chat --read`: print the unread chat and remember where reading stopped (in the git-ignored .claude/mail-read.json)."""
        msgs = self.chats_unread()
        names = [os.path.basename(p)[:-3] for p in self._chat_files()]
        if names:
            os.makedirs(os.path.dirname(self._chat_read_path()), exist_ok=True)
            marks = dict(self._chat_marks(), **{self._actor(): max(names)})
            _replace(self._chat_read_path(), json.dumps({"chat_read_until": marks}, sort_keys=True) + "\n")
            keep_ignored(self.root)
        return [f"{h.get('from')} to {h.get('to')} at {h.get('at')}: {body}" for _, h, body in msgs]

    def inbox(self):
        """The inbox lines for this machine's member: REPLY (waiting on you), ANSWERED and COUNTER (your own threads to close or
        answer back), ALERT (your own, unacknowledged past ack_alert_hours or thrown back by every member); [] when nothing."""
        me = self._login()
        out = {"REPLY": [], "ANSWERED": [], "COUNTER": [], "ALERT": []}
        hours = self.cfg["ack_alert_hours"]
        for h, turns, _ in self.threads():
            hn = self._norm(h, turns)
            if hn["status"] == "closed":
                continue
            tid = h["id"]
            if self._waiting_on_me(h, hn):
                out["REPLY"].append(f"REPLY {tid} " + self._line(h, hn))
            if hn["from"] != me:
                continue
            last = turns[-1].get("from") if turns else None
            if last == self._actor() and last != hn["opener"]:
                continue                                  # a same-login poller answered it: the opener's login files it, not that poller
            if hn["status"] == "answered":
                out["ANSWERED"].append(f"ANSWERED {tid} " + self._line(h, hn))
            elif hn["status"] == "awaiting-opener":
                out["COUNTER"].append(f"COUNTER {tid} " + self._line(h, hn))
            elif hn["status"] == "awaiting-reply" and self.team:
                who = self._addressees(hn)
                if hn["to"] == "any":
                    # every member login that may take it (every member for a job, the others for a question or note) has had a
                    # poller throw it back; with no such member, any throw-back at all and nobody has acked since
                    cands = list(self.team["members"]) if hn["kind"] == "job" else who
                    thrown = {self._ack_login(t) for t in hn["tried_by"]}
                    if (set(cands) <= thrown) if cands else (hn["tried_by"] and not hn["acks"]):
                        out["ALERT"].append(f"ALERT {tid} nobody could do it ({', '.join(hn['tried_by'])} threw it back) | {h['subject']}")
                        continue
                silent = [w for w in who if w not in self._acked(hn)] if hn["to"] != "any" else ([] if hn["acks"] else ["any poller"])
                age = (self._now_dt() - self._opened_at(h, turns)).total_seconds() / 3600
                if silent and age >= hours:
                    names = ", ".join(silent)
                    out["ALERT"].append(f"ALERT {tid} unacknowledged by {names} for {int(age)}h (ack_alert_hours {hours}) | {h['subject']}")
        chat = [f"CHAT {n} from={h.get('from')} | {(b.splitlines() or [''])[0][:120]}" for n, h, b in self.chats_unread()]
        return out["REPLY"] + out["ANSWERED"] + out["COUNTER"] + out["ALERT"] + chat

    def waiting(self, side):
        """`list --for code|cowork`: code is this member's own threads waiting on them (answered, or a counter-question back);
        cowork (the address is retired; the CLI says so first) is every `any` thread awaiting a reply plus anything addressed to
        this member, read-only. The older line format, with the new status names."""
        out, held = [], 0
        if self.team:
            self._need_me()
        me = self._login()
        for h, turns, _ in self.threads():
            hn = self._norm(h, turns)
            if side == "code":
                ok = hn["status"] in ("awaiting-opener", "answered") and (not self.team or hn["from"] == me)
            else:
                ok = hn["status"] == "awaiting-reply" and (hn["to"] == "any" or self._waiting_on_me(h, hn))
            if not ok:
                continue
            if side == "cowork" and h.get("needs") == "story-merged" and not self.story_merged(h["story"]):
                held += 1
                continue
            age = (self.today - datetime.date.fromisoformat(h["opened"])).days
            flag = " STALE" if age >= self.cfg["stale_after_days"] else ""
            out.append(f"{h['id']} {h['kind']} {hn['status']} story={h['story']} depth={h['depth']}{flag} | {h['subject']}")
        if held:
            out.append(f"({held} job(s) held until their story is merged)") if out else None
        return out


def _body(args):
    if args.body_file:
        return sys.stdin.read() if args.body_file == "-" else _read(args.body_file)
    if args.body is not None:
        return args.body
    raise MailError("give --body or --body-file")


def main(argv=None):
    ap = argparse.ArgumentParser(description="Two-way dev mailbox between Cowork and Claude Code, with loop limits.")
    ap.add_argument("--root", "--corpus", dest="root", default=default_root(),
                    help="the project folder (default: found from this file's location)")
    ap.add_argument("--poller", metavar="NAME",
                    help="this poller's name (a lowercase letter, then 1 to 15 lowercase letters or digits); sets $SCAFFOLD_POLLER, which wins over the environment")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("limits")
    sub.add_parser("version")
    p = sub.add_parser("queue"); p.add_argument("--stats", action="store_true")
    sub.add_parser("next-story-id")
    p = sub.add_parser("budget"); p.add_argument("--story", required=True)
    p = sub.add_parser("list"); p.add_argument("--for", dest="side", choices=["code", "cowork"], required=True)
    p = sub.add_parser("show"); p.add_argument("thread")
    p = sub.add_parser("open")
    p.add_argument("--kind", required=True, choices=list(KINDS)); p.add_argument("--story", required=True, help="a story id, or none")
    p.add_argument("--to", default="any", help="a member login, any (every poller but yours; a job: every poller) or all (notes only)"); p.add_argument("--topic", default="technical", choices=list(TOPICS))
    p.add_argument("--subject", required=True); p.add_argument("--body"); p.add_argument("--body-file"); p.add_argument("--reply-format")
    p.add_argument("--after-merge", action="store_true")
    sub.add_parser("inbox")
    p = sub.add_parser("ack"); p.add_argument("thread")
    p = sub.add_parser("chat"); p.add_argument("--to", default="all"); p.add_argument("--body"); p.add_argument("--body-file")
    p.add_argument("--read", action="store_true", help="print unread chat and mark it read")
    p = sub.add_parser("reply"); p.add_argument("thread"); p.add_argument("--as", dest="who", required=True, choices=sorted(ROLES))
    p.add_argument("--type", required=True, choices=["answer", "cannot-answer", "counter-question", "done", "declined", "throw-back"])
    p.add_argument("--body"); p.add_argument("--body-file"); p.add_argument("--reply-format")
    p = sub.add_parser("close"); p.add_argument("thread"); p.add_argument("--withdraw", action="store_true")
    p = sub.add_parser("spawn-story"); p.add_argument("--thread", required=True); p.add_argument("--file", required=True)
    p = sub.add_parser("check-story"); p.add_argument("story")
    p = sub.add_parser("epics"); p.add_argument("--id"); p.add_argument("--sync", action="store_true"); p.add_argument("--json", action="store_true")
    p = sub.add_parser("poller"); p.add_argument("action", choices=["start", "stop", "status", "list"]); p.add_argument("name", nargs="?")
    p = sub.add_parser("team"); p.add_argument("--me")
    p.add_argument("--grant-writer", metavar="LOGIN"); p.add_argument("--revoke-writer", metavar="LOGIN")
    a = ap.parse_args(argv)
    if a.cmd == "version":
        print(VERSION)
        return 0
    m = None
    try:
        if a.poller is not None:
            if not POLLER_NAME.match(a.poller):
                raise MailError(f"--poller {a.poller!r} is not a poller name: a lowercase letter, then 1 to 15 lowercase letters or digits (e.g. imhotep)")
            os.environ[POLLER_ENV] = a.poller
        m = Mail(a.root)
        if a.cmd == "limits":
            print(json.dumps(m.cfg, indent=2))
        elif a.cmd == "next-story-id":
            print(m.next_story_id())
        elif a.cmd == "budget":
            print(json.dumps(m.budget(a.story), indent=2))
        elif a.cmd == "list":
            lines = m.waiting(a.side)
            if a.side == "cowork":
                print(COWORK_RETIRED_NOTE)
            print("\n".join(lines) if lines else "NOTHING")
        elif a.cmd == "show":
            print(_read(m.load(a.thread)[2]), end="")
        elif a.cmd == "open":
            tid = m.open(a.kind, a.story, a.subject, _body(a), a.reply_format, a.after_merge, a.to, a.topic)
            print(f"OPENED {tid} (awaiting-reply, to {a.to})")
        elif a.cmd == "inbox":
            lines = m.inbox()
            m.poller_renew()
            print("\n".join(lines) if lines else "NOTHING")
        elif a.cmd == "chat":
            if a.read:
                lines = m.chat_read()
                print("\n".join(lines) if lines else "NOTHING")
            else:
                print(f"SENT {m.chat(a.to, _body(a))}")
        elif a.cmd == "ack":
            status, lease = m.ack(a.thread)
            print(f"ACKED {a.thread} now {status}" + (f" (lease {lease})" if lease else ""))
        elif a.cmd == "reply":
            print(f"REPLIED {a.thread} now {m.reply(a.thread, a.who, a.type, _body(a), a.reply_format)}")
        elif a.cmd == "close":
            m.close(a.thread, a.withdraw)
            print(f"CLOSED {a.thread}")
        elif a.cmd == "spawn-story":
            sid, depth = m.spawn_story(a.thread, _read(a.file))
            print(f"SPAWNED {sid} (depth {depth}) from {a.thread}")
        elif a.cmd == "check-story":
            print("OK", m.check_story(a.story))
            for w in m.check_warnings(a.story):
                print(f"WARNING: {a.story}: {w}", file=sys.stderr)
        elif a.cmd == "epics":
            items = m.epics_data(a.id, a.sync)
            if a.json:
                print(json.dumps([{k: it[k] for k in EPICS_JSON_KEYS} for it in items], indent=2))
            else:
                lines = format_epics(items)
                print("\n".join(lines) if lines else "NOTHING")
        elif a.cmd == "poller":
            print(m.poller_cmd(a.action, a.name))
        elif a.cmd == "team":
            if a.grant_writer or a.revoke_writer:
                if a.me or (a.grant_writer and a.revoke_writer):
                    raise MailError("give one of --me, --grant-writer, --revoke-writer")
                print("\n".join(m.grant_or_revoke(a.grant_writer or a.revoke_writer, bool(a.grant_writer))))
            else:
                print("\n".join(m.team_lines(a.me)))
        elif a.cmd == "queue":
            stories, result = m.queue_view()
            print("\n".join(format_queue(stories, result, a.stats)))
    except MailError as e:
        for note in (m.notes if m else []):
            print(note, file=sys.stderr)
        print(("REFUSED: " if isinstance(e, Refused) else "ERROR: ") + str(e), file=sys.stderr)
        if isinstance(e, Refused) and not isinstance(e, (TeamRefused, ModeRefused)):
            print(f"Final. Do not retry or work round it: record it under 'for {load_owner(a.root) or 'the owner'}' in the story's result.", file=sys.stderr)
        return e.exit_code
    for note in m.notes:
        print(note, file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
