$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) {
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
}
if (-not (Test-Path -LiteralPath $compiler)) {
    throw 'The .NET Framework C# compiler was not found. Use the included Gwent.exe or open index.html.'
}
$arguments = @(
    '/nologo', '/target:winexe', '/optimize+', '/platform:anycpu',
    '/reference:System.Windows.Forms.dll',
    ('/win32icon:' + (Join-Path $root 'assets\ui\gwent.ico')),
    ('/out:' + (Join-Path $root 'Gwent.exe')),
    (Join-Path $PSScriptRoot 'GwentLauncher.cs')
)
& $compiler @arguments
if ($LASTEXITCODE -ne 0) { throw 'Launcher build failed.' }
Write-Output 'Built Gwent.exe'
