# Git hooks (optional safety)

Hooks are enabled automatically when you run **`npm install`** at the repo root (`prepare` → `scripts/setup-git-hooks.cjs`). CI and non-git trees skip this.

Manual enable (e.g. if `prepare` did not run):

```bash
npm run setup:git-hooks
```

`pre-commit` blocks accidental commits of paths that should stay local even when added with `git add -f` (`.claude/`, `reporting/`, `eval-system/`).

Disable for one commit only:

```bash
git commit --no-verify
```
