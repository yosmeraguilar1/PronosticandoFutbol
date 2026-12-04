#!/bin/bash
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js no está instalado. Descárgalo desde https://nodejs.org/"
  read -p "Presiona Enter para salir..."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "Instalando dependencias por primera vez..."
  npm install
fi

if [ ! -d "dist" ]; then
  echo "Compilando aplicación..."
  npm run build
fi

echo "Iniciando CuotaBase en http://localhost:3000 ..."
(sleep 2 && open "http://localhost:3000") &
NODE_ENV=production npx tsx server.ts
