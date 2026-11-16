# Companion web export tooling

Local preparation only. No npm install, EAS/native build, publishing, source merge,
or account operation is performed. An export is not a deployment approval.
The ordinary Astro build does not call this tooling.

Supports the three tracked-overlay apps: `togaf10`, `pmp`, `archimate`.
aidfs and azureai use their own source fixes and are outside this runner.

## Source and preparation

1. Recover the exact app revision from the deployed site receipt, not current app
   main or a launch branch. Read `git status --porcelain --ignored` before touching
   any existing worktree. Use an isolated Git worktree and preserve its ignored files.
2. Edit and **commit** `webapp-overlays/<slug>/` in this site repo. The runner checks
   its files against HEAD, allowing only Git CRLF conversion. An uncommitted canonical
   edit, additional file, missing helper or unmanaged untracked `.web.*` override fails.
3. Run from this checkout (paths below are examples, supply the actual paths):

   ```powershell
   node scripts/webapps/build-web.mjs pmp --source E:/review/pmp/app-source --prepare
   node scripts/webapps/build-web.mjs pmp --source E:/review/pmp/app-source --check
   ```

   `--prepare` copies committed overlays and the hosting-prefix shim. Differing
   existing files are backed up to a newly named sibling `*.overlay-backup-<uuid>`
   directory first, along with the source status. Nothing is recursively removed.
   Check mode reads only and is safe for checking historical export copies.

4. Dependencies must already exist as a real independent install. The exporter
   refuses linked `node_modules` (both native links and Git Bash `-L`), does not
   install, and never clears a dependency tree. Before any separately authorized
   install or clean, check `[ -L node_modules ]`; remove only a link with plain
   `rm`, never `-r`. Never link to the live site or app checkout or portal deps.

## Export

Provide a JSON file containing **only** `EXPO_PUBLIC_SUPABASE_URL` and
`EXPO_PUBLIC_SUPABASE_ANON_KEY`. Use the app's reviewed public pair. The runner
validates the expected backend and anon role without printing the key. No service
role or other config fields are accepted. No secrets belong in this repo.

```powershell
node scripts/webapps/build-web.mjs pmp --source E:/review/pmp/app-source --output E:/review/pmp/export-new --public-config E:/review/pmp/public-config.json --expected-head <full-40-character-app-commit>
```

The output must be new and outside the site and source trees. Existing output,
logs or receipts are refused. Missing overlays are copied automatically; differing
ones refuse export until explicit preparation. The runner checks the paired inputs
immediately before and after Expo, strips telemetry/purchase credentials from the
child environment, disables dotenv/telemetry, and uses one worker. It leaves failed
output/logs for diagnosis rather than cleaning them. No `--clear` or dependency
installation is hidden in the command. A JSON receipt records both revisions,
overlay hashes, config-file hash, source status, and output location.

## Review and stage

`bundle-equiv.mjs <baseline-entry> <candidate-entry>` compares normalized line
lengths and string literals. `module-delta.mjs <baseline-entry> <candidate-entry>`
shows module-body differences. These are heuristic diagnostics: matching them
does not establish semantic equivalence. They are not release gates by themselves.

```powershell
node scripts/webapps/stage.mjs pmp E:/review/pmp/export-new E:/review/pmp/staged-new
```

Staging only writes a **new** directory. It checks the backend positive control,
refuses coordination files, linked paths, telemetry/purchase markers and asset
rewrite collisions, and rewrites Expo dependency assets to `assets/vendor`.
It never removes or replaces an existing served tree. Review and integrate its
result separately under the release's exact scope and approval.

Run the guard tests without installing dependencies:

```powershell
node --test scripts/webapps/build-web.test.mjs
```

The export test invokes a local stub, never Expo or a backend. Small fixture repos
are retained in the OS temp directory; link fixtures are not recursively removed.

## Historical tools

`history/*.txt` preserves the original unversioned build/stage/generator/comparison
tools. `history/provenance.json` binds the store-copy originals to their hashes.
They retain old paths and unsafe historical behavior for audit, not execution.
The current entrypoints above replace those recipes. No live bundle was rebuilt
as part of this tooling repair (bk-20261115-f97c6423).
