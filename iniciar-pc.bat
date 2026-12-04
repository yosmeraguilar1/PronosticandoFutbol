@echo off
title CuotaBase - Predictor de Futbol
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Node.js no esta instalado. Descargalo desde https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Instalando dependencias por primera vez...
  call npm install
)

if not exist "dist" (
  echo Compilando aplicacion...
  call npm run build
)

echo Iniciando CuotaBase en http://localhost:3000 ...
start "" "http://localhost:3000"
set NODE_ENV=production
call npx tsx server.ts
pause
