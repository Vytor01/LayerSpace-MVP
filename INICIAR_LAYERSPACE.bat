@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js nao foi encontrado. Instale o Node.js 26 LTS e tente novamente.
  echo https://nodejs.org/pt-br/download
  pause
  exit /b 1
)
echo Iniciando LayerSpace...
npm start
pause
