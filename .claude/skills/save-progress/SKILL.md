---
name: save-progress
description: Update PROGRESS.md with this session's work and optionally make a git commit.
disable-model-invocation: true
argument-hint: "[commit]"
---
1. Update `docs/PROGRESS.md`: add a session-log row (date, work, code changed?, tests actually run), update the step statuses in §3, known issues and decisions. Be factual and brief.
2. Run `npm run build`. Record the result.
3. Show `git status --short`. Make sure no secrets, `node_modules`, `dist` or large raw assets are staged.
4. Commit only for a milestone the user has explicitly approved, after marking it COMPLETED in DEVELOPMENT_MAP.md. If the argument is `commit`, or the user confirms: stage the relevant files and commit with a concise message. Never push unless asked.
5. Report: a summary of what changed, the build result, and the commit hash (if any).
