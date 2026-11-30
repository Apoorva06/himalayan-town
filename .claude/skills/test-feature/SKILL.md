---
name: test-feature
description: Run the TESTING_BOOK tests for a feature or test ID and record actual results.
disable-model-invocation: true
argument-hint: "<feature or test IDs>"
---
Test: $ARGUMENTS

1. Find the matching test IDs in `docs/TESTING_BOOK.md`. Read only those rows.
2. Run what can be automated (build, lint, unit/e2e, Python audits). For manual, device or listening tests, give the user a short checklist rather than claiming a result.
3. Performance tests run on DEV-2 (Dell Inspiron 15 3511, Iris Xe). Record the tier and browser.
4. Add a dated row to TESTING_BOOK §13 for each test actually run: environment, command, result, evidence path. Mark anything not run as Pending or Blocked, with the reason.
5. Report: pass/fail per ID, failures with output, and what remains untested.
