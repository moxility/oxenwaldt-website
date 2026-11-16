# Web-only overlay sources for the companion browser apps

These are the `.web.tsx` screens that make the browser builds under
`oxenwaldt.com/<slug>/app/` behave correctly on the web, plus the `lib/dialog.ts`
helper they depend on. **This project owns them. The app repos do not contain
them and never have** — moxapps measured `git ls-files 'app/(tabs)/*.web.tsx'`
and `git log --all` for that path on 15 November 2026 and both return nothing in
all five app repos, on every branch and in all history.

Expo resolves `settings.web.tsx` in preference to `settings.tsx` for the web
platform, so for `togaf10`, `archimate` and `pmp` **the file here is the one the
browser renders**, and a fix to the app repo's native `settings.tsx` does not
reach the browser build at all. `azureai` and `aidfs` have no overlay, so for
those two the app repo's own screen is what ships.

## Why they are committed here

Until 15 November 2026 they existed **only as untracked files inside detached
git worktrees of the app repos**, under `review/…/<slug>/app-source/`. That
directory is not in any repository — the git repo in this project is `site/`,
and `review/` sits outside it. So the web-only source for three live browser
apps was one `git worktree remove --force` or one `git clean -fdx` away from
being gone, with no copy anywhere. That is the same failure the estate rules
record for 13 November, when two handoff files were lost because a removal was
gated on tracked content.

## These committed files are the build input

Use [`scripts/webapps/build-web.mjs`](../scripts/webapps/build-web.mjs), documented
in [`scripts/webapps/README.md`](../scripts/webapps/README.md). Edit and commit the
files here, then run its explicit `--prepare` step against an isolated app worktree.
It preserves differing target files in a new sibling backup directory before
copying. The export fills missing files but refuses differing copies. It compares
every overlay, including the paired dialog helper, before and after export.
Uncommitted canonical files and unmanaged untracked web overrides are refused.

Do not regenerate overlays with the old `make-overlays.py` or edit two copies by
hand. Historical tooling is preserved as non-executable text under
`scripts/webapps/history/`; the old review build entrypoints delegate to the
tracked runner. No export is part of the ordinary site build.

## Provenance

Each browser build is exported from a named app-repo commit, recorded in the
site commit that published it — for example `efdcb85` names `app-togaf10
b46430b` and `app-pmp 556ea60`, and the togaf10 worktree still sits at
`b46430b`. Build provenance is **per app and recorded nowhere else**: the
`aidfs` bundle contains a delete control that the app repo's `main` does not
have, so it was not built from `main`, and no manifest records which ref it came
from. `metadata.json` beside each bundle is Expo's own and carries no ref.

## The defect these files were patched for, 15 November 2026

`react-native`'s `Alert` is a **no-op on web**. The shim Metro bundles is
literally `class { static alert() {} }` — an empty body, read as module 462 of
the served `azureai` entry bundle. Every `Alert.alert` in a `.web.tsx` file
therefore does nothing: no dialog, no error, no log. Three of these overlays
used `Alert.alert` for the account-deletion confirmation, so the Delete account
button in three live browser apps silently did nothing, while the privacy pages
told people to use it.

`lib/dialog.ts` is the fix: `confirmAction` (fails closed when no dialog is
available) and `notify`. **Do not import `Alert` into a web-only screen.**

Scope of the patch: the deletion path only — confirm, error and success. The
restore-purchase and promo notices in these files are dead for the same reason
and were deliberately left alone, because no user right depends on them and the
diff would be far larger. That is a separate decision, not an oversight.

## Rebuilding

The current recipe is `scripts/webapps/README.md`. Older project memory and review
recipes are historical; in particular, do not follow their node_modules-link
recipe. `bundle-equiv.mjs` and `module-delta.mjs` are preserved diagnostics, not
proof of semantic equivalence or authorization to publish. Compare the exact
served baseline and review all changed modules before proposing a release.

**Historical `app-source` trees may symlink `node_modules` at a live app checkout**
(`/e/Dev/repos/moxapps/app-<slug>/node_modules`). Never run `npm ci`, `npm
install` or a recursive delete in one of those trees: it deletes **through** the
link into another project's live checkout. Remove the link first (plain `rm`,
never `-r`) if an install is ever genuinely needed.
