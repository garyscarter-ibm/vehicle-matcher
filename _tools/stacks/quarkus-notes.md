# Quarkus stack file: how it was made (2026-11-30)

These notes are for people. Agents read `quarkus.md` and the project's rule file, not this.

## The canon it follows

These are Anthropic's own guides, as read on 2026-11-30:

- **Skill authoring best practices** (platform.claude.com, agent-skills/best-practices).
  - Assume Claude already knows the general material, and add only what it lacks.
  - Keep each reference one level deep from the file the agent reads.
  - Avoid time-sensitive facts.
  - Make an example concrete.
- **Best practices for Claude Code** (code.claude.com).
  - Hold only what Claude can't work out from the code: the exact test commands, places where the code misleads,
    decisions that aren't in the repo, and anything corrected twice.
  - Plain wording over emphasis.
  - The same test applies to skills.
- **How Claude remembers your project** (code.claude.com/docs/en/memory).
  - Something that matters to one part of a codebase goes in a path-scoped rule.
  - That rule loads only when Claude reads a matching file, and it loads in subagents too.
  - Keep files short and consistent.
- **Equipping agents with Agent Skills** and **Effective context engineering** (anthropic.com/engineering).
  - Start with evaluation: run the agent, see where it struggles, and write only for that.
  - Find the smallest set of high-signal tokens.
  - Prefer a few canonical examples to a long list of edge cases.
- **skill-creator** (the plugin installed here). Explain the reason in place of heavy MUSTs, and keep the prompt
  lean.

## Decision: option C, the strict version

- **A, reference awesome-copilot: rejected.** Its skills point on to `references/*.md`, so the agent would be two
  levels deep, against the one-level rule. It is also a pin that can be lost or ignored (Russell, 2026-11-30).
- **B, write it all: rejected.** Most of it is what the model already knows.
- **C, our own file: adopted.** It keeps only what a closed-book probe or a real incident showed agents get wrong.
- **Project knowledge goes in the project**, as a path-scoped rule. That follows the memory guide, and the file
  reaches the implementer without any brief naming it.

Build-vs-adopt record:

- github/awesome-copilot Quarkus instruction and skills | MIT | https://github.com/github/awesome-copilot/blob/main/LICENSE | checked 2026-11-30 | build: used as a source for the probe questions only, nothing copied
- quarkusio/quarkus-agent-mcp | Apache-2.0 | https://github.com/quarkusio/quarkus-agent-mcp | checked 2026-11-30 | build: needs JBang and an MCP server, which the implementer can't use

## How the content was chosen

1. **Candidates.** About 30 facts, taken from the awesome-copilot Quarkus files (commit `1e9d884`), the Quarkus
   3.33 LTS guides, and nine vehicle-matcher gcsp-api incidents.
2. **Probe.** A Sonnet agent with no tools (Sulley) answered 30 questions closed-book. It was right on 27.
   - It got three wrong: it changed a `@Singleton` to `@ApplicationScoped` to mock it, it said a generated pom runs
     ITs on `verify`, and it raised a metaspace cap to 1g.
   - It knew the mechanism behind two incidents that still happened: test profiles growing a reused fork, and test
     doubles replacing real beans.
3. **Kit file.** The three misses, plus the profile lesson, because knowing it didn't prevent a 12.9 GB failure.
4. **Project file.** The two places where gcsp-api's code misleads: the one global test double, which a stale
   comment contradicts, and the Surefire groups with the cross-class property handoff. vehicle-matcher's
   AGENTS.md already has the metaspace rule and the test
   command, so they stay there.
5. **Dropped as already known or readable from the code:**
   - From the probe: proxy forwarding, Flyway out-of-order, `@Blocking`, client-proxy fields, `@Unremovable`, the
     `quarkus.` prefix, build-time properties, health `@Startup`, the fast-jar folder, graceful shutdown, Dev
     Services,
     the single-test command, and the zero-test OOM report.
   - The `jakarta.ejb.Singleton` trap went too: the probe's fix was right.

## Open

- **Delivery.** Claude Code would read the project file as a path-scoped rule. I haven't checked how Codex would
  reach it. How a kit stack file reaches a project, and when a brief names it, is a design change for the draw.io
  design.
- **Trial.** No implementer has used either file on a real slice.
- **The probe only finds what it was asked.** New lessons come from story, Bug and review failures: add one only
  when an agent got something wrong, with its key and date, and keep the kit file under about 50 lines.

## Retired lessons

- **Test profiles in a reused fork** (retired 2026-12-01, kit 1.0.0). Trials 3 and 6 on FUCQ-586, judged blind with
  three runs per arm: builders given the lesson edited the shared profile the Bug said to leave alone (three of three
  with the advice wording, two of three with the condition-and-measure wording), and scored below builders with no
  lesson (means 17 and 20 against 21). No arm added an app, so the lesson's measure never applied. The 46-app incident
  is a project fact and belongs in that project's `_tools/ext/stacks/` file. Text as last shipped:

  - **Test profiles in a reused fork.** When you add or change a `@TestProfile` or `@WithTestResource` set, count the Quarkus apps started in the fork (the `started in` lines) before and after your change. A profile that replaces a test's only profile adds none. Give both counts in your report. Each distinct set starts another app in the same test JVM, and a reused fork keeps every one of them; one fork that started 46 apps reached 12.9 GB and was killed.
