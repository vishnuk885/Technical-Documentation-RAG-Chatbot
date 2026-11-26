@echo off
title DocuMind Frontend (Vite)
echo ========================================
echo  Starting React Frontend on port 5174
echo ========================================
cd /d "%~dp0frontend"
npm run dev
pause
