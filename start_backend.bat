@echo off
title DocuMind Backend (Django)
echo ========================================
echo  Starting Django Backend on port 8001
echo ========================================
cd /d "%~dp0backend"
if not exist "%~dp0.venv\Scripts\activate.bat" (
  echo Python environment not found at "%~dp0.venv".
  echo Create .venv in the project root and install requirements.txt.
  pause
  exit /b 1
)
call "%~dp0.venv\Scripts\activate.bat"
if errorlevel 1 exit /b 1
python manage.py migrate --noinput
if errorlevel 1 exit /b 1
python manage.py runserver 127.0.0.1:8001
pause
