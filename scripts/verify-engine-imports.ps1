# Windows / PowerShell 7. Work in a fresh ignored directory, not in the examples.
[CmdletBinding()]
param(
    [string]$Blender,
    [Parameter(Mandatory)][string]$Godot,
    [Parameter(Mandatory)][string]$Unity,
    [string]$ArtifactDirectory
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
if ([bool]$Blender -eq [bool]$ArtifactDirectory) {
    throw 'Provide either -Blender (standalone fixture) or -ArtifactDirectory (verify CLI sync).'
}
$Godot = (Resolve-Path -LiteralPath $Godot).Path
$Unity = (Resolve-Path -LiteralPath $Unity).Path
$root = Join-Path $repo ('.art-relay/import-check-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
Write-Host "Verification files: $root"

function Invoke-LoggedCommand {
    param([string]$Executable, [string[]]$Arguments, [string]$Log)
    & $Executable @Arguments > $Log 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "$Executable exited with $LASTEXITCODE. See $Log"
    }
}

function Confirm-Marker {
    param([string]$Log, [string]$Marker)
    $match = Select-String -LiteralPath $Log -SimpleMatch $Marker | Select-Object -First 1
    if (-not $match) {
        throw "Missing $Marker in $Log"
    }
    Write-Host $match.Line
}

$godotProject = Join-Path $root 'godot'
$unityProject = Join-Path $root 'unity'
# Copy only fixture inputs, not any user-generated import metadata or caches.
$godotAsset = New-Item -ItemType Directory -Path (Join-Path $godotProject 'art/generated')
$unityAsset = New-Item -ItemType Directory -Path (Join-Path $unityProject 'Assets/Art/Generated')
$unityEditor = New-Item -ItemType Directory -Path (Join-Path $unityProject 'Assets/Editor')
$unityPackages = New-Item -ItemType Directory -Path (Join-Path $unityProject 'Packages')
$unitySettings = New-Item -ItemType Directory -Path (Join-Path $unityProject 'ProjectSettings')
Copy-Item -LiteralPath @(
    (Join-Path $repo 'examples/godot/project.godot'),
    (Join-Path $repo 'examples/godot/verify_import.gd')
) -Destination $godotProject
Copy-Item -LiteralPath (Join-Path $repo 'examples/unity/Assets/Editor/VerifyImport.cs') -Destination $unityEditor.FullName
Copy-Item -LiteralPath @(
    (Join-Path $repo 'examples/unity/Packages/manifest.json'),
    (Join-Path $repo 'examples/unity/Packages/packages-lock.json')
) -Destination $unityPackages.FullName
Copy-Item -LiteralPath (Join-Path $repo 'examples/unity/ProjectSettings/ProjectVersion.txt') -Destination $unitySettings.FullName

if ($ArtifactDirectory) {
    $node = (Get-Command node -ErrorAction Stop).Source
    $cli = Join-Path $repo 'dist/cli/main.js'
    foreach ($engine in @('godot', 'unity')) {
        $project = Join-Path $root $engine
        Copy-Item -LiteralPath (Join-Path $repo "examples/$engine/project.yaml") -Destination $project
        Invoke-LoggedCommand -Executable $node -Arguments @(
            $cli, 'sync', '--config', (Join-Path $project 'project.yaml'), '--artifact-dir', $ArtifactDirectory
        ) -Log (Join-Path $root "$engine-sync.log")
    }
} else {
    $Blender = (Resolve-Path -LiteralPath $Blender).Path
    $source = Join-Path $root 'chair.blend'
    $artifact = Join-Path $root 'chair.glb'
    Invoke-LoggedCommand -Executable $Blender -Arguments @(
        '--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1',
        '--python', (Join-Path $repo 'examples/art-source/create-chair.py'), '--', $source
    ) -Log (Join-Path $root 'blender-generate.log')
    Invoke-LoggedCommand -Executable $Blender -Arguments @(
        '--background', '--factory-startup', '--disable-autoexec', $source, '--python-exit-code', '1',
        '--python', (Join-Path $repo 'scripts/blender/export-glb.py'),
        '--', '--output', $artifact, '--preset', 'static-glb'
    ) -Log (Join-Path $root 'blender-export.log')
    Write-Host "Chair GLB SHA-256: $((Get-FileHash -LiteralPath $artifact).Hash)"
    Copy-Item -LiteralPath $artifact -Destination $godotAsset.FullName
    Copy-Item -LiteralPath $artifact -Destination $unityAsset.FullName
}

Invoke-LoggedCommand -Executable $Godot -Arguments @(
    '--headless', '--path', $godotProject, '--import'
) -Log (Join-Path $root 'godot-import.log')
$godotLog = Join-Path $root 'godot-verify.log'
Invoke-LoggedCommand -Executable $Godot -Arguments @(
    '--headless', '--path', $godotProject, '--script', 'res://verify_import.gd'
) -Log $godotLog
Confirm-Marker -Log $godotLog -Marker 'ARTRELAY_GODOT_IMPORT_OK'

$unityLog = Join-Path $root 'unity-verify.log'
$unityArguments = '-batchmode -nographics -quit -projectPath "{0}" -executeMethod VerifyImport.Run -logFile "{1}"' -f $unityProject,$unityLog
$process = Start-Process -FilePath $Unity -ArgumentList $unityArguments -WindowStyle Hidden -PassThru
if (-not $process.WaitForExit(300000)) {
    $process.Kill()
    throw "Unity import check exceeded 300 seconds. See $unityLog"
}
# Read the exit status of the process we started, not a shell or the Hub launcher.
if ($process.ExitCode -ne 0) {
    throw "Unity exited with $($process.ExitCode). See $unityLog"
}
Confirm-Marker -Log $unityLog -Marker 'ARTRELAY_UNITY_IMPORT_OK'
