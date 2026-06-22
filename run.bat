@echo off
echo ==============================================
echo    BigQuery Release Tracker Web Application
echo ==============================================
echo.
echo 1. Activating virtual environment...
if not exist "venv" (
    echo Error: Virtual environment 'venv' not found. Please create it first.
    pause
    exit /b
)

echo 2. Launching Flask server in the background...
start "" http://127.0.0.1:5000/

echo 3. Starting Python application...
venv\Scripts\python.exe app.py

pause
