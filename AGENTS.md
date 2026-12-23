# Agent Context

Full project context (workspace map, rules, commands, gotchas, current status) lives in `CLAUDE.md`. Read it first.
The binding rules are in `.specify/memory/constitution.md` (v3.0.0); when anything conflicts, the constitution wins.

## Git attribution (strict, permanent)

Never add Claude, Anthropic, or AI attribution as git commit author or via `Co-authored-by` trailer. All commits must
strictly use the local git config user and email with zero AI co-authorship metadata.

<!-- SPECKIT START -->
Current position: see [`ROADMAP.md`](https://github.com/engakhattab/Talabat_API/blob/main/ROADMAP.md) in the backend repository (`D:\link-dev\talabat\ROADMAP.md`) (kept up to date there only).

- Branching: `ROADMAP.md` working rule 5. Each ticket branches off the phase integration branch
  (`feature/phase-<n>-<slug>`) and opens its PR into it; one final PR into `master` after the gate. Merge commits on
  every PR, never squash.
- Design source of truth: `docs/design/otlob-design-report-2026-12.md` (what a screen looks like) and
  `talabat-web/DESIGN.md` (values and rules for code), and nothing else (ADR-0003). A board isn't a feature list:
  `ROADMAP.md`, Design coverage, says which phase builds each part. Phase 6b builds boards 60–68; its decisions are in
  `specs/008-otlob-first-version/design.md`.
- Learning walkthroughs: every change ships a learning walkthrough; the rule, file name and format are in
  `docs/learning/README.md` (constitution Quality Gate 6).

Key guardrails: the backend is authoritative; all HTTP goes through generated `api-*` clients (never hand-edited);
tokens stay in memory; only one phase at a time, from a clean baseline; contract regeneration is committed separately
from feature code; tests are never weakened.
<!-- SPECKIT END -->
