@echo off
setlocal
title S-POMC Launcher

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

echo ==============================================
echo  S-POMC orbiting micro-collider digital twin
echo ==============================================
echo.

where python >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Python was not found on PATH.
  echo         Install Python 3.11+ and retry.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js/npm was not found on PATH.
  echo         Install Node.js 20+ and retry.
  pause
  exit /b 1
)

if not exist "%ROOT%\backend\api\app.py" (
  echo [ERROR] Could not find backend\api\app.py next to this script.
  pause
  exit /b 1
)

if not exist "%ROOT%\frontend\node_modules" (
  echo [setup] Installing frontend dependencies, this may take a few minutes...
  pushd "%ROOT%\frontend"
  call npm install
  if errorlevel 1 (
    popd
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
  popd
)

powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if not errorlevel 1 (
  echo [info] Port 8000 is already in use, assuming the API is running.
) else (
  echo [start] Backend API on http://127.0.0.1:8000
  start "S-POMC API" /D "%ROOT%" cmd /k python -m uvicorn backend.api.app:app --port 8000
)

echo [wait] Waiting for the API to become healthy...
powershell -NoProfile -Command "$ok=$false; for ($i=0; $i -lt 40; $i++) { try { $r = Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8000/api/health -TimeoutSec 2; if ($r.StatusCode -eq 200) { $ok=$true; break } } catch {}; Start-Sleep -Milliseconds 500 }; if ($ok) { exit 0 } else { exit 1 }"
if errorlevel 1 (
  echo [WARN] API did not answer within 20 seconds. Check the "S-POMC API" window.
) else (
  echo [ok] API healthy.
)

powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if not errorlevel 1 (
  echo [info] Port 5173 is already in use, assuming the frontend is running.
) else (
  echo [start] Frontend dev server on http://localhost:5173
  start "S-POMC Frontend" /D "%ROOT%\frontend" cmd /k npm run dev
)

echo [wait] Waiting for the frontend dev server...
powershell -NoProfile -Command "$ok=$false; for ($i=0; $i -lt 40; $i++) { try { $r = Invoke-WebRequest -UseBasicParsing http://localhost:5173/ -TimeoutSec 2; if ($r.StatusCode -eq 200) { $ok=$true; break } } catch {}; Start-Sleep -Milliseconds 500 }; if ($ok) { exit 0 } else { exit 1 }"
if errorlevel 1 (
  echo [WARN] Frontend did not answer within 20 seconds. Check the "S-POMC Frontend" window.
) else (
  echo [ok] Frontend ready.
  start "" "http://localhost:5173/master-control"
)

echo.
echo Use the "S-POMC API" and "S-POMC Frontend" windows to view logs
echo or press Ctrl+C to stop each service.
echo.
pause
endlocal
exit /b 0
