---
name: bugfix-with-regression-test
description: Fix backend bugs using a regression-first workflow. Reproduce the issue, add a failing test when practical, implement the smallest safe fix, and verify the behavior. Use when fixing bugs, regressions, failing tests, incorrect API behavior, or unexpected backend results in this repository.
---

# Bugfix With Regression Test

Use this skill when the primary goal is to correct existing behavior rather than add new product scope.

## Goals

- Reproduce the issue before editing.
- Capture the bug in the smallest useful automated test when practical.
- Implement the smallest safe fix.
- Verify the fix and report residual risk honestly.

## Workflow

### 1. Define the bug

- State expected behavior, actual behavior, and the affected layer.
- Identify whether the issue lives in `backend/` or `eval-system/backend/`.
- If the behavior is ambiguous, ask before coding.

### 2. Reproduce it

- Prefer an existing failing test, a precise request or payload example, or a route-level reproduction.
- Do not start cleanup or refactoring before the bug is concrete.

### 3. Add the regression test first when practical

- `backend/` already uses Jest. Prefer placing tests near the affected layer:
  - Service bugs -> `backend/tests/services/*.test.ts`
  - Route or controller bugs -> `backend/tests/routes/*.test.ts`
- Use Arrange-Act-Assert and scenario-based test names.
- Cover the main reproduction path first, then add edge or error coverage if it materially reduces regression risk.
- If the bug is in `eval-system/backend/`, there is currently no default test script. Add an automated test only if the setup is already present or trivial to introduce for this task. Otherwise, document the missing harness and use the best available verification path.

### 4. Implement the smallest safe fix

- Change the minimum number of layers needed.
- Avoid mixing bug fixes with unrelated refactors.
- Preserve API contracts unless the bug is the contract.
- If the fix requires a schema change, also follow the SQL migration safety rule.

### 5. Verify

- `backend/`: run the affected Jest test or tests, then lint touched files when relevant.
- `eval-system/backend/`: run `npm run build` and the best targeted manual or script-based check available.
- Re-run the exact reproduction that failed before the fix.

### 6. Final response

Report these items clearly:

- Root cause
- Regression test added, or why no automated regression test was added
- Verification performed
- Residual risks or remaining gaps

## When Not To Use

- Brand-new feature work
- Pure refactors without a behavior change
- Read-only investigation with no fix yet
