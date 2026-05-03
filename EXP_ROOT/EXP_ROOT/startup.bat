@echo off
title EcoSort AI - System Startup
color 0A

echo ==========================================
echo    ECOSORT AI SYSTEM STARTUP
echo ==========================================
echo.

echo [1/3] Checking Ollama Status...
curl -s http://localhost:11434/api/tags > nul
if %errorlevel% neq 0 (
    echo [WARNING] Ollama is not running! Please start Ollama for LLM reasoning.
) else (
    echo [OK] Ollama is online.
)

echo [2/3] Starting FASTAPI Backend...
start "EcoSort-Backend" cmd /k "python main.py"

echo [3/3] Starting VITE Frontend...
start "EcoSort-Frontend" cmd /k "npm run dev"

echo.
echo ==========================================
echo    SYSTEM INITIALIZING
echo ==========================================
echo Waiting 5 seconds for services to spin up...
timeout /t 5 /nobreak > nul

echo Opening browser...
start http://localhost:5173

echo.
echo All processes started! Check individual windows for logs.
echo.
pause
