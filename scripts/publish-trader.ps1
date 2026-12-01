# Refresh /lab/trader on oxenwaldt.com from the trading bot's ledger, unattended.
#
#   .\scripts\publish-trader.ps1           # export, build, check, commit, deploy, read back
#   .\scripts\publish-trader.ps1 -WhatIf   # stop before deploying
#
# Magnus, 1 Dec 2026 (48:notes 1796085077386, yes 1796085377597): a public subsite
# "where I can follow along" the AI trading bot; bk-20261201-b1435d86. This script
# is the "pushed as static JSON on a schedule" half of that: the only change it
# commits is src/data/trader.json, written by scripts/export-trader.py from a
# READ-ONLY open of trading.db, and the exporter refuses to write if an order id,
# quantity, balance or unredacted amount would leave the machine.
#
# Same guards as publish-latest-episodes.ps1: main only, a clean tree apart from
# the uncommitted public/aiact files, those files byte-identical to production,
# and check-deploy-safe so a run can never revert a release made from a worktree.
# It does not ping IndexNow: a data refresh is not a new page.

[CmdletBinding()]
param([switch]$WhatIf)

$ErrorActionPreference = 'Stop'
$SiteDir = Split-Path -Parent $PSScriptRoot
$RepoRoot = Split-Path -Parent $SiteDir
$LogDir = Join-Path $RepoRoot 'review\trader-autopublish'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$Stamp = Get-Date -Format 'yyyy-MM-dd_HHmm'
$Log = Join-Path $LogDir "$Stamp.log"
Set-Location $SiteDir
$Data = 'src/data/trader.json'

function Say($msg) { $line = "$(Get-Date -Format 'HH:mm:ss') $msg"; Write-Host $line; Add-Content -Encoding utf8 -Path $Log -Value $line }
function Stop-Run($msg) {
    Say "STOPPED: $msg"
    # Only the first stop of a kind goes to the handoff, so a long outage is one note, not twelve a day.
    $last = Join-Path $LogDir 'last-stop.txt'
    $prev = if (Test-Path $last) { (Get-Content -Raw $last).Trim() } else { '' }
    if ($prev -ne $msg.Trim()) {
        Set-Content -Encoding utf8 -Path $last -Value $msg
        Add-Content -Encoding utf8 -Path (Join-Path $RepoRoot '.moxgpt-handoff.md') -Value "`n## $(Get-Date -Format 'yyyy-MM-dd HH:mm') Oslo - trader auto-publish STOPPED`n- $msg Log: review/trader-autopublish/$Stamp.log`n"
    }
    exit 1
}

# --- may this run deploy at all? --------------------------------------------
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne 'main') { Stop-Run "on branch '$branch', not main." }
$other = @(git status --porcelain | Where-Object { $_ -notmatch 'public/aiact/' })
if ($other.Count -gt 0) { Stop-Run "uncommitted changes outside public/aiact: $($other -join '; ')" }

$aiact = Join-Path $SiteDir 'public\aiact\app'
foreach ($file in Get-ChildItem -Path $aiact -Recurse -File) {
    $rel = $file.FullName.Substring($aiact.Length + 1).Replace('\', '/')
    $tmp = [IO.Path]::GetTempFileName()
    try {
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 60 -Uri "https://www.oxenwaldt.com/aiact/app/$rel" -OutFile $tmp
    } catch { Stop-Run "could not fetch live aiact/$rel ($($_.Exception.Message))." }
    $a = (Get-FileHash $file.FullName).Hash; $b = (Get-FileHash $tmp).Hash
    Remove-Item $tmp
    if ($a -ne $b) { Stop-Run "public/aiact/app/$rel differs from production." }
}
Say 'aiact matches production.'

# External tools write progress to stderr; Windows PowerShell 5 would turn that
# into a terminating error. Exit codes are checked explicitly from here on.
$ErrorActionPreference = 'Continue'

# --- export ------------------------------------------------------------------
python -I scripts/export-trader.py *>> $Log
if ($LASTEXITCODE -ne 0) { git checkout -- $Data 2>$null; Stop-Run 'export-trader.py refused or failed; nothing changed.' }
$changed = @(git status --porcelain | Where-Object { $_ -notmatch 'public/aiact/' })
if ($changed.Count -ne 1 -or $changed[0] -notmatch 'src/data/trader\.json') { git checkout -- $Data 2>$null; Stop-Run "the export touched more than trader.json: $($changed -join '; ')" }

# --- build and check ---------------------------------------------------------
Remove-Item -Recurse -Force .astro, dist -ErrorAction SilentlyContinue
npm run build *> (Join-Path $LogDir "$Stamp-build.log")
if ($LASTEXITCODE -ne 0) { git checkout -- $Data; Stop-Run 'build failed; trader.json reverted.' }
foreach ($check in 'apps:check-links', 'apps:check-head', 'apps:check-a11y') {
    npm run $check *>> $Log
    if ($LASTEXITCODE -ne 0) { git checkout -- $Data; Stop-Run "$check failed; trader.json reverted." }
}

git add -- $Data
git commit -q -m "Lab trader: data refresh $Stamp (auto-publish from trading.db, read-only)" | Out-Null
Say "Committed $((git rev-parse --short HEAD).Trim())."

node scripts/check-deploy-safe.mjs *>> $Log
if ($LASTEXITCODE -ne 0) { Stop-Run 'check-deploy-safe refused: this tree does not contain the commit recorded as live. Nothing deployed; the data commit stays on main.' }

if ($WhatIf) { Say '-WhatIf: exported, built, checked and committed; not deployed.'; exit 0 }

# --- deploy (pinned CLI, each attempt killed after 5 minutes) ---------------
$VercelCli = 'vercel@48.10.0'
$AttemptTimeoutMs = 300000
$ok = $false
foreach ($try in 1..3) {
    $tmp = [System.IO.Path]::GetTempFileName()
    $p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "npx $VercelCli --prod --yes > `"$tmp`" 2>&1 < NUL" `
        -WorkingDirectory $SiteDir -NoNewWindow -PassThru
    $null = $p.Handle
    $exited = $p.WaitForExit($AttemptTimeoutMs)
    if (-not $exited) { & taskkill /PID $p.Id /T /F 2>&1 | Out-Null }
    $out = Get-Content -Raw -ErrorAction SilentlyContinue $tmp; Remove-Item $tmp -ErrorAction SilentlyContinue
    Add-Content -Encoding utf8 -Path $Log -Value $out
    if (-not $exited) { Say "deploy attempt $try timed out; killed." }
    elseif ($p.ExitCode -eq 0 -and $out -notmatch '"status":\s*"error"') { $ok = $true; break }
    else { Say "deploy attempt $try failed (exit $($p.ExitCode)); retrying." }
    Start-Sleep -Seconds 20
}
if (-not $ok) { Stop-Run 'deploy failed three times.' }

node scripts/check-deploy-safe.mjs --record *>> $Log
if ($LASTEXITCODE -ne 0) { Say 'WARNING: deployed, but check-deploy-safe --record failed.' }

# --- read back: the live page must carry this export's timestamp ------------
$generated = (Get-Content -Raw $Data | ConvertFrom-Json).generatedAt
$builtStamp = Select-String -Path 'dist\lab\trader\index.html' -Pattern 'Last export ([^<]+?) Oslo time' | Select-Object -First 1
$needle = if ($builtStamp) { $builtStamp.Matches[0].Groups[1].Value } else { $null }
$seen = $false
foreach ($i in 1..12) {
    Start-Sleep -Seconds 15
    $page = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 60 -Uri "https://www.oxenwaldt.com/lab/trader/?v=$Stamp$i").Content
    if ($needle -and $page.Contains("Last export $needle Oslo time")) { $seen = $true; break }
}
if (-not $seen) { Stop-Run "deployed, but /lab/trader does not show the export of $generated after 3 minutes." }
git push -q origin main 2>&1 | Out-Null
Say "LIVE: /lab/trader shows the export of $generated."
if (Test-Path (Join-Path $LogDir 'last-stop.txt')) { Remove-Item (Join-Path $LogDir 'last-stop.txt') }
exit 0
