@echo off
rem The demos (the user, 2026-12-06: "Rename serve.bat to demo.bat and make it display demo\index.html"): the folder
rem served at http://localhost:8765/ by tools\serve.ps1 in this window (Ctrl+C or Esc stops the server, and the window
rem with it), and the demos' page, demo\index.html, opened in the default browser; or another page of demo\, given
rem after the port ("demo.bat 8765 webmark.html" opens WebMark). Where a server answers there already, such as one
rem another window started, the page is opened from it.
rem
rem   demo.bat [port] [page]

setlocal
set "PORT=%~1"
if "%PORT%"=="" set "PORT=8765"
set "PAGE=%~2"
if "%PAGE%"=="" set "PAGE=index.html"
set "URL=http://localhost:%PORT%/demo/%PAGE%"
set "GET=$ProgressPreference = 'SilentlyContinue'; $null = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri '%URL%'"
set "ANSWERS=try { %GET%; exit 0 } catch { exit 1 }"
rem (the page opened as soon as the server answers, for ten seconds at most)
set "OPEN=for ($i = 0; $i -lt 50; $i++) { try { %GET%; Start-Process '%URL%'; exit } catch { Start-Sleep -m 200 } }"

powershell -NoProfile -Command "%ANSWERS%"
if not errorlevel 1 goto open

echo The demos: http://localhost:%PORT%/demo/index.html
echo The tests: http://localhost:%PORT%/test/index.html
start "" /b powershell -NoProfile -Command "%OPEN%"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1" -Port %PORT%
rem (the port another program's, say: kept open to be read, when the window is this batch file's own)
if errorlevel 1 pause
exit /b

:open
start "" "%URL%"
