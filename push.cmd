@echo off
setlocal
set "site=%~dp0."
if "%~1"=="--preview" goto preview
set "message=%~1"
if "%message%"=="" set "message=Update Gatita News"
if not exist "%site%\.git" (
  git -C "%site%" init -b main || exit /b 1
  git -C "%site%" remote add origin https://github.com/gatitotech/news.git || exit /b 1
)
git -C "%site%" add -A || exit /b 1
git -C "%site%" diff --cached --check || exit /b 1
git -C "%site%" diff --cached --quiet && (echo No site changes to push. & exit /b 0)
git -C "%site%" commit -m "%message%" || exit /b 1
git -C "%site%" push -u origin main
exit /b %errorlevel%

:preview
git -C "%site%" add -n -A
exit /b %errorlevel%
