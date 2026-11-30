@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
chcp 65001 >nul

echo.
echo === GADTAC deploy ===
echo.

echo [1/4] Building site...
call npm run build
if errorlevel 1 goto :fail
if not exist "dist\index.html" (
  echo Build did not produce dist\index.html
  goto :fail
)
copy /Y "dist\index.html" "dist\404.html" >nul

echo.
echo [2/4] Updating Firebase hosting and Firestore rules...
call npx firebase deploy --only hosting,firestore:rules
if errorlevel 1 goto :fail

echo.
echo [3/4] Pushing source to GitHub...
git add -A -- .
git reset -q -- .firebase build dist 2>nul
git diff --cached --quiet
if errorlevel 1 (
  git commit -m "Deploy GADTAC"
  if errorlevel 1 goto :fail
) else (
  echo No source changes to commit.
)

git push origin HEAD
if errorlevel 1 goto :fail

for /f %%S in ('git rev-parse HEAD') do set SHA=%%S
echo.
echo [4/4] Waiting for GitHub Pages (%SHA%)...

where gh >nul 2>&1
if errorlevel 1 (
  echo gh CLI is missing. Check https://github.com/gadtac/gadtac.github.io/actions
  goto :open
)

set RUN_ID=
for /L %%N in (1,1,18) do (
  if "!RUN_ID!"=="" (
    timeout /t 4 /nobreak >nul
    for /f "usebackq delims=" %%I in (`gh run list --workflow "Deploy to GitHub Pages" --commit %SHA% --json databaseId --jq ".[0].databaseId // empty"`) do set RUN_ID=%%I
  )
)

if "!RUN_ID!"=="" (
  echo Could not find the GitHub Actions run.
  goto :fail
)

echo Watching run !RUN_ID! ...
gh run watch !RUN_ID! --exit-status
if errorlevel 1 (
  echo GitHub Pages workflow failed.
  gh run view !RUN_ID! --log-failed
  goto :fail
)

echo Checking that gadtac.github.io is serving this commit...
set OK=0
for /L %%N in (1,1,24) do (
  if !OK! EQU 0 (
    timeout /t 5 /nobreak >nul
    for /f "usebackq delims=" %%L in (`curl.exe -sS -H "Cache-Control: no-cache" "https://gadtac.github.io/deploy.txt?t=!RANDOM!%%N"`) do (
      if "%%L"=="%SHA%" set OK=1
    )
    if !OK! EQU 0 echo   not live yet, retrying...
  )
)

if !OK! EQU 0 (
  echo Deploy finished, but the GitHub cache is still old.
  echo Hard-refresh https://gadtac.github.io/login with Ctrl+Shift+R
  goto :open
)

echo Live site matches %SHA%.

:open
start "" "https://gadtac.github.io/login?v=%SHA%"
echo.
echo Done.
exit /b 0

:fail
echo.
echo Deploy failed.
exit /b 1
