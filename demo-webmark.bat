@echo off
rem Runs WebMark, the example editor (demo\webmark.html), in the default browser: demo.bat with WebMark's page. The
rem folder is served at http://localhost:8765/ by tools\serve.ps1 in this window (Ctrl+C or Esc stops the server, and
rem the window with it); where a server answers there already, such as one another window started, the page is opened
rem from it.
rem
rem   demo-webmark.bat [port]

call "%~dp0demo.bat" "%~1" webmark.html
