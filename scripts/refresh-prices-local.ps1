# Daily supermarket price refresh, run on the home PC by Windows Task Scheduler.
#
# Why here and not GitHub Actions / Vercel: since 2026-11-12 Cheapersal answers
# requests from cloud servers with 403, while a home connection still works.
#
# Loads keys from .env.local, runs scripts/refresh-prices.ts and appends the
# output to logs/refresh-prices.log (last ~500 lines kept).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Get-Content (Join-Path $root '.env.local') -Encoding UTF8 | ForEach-Object {
    $line = $_.Trim().TrimStart([char]0xFEFF)
    if ($line -and -not $line.StartsWith('#') -and $line.Contains('=')) {
        $i = $line.IndexOf('=')
        [Environment]::SetEnvironmentVariable($line.Substring(0, $i).Trim(), $line.Substring($i + 1).Trim().Trim('"'), 'Process')
    }
}

$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$log = Join-Path $logDir 'refresh-prices.log'

"=== $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ===" | Out-File $log -Append -Encoding utf8
$out = & cmd /c "npx tsx scripts/refresh-prices.ts 2>&1"
$code = $LASTEXITCODE
$out | Out-File $log -Append -Encoding utf8
"exit $code" | Out-File $log -Append -Encoding utf8

$lines = Get-Content $log -Encoding UTF8
if ($lines.Count -gt 500) { $lines | Select-Object -Last 500 | Set-Content $log -Encoding utf8 }
exit $code
