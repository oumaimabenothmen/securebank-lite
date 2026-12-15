#!/usr/bin/env bash
# Installation de la supervision : Alloy (collecte) -> Loki (stockage) -> Grafana (tableaux + alertes)
set -euo pipefail
export PATH="/usr/local/bin:$PATH"
export KUBECONFIG="${KUBECONFIG:-$HOME/.kube/config}"
cd "$(dirname "$0")"
NS=monitoring

echo "1) Espace de noms (Pod Security : restricted)"
kubectl apply -f 00-namespace.yaml

echo "2) Mot de passe administrateur Grafana (aléatoire, stocké dans un Secret)"
if ! kubectl -n "$NS" get secret grafana-admin >/dev/null 2>&1; then
  kubectl -n "$NS" create secret generic grafana-admin --from-literal=password="$(openssl rand -base64 18)"
fi

echo "3) Configurations"
cm() { kubectl -n "$NS" create configmap "$1" "${@:2}" --dry-run=client -o yaml | kubectl apply -f -; }
cm loki-config                 --from-file=loki.yaml=config/loki.yaml
cm alloy-config                --from-file=config.alloy=config/config.alloy
cm grafana-datasources         --from-file=datasources.yaml=config/datasources.yaml
cm grafana-dashboards-provider --from-file=dashboards.yaml=config/dashboards-provider.yaml
cm grafana-alerting            --from-file=alert-rules.yaml=config/alert-rules.yaml
cm grafana-dashboards          --from-file=securebank-securite.json=config/securebank-securite.json

echo "4) Attente de Traefik"
until kubectl get crd middlewares.traefik.io >/dev/null 2>&1; do sleep 3; done

echo "5) Loki, Alloy, Grafana, NetworkPolicy"
kubectl apply -f .
# Les ConfigMaps ont pu changer : on redémarre pour les relire
kubectl -n "$NS" rollout restart deploy/loki deploy/alloy deploy/grafana

echo "6) Attente du démarrage (1 à 3 minutes au premier lancement)"
kubectl -n "$NS" rollout status deploy/loki --timeout=300s
kubectl -n "$NS" rollout status deploy/alloy --timeout=300s
kubectl -n "$NS" rollout status deploy/grafana --timeout=300s

IP=$(grep -E '^SITE_ADDRESS=' ../../.env 2>/dev/null | cut -d= -f2 || true)
PASS=$(kubectl -n "$NS" get secret grafana-admin -o jsonpath='{.data.password}' | base64 -d)
echo
echo "✅ Supervision prête"
echo "   URL          : https://${IP:-<IP-de-la-VM>}/grafana/"
echo "   Utilisateur  : admin"
echo "   Mot de passe : $PASS"
