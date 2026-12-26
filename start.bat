@echo off
setlocal
pushd "%~dp0" || exit /b 1
title Backtesting Studio
echo Starting Backtesting Studio...
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" launch.py
  goto done
)
py -3.12 -V >nul 2>&1
if not errorlevel 1 (
  py -3.12 launch.py
  goto done
)
python -V >nul 2>&1
if not errorlevel 1 (
  python launch.py
  goto done
)
echo Install Python 3.12 with Add Python to PATH enabled, then try again.
pause
popd
exit /b 1
:done
set "result=%errorlevel%"
if not "%result%"=="0" pause
popd
exit /b %result%
