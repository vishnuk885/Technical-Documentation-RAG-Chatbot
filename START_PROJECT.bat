@echo off
setlocal
title DocuMind AI - Project Launcher

:menu
cls
echo ========================================
echo  DocuMind AI - RAG Chatbot
echo ========================================
echo  [1] Run the app
echo  [2] Open project in VS Code
echo  [3] Open project in Antigravity
echo  [4] Exit
echo ========================================
choice /c 1234 /n /m "Choose an option: "

if errorlevel 4 goto end
if errorlevel 3 goto antigravity
if errorlevel 2 goto vscode
if errorlevel 1 goto runapp

:vscode
where code >nul 2>nul
if errorlevel 1 (
  echo.
  echo VS Code command 'code' was not found. Install VS Code or add it to PATH.
  pause
  goto menu
)
start "" code "%~dp0."
goto menu

:antigravity
set "ANTIGRAVITY_EXE="
for %%P in ("%LOCALAPPDATA%\Programs\Antigravity\Antigravity.exe" "%LOCALAPPDATA%\Programs\Google Antigravity\Antigravity.exe" "%ProgramFiles%\Antigravity\Antigravity.exe") do (
  if not defined ANTIGRAVITY_EXE if exist "%%~P" set "ANTIGRAVITY_EXE=%%~P"
)
if defined ANTIGRAVITY_EXE (
  start "" "%ANTIGRAVITY_EXE%" "%~dp0."
  goto menu
)
where agy >nul 2>nul
if not errorlevel 1 (
  pushd "%~dp0"
  start "Antigravity" cmd /k agy
  popd
  goto menu
)
echo.
echo Antigravity was not found. Install the Antigravity IDE or CLI, then try again.
echo https://antigravity.google/download
pause
goto menu

:runapp
echo.
echo Starting Django and React together...
start "React Frontend" cmd /k ""%~dp0start_frontend.bat""
echo.
echo Wait for Vite to report its Local URL, then open that URL in your browser.
pause
goto menu

:end
endlocal
