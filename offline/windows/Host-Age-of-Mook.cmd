@echo off
setlocal
title Age of Mook 0.6.1 - Private host
pushd "%~dp0Game" 2>nul || goto missing
if not exist ".\node.exe" goto missing
if not exist ".\public\index.html" goto missing
if not exist ".\server.mjs" goto missing
".\node.exe" --disable-warning=ExperimentalWarning ".\server.mjs" --private --open
set "result=%errorlevel%"
popd
if not "%result%"=="0" pause
exit /b %result%
:missing
echo Host files missing. Right-click the original ZIP and choose Extract All.
echo Keep the Game folder beside this launcher.
pause
exit /b 1
