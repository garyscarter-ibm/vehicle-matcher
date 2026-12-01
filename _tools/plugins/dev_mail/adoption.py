"""dev_mail kit check: a story that adds a capability says whether it adopts, adapts or builds (the build-vs-adopt rule). A kit
default plugin (ALWAYS_ON): runs in every project; dev_mail reports a problem if it cannot load, so a story is never passed
unchecked. It warns (check-story prints the lines, exit 0); it never refuses."""
import re

ALWAYS_ON = True
PROVIDES = ("story_warnings",)

# Build vs adopt (dev_mail 1.21.0; Russell, 2026-11-27; design-with-drawio skill, build-vs-adopt.md, section 5). Every story that
# adds a capability carries an `adoption:` line: `adopt <library>`, `adapt <library>: <requirement bent>`, `build: <reason>` or
# `n/a (<why>)`. check-story warns, never refuses. Bugs and docs stories add no capability, so they are not asked. The date
# cutoff keeps stories written before the rule from warning: only an id dated on or after it (DEV-YYYY-MM-DD-...) is checked,
# and an id that does not parse is never warned.
RULE_DATE = "2026-11-28"
ID_DATE = re.compile(r"^DEV-(\d{4}-\d{2}-\d{2})-")
PLACEHOLDER = re.compile(r"^(?:tbd|todo|\.\.\.|<[^<>]*>)$", re.I)


def adoption_warnings(fields):
    if (fields.get("work_item_type") or "").strip().lower() == "bug" or (fields.get("kind") or "").strip().lower() == "docs":
        return []
    m = ID_DATE.match((fields.get("id") or "").strip())
    if not m or m.group(1) < RULE_DATE:
        return []
    value = " ".join((fields.get("adoption") or "").split())
    if value and not PLACEHOLDER.match(value):
        return []
    return ["adoption: missing: say adopt <library>, adapt <library>: <requirement bent>, build: <reason> or n/a (<why>) "
            "(design-with-drawio skill, build-vs-adopt.md)"]


def story_warnings(root, fields):
    return adoption_warnings(fields)
