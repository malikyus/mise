# Demo day: build the app, serve it on http://localhost:3001 and open a public link phones can reach.
#   .\demo.ps1            build, start the server, start a cloudflared quick tunnel, open the public link
#   .\demo.ps1 -NoTunnel  same, but local only (judges can't scan in)
# Stop with Ctrl+C: the server and the tunnel stop with it. The public link changes on every run.
param([switch]$NoTunnel)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

Write-Host 'Building the app...'
npm --prefix "$root\web" run build | Out-Null

$busy = Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue
if ($busy) { throw 'Port 3001 is already in use. Stop the other Mise server first.' }

$server = Start-Process node -ArgumentList 'index.js' -WorkingDirectory "$root\server" -PassThru -NoNewWindow
$tunnel = $null
try {
  Start-Sleep -Seconds 1
  $url = 'http://localhost:3001'
  if (-not $NoTunnel) {
    $cf = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
    if (-not $cf) { $cf = 'C:\Program Files (x86)\cloudflared\cloudflared.exe' }
    $log = Join-Path $env:TEMP 'mise-tunnel.log'
    Remove-Item $log -ErrorAction SilentlyContinue
    $tunnel = Start-Process $cf -ArgumentList 'tunnel', '--no-autoupdate', '--url', 'http://localhost:3001' -RedirectStandardError $log -PassThru -WindowStyle Hidden
    for ($i = 0; $i -lt 40 -and $url -eq 'http://localhost:3001'; $i++) {
      Start-Sleep -Milliseconds 500
      $m = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($m) { $url = $m.Matches[0].Value }
    }
    if ($url -eq 'http://localhost:3001') { Write-Warning "No public link yet. Judges can't scan in; see $log" }
  }
  Write-Host ''
  Write-Host "Mise is up: $url"
  Write-Host 'Open that link on the laptop (the QR code on the group buy screen points to it).'
  Write-Host 'Before going on stage: press R, then tap Refresh once.'
  Start-Process $url
  Wait-Process -Id $server.Id
}
finally {
  if ($tunnel -and -not $tunnel.HasExited) { Stop-Process -Id $tunnel.Id -Force }
  if (-not $server.HasExited) { Stop-Process -Id $server.Id -Force }
}
