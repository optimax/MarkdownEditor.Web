# The view minified, for WebMark (the user, 2026-12-06: "produce a minified VirtualTextView.js and install that in the
# editor example", and of the minifier: "esbuild"): src/view/VirtualTextView.min.js and its source map, made by esbuild
# from src/view/VirtualTextView.js, which WebMark loads in its place (an import map in demo/webmark.html). Make it again
# after every change to the view: a test fails while it is not made from the view as it is (test/view.test.js).
#
#   powershell -ExecutionPolicy Bypass -File tools\minify.ps1
#
# esbuild is not in the repository. Its Windows program, of the version below, is downloaded from npm's registry the first
# time, into tools\esbuild\ (which git ignores), and used only if the download is the one the registry's integrity hash
# names. Needs nothing but Windows PowerShell (5.1 or later) and its tar.exe (Windows 10 or later).

param([string]$Source = (Join-Path $PSScriptRoot '..\src\view\VirtualTextView.js'))

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue' # (Windows PowerShell's download progress slows the download down)

# (esbuild's version, and the integrity of its package for each kind of Windows machine, as npm's registry gives them)
$version = '0.28.2'
$packages = @{
    'AMD64' = @{
        Name = 'win32-x64'
        Integrity = 'sha512-5ebpxr3nWMzrL/rnUI755Jkuee0bHL/Gq0WTF9lvcpv73wAp5eu8MfBUgWK9bhWvZjj7yX8etf/8tI8Ney695g=='
    }
    'ARM64' = @{
        Name = 'win32-arm64'
        Integrity = 'sha512-PIhhEkE9uPBleRBrQEJpUn7MBnibZzbGzYWPmY3x+YoVg/95zbjB4CxPPOQ8l5tYYM4mMaCthF8/1DIfBQQyWQ=='
    }
}

$package = $packages[$env:PROCESSOR_ARCHITECTURE]
if (-not $package) {
    Write-Host "esbuild has no Windows program for a $env:PROCESSOR_ARCHITECTURE machine."
    exit 1
}
$folder = Join-Path $PSScriptRoot 'esbuild'
$esbuild = Join-Path $folder "esbuild-$version-$($package.Name).exe"

if (-not (Test-Path $esbuild)) {
    $url = "https://registry.npmjs.org/@esbuild/$($package.Name)/-/$($package.Name)-$version.tgz"
    Write-Host "Downloading esbuild $version from $url"
    $work = Join-Path ([IO.Path]::GetTempPath()) ('esbuild-' + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $work | Out-Null
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor
            [Net.SecurityProtocolType]::Tls12
        $archive = Join-Path $work 'package.tgz'
        Invoke-WebRequest -Uri $url -OutFile $archive -UseBasicParsing
        $stream = [IO.File]::OpenRead($archive)
        try {
            $integrity = 'sha512-' + [Convert]::ToBase64String([Security.Cryptography.SHA512]::Create().ComputeHash($stream))
        } finally {
            $stream.Dispose()
        }
        if ($integrity -ne $package.Integrity) {
            Write-Host "Not used: the download is not esbuild $version as the registry names it (its hash: $integrity)."
            exit 1
        }
        & tar.exe -xzf $archive -C $work 'package/esbuild.exe'
        if ($LASTEXITCODE -ne 0) {
            Write-Host 'Not used: esbuild.exe could not be taken out of the download.'
            exit 1
        }
        New-Item -ItemType Directory -Force -Path $folder | Out-Null
        Copy-Item (Join-Path $work 'package\esbuild.exe') $esbuild
    } finally {
        Remove-Item -Recurse -Force $work
    }
}

# (the source's SHA-256, of its text with LF line endings, whatever git wrote the file with: the test that the minified
# file is made from the view as it is reads it in the file's first line)
$source = (Resolve-Path $Source).Path
$destination = [IO.Path]::ChangeExtension($source, '.min.js')
$text = [IO.File]::ReadAllText($source) -replace "\r\n?", "`n"
$hash = -join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($text)) |
    ForEach-Object { $_.ToString('x2') })
$name = Split-Path $source -Leaf
$banner = "// $name minified by tools/minify.ps1 with esbuild $version (SHA-256 of its text, LF line endings: $hash)." +
    ' Do not edit: make it again.'

& $esbuild $source --minify --format=esm --charset=utf8 --legal-comments=none --sourcemap=linked --sources-content=false `
    "--banner:js=$banner" "--outfile=$destination" --log-level=warning
if ($LASTEXITCODE -ne 0) {
    Write-Host "esbuild could not minify $name."
    exit 1
}

# (what it saves, as written and as a server's gzip sends it)
function Get-GzipLength([string]$path) {
    $bytes = [IO.File]::ReadAllBytes($path)
    $memory = New-Object IO.MemoryStream
    $gzip = New-Object IO.Compression.GZipStream($memory, [IO.Compression.CompressionLevel]::Optimal)
    $gzip.Write($bytes, 0, $bytes.Length)
    $gzip.Dispose()
    return $memory.ToArray().Length
}
foreach ($file in $source, $destination) {
    '{0,-26} {1,8:N0} bytes, {2,7:N0} gzipped' -f (Split-Path $file -Leaf), (Get-Item $file).Length, (Get-GzipLength $file)
}
