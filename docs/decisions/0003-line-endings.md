# 3. Use LF line endings in every checkout

- **Status:** Accepted
- **Date:** 2026-12-06
- **Issue / PR:** #122

## Context

Git stores the repository with LF line endings, but Windows clones with `core.autocrlf=true` check files out with CRLF. Prettier expects LF by default, so `npm run lint` in `server/` reported about 6,000 `Delete ␍` errors on Windows and none on Linux. The errors hid the real lint problems, including about 1,400 Prettier formatting errors that showed on every OS. The old `lint` script also ran `--fix`, which rewrote every file it checked, so the formatting debt surfaced as unrelated changes in other PRs.

There were two fixes:

- Set Prettier `endOfLine: "auto"`, so Prettier accepts whatever line ending each file has.
- Add a `.gitattributes` file so Git checks out LF on every OS.

## Decision

Add a root `.gitattributes` with `* text=auto eol=lf`, and mark the image files as binary.

This makes every checkout match what's in git, whatever the developer's `core.autocrlf` setting. It fixes line endings for every tool, not just server lint. The repository has no Windows-only scripts (`.bat`, `.cmd`, `.ps1`) that need CRLF.

## Consequences

- Text files in a Windows checkout use LF. Editors such as VS Code and Visual Studio handle LF.
- Existing clones keep their CRLF files until refreshed once, after pulling this change, with a clean working tree:

  ```bash
  git rm --cached -r -q .
  git reset --hard
  ```

- Nothing in git changes because of `.gitattributes`: every text file was already stored with LF.
- In the same PR, the server source was formatted with Prettier (45 files, formatting only) so that lint reports only real problems. A syntax-tree comparison of each file before and after found no code changes. `npm run lint` now only reports and `npm run lint:fix` applies fixes, so formatting stays consistent without surprise rewrites.
- If a file ever needs CRLF (for example a `.bat` script), add a rule for it to `.gitattributes`, such as `*.bat text eol=crlf`.
