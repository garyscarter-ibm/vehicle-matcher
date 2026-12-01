# GCSP page weight and lazy loading, 1 Dec 2026 (DEV-2026-11-16-048, FUCQ-307)

Measured from a production `ng build --stats-json` in `apps/gcsp-web` (Angular, default configuration) on this
branch before any change. No product code or config was changed: the decision below is "no cut".

## Initial load (every route)

| Asset | Raw | Gzip -9 | Angular "estimated transfer" |
| --- | ---: | ---: | ---: |
| Initial JS (main plus 11 shared chunks, 12 files) | 521,983 B | 153,382 B | about 133 kB |
| Initial CSS (`styles-*.css`, from `node-gcsp.css` + `styles.css`) | 256,154 B | 35,934 B | 30.17 kB |
| Initial total | 778.14 kB | n/a | 163.61 kB |

The build warns that the initial bundle is 178 kB over the 600 kB warning budget (limit 1 MB, so no error).
Component styles are inlined in the lazy JS chunks; the only emitted CSS file is `styles-*.css`.

## Lazy chunks for /account and /greg

Extra chunks are those reachable from the route's import graph that are not already in the initial graph.

| Route | Entry chunk | Extra chunks | Raw | Gzip -9 |
| --- | --- | ---: | ---: | ---: |
| /account | `account-component` (101.8 kB raw alone) | 13 | 245,087 B | 71,534 B |
| /greg | `greg-route-component` (63.9 kB raw alone) | 7 | 84,024 B | 27,531 B |

A page therefore loads about 0.52 MB of initial JS plus its own lazy graph: /account about 0.77 MB JS, /greg
about 0.61 MB JS, each with the same 256 kB stylesheet.

## Proof: /account loads no Greg or comparison code

`routes.ts` now has 13 `loadComponent` routes (the card said 12; poller recount 1 Dec), and each is a separate lazy entry chunk in the stats. Walking `stats.json` `outputs[].imports` from the
account entry (static `import-statement` edges, minus the initial graph):

- the 13 account chunks hold 31 source modules; none path-matches `greg` or `comparison`;
- the account entry chunk has no `dynamic-import` edges, so nothing else can be pulled in on demand;
- the initial graph (120 modules) holds no `greg*`, `comparison*` or `cases*` module either. Its only
  `presenter` match is the shared `kit/presenter-actions.ts`.

The Greg route's own graph holds `greg.projection`, `greg.client`, `greg.store`, `greg-demand`, `greg-policy`,
`greg-route` and `kit/greg-navigation`. The comparison graph holds `comparison.*` plus `kit/greg-navigation`.
The shared kit modules the two sides have in common (data-table, error-summary, labelled-field, fact-list) sit
in shared lazy chunks, not in the initial bundle.

## CSS decision: measured, not cut

`node-gcsp.css` is 397,435 B source (7,156 lines). Rules were classified by whether their class tokens occur in
the Angular templates and components (`src/app`, `index.html`, `styles.css`; specs excluded), split into Paula's
screens, Greg and operator screens (greg, planning, cases, comparison, presenter, outbox), and neither.
Rules only (comments excluded), 290,466 B:

| Rules | Bytes | Gzip (squeezed) |
| --- | ---: | ---: |
| Used by Paula's screens or by shared kit | 135,914 | 21,386 |
| Used only by Greg and operator screens | 18,564 | 2,759 |
| Used by no Angular template or component (retired retail modes, other-brand themes) | 131,740 | 20,718 |
| `@font-face` blocks | 4,248 | n/a |

Findings:

- Greg-only rules are 6 percent of the rules and about 2.8 kB gzip. That is not material beside a 163 kB initial
  load, so a Greg stylesheet split is not worth its risk. It would also need `angular.json` styles to change,
  and `server/test/gcsp-angular-styles.test.js` pins that list to exactly `node-gcsp.css` plus `styles.css`.
- The sizeable waste is the 131 kB of rules no Angular view uses, mostly the retail `vehicle-matcher.css`
  section (172 kB of the file): MINI, Ferrari, Motorrad, Ford and Honda themes, and the mingle, podium,
  knockout and guess-who modes. About 20 kB gzip, so the figure is material.
- Removing them is not a safe cut inside this Story. The file is a frozen, layered port with a sha256 per source
  section. The same test asserts all 79 sections are present in the target, and the port ratchet in
  `server/test/ui-ratchet.json` checks every source selector against it. Dropping them would mean changing those
  contracts and the cascade across the `tokens, base, kit, block` layers.

Decision: no split, no trim. The card's rule is "measure first; cut only if Paula's pages carry material unused
CSS". They do carry it, but it can only go by reopening the frozen-port contract, which this Story does not
cover. `angular.json`, `node-gcsp.css`, `routes.ts` and the feature specs are unchanged.

Possible follow-up for collaborator review (not started): a separate Story to retire the unused retail-mode and
other-brand sections from `node-gcsp.css` and the frozen-source ratchet together, worth about 20 kB gzip on every
page.
