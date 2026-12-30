@echo off
echo ============================================
echo   Waste2Wealth AI - Local Startup Launcher
echo ============================================
echo.
echo Starting FastAPI backend on http://localhost:8000 ...
start "Waste2Wealth Backend" cmd /k "cd /d %~dp0backend && pip install -r requirements.txt && uvicorn main:app --reload --port 8000"
echo Starting Vite React frontend on http://localhost:5173 ...
start "Waste2Wealth Frontend" cmd /k "cd /d %~dp0frontend && npm install && npm run dev"
echo.
echo Both servers launched in separate windows!
echo Open http://localhost:5173 in your browser.
