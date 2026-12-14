#!/usr/bin/env bash
# Installation initiale de SecureBank Lite sur k3s (à lancer une seule fois).
set -euo pipefail
export PATH="/usr/local/bin:$PATH"
export KUBECONFIG="${KUBECONFIG:-$HOME/.kube/config}"

cd "$(dirname "$0")/.."
NS=securebank

[ -f .env ] || { echo "❌ Fichier .env introuvable dans $(pwd)"; exit 1; }

echo "1) Espace de noms (Pod Security : restricted)"
kubectl apply -f k8s/00-namespace.yaml

echo "2) Secrets (depuis .env, jamais écrits dans Git)"
kubectl -n "$NS" create secret generic securebank-env --from-env-file=.env \
  --dry-run=client -o yaml | kubectl apply -f -

echo "3) Script d'initialisation de la base (depuis db/init.sql)"
kubectl -n "$NS" create configmap db-init --from-file=init.sql=db/init.sql \
  --dry-run=client -o yaml | kubectl apply -f -

echo "   Attente de Traefik (installé par k3s au démarrage)"
until kubectl get crd middlewares.traefik.io >/dev/null 2>&1; do sleep 3; done
kubectl wait --for condition=established crd/middlewares.traefik.io --timeout=120s

echo "4) Ressources (base, appli, ingress, NetworkPolicy)"
kubectl apply -k k8s/

echo "5) Attente de la base de données"
kubectl -n "$NS" rollout status statefulset/db --timeout=180s

echo "6) Déploiement de l'image SIGNÉE (remplace le tag :latest du fichier YAML)"
"$(dirname "$0")/deploy.sh"

echo "✅ Installation terminée"
