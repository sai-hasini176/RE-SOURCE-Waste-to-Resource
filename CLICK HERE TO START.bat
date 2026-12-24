@echo off
title RE:SOURCE starter
cd /d "%~dp0"

where npm >nul 2>nul || (echo Node.js is not installed. Install Node 22 or newer from nodejs.org, then run this again. & pause & exit /b 1)
node -e "process.exit(+process.versions.node.split('.')[0]<22?1:0)" || (echo Your Node.js is too old. Install Node 22 or newer, then run this again. & pause & exit /b 1)
if not exist ".env" (echo The .env file is missing. Copy your .env into this folder, next to this file. & pause & exit /b 1)

powershell -NoProfile -Command "try { Invoke-WebRequest http://localhost:5173 -UseBasicParsing -TimeoutSec 2 | Out-Null; exit 0 } catch { exit 1 }"
if not errorlevel 1 (start "" http://localhost:5173 & exit /b 0)

for %%D in (server client) do if not exist "%%D\node_modules\.package-lock.json" (
  echo First run: installing %%D. This needs internet and can take a few minutes.
  pushd %%D
  call npm ci || (echo Install failed. Read the message above. & pause & exit /b 1)
  popd
)

start "RE:SOURCE server - keep open" /D "%~dp0server" cmd /k npm run dev
start "RE:SOURCE website - keep open" /D "%~dp0client" cmd /k npm run dev -- --strictPort

echo Starting RE:SOURCE...
powershell -NoProfile -Command "foreach ($i in 1..60) { try { Invoke-WebRequest http://localhost:5173/api/categories -UseBasicParsing -TimeoutSec 2 | Out-Null; exit 0 } catch { Start-Sleep 1 } }; exit 1"
if errorlevel 1 (echo The app did not start. Check the server window for the error. & pause & exit /b 1)
start "" http://localhost:5173
