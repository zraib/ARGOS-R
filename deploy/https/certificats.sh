#!/bin/sh
# ============================================================================
# ARGOS / IRIS — certificats HTTPS de la station (ADR 0031)
#
# Lancé par compose.https.yml avant le proxy, à chaque `docker compose up`.
# La station a sa propre autorité : un poste ou un téléphone l'installe UNE
# fois (https://<station>/api/station/iris-autorite.crt) et n'a plus aucun
# avertissement, même si l'adresse de la station change ensuite.
#
#   1. l'autorité est créée au premier passage, pour dix ans, et ne vaut que
#      pour les noms de la station et les réseaux privés : même volée, sa clé ne
#      permettrait pas d'imiter un site d'Internet ;
#   2. le certificat du serveur est signé par elle pour STATION_NAMES ; il est
#      gardé d'un démarrage à l'autre, et refait quand les noms changent ou
#      quand il lui reste moins de RENEW_DAYS jours ;
#   3. seul le certificat de l'autorité (public) sort du volume.
#
# Variables : STATION_NAMES  noms et adresses IP, séparés par des virgules ou
#                            des espaces (localhost est toujours ajouté) ;
#             PUBLIC_URL     son hôte est ajouté aussi.
# Commande  : etat  →  noms, échéance, empreinte de l'autorité ; ne change rien.
# ============================================================================
set -eu
umask 077

CA_DIR="${CA_DIR:-/ca}"
TLS_DIR="${TLS_DIR:-/tls}"
PUBLIC_DIR="${PUBLIC_DIR:-/public}"
CA_DAYS="${CA_DAYS:-3650}"
# Apple refuse un certificat de serveur de plus de 825 jours.
LEAF_DAYS="${LEAF_DAYS:-820}"
RENEW_DAYS="${RENEW_DAYS:-60}"

CA_KEY="$CA_DIR/autorite.key"
CA_CRT="$CA_DIR/autorite.crt"
LEAF_KEY="$TLS_DIR/station.key"
LEAF_CRT="$TLS_DIR/station.crt"
NAMES_FILE="$TLS_DIR/noms.txt"
PUBLIC_CRT="$PUBLIC_DIR/iris-autorite.crt"

die() { echo "ERREUR : $*" >&2; exit 1; }

print_state() {
  [ -f "$LEAF_CRT" ] && [ -f "$CA_CRT" ] || die "aucun certificat : docker compose up -d"
  echo "Certificat de la station"
  echo "  noms      : $(tr '\n' ' ' < "$NAMES_FILE")"
  echo "  expire le : $(openssl x509 -in "$LEAF_CRT" -noout -enddate | cut -d= -f2)"
  openssl x509 -in "$LEAF_CRT" -noout -checkend $((RENEW_DAYS * 86400)) > /dev/null \
    || echo "  ! à renouveler : docker compose restart certificats, puis docker compose restart proxy"
  echo "Autorité de la station (à installer une fois sur chaque poste)"
  echo "  expire le : $(openssl x509 -in "$CA_CRT" -noout -enddate | cut -d= -f2)"
  echo "  empreinte SHA-256 : $(openssl x509 -in "$CA_CRT" -noout -fingerprint -sha256 | cut -d= -f2)"
}

if [ "${1:-}" = etat ]; then print_state; exit 0; fi

# --- Noms demandés : un par ligne, triés, sans doublon ------------------------
is_ipv4() {
  echo "$1" | awk -F. 'NF != 4 { exit 1 } { for (i = 1; i <= 4; i++) if ($i !~ /^[0-9]+$/ || $i > 255) exit 1 }'
}
url_host="$(printf '%s' "${PUBLIC_URL:-}" | sed -e 's|^[a-zA-Z]*://||' -e 's|[/:].*$||')"
NAMES="$(printf '%s\n' "${STATION_NAMES:-}" "$url_host" localhost 127.0.0.1 \
  | tr ', ' '\n\n' | tr 'A-Z' 'a-z' | sed '/^$/d' | LC_ALL=C sort -u)"

SAN=""
PERMITTED="permitted;DNS:localhost,permitted;DNS:local"
PERMITTED="$PERMITTED,permitted;IP:127.0.0.0/255.0.0.0,permitted;IP:10.0.0.0/255.0.0.0"
PERMITTED="$PERMITTED,permitted;IP:172.16.0.0/255.240.0.0,permitted;IP:192.168.0.0/255.255.0.0"
set -f
OLD_IFS="$IFS"; IFS='
'
for name in $NAMES; do
  if is_ipv4 "$name"; then
    SAN="$SAN${SAN:+,}IP:$name"
    PERMITTED="$PERMITTED,permitted;IP:$name/255.255.255.255"
  elif echo "$name" | grep -Eq '^[0-9.]+$'; then
    die "adresse invalide dans STATION_NAMES : « $name »"
  elif echo "$name" | grep -Eq '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$'; then
    SAN="$SAN${SAN:+,}DNS:$name"
    PERMITTED="$PERMITTED,permitted;DNS:$name"
  else
    die "nom invalide dans STATION_NAMES : « $name » (lettres, chiffres, tirets et points ; adresses IPv4)"
  fi
done
IFS="$OLD_IFS"

mkdir -p "$CA_DIR" "$TLS_DIR" "$PUBLIC_DIR"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT INT TERM

# --- 1. L'autorité ------------------------------------------------------------
if [ ! -f "$CA_KEY" ] || [ ! -f "$CA_CRT" ]; then
  cat > "$WORK/ca.cnf" <<CNF
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
O = IRIS
CN = IRIS - autorite de la station $(openssl rand -hex 3)
[ext]
basicConstraints = critical,CA:TRUE,pathlen:0
keyUsage = critical,keyCertSign,cRLSign
subjectKeyIdentifier = hash
nameConstraints = critical,$PERMITTED
CNF
  openssl req -x509 -new -newkey rsa:3072 -nodes -sha256 -days "$CA_DAYS" -config "$WORK/ca.cnf" \
    -keyout "$WORK/ca.key" -out "$WORK/ca.crt" 2> "$WORK/err" || { cat "$WORK/err" >&2; die "création de l'autorité"; }
  cp "$WORK/ca.key" "$CA_KEY"
  cp "$WORK/ca.crt" "$CA_CRT"
  chmod 600 "$CA_KEY"
  echo "Autorité de la station créée."
fi
cp "$CA_CRT" "$PUBLIC_CRT"
chmod 755 "$PUBLIC_DIR"
chmod 644 "$PUBLIC_CRT"

# --- 2. Le certificat du serveur ----------------------------------------------
up_to_date() {
  [ -f "$LEAF_KEY" ] && [ -f "$LEAF_CRT" ] && [ -f "$NAMES_FILE" ] \
    && [ "$(cat "$NAMES_FILE")" = "$NAMES" ] \
    && openssl x509 -in "$LEAF_CRT" -noout -checkend $((RENEW_DAYS * 86400)) > /dev/null 2>&1 \
    && openssl verify -CAfile "$CA_CRT" "$LEAF_CRT" > /dev/null 2>&1
}
if up_to_date; then
  echo "Certificat de la station conservé."
else
  cat > "$WORK/leaf.ext" <<EXT
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature,keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = $SAN
EXT
  # 127 bits au hasard : deux certificats de la même autorité n'ont jamais le même numéro.
  serial="0x$(openssl rand -hex 16 | sed 's/^./7/')"
  { openssl req -new -newkey rsa:2048 -nodes -sha256 -subj "/O=IRIS/CN=IRIS station" -keyout "$WORK/leaf.key" -out "$WORK/leaf.csr" \
    && openssl x509 -req -in "$WORK/leaf.csr" -CA "$CA_CRT" -CAkey "$CA_KEY" -set_serial "$serial" -sha256 \
         -days "$LEAF_DAYS" -extfile "$WORK/leaf.ext" -out "$WORK/leaf.crt"; } 2> "$WORK/err" \
    || { cat "$WORK/err" >&2; die "signature du certificat"; }
  if ! openssl verify -CAfile "$CA_CRT" "$WORK/leaf.crt" > "$WORK/err" 2>&1; then
    cat "$WORK/err" >&2
    die "l'autorité de cette station ne couvre pas tous ces noms : $(echo "$NAMES" | tr '\n' ' ')
Elle ne vaut que pour localhost, les noms en .local, les réseaux privés et les noms donnés à sa création.
Pour la refaire avec ces noms : docker compose down, supprimer le volume « <projet>_station_ca », puis docker compose up -d.
Chaque poste devra alors installer la nouvelle autorité. Le certificat en service n'a pas été touché."
  fi
  cp "$WORK/leaf.key" "$LEAF_KEY"
  cp "$WORK/leaf.crt" "$LEAF_CRT"
  printf '%s\n' "$NAMES" > "$NAMES_FILE"
  echo "Certificat de la station établi."
fi
print_state
