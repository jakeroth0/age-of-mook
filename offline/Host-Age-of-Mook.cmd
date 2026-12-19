@echo off
setlocal
title Age of Mook - Local game host
pushd "%~dp0" || exit /b 1
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto missing
node --disable-warning=ExperimentalWarning server.mjs --open
if errorlevel 1 pause
popd
exit /b
:missing
echo The host computer needs Node.js 24 or newer. Install it from https://nodejs.org and reopen this launcher.
pause
popd
exit /b 1
