# Deploy oxenwaldt.com to production.
#
#   .\scripts\deploy.ps1            # check, build, deploy
#   .\scripts\deploy.ps1 -SkipChecks
#   .\scripts\deploy.ps1 -WhatIf    # build and check only, never deploys
#
# THE THING TO KNOW: `vercel --prod` uploads the WORKING TREE, not HEAD, and this
# repo is not connected to GitHub: pushing to main deploys nothing. So whatever
# is on disk right now is what goes live, committed or not. That is why this
# script warns on a dirty tree instead of silently shipping it.

[CmdletBinding()]
param(
    [switch]$SkipChecks,
    [switch]$WhatIf
)

$ErrorActionPreference = 'Stop'
$SiteDir = Split-Path -Parent $PSScriptRoot
Set-Location $SiteDir

function Fail($msg) { Write-Host $msg -ForegroundColor Red; exit 1 }

# --- what is actually about to ship -----------------------------------------
$dirty = @(git status --porcelain)
if ($dirty.Count -gt 0) {
    Write-Host ""
    Write-Host "$($dirty.Count) uncommitted change(s). These WILL go live:" -ForegroundColor Yellow
    $dirty | Select-Object -First 15 | ForEach-Object { Write-Host "   $_" -ForegroundColor DarkYellow }
    if ($dirty.Count -gt 15) { Write-Host "   ... and $($dirty.Count - 15) more" -ForegroundColor DarkYellow }
    Write-Host "   Commit first if you want git to record what is in production." -ForegroundColor DarkYellow
    Write-Host ""
} else {
    Write-Host "Working tree clean, so production will match HEAD." -ForegroundColor Green
}

# --- build ------------------------------------------------------------------
Write-Host "Building..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { Fail "Build failed. Nothing deployed." }

# --- checks -----------------------------------------------------------------
if (-not $SkipChecks) {
    Write-Host "Checking internal links..." -ForegroundColor Cyan
    npm run apps:check-links
    if ($LASTEXITCODE -ne 0) { Fail "Broken links. Fix them or re-run with -SkipChecks." }

    Write-Host "Checking App Store links..." -ForegroundColor Cyan
    npm run apps:check-store
    if ($LASTEXITCODE -ne 0) { Fail "App Store link flags are out of date. Fix them or re-run with -SkipChecks." }

    # Added 29 November 2026, once check-head had run green alongside a real
    # release rather than only on a branch. It reads what dist actually serves:
    # one title, one h1, a canonical, an alt on every image, a search snippet
    # inside the 65/158 clamp, no two indexable pages competing for the same
    # words, and a sitemap listing exactly the indexable pages.
    Write-Host "Checking every page head..." -ForegroundColor Cyan
    npm run apps:check-head
    if ($LASTEXITCODE -ne 0) { Fail "A page head breaks the contract. Fix it or re-run with -SkipChecks." }
    # Added 30 November 2026, once check-a11y had run green alongside a real
    # release (12c3815, LA-326). It reads what dist serves: a skip link as the
    # first Tab stop on every page, pointing at a <main> id that exists and
    # styled by a stylesheet the page loads, no skipped heading levels, links
    # with accessible names, and declared sizes on images. WCAG 2.4.1 Level A
    # failed on 199 of 199 pages for months before anything looked.
    Write-Host "Checking keyboard accessibility..." -ForegroundColor Cyan
    npm run apps:check-a11y
    if ($LASTEXITCODE -ne 0) { Fail "A page fails the accessibility contract. Fix it or re-run with -SkipChecks." }
    # Added 9 December 2026, once check-empty had run green alongside a real
    # release (ab617f9, the resume share card). It reads what dist serves and
    # fails on a container that renders its frame with nothing in it: any empty
    # list, and any empty box the page's own CSS gives margin, padding, border,
    # background, gap or height. On 8 December the resume page shipped a bold
    # "Certifications" heading over an empty list and 2rem of dead space where
    # the earlier roles had been, and all ten checks then in this file passed
    # green on it. Only looking at the page caught it.
    Write-Host "Checking for sections that render empty..." -ForegroundColor Cyan
    npm run apps:check-empty
    if ($LASTEXITCODE -ne 0) { Fail "A page serves a container with nothing in it. Fix it or re-run with -SkipChecks." }
    # Added 3 December 2026, once check-content had run green alongside real
    # releases (feb44f3, 49c8d3b). It is the only check that reads the blog's
    # SOURCE rather than dist: titles cut mid-word or mid-sentence or stripped
    # of punctuation by the old importer, LinkedIn fake bold, descriptions that
    # stop mid-sentence, hashtag walls, and one LinkedIn post imported twice.
    # Hand repairs of all of these ran 29 Nov - 2 Dec; this stops them coming back.
    Write-Host "Checking blog post content..." -ForegroundColor Cyan
    npm run apps:check-content
    if ($LASTEXITCODE -ne 0) { Fail "A blog post carries an import defect. Fix it or re-run with -SkipChecks." }
    # Added 12 December 2026, once check-resume-pages had run green by hand beside
    # three real releases (c724032, 6f30a43, 799b8e5). check-resume-downloads reads
    # the CONTENT of the resume downloads and passed a known-broken four-page build
    # on 9 December (a five-entry resume built without the generator fix). This
    # reads the PDF itself and fails unless it has exactly three pages.
    Write-Host "Checking the resume PDF is three pages..." -ForegroundColor Cyan
    npm run apps:check-pages
    if ($LASTEXITCODE -ne 0) { Fail "The resume PDF is not three pages. Re-export it from the Word file or re-run with -SkipChecks." }
}

if ($WhatIf) {
    Write-Host ""
    Write-Host "-WhatIf: built and checked, nothing deployed." -ForegroundColor Green
    exit 0
}

# --- would this deploy undo what is already public? -------------------------
# `vercel --prod` uploads THIS WORKING TREE, so a release from a worktree that
# lacks another worktree's shipped commit silently reverts it. That happened on
# 16 November 2026: the delete-dialog fix went live at 07:15 and the unrelated
# BoardMemo release overwrote it at 19:49, and nobody noticed for two days.
# This refuses unless the tree about to be uploaded CONTAINS the commit that is
# live. -SkipChecks does NOT skip it: a revert is not a lint.
Write-Host "Checking this deploy would not revert what is live..." -ForegroundColor Cyan
node scripts/check-deploy-safe.mjs
if ($LASTEXITCODE -ne 0) { Fail "This deploy would revert live content, or the check could not prove otherwise. Nothing deployed." }

# --- deploy -----------------------------------------------------------------
Write-Host "Deploying to production..." -ForegroundColor Cyan
npx vercel@latest --prod --yes
if ($LASTEXITCODE -ne 0) { Fail "Deployment failed." }

# Record what went live, so the NEXT deploy can refuse to undo it. Outside the
# repo on purpose: a record kept in the tree would be reverted by the very
# deploy it exists to catch.
node scripts/check-deploy-safe.mjs --record
if ($LASTEXITCODE -ne 0) { Write-Host "WARNING: the deploy succeeded but recording it FAILED, so the next deploy cannot tell whether it would revert this one. Run: node scripts/check-deploy-safe.mjs --record" -ForegroundColor Red }

Write-Host ""
Write-Host "Live at https://www.oxenwaldt.com" -ForegroundColor Green
# Tell Bing/IndexNow about every page (approved by Magnus, card oxw-indexnow-ping-20261101).
# A failed ping never fails the deploy: the site is already live.
Write-Host "Pinging IndexNow..." -ForegroundColor Cyan
python scripts/indexnow-submit.py
if ($LASTEXITCODE -ne 0) { Write-Host "IndexNow ping failed; run python scripts/indexnow-submit.py by hand." -ForegroundColor Yellow }
