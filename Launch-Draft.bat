@echo off
title ZZZ Drafter
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Node.js was not found in PATH.
  echo Please install Node.js LTS from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)
if not exist "%~dp0dist\index.html" (
  echo dist\index.html not found. Building app first...
  call "%~dp0node_modules\.bin\vite.cmd" build
)
node "%~dp0serve.mjs"
pause
