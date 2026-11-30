@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === GADTAC deploy ===
echo.

echo [1/3] Building site...
call npm run build
if errorlevel 1 goto :fail

echo.
echo [2/3] Updating Firebase hosting and Firestore rules...
call npx firebase deploy --only hosting,firestore:rules
if errorlevel 1 goto :fail

echo.
echo [3/3] Pushing to GitHub Pages...
git add -A
git diff --cached --quiet
if errorlevel 1 (
  git commit -m "Deploy GADTAC"
  if errorlevel 1 goto :fail
) else (
  echo No new files to commit.
)
git push origin HEAD
if errorlevel 1 goto :fail

echo.
echo Done. Firebase is live, and GitHub Pages will update from this push.
exit /b 0

:fail
echo.
echo Deploy failed.
exit /b 1
