# Build/install NHAI app on USB-connected Android phone only.
param(
  [string]$DeviceId = ""
)

$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

$devices = adb devices | Select-String "device$" | ForEach-Object { ($_ -split "\s+")[0] }
$phones = $devices | Where-Object { $_ -notmatch "^emulator-" }

if (-not $phones.Count) {
  Write-Host "No physical phone found. Enable USB debugging and run: adb devices"
  exit 1
}

if ($DeviceId) {
  $target = $DeviceId
} elseif ($phones.Count -eq 1) {
  $target = $phones[0]
} else {
  Write-Host "Multiple phones detected. Pass -DeviceId <serial> from adb devices:"
  $phones | ForEach-Object { Write-Host "  $_" }
  exit 1
}

Write-Host "Using device: $target"
$env:ANDROID_SERIAL = $target

# Optional: stop emulator so installs do not go to emulator-5554
$emulators = $devices | Where-Object { $_ -match "^emulator-" }
if ($emulators.Count) {
  Write-Host "Tip: close the Android emulator to save RAM during build."
}

npx expo run:android --device
