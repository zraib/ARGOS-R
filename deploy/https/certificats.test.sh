#!/bin/sh
# ============================================================================
# ARGOS / IRIS — essais de certificats.sh
#
# Avec OpenSSL 3 (Linux, intégration continue) :
#   sh deploy/https/certificats.test.sh
# Ailleurs (le macOS livre LibreSSL), dans l'image que la station emploie :
#   docker run --rm -u 0 --entrypoint sh -v "$PWD/deploy/https:/t:ro" \
#     timescale/timescaledb-ha:pg16.15-ts2.30.0 /t/certificats.test.sh
#
# Rejoue ce que vit une station : première mise en route, redémarrage, adresse
# qui change, échéance proche, nom refusé, autorité limitée à ses noms.
# ============================================================================
set -u
case "$(openssl version)" in
  OpenSSL\ 3*) ;;
  *) echo "OpenSSL 3 requis (ici : $(openssl version)) — voir l'en-tête pour lancer les essais dans l'image." >&2; exit 2 ;;
esac
HERE="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT INT TERM
FAILED=0
COUNT=0

# run <noms> [commande] : le script dans un dossier d'essai ; sortie dans $TMP/out.
run() {
  CA_DIR="$TMP/ca" TLS_DIR="$TMP/tls" PUBLIC_DIR="$TMP/public" STATION_NAMES="$1" PUBLIC_URL="${URL:-}" LEAF_DAYS="${DAYS:-820}" \
    sh "$HERE/certificats.sh" ${2:-} > "$TMP/out" 2>&1
}
check() {
  COUNT=$((COUNT + 1))
  if eval "$2"; then echo "ok   $1"; else echo "ÉCHEC $1"; sed 's/^/       /' "$TMP/out"; FAILED=$((FAILED + 1)); fi
}
fp() { openssl x509 -in "$1" -noout -fingerprint -sha256; }
# trusted <nom|ip> <valeur> : le poste qui a installé l'autorité accepte-t-il ce nom ?
trusted() { openssl verify -CAfile "$TMP/public/iris-autorite.crt" -purpose sslserver "-verify_$1" "$2" "$TMP/tls/station.crt" > "$TMP/verify" 2>&1; }

run "iris, 192.168.1.20"
check "première mise en route : réussit" "[ $? -eq 0 ]"
check "le nom de la station est reconnu" "trusted hostname iris"
check "l'adresse de la station est reconnue" "trusted ip 192.168.1.20"
check "localhost est toujours reconnu" "trusted hostname localhost && trusted ip 127.0.0.1"
check "un autre nom n'est pas reconnu" "! trusted hostname autre"
check "la clé de l'autorité n'est lisible que par son propriétaire" "ls -l '$TMP/ca/autorite.key' | grep -q '^-rw-------'"
check "le dossier public ne contient que le certificat de l'autorité" "[ \"\$(ls '$TMP/public')\" = iris-autorite.crt ] && ! grep -q PRIVATE '$TMP/public/iris-autorite.crt'"
check "le proxy ne reçoit pas la clé de l'autorité" "[ ! -e '$TMP/tls/autorite.key' ]"

CA1="$(fp "$TMP/public/iris-autorite.crt")"; LEAF1="$(fp "$TMP/tls/station.crt")"
run "192.168.1.20 iris"
check "redémarrage : même certificat (l'ordre des noms ne compte pas)" "[ \"\$(fp '$TMP/tls/station.crt')\" = \"$LEAF1\" ]"

run "iris,192.168.1.77"
check "adresse changée : nouveau certificat pour la nouvelle adresse" "trusted ip 192.168.1.77 && ! trusted ip 192.168.1.20"
check "adresse changée : même autorité, les postes n'ont rien à refaire" "[ \"\$(fp '$TMP/public/iris-autorite.crt')\" = \"$CA1\" ]"

URL="https://10.0.0.5:8443/"; run "iris"; URL=""
check "l'adresse de PUBLIC_URL est ajoutée d'elle-même" "trusted ip 10.0.0.5"

DAYS=30; run "iris,poste2.local"; DAYS=""
LEAF2="$(fp "$TMP/tls/station.crt")"
run "iris,poste2.local"
check "échéance proche : certificat renouvelé" "[ \"\$(fp '$TMP/tls/station.crt')\" != \"$LEAF2\" ] && trusted hostname poste2.local"

LEAF3="$(fp "$TMP/tls/station.crt")"
run "exemple.com"
check "nom étranger à l'autorité : refusé, et dit" "[ $? -ne 0 ] && grep -q 'station_ca' '$TMP/out'"
check "nom refusé : le certificat en service reste en place" "[ \"\$(fp '$TMP/tls/station.crt')\" = \"$LEAF3\" ]"
run 'iris;rm -rf /'
check "nom mal formé : refusé" "[ $? -ne 0 ] && grep -qi 'invalide' '$TMP/out'"
run "300.1.2.3"
check "adresse impossible : refusée" "[ $? -ne 0 ] && grep -qi 'invalide' '$TMP/out'"

run "iris" etat
check "état : noms, échéance et empreinte de l'autorité" "grep -q 'iris' '$TMP/out' && grep -qi 'expire' '$TMP/out' && grep -q \"${CA1#*=}\" '$TMP/out'"

# L'autorité volée ne permettrait pas de se faire passer pour un site d'Internet.
openssl req -new -newkey rsa:2048 -nodes -keyout "$TMP/x.key" -subj "/CN=banque.example.com" -out "$TMP/x.csr" 2>/dev/null
printf 'subjectAltName=DNS:banque.example.com\n' > "$TMP/x.ext"
openssl x509 -req -in "$TMP/x.csr" -CA "$TMP/ca/autorite.crt" -CAkey "$TMP/ca/autorite.key" -CAcreateserial -days 30 -extfile "$TMP/x.ext" -out "$TMP/x.crt" 2>/dev/null
check "l'autorité ne vaut pas pour un site d'Internet" "! openssl verify -CAfile '$TMP/public/iris-autorite.crt' '$TMP/x.crt' > '$TMP/out' 2>&1"

# Un domaine de l'organisme, donné dès le départ, entre dans l'autorité.
rm -rf "$TMP/ca" "$TMP/tls" "$TMP/public"
run "iris.organisme.ma"
check "domaine de l'organisme donné à la création : reconnu" "[ $? -eq 0 ] && trusted hostname iris.organisme.ma"

echo
[ "$FAILED" -eq 0 ] && echo "$COUNT essais, tous réussis" || { echo "$FAILED échec(s) sur $COUNT"; exit 1; }
