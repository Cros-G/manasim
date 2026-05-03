---
name: backend-feature-end-to-end
description: Implement backend features end to end in this repository, covering schema, route wiring, business logic, types, and verification. Use when adding or extending backend endpoints, services, persistence, or API contracts in `backend/` or `eval-system/backend/`.
---

# Backend Feature End To End

Use this skill when the task is a feature or behavior extension rather than a localized bug fix.

## Repository Map

- `backend/`: the common flow is `routes -> controllers -> services -> types -> tests`, and new routers are wired in `backend/src/index.ts`.
- `eval-system/backend/`: the common flow is `database or migrations -> services -> routes -> src/index.ts`, with fewer abstraction layers and currently no default test or lint scripts.

## Before Editing

- Confirm the intended API or business behavior, including inputs, outputs, and error cases.
- Identify which layers must change before writing code.
- If persistence changes, decide whether you need a new migration, seed update, or type change.

## Implementation Workflow

### 1. Define the contract

- Clarify request shape, response shape, validation rules, and failure modes.
- Reuse or extend existing types where possible instead of inventing parallel schemas.

### 2. Start from the core behavior

- Implement or update the service logic first.
- Keep functions focused and avoid mixing feature work with unrelated cleanup.

### 3. Wire outward by project area

For `backend/`:
- Add or update service logic.
- Add or update controller logic when needed.
- Add or update route definitions.
- Update `backend/src/index.ts` if a new router is introduced.
- Update `backend/src/types/*.ts` when the contract changes.
- Add or update Jest tests under `backend/tests`.

For `eval-system/backend/`:
- Add a migration or DB change if persistence changes.
- Update service logic.
- Update route definitions.
- Update `eval-system/backend/src/index.ts` if a new router is introduced.
- Prefer build-based and manual verification unless new test infrastructure is intentionally added.

### 4. Handle schema changes safely

- Prefer a new numbered migration instead of rewriting history.
- Make schema changes compatible with existing data whenever possible.
- Keep seed or preset data inserts safe against accidental duplicates when practical.

### 5. Verify

- `backend/`: run focused Jest tests plus lint on touched files when relevant.
- `eval-system/backend/`: run `npm run build` and verify the affected API or service path manually.
- If the feature changes API behavior, verify at least one success path and one failure path.

## Completion Checklist

- [ ] Contract is clear
- [ ] All touched layers were updated
- [ ] Route wiring is complete
- [ ] Types stay in sync with payloads and responses
- [ ] Tests, build checks, or other verification ran
- [ ] Final response explains verification and remaining gaps

## When Not To Use

- Pure debugging without feature scope
- One-line non-behavioral edits
- Tasks better handled by `bugfix-with-regression-test`
