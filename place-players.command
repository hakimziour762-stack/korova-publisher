#!/bin/bash
cd "$(dirname "$0")"
echo
echo "Korova Publisher — place players/ a la racine"
echo
if command -v python3 >/dev/null 2>&1; then
  python3 place-players.py
else
  python place-players.py
fi
echo
read -r -p "Entree pour fermer..." _ || true
