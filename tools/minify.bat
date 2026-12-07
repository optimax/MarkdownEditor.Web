@echo off
rem The view minified, for WebMark (the user, 2026-12-06: "produce a minified VirtualTextView.js and install that in the
rem editor example", and of the minifier: "esbuild"): src\view\VirtualTextView.min.js and its source map, made by
rem esbuild from src\view\VirtualTextView.js, which WebMark loads in its place (an import map in demo\webmark.html).
rem Run it again after every change to the view: a test fails while the minified file is not made from the view as it
rem is (test\view.test.js).
rem
rem   tools\minify.bat
rem
rem esbuild is not in the repository. Its Windows program, of the version below, is downloaded from npm's registry the
rem first time, into tools\esbuild\ (which git ignores), and used only if the download is the one the registry's
rem integrity hash names. Needs Windows 10 or later: its curl.exe, tar.exe and certutil.exe, and Windows PowerShell for
rem the view's SHA-256.

setlocal EnableExtensions

rem (esbuild's version, and the SHA-512 of its package for each kind of Windows machine: npm's integrity, in hex)
set "VERSION=0.28.2"
set "ARCH=%PROCESSOR_ARCHITECTURE%"
if defined PROCESSOR_ARCHITEW6432 set "ARCH=%PROCESSOR_ARCHITEW6432%"
set "PACKAGE="
if /i "%ARCH%"=="AMD64" set "PACKAGE=win32-x64"
if /i "%ARCH%"=="AMD64" set "SHA512=e5e6e9c6bde758cceb2ffae7508ef9e4992e79ed1b1cbfc6ab459317d96f729b"
if /i "%ARCH%"=="AMD64" set "SHA512=%SHA512%fbdf0029e5ebbc31f0548162bd6e15af6638fbc97f1eb5fffcb48f0d7b2ebde6"
if /i "%ARCH%"=="ARM64" set "PACKAGE=win32-arm64"
if /i "%ARCH%"=="ARM64" set "SHA512=3c886112413db8f06579106b404269527ecc06789b6736c6cd858f998df1f98a"
if /i "%ARCH%"=="ARM64" set "SHA512=%SHA512%1583ff79cdb8c1e02c4f3ce43c979b5860ce2631a0ad845f3fd4321f05043259"
if not defined PACKAGE (
    echo esbuild has no Windows program for a %ARCH% machine.
    exit /b 1
)

set "ESBUILD=%~dp0esbuild\esbuild-%VERSION%-%PACKAGE%.exe"
for %%F in ("%~dp0..\src\view\VirtualTextView.js") do set "SOURCE=%%~fF"
set "DESTINATION=%SOURCE:~0,-3%.min.js"

if not exist "%ESBUILD%" (
    call :download
    if errorlevel 1 exit /b 1
)

rem (the view's SHA-256, of its text with LF line endings, whatever git wrote the file with: the test that the minified
rem file is made from the view as it is reads it in the file's first line)
set "HASH="
set "PS=$t = [IO.File]::ReadAllText('%SOURCE%') -replace '\r\n?', [char]10;"
set "PS=%PS% $b = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($t));"
set "PS=%PS% [BitConverter]::ToString($b).Replace('-', '').ToLower()"
for /f %%H in ('powershell -NoProfile -Command "%PS%"') do set "HASH=%%H"
if not defined HASH (
    echo The view's SHA-256 could not be worked out.
    exit /b 1
)
set "BANNER=// VirtualTextView.js minified by tools\minify.bat with esbuild %VERSION%"
set "BANNER=%BANNER% (SHA-256 of its text, LF line endings: %HASH%). Do not edit: make it again."

"%ESBUILD%" "%SOURCE%" --minify --format=esm --charset=utf8 --legal-comments=none --sourcemap=linked ^
    --sources-content=false "--banner:js=%BANNER%" "--outfile=%DESTINATION%" --log-level=warning
if errorlevel 1 (
    echo esbuild could not minify the view.
    exit /b 1
)
for %%F in ("%SOURCE%" "%DESTINATION%") do echo %%~nxF: %%~zF bytes
exit /b 0

rem esbuild's package downloaded into a folder of its own, its SHA-512 checked, and its program taken out of it
:download
set "URL=https://registry.npmjs.org/@esbuild/%PACKAGE%/-/%PACKAGE%-%VERSION%.tgz"
set "WORK=%TEMP%\esbuild-%RANDOM%%RANDOM%"
echo Downloading esbuild %VERSION% from %URL%
mkdir "%WORK%" || exit /b 1
curl.exe -fsSL -o "%WORK%\package.tgz" "%URL%"
if errorlevel 1 (
    echo The download failed.
    goto failed
)
set "GOT="
for /f "skip=1 delims=" %%L in ('certutil -hashfile "%WORK%\package.tgz" SHA512') do if not defined GOT set "GOT=%%L"
if defined GOT set "GOT=%GOT: =%"
if /i not "%GOT%"=="%SHA512%" (
    echo Not used: the download is not esbuild %VERSION% as the registry names it.
    goto failed
)
tar.exe -xzf "%WORK%\package.tgz" -C "%WORK%" package/esbuild.exe
if errorlevel 1 (
    echo Not used: esbuild.exe could not be taken out of the download.
    goto failed
)
if not exist "%~dp0esbuild" mkdir "%~dp0esbuild"
copy /y "%WORK%\package\esbuild.exe" "%ESBUILD%" >nul || goto failed
rmdir /s /q "%WORK%"
exit /b 0

:failed
rmdir /s /q "%WORK%"
exit /b 1
