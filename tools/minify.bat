@echo off
rem The editor's modules and WebMark's minified, for WebMark (the user, 2026-12-06: "produce a minified
rem VirtualTextView.js and install that in the editor example", of the minifier: "esbuild", and then: "minify all js
rem files that make sense to minify"): each module of src\ into dist\, by the same name in the same folder, and each
rem of demo\webmark\ beside it as .min.js (its app.js finds its files from its own address), every one with a source
rem map that points at the module itself. WebMark loads them in the modules' place (the import map in
rem demo\webmark.html). Not the tests, which test the modules, and not src\emoji.js, Unicode's names as data, with
rem their notice: it is copied into dist\ as it is. Run it again after every change to a module: a test fails while a
rem copy is not made from its module as it is (test\minified.test.js).
rem
rem   tools\minify.bat
rem
rem esbuild is not in the repository. Its Windows program, of the version below, is downloaded from npm's registry the
rem first time, into tools\esbuild\ (which git ignores), and used only if the download is the one the registry's
rem integrity hash names. Needs Windows 10 or later: its curl.exe, tar.exe and certutil.exe, and Windows PowerShell for
rem the modules' SHA-256.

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
for %%R in ("%~dp0..") do set "ROOT=%%~fR"
if not exist "%ESBUILD%" (
    call :download
    if errorlevel 1 exit /b 1
)

rem (what was made before goes, so that a module taken away leaves no copy behind)
if exist "%ROOT%\dist" rmdir /s /q "%ROOT%\dist"
del /q "%ROOT%\demo\webmark\*.min.js" "%ROOT%\demo\webmark\*.min.js.map" 2>nul

rem (each module's SHA-256, of its text with LF line endings, whatever git wrote the file with, worked out in one go:
rem a line of its hash and its path each; the test that a copy is made from its module as it is reads the hash in the
rem copy's first line)
set "PS=$files = @(Get-ChildItem -Recurse -File -Filter *.js '%ROOT%\src') + @(Get-ChildItem -File -Filter *.js"
set "PS=%PS% '%ROOT%\demo\webmark'); $sha = [Security.Cryptography.SHA256]::Create();"
set "PS=%PS% foreach ($f in $files) { if ($f.Name -notlike '*.min.js') {"
set "PS=%PS% $t = [IO.File]::ReadAllText($f.FullName) -replace '\r\n?', [char]10;"
set "PS=%PS% $b = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($t));"
set "PS=%PS% [BitConverter]::ToString($b).Replace('-', '').ToLower() + ' ' + $f.FullName } }"
set /a COUNT=0, BEFORE=0, AFTER=0
set "FAILED="
for /f "tokens=1,*" %%A in ('powershell -NoProfile -Command "%PS%"') do call :one "%%B" %%A
if %COUNT%==0 (
    echo No module was found, or their SHA-256 could not be worked out.
    exit /b 1
)
echo %COUNT% modules: %BEFORE% bytes, minified %AFTER% bytes.
if defined FAILED exit /b 1
exit /b 0

rem One module (its path, and its SHA-256): under src\, its copy the same path under dist\; in demo\webmark\, .min.js
rem beside it
:one
set "FILE=%~1"
set "HASH=%~2"
set "REL=%FILE:*\src\=%"
if "%REL%"=="%FILE%" (
    set "OUT=%FILE:~0,-3%.min.js"
) else (
    set "OUT=%ROOT%\dist\%REL%"
)
call set "NAME=%%FILE:%ROOT%\=%%"
set "BANNER=// %NAME% minified by tools\minify.bat with esbuild %VERSION%"
set "BANNER=%BANNER% (SHA-256 of its text, LF line endings: %HASH%). Do not edit: make it again."
for %%D in ("%OUT%") do if not exist "%%~dpD" mkdir "%%~dpD"
if /i "%REL%"=="emoji.js" (
    copy /y "%FILE%" "%OUT%" >nul || set "FAILED=1"
) else (
    "%ESBUILD%" "%FILE%" --minify --format=esm --charset=utf8 --legal-comments=none --sourcemap=linked ^
        --sources-content=false "--banner:js=%BANNER%" "--outfile=%OUT%" --log-level=warning || set "FAILED=1"
)
if not exist "%OUT%" (
    echo %NAME% could not be minified.
    set "FAILED=1"
    exit /b 0
)
set /a COUNT+=1
for %%S in ("%FILE%") do set /a BEFORE+=%%~zS
for %%S in ("%OUT%") do set /a AFTER+=%%~zS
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
