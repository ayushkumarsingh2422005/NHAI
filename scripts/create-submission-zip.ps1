# Creates NHAI-Hackathon submission ZIP (source + proposal, no node_modules/build junk)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$outZip = Join-Path $root "NHAI-Hackathon-Submission.zip"
$staging = Join-Path $env:TEMP "NHAI-Hackathon-Submission-$(Get-Date -Format 'yyyyMMddHHmmss')"

$excludeDirs = @(
    'node_modules',
    '.git',
    '.expo',
    'dist-android-check',
    'android\build',
    'android\app\build',
    'android\app\.cxx',
    'android\.gradle',
    'android\.kotlin',
    '.claude'
)

$excludeFilePatterns = @(
    '*.log',
    'hs_err_pid*.log',
    'replay_pid*.log',
    '.DS_Store',
    'Thumbs.db'
)

Write-Host "Staging submission at: $staging"
if (Test-Path $staging) { Remove-Item $staging -Recurse -Force }
New-Item -ItemType Directory -Path $staging | Out-Null

function ShouldExcludeDir([string]$relPath) {
    foreach ($d in $excludeDirs) {
        if ($relPath -eq $d -or $relPath.StartsWith("$d\")) { return $true }
    }
    return $false
}

function ShouldExcludeFile([string]$name) {
    foreach ($p in $excludeFilePatterns) {
        if ($name -like $p) { return $true }
    }
    return $false
}

Get-ChildItem -Path $root -Recurse -Force | ForEach-Object {
    $rel = $_.FullName.Substring($root.Length + 1)
    if ($rel -eq 'NHAI-Hackathon-Submission.zip') { return }
    if ($rel.StartsWith('scripts\create-submission-zip.ps1')) { return }

    if ($_.PSIsContainer) {
        if (ShouldExcludeDir $rel) { return }
    } else {
        $parentRel = Split-Path $rel -Parent
        if ($parentRel -and (ShouldExcludeDir $parentRel)) { return }
        if (ShouldExcludeFile $_.Name) { return }
    }

    $dest = Join-Path $staging $rel
    if ($_.PSIsContainer) {
        if (-not (Test-Path $dest)) {
            New-Item -ItemType Directory -Path $dest -Force | Out-Null
        }
    } else {
        $destDir = Split-Path $dest -Parent
        if (-not (Test-Path $destDir)) {
            New-Item -ItemType Directory -Path $destDir -Force | Out-Null
        }
        Copy-Item $_.FullName $dest -Force
    }
}

if (Test-Path $outZip) { Remove-Item $outZip -Force }
Compress-Archive -Path (Join-Path $staging '*') -DestinationPath $outZip -CompressionLevel Optimal
Remove-Item $staging -Recurse -Force

$sizeMb = [math]::Round((Get-Item $outZip).Length / 1MB, 2)
Write-Host "Created: $outZip ($sizeMb MB)"
