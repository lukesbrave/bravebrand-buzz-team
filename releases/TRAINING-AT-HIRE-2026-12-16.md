# Training installed at hire, 2026-12-16

Not published until this is merged to `main`: clients install from the default branch.

## What changed

- **Employ Me** installs the employee's training before they join. The archive and its SHA-256 come from the employee's own card, so no card, archive or host file changes. The card reaches the employee unchanged, and its download instructions remain the backup.
- A hired employee on this computer has **Update training**.
- Training goes only to the folder the chosen setup reads: Claude `~/.claude/skills`, Codex and Goose `~/.agents/skills`.
- New permission: start `tar` (`host.processes`). An update asks the member to review it. Installed plugins can't write files themselves, and `tar` ships with macOS and Windows 10 and later.
- Blaze's card now says only "Blaze", so a newly hired Blaze never showed as hired. He now joins as "Blaze (Video Editor)". Someone already hired as plain "Blaze" is still not recognised.

## Rules (tools/training.js)

Each skill is added, updated, or left whole:
- changed by its owner, newer than the archive, or a link: left as it is;
- an untouched older file: backed up to `~/.bravebrand/training-backups/<time>/`, then replaced. Untouched means its hash is in the receipt this plugin keeps (`.bravebrand-training.json` in the skills folder) or in `tools/known-training.json`, fingerprints of every file published so far;
- a shared skill (`team-collaboration`, `seo`) never goes back a version.

Every write is read back and compared. Archives with links, special files, odd paths or a wrong checksum are refused.

## Before each plugin release

`python3 tools/known-training.py <auto-agency checkout>`, then the usual `tools/build.py` with the pinned assets URL. Training releases alone need no plugin release.

## Not covered

- Not run on Windows. Its built-in tar is the same program, and nothing here is Mac-only, but nobody has tried it.
- Not run inside Buzz or Workrooms itself yet; the tests stand in for its host.
- An employee's card (instructions) is still the one they were hired with. Update training changes files only.
- A custom `CLAUDE_CONFIG_DIR`: the training goes to `~/.claude/skills`, so that employee falls back to the card.
- Linux, or GNU tar first on PATH: falls back to the card.
