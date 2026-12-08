import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseDiff } from './rules.js';

export const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

/**
 * What changed since `base` (a commit) under `cwd`, including files not yet committed or tracked.
 * Paths are relative to `cwd`, so a project can live in a folder of a bigger repository.
 * @returns {{files: Array, exists: (p:string)=>boolean, stat: string}}
 */
export function changeSince(cwd, base = 'HEAD') {
  // Compare with where this branch left `base`, not with its newest commit: otherwise a line that
  // `base` has since removed looks as if this branch had added it.
  let from = base;
  try {
    from = git(cwd, 'merge-base', base, 'HEAD').trim();
  } catch {
    // `base` is not a commit (the empty tree), or the histories are unrelated: compare with it as given.
  }
  // Stage nothing permanently: an intent-to-add makes new files show in the diff.
  const untracked = git(cwd, 'ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean);
  if (untracked.length) git(cwd, 'add', '--intent-to-add', '--', ...untracked);
  try {
    const diff = git(cwd, 'diff', '--relative', '--unified=0', '--no-color', '--no-ext-diff', from);
    const files = parseDiff(diff).map((f) => {
      const abs = join(cwd, f.path);
      return { ...f, content: existsSync(abs) ? readFileSync(abs, 'utf8') : null };
    });
    const stat = git(cwd, 'diff', '--relative', '--stat', from).trim();
    return { files, exists: (p) => existsSync(join(cwd, p)), stat, diff };
  } finally {
    if (untracked.length) git(cwd, 'reset', '-q', '--', ...untracked);
  }
}

/** A short line per changed file, for search queries and conversation inputs. */
export function describeChange(change, maxLines = 6) {
  return change.files
    .map((f) => {
      const sample = f.added
        .map((a) => a.text.trim())
        .filter((t) => t && !t.startsWith('//') && !t.startsWith('*'))
        .slice(0, maxLines)
        .join(' | ');
      return `${f.isNew ? 'new ' : ''}${f.path}: ${sample}`.slice(0, 400);
    })
    .join('\n');
}
