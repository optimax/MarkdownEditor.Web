@echo off
rem Runs WebMark, the example editor (demo\webmark.html), in the default browser. The folder is served at
rem http://localhost:8765/ by tools\serve.ps1 in this window (Ctrl+C or Esc stops the server, and the window with it);
rem where a server answers there already, such as one another window started, the page is opened from it.
rem
rem   run-test-editor.bat [port]

setlocal
set "PORT=%~1"
if "%PORT%"=="" set "PORT=8765"
set "URL=http://localhost:%PORT%/demo/webmark.html"
set "GET=$ProgressPreference = 'SilentlyContinue'; $null = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri '%URL%'"
set "ANSWERS=try { %GET%; exit 0 } catch { exit 1 }"
rem (the page opened as soon as the server answers, for ten seconds at most)
set "OPEN=for ($i = 0; $i -lt 50; $i++) { try { %GET%; Start-Process '%URL%'; exit } catch { Start-Sleep -m 200 } }"

powershell -NoProfile -Command "%ANSWERS%"
if not errorlevel 1 goto open

start "" /b powershell -NoProfile -Command "%OPEN%"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1" -Port %PORT%
if errorlevel 1 pause
exit /b

:open
start "" "%URL%"
