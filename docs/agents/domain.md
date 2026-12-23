# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **The glossary: the backend's `CONTEXT.md`**, the single glossary for both repositories (constitution,
  Decided Standards). Locally it is `D:\link-dev\talabat\CONTEXT.md`; on GitHub it is
  [`Talabat_API/CONTEXT.md`](https://github.com/engakhattab/Talabat_API/blob/main/CONTEXT.md). This repository has
  no glossary file of its own and must not get one.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in. This is the frontend ADR log; the backend
  repository keeps its own, with unrelated numbers.

A skill that looks for a glossary at this repository's root (single-context or multi-context layout) finds none. Use
the backend `CONTEXT.md` instead.

## File structure

```
talabat-frontend/                      (this repository)
├── docs/adr/                          ← frontend decisions
│   ├── 0001-replace-fooddash-with-direction-a.md
│   ├── 0002-delivery-app-foundations.md
│   └── 0003-adopt-otlob.md
└── talabat-web/

talabat/                               (backend repository, D:\link-dev\talabat)
├── CONTEXT.md                         ← the glossary for both repositories
└── docs/adr/                          ← backend decisions
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the
term as defined in the backend `CONTEXT.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project
doesn't use (reconsider) or there's a real gap. Add the term to the backend `CONTEXT.md` in a backend PR (or note it
for `/domain-modeling`); never start a glossary in this repository.

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_
