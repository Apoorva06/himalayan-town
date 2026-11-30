---
name: build-feature
description: Implement one approved roadmap step or feature in a small, verifiable increment.
disable-model-invocation: true
argument-hint: "<roadmap step or feature>"
---
Implement: $ARGUMENTS (a milestone ID from docs/DEVELOPMENT_MAP.md)

Follow the development protocol in CLAUDE.md. The feature must be approved and its dependencies COMPLETED.

1. Read `docs/PROGRESS.md` (top and §3) and only the TECHNICAL_SPEC / PRODUCT_SPEC sections relevant to this feature.
2. State a short plan: the files to touch, the test IDs from TESTING_BOOK that apply, and your assumptions. Stop and ask only if something blocks you.
3. Don't add a dependency without first reporting its licence, size and need, and getting approval.
4. Make the smallest working change. Keep world data in `src/world/config/`, logic in pure functions, and per-frame state out of React.
5. Run `npm run build` and `npm run lint`, plus the relevant tests. If rendering changed, compare against `tests/baseline/`.
6. Report concisely: files changed, commands run with results, limitations, next step. Mark the milestone READY_FOR_REVIEW in DEVELOPMENT_MAP.md and stop. Don't commit until the user explicitly approves.
