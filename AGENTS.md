# Agent Context

Full project context (workspace map, rules, commands, gotchas, current status) lives in `CLAUDE.md`. Read it first.
The binding rules are in `.specify/memory/constitution.md` (v2.0.0); when anything conflicts, the constitution wins.

## Git attribution (strict, permanent)

Never add Claude, Anthropic, or AI attribution as git commit author or via `Co-authored-by` trailer. All commits must
strictly use the local git config user and email with zero AI co-authorship metadata.

<!-- SPECKIT START -->
Current position: see `ROADMAP.md` in the backend repository (kept up to date there only).

- Branching: `ROADMAP.md` working rule 5. Each ticket branches off the phase integration branch
  (`feature/phase-<n>-<slug>`) and opens its PR into it; one final PR into `master` after the gate. Merge commits on
  every PR, never squash.
- Design reference: `talabat-web/DESIGN.md` only (ADR-0001).
- Every ticket ships a learning walkthrough (`docs/learning/T<n>-technical-walkthrough.md`, format in
  `docs/learning/README.md`); a ticket is not done without it (constitution Quality Gate 6).

Key guardrails: the backend is authoritative; all HTTP goes through generated `api-*` clients (never hand-edited);
tokens stay in memory; only one phase at a time, from a clean baseline; contract regeneration is committed separately
from feature code; tests are written first and never weakened.
<!-- SPECKIT END -->
