#!/usr/bin/env bash
# Simule 3 attaques contre SecureBank pour déclencher les alertes Grafana (démo de soutenance).
# Usage : ./k8s/monitoring/simuler-attaques.sh 192.168.138.164
set -uo pipefail
[ $# -ge 1 ] || { echo "Usage : $0 <IP-de-la-VM>   (ex. : $0 192.168.138.164)"; exit 1; }
CIBLE="https://$1"
C="curl -sk -o /dev/null -w %{http_code}"

echo "=== Attaque 1 : accès au compte d'un autre client (IDOR) ==="
TOKEN=$(curl -sk -X POST "$CIBLE/login" -H "Content-Type: application/json" \
  -d '{"username":"sami","password":"sami2026"}' \
  | python3 -c "import sys, json; print(json.load(sys.stdin).get('token', ''))")
for compte in 1 2; do
  echo "  sami lit le compte $compte : HTTP $($C -H "Authorization: Bearer $TOKEN" "$CIBLE/accounts/$compte")"
done

echo "=== Attaque 2 : scan de vulnérabilités (pages sensibles) ==="
for page in .env .git/config admin wp-login.php phpmyadmin backup.zip config.php server-status \
            .aws/credentials api/v1/users debug actuator/health console db.sql .htaccess \
            login.php install.php web.config id_rsa dump.sql test.php shell.php upload; do
  printf "  /%-20s HTTP %s\n" "$page" "$($C "$CIBLE/$page")"
done

echo "=== Attaque 3 : force brute sur /login ==="
for i in $(seq 1 8); do
  CODE=$($C -X POST "$CIBLE/login" -H "Content-Type: application/json" \
    -d "{\"username\":\"admin\",\"password\":\"essai$i\"}")
  echo "  Essai $i : HTTP $CODE"
done

echo
echo "✅ Attaques simulées. Ouvrez Grafana : tableau 'SecureBank — Sécurité' et menu Alerting (≈ 1 min)."
echo "   Pour débloquer les connexions ensuite : kubectl -n securebank rollout restart deploy/app"
