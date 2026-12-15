param(
  [string]$Installer = ""
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

function Assert-Condition {
  param(
    [bool]$Condition,
    [string]$Message
  )
  if (-not $Condition) { throw $Message }
}

function Stop-CodleProcesses {
  foreach ($name in @("Codle", "codle-core")) {
    Get-Process -Name $name -ErrorAction SilentlyContinue |
      ForEach-Object { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }
  }
}

function Find-UninstallKey {
  $root = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall"
  if (-not (Test-Path -LiteralPath $root)) { return $null }
  return Get-ChildItem -LiteralPath $root -ErrorAction SilentlyContinue |
    ForEach-Object {
      Get-ItemProperty -LiteralPath $_.PSPath -ErrorAction SilentlyContinue
    } |
    Where-Object { $_.DisplayName -like "Codle*" } |
    Select-Object -First 1
}

function Get-CodleShortcuts {
  $roots = @(
    (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"),
    (Join-Path $env:USERPROFILE "Desktop"),
    (Join-Path $env:PUBLIC "Desktop")
  )
  foreach ($root in $roots) {
    if (Test-Path -LiteralPath $root) {
      Get-ChildItem -LiteralPath $root -Filter "Codle*.lnk" -File -Recurse -ErrorAction SilentlyContinue
    }
  }
}

if (-not $Installer) {
  $release = Join-Path $PSScriptRoot "..\release"
  $candidate = Get-ChildItem -LiteralPath $release -Filter "Codle-Setup-*.exe" -File -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1
  if (-not $candidate) {
    throw "Pass -Installer, or build release/Codle-Setup-*.exe first."
  }
  $Installer = $candidate.FullName
}

Assert-Condition (Test-Path -LiteralPath $Installer) "Installer not found: $Installer"
$Installer = (Resolve-Path -LiteralPath $Installer).Path
Assert-Condition (-not (Find-UninstallKey)) "Codle is already installed. Run this on a clean Windows runner."

Write-Host "Installing $Installer"
$installerProcess = Start-Process -FilePath $Installer -ArgumentList "/S" -PassThru -Wait
Assert-Condition ($installerProcess.ExitCode -eq 0) "The installer exited with code $($installerProcess.ExitCode)."

# A one-click install can launch the app. Stop it before checking or uninstalling.
Start-Sleep -Seconds 3
Stop-CodleProcesses
Start-Sleep -Seconds 1

$deadline = (Get-Date).AddSeconds(30)
while (-not (Find-UninstallKey) -and (Get-Date) -lt $deadline) {
  Start-Sleep -Milliseconds 500
}
$key = Find-UninstallKey
Assert-Condition ($null -ne $key) "The installer did not write an uninstall entry."

$uninstallString = [string]$key.UninstallString
Assert-Condition ($uninstallString) "The uninstall entry has no UninstallString."
$uninstallString = $uninstallString.Trim()
if ($uninstallString.StartsWith('"')) {
  $close = $uninstallString.IndexOf('"', 1)
  Assert-Condition ($close -gt 0) "The UninstallString has an invalid path."
  $uninstaller = $uninstallString.Substring(1, $close - 1)
} else {
  $uninstaller = ($uninstallString -split "\s+")[0]
}
Assert-Condition (Test-Path -LiteralPath $uninstaller) "The uninstaller was not found: $uninstaller"

$installDir = [string]$key.InstallLocation
if ($installDir) { $installDir = $installDir.Trim('"') }
if (-not $installDir) {
  $installDir = Split-Path -Parent $uninstaller
}
$installDir = (Resolve-Path -LiteralPath $installDir).Path
$appExe = Join-Path $installDir "Codle.exe"
$corePath = Join-Path $installDir "resources\backend\codle-core.exe"
$asarPath = Join-Path $installDir "resources\app.asar"

Assert-Condition (Test-Path -LiteralPath $appExe) "The installed app is missing: $appExe"
Assert-Condition (Test-Path -LiteralPath $asarPath) "The packaged app archive is missing: $asarPath"
Assert-Condition (Test-Path -LiteralPath $corePath) "The packaged core is missing: $corePath"
$coreSize = (Get-Item -LiteralPath $corePath).Length
Assert-Condition ($coreSize -gt 1MB) "The packaged core is too small to be real: $coreSize bytes."
Write-Host "Packaged core found: $corePath ($coreSize bytes)"

$shortcuts = @(Get-CodleShortcuts)
Assert-Condition ($shortcuts.Count -gt 0) "The installer did not create a Codle shortcut."

$smokeDir = Join-Path $env:TEMP ("codle-smoke-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $smokeDir -Force | Out-Null

$listener = New-Object System.Net.Sockets.TcpListener -ArgumentList ([System.Net.IPAddress]::Loopback), 0
$listener.Start()
$port = $listener.LocalEndpoint.Port
$listener.Stop()

$token = (New-Guid).ToString("N") + (New-Guid).ToString("N")
$secret = (New-Guid).ToString("N") + (New-Guid).ToString("N")

Get-ChildItem Env: |
  Where-Object { $_.Name -like "CODLE_*" } |
  ForEach-Object { Remove-Item -Path "Env:$($_.Name)" -ErrorAction SilentlyContinue }

$env:CODLE_ENV = "development"
$env:CODLE_PORT = [string]$port
$env:CODLE_LOCAL_MODE = "true"
$env:CODLE_LOCAL_TOKEN = $token
$env:CODLE_SECRET_KEY = $secret
$env:CODLE_ALLOW_DEV_ANALYZE = "false"
$env:CODLE_DB_PATH = Join-Path $smokeDir "codle.db"
$env:CODLE_CORS_ORIGINS = "http://127.0.0.1:$port"
$env:CODLE_WEB_URL = "http://127.0.0.1:$port"
$env:CODLE_RATE_LIMIT_AI_PER_HOUR = "500"
$env:CODLE_RATE_LIMIT_REQUESTS_PER_HOUR = "20000"
$env:CODLE_LOCAL_AI_ENABLED = "false"
$env:CODLE_LOCAL_AI_BASE_URL = "http://127.0.0.1:11434/v1"
$env:CODLE_LOCAL_AI_MODEL = ""
$env:PYTHONUNBUFFERED = "1"

$stdoutPath = Join-Path $smokeDir "core.stdout.log"
$stderrPath = Join-Path $smokeDir "core.stderr.log"
$coreProcess = $null

try {
  Write-Host "Starting the packaged core on 127.0.0.1:$port"
  $coreProcess = Start-Process -FilePath $corePath `
    -WorkingDirectory (Split-Path -Parent $corePath) `
    -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput $stdoutPath `
    -RedirectStandardError $stderrPath

  $baseUrl = "http://127.0.0.1:$port"
  $deadline = (Get-Date).AddSeconds(60)
  $healthy = $false
  while ((Get-Date) -lt $deadline) {
    if ($coreProcess.HasExited) {
      $errorLog = Get-Content -LiteralPath $stderrPath -Raw -ErrorAction SilentlyContinue
      throw "The packaged core exited early (code $($coreProcess.ExitCode)). $errorLog"
    }
    try {
      $response = Invoke-WebRequest -Uri "$baseUrl/health/live" -UseBasicParsing -TimeoutSec 2
      if ($response.StatusCode -eq 200) {
        $healthy = $true
        break
      }
    } catch {
      # The core is still starting.
    }
    Start-Sleep -Milliseconds 500
  }
  if (-not $healthy) {
    $errorLog = Get-Content -LiteralPath $stderrPath -Raw -ErrorAction SilentlyContinue
    throw "The packaged core did not answer /health/live within 60 seconds. $errorLog"
  }

  $body = @{
    file_path = "smoke.py"
    language = "python"
    content = "print('hello')`n"
    project_root = $smokeDir
    focus_lines = @()
  } | ConvertTo-Json -Compress
  $analysis = Invoke-RestMethod -Uri "$baseUrl/api/v1/analyze" `
    -Method Post `
    -Headers @{ Authorization = "Bearer $token" } `
    -ContentType "application/json" `
    -Body $body `
    -TimeoutSec 30
  Assert-Condition ($null -ne $analysis.analyzed_at) "The packaged core did not return an analysis result."
  Write-Host "Packaged core health and analysis passed."
} finally {
  if ($coreProcess -and -not $coreProcess.HasExited) {
    & taskkill.exe /PID $coreProcess.Id /T /F 2>$null | Out-Null
  }
  Stop-CodleProcesses
}

$dataDirs = @(
  (Join-Path $env:APPDATA "Codle"),
  (Join-Path $env:APPDATA "codle-desktop")
)
foreach ($dataDir in $dataDirs) {
  New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
  Set-Content -LiteralPath (Join-Path $dataDir "smoke-marker.txt") -Value "remove me" -Encoding utf8
}

$runKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
New-Item -Path $runKey -Force | Out-Null
Set-ItemProperty -Path $runKey -Name "Codle" -Value "`"$appExe`" --hidden"

Write-Host "Uninstalling silently"
$uninstallProcess = Start-Process -FilePath $uninstaller -ArgumentList "/S" -PassThru -Wait
Assert-Condition ($uninstallProcess.ExitCode -eq 0) "The uninstaller exited with code $($uninstallProcess.ExitCode)."

$deadline = (Get-Date).AddSeconds(90)
while ((Test-Path -LiteralPath $installDir) -and (Get-Date) -lt $deadline) {
  Start-Sleep -Milliseconds 500
}
Assert-Condition (-not (Test-Path -LiteralPath $installDir)) "The install folder remains: $installDir"

foreach ($dataDir in $dataDirs) {
  $deadline = (Get-Date).AddSeconds(30)
  while ((Test-Path -LiteralPath $dataDir) -and (Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 500
  }
  Assert-Condition (-not (Test-Path -LiteralPath $dataDir)) "The app data folder remains: $dataDir"
}

$remainingShortcuts = @(Get-CodleShortcuts)
Assert-Condition ($remainingShortcuts.Count -eq 0) "A Codle shortcut remains after uninstall."

$runValues = Get-ItemProperty -Path $runKey -ErrorAction SilentlyContinue
Assert-Condition ($null -eq $runValues -or $null -eq $runValues.Codle) "The startup Run entry remains."

$deadline = (Get-Date).AddSeconds(30)
while ((Find-UninstallKey) -and (Get-Date) -lt $deadline) {
  Start-Sleep -Milliseconds 500
}
Assert-Condition ($null -eq (Find-UninstallKey)) "The uninstall registration remains."

Start-Sleep -Seconds 1
$remainingProcesses = @(Get-Process -Name "Codle" -ErrorAction SilentlyContinue)
Assert-Condition ($remainingProcesses.Count -eq 0) "A Codle process remains after uninstall."

Remove-Item -LiteralPath $smokeDir -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "Smoke test passed: install, packaged core, analysis and uninstall cleanup."
