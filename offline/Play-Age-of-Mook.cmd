@echo off
setlocal
title Age of Mook
pushd "%~dp0" || exit /b 1
set "AOM_GAME=%CD%\Age-of-Mook.html"
for %%B in ("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe") do (
  if exist "%%~B" (
    set "AOM_BROWSER=%%~B"
    "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $game=[Uri]::new($env:AOM_GAME); Start-Process -FilePath $env:AOM_BROWSER -ArgumentList ('--app=' + $game.AbsoluteUri)"
    if not errorlevel 1 goto done
  )
)
start "" "%AOM_GAME%"
:done
popd
exit /b
