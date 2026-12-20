# Build with 64-bit PowerShell on Windows. See README.md in this directory.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$GameFolder,
    [Parameter(Mandatory)][string]$WebViewSdk,
    [Parameter(Mandatory)][string]$MakeNSIS,
    [Parameter(Mandatory)][string]$OutputFolder,
    [switch]$AppOnly
)
$ErrorActionPreference='Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$version = (Get-Content -LiteralPath "$root\package.json" -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Expected a three-part release version.' }
$icon = "$root\native\assets\app.ico"
$game = (Resolve-Path -LiteralPath $GameFolder).Path
$sdk = (Resolve-Path -LiteralPath $WebViewSdk).Path
$compiler = (Resolve-Path -LiteralPath $MakeNSIS).Path
$dist = (New-Item -ItemType Directory -Path $OutputFolder -Force).FullName
$work = (New-Item -ItemType Directory -Path (Join-Path $dist ([Guid]::NewGuid().ToString('N')))).FullName
$payload = (New-Item -ItemType Directory -Path "$work\app").FullName
$exe = "$payload\Age of Mook.exe"
$setup = "$dist\Age-of-Mook-$version-Windows-x64.exe"

# Start from the verified Windows package. Nothing from the source checkout,
# art review, user profile or build cache goes into the web server root.
foreach ($name in @('Age-of-Mook.html','Game\server.mjs','Game\relay.mjs','Game\address.mjs','Game\public\index.html','Game\LICENSE.txt','Game\node.exe')) {
    if (!(Test-Path -LiteralPath "$game\$name" -PathType Leaf)) { throw "Missing $name in the extracted Windows package." }
}
if ((Get-FileHash -LiteralPath "$game\Game\node.exe" -Algorithm SHA256).Hash -ne '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e') {
    throw 'Expected the official Node.js 24.24.0 win-x64 runtime.'
}
Copy-Item -LiteralPath "$game\Age-of-Mook.html" -Destination $payload
Copy-Item -LiteralPath "$game\Game" -Destination $payload -Recurse
foreach ($dll in @("$sdk\lib\net462\Microsoft.Web.WebView2.Core.dll","$sdk\lib\net462\Microsoft.Web.WebView2.WinForms.dll","$sdk\runtimes\win-x64\native\WebView2Loader.dll")) {
    $signature = Get-AuthenticodeSignature -LiteralPath $dll
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike '*O=Microsoft Corporation,*') {
        throw "Expected a Microsoft-signed WebView2 library at $dll"
    }
    Copy-Item -LiteralPath $dll -Destination $payload
}
foreach($name in @('LICENSE.txt','NOTICE.txt')) {
    Copy-Item -LiteralPath "$sdk\$name" -Destination "$payload\WebView2-$name"
}
$metadata = @"
using System.Reflection;
[assembly: AssemblyTitle("Age of Mook")]
[assembly: AssemblyDescription("Age of Mook for Windows")]
[assembly: AssemblyProduct("Age of Mook")]
[assembly: AssemblyVersion("$version.0")]
[assembly: AssemblyFileVersion("$version.0")]
"@
Set-Content -LiteralPath "$work\Version.cs" -Value $metadata -Encoding UTF8
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/win32icon:$icon" "/win32manifest:$PSScriptRoot\app.manifest" "/out:$exe" /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.Web.Extensions.dll "/reference:$payload\Microsoft.Web.WebView2.Core.dll" "/reference:$payload\Microsoft.Web.WebView2.WinForms.dll" "$work\Version.cs" "$PSScriptRoot\GameWindow.cs"
if ($LASTEXITCODE -ne 0) { throw 'Cannot compile Age of Mook.' }
Write-Output "App ready at $exe"
if ($AppOnly) { return }

# Never include wildcards or recursively remove the installation directory.
# The profile and the LAN room database live outside this tree.
$removal = "$work\files.nsh"
$entries = Get-ChildItem -LiteralPath $payload -Recurse -Force | Sort-Object -Property FullName -Descending
$lines = foreach($entry in $entries) {
    $part = $entry.FullName.Substring($payload.Length+1)
    if ($part -match '["$!*?\r\n]') { throw "Invalid payload name $part" }
    if ($entry.PSIsContainer) { 'RMDir "$INSTDIR\' + $part + '"' }
    else { 'Delete "$INSTDIR\' + $part + '"' }
}
Set-Content -LiteralPath $removal -Value $lines -Encoding UTF8
& $compiler /V2 "/DPAYLOAD=$payload" "/DOUTPUT=$setup" "/DAPPICON=$icon" "/DVERSION=$version" "/DREMOVEFILES=$removal" "$PSScriptRoot\installer.nsi"
if ($LASTEXITCODE -ne 0) { throw 'Cannot create the Windows installer.' }
Get-FileHash -LiteralPath $setup -Algorithm SHA256 | Format-List Path, Hash
