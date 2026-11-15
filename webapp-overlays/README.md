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

## This copy is a RECORD, not yet the build input

`review/store-copy-audit-20261030/build-web.mjs:14` still reads
`<slug>/app-source`, so **the build consumes the worktree copy, not this one.**
Two copies that must be kept in step is exactly the drift this project fixed in
`PRIVACY_ARCHETYPES` the same evening, so it is a defect, not a design: the
build must be rewired to copy these files into the worktree before export, so
there is one source of truth. Tracked as `bk-20261115-f97c6423`.

Until that lands, **edit the `review/…/app-source` copy and refresh this one in
the same commit**, and treat a difference between them as a bug.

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

The recipe is in the project memory (`companion-web-rebuild-recipe`) and the
tooling in `review/store-copy-audit-20261030/`. Prove a baseline export matches
the live bundle with `bundle-equiv.mjs` before changing anything, then confirm
with `module-delta.mjs` that the overlay build adds only the intended screens.

**Each `app-source` symlinks `node_modules` straight at the live app checkout**
(`/e/Dev/repos/moxapps/app-<slug>/node_modules`). Never run `npm ci`, `npm
install` or a recursive delete in one of those trees: it deletes **through** the
link into another project's live checkout. Remove the link first (plain `rm`,
never `-r`) if an install is ever genuinely needed.
