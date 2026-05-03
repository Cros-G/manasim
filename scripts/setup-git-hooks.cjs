#!/usr/bin/env node
/**
 * Enable repo-local Git hooks (.githooks) after clone / npm install.
 * Skips: CI environments, non-git trees (e.g. npm pack extract), missing hooks.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');

if (process.env.CI === 'true' || process.env.CI === '1' || process.env.CONTINUOUS_INTEGRATION === 'true') {
  process.exit(0);
}

if (!fs.existsSync(path.join(root, '.git'))) {
  process.exit(0);
}

const preCommit = path.join(root, '.githooks', 'pre-commit');
if (!fs.existsSync(preCommit)) {
  process.exit(0);
}

const cfg = spawnSync('git', ['config', 'core.hooksPath', '.githooks'], {
  cwd: root,
  encoding: 'utf8',
});
if (cfg.status !== 0) {
  process.exit(0);
}

if (process.platform !== 'win32') {
  spawnSync('chmod', ['+x', preCommit], { cwd: root });
}

process.exit(0);
