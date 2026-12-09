#!/usr/bin/env bash
# Écrit l'état des services systemd du homelab dans host-status/services.json.
# Le backend lit ce fichier (monté en lecture seule) : le conteneur n'a jamais accès à systemd.
# Lancé toutes les 30 s par le timer deploy/systemd/homelab-status.timer.
set -euo pipefail

# "Nom affiché:unité systemd --user" : ajouter une ligne pour surveiller un nouveau service
SERVICES=(
    "Orca ADE server:orca-serve"
    "Hermes:hermes-gateway"
)

OUT_DIR="$(cd "$(dirname "$0")/.." && pwd)/host-status"
TMP_FILE="$OUT_DIR/.services.json.tmp"
mkdir -p "$OUT_DIR"

entries=()
for service in "${SERVICES[@]}"; do
    name="${service%%:*}"
    unit="${service#*:}"
    state="$(systemctl --user is-active "$unit" 2>/dev/null || true)"
    entries+=("{\"name\":\"$name\",\"unit\":\"$unit\",\"state\":\"${state:-unknown}\"}")
done

# Écriture atomique : le backend ne lit jamais un fichier à moitié écrit
printf '{"updatedAt":"%s","services":[%s]}\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$(IFS=,; echo "${entries[*]}")" > "$TMP_FILE"
mv "$TMP_FILE" "$OUT_DIR/services.json"
