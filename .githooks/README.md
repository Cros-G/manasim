# Git hooks (optional safety)

Enable repo-local hooks (one-time per clone):

```bash
git config core.hooksPath .githooks
chmod +x .githooks/pre-commit   # if needed
```

`pre-commit` blocks accidental commits of paths that should stay local even when added with `git add -f` (`.claude/`, `reporting/`, `eval-system/`).

Disable for one commit only:

```bash
git commit --no-verify
```
