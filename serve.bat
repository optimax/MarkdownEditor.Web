@echo off
rem Serves the folder at http://localhost:8765/, in this window, until Ctrl+C or Esc (the user, 2026-12-06: "create
rem serve.bat in the root"): the demos, WebMark and the tests, which browsers load as modules only from a server, never
rem from file://. tools\serve.ps1 does the serving, to this machine only. run-test-editor.bat does the same and opens
rem WebMark too.
rem
rem   serve.bat [port]

setlocal
set "PORT=%~1"
if "%PORT%"=="" set "PORT=8765"
echo The demo:  http://localhost:%PORT%/
echo WebMark:   http://localhost:%PORT%/demo/webmark.html
echo The tests: http://localhost:%PORT%/test/index.html
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1" -Port %PORT%
rem (the port another program's, say: kept open to be read, when the window is this batch file's own)
if errorlevel 1 pause
