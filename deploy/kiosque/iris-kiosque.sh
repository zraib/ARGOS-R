#!/usr/bin/env bash
# ============================================================================
# IRIS — ouvrir la plateforme en plein écran (macOS et Linux)
#
#   ./iris-kiosque.sh                          http://localhost
#   ./iris-kiosque.sh https://192.168.1.20     l'adresse de la station
#   ./iris-kiosque.sh --verrouille <adresse>   kiosque strict : ni F11 ni Échap
#                                              n'en sortent (Cmd+Q ou Alt+F4)
#
# Le navigateur tourne dans son propre profil (~/.iris-kiosque) : il s'ouvre en
# plein écran même si un autre Chrome est déjà ouvert, et garde la langue et le
# thème du poste d'une ouverture à l'autre.
# ============================================================================
set -euo pipefail

verrouille=0
adresse="http://localhost"
for arg in "$@"; do
  case "$arg" in
    --verrouille) verrouille=1 ;;
    http://* | https://*) adresse="$arg" ;;
    *) echo "Argument inconnu : $arg (attendu : une adresse http(s):// ou --verrouille)" >&2; exit 2 ;;
  esac
done

navigateur=""
for candidat in \
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" \
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" \
  google-chrome google-chrome-stable microsoft-edge chromium chromium-browser; do
  if [ -x "$candidat" ] || command -v "$candidat" > /dev/null 2>&1; then navigateur="$candidat"; break; fi
done
if [ -z "$navigateur" ]; then
  echo "Aucun navigateur trouvé : installez Google Chrome ou Microsoft Edge." >&2
  exit 1
fi

options=(--user-data-dir="$HOME/.iris-kiosque" --no-first-run --no-default-browser-check --autoplay-policy=no-user-gesture-required)
if [ "$verrouille" = 1 ]; then options+=(--kiosk "$adresse"); else options+=(--start-fullscreen --app="$adresse"); fi
exec "$navigateur" "${options[@]}"
