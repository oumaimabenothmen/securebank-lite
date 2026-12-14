#!/usr/bin/env bash
# Déploiement continu "pull" et SÉCURISÉ :
#   1. vérifie que l'image :latest est SIGNÉE par le pipeline GitHub Actions du dépôt
#   2. récupère son empreinte (digest) exacte
#   3. déploie CETTE empreinte (et pas un tag modifiable)
#   4. annule automatiquement la mise à jour si les nouveaux pods ne démarrent pas
# Une image non signée, ou signée par quelqu'un d'autre, est REFUSÉE.
set -euo pipefail
export PATH="/usr/local/bin:/usr/bin:/bin:$PATH"
export KUBECONFIG="${KUBECONFIG:-$HOME/.kube/config}"

IMAGE=ghcr.io/oumaimabenothmen/securebank-lite
NS=securebank
IDENTITY='^https://github.com/oumaimabenothmen/securebank-lite/'
ISSUER=https://token.actions.githubusercontent.com

echo "[$(date '+%F %T')] 1) Vérification de la signature Cosign de $IMAGE:latest"
if ! OUT=$(docker run --rm ghcr.io/sigstore/cosign/cosign:latest verify "$IMAGE:latest" \
      --certificate-identity-regexp "$IDENTITY" \
      --certificate-oidc-issuer "$ISSUER" 2>/dev/null); then
  echo "❌ Signature absente ou invalide : DÉPLOIEMENT REFUSÉ"
  exit 1
fi

DIGEST=$(echo "$OUT" | python3 -c "import sys, json; print(json.load(sys.stdin)[0]['critical']['image']['docker-manifest-digest'])")
TARGET="$IMAGE@$DIGEST"
echo "   ✅ Signature valide — empreinte : $DIGEST"

CURRENT=$(kubectl -n "$NS" get deploy app -o jsonpath='{.spec.template.spec.containers[0].image}')
if [ "$CURRENT" = "$TARGET" ]; then
  echo "   Déjà à jour, rien à faire."
  exit 0
fi

echo "2) Déploiement de $TARGET"
kubectl -n "$NS" set image deploy/app app="$TARGET"
kubectl -n "$NS" annotate deploy/app kubernetes.io/change-cause="cosign-verified $DIGEST" --overwrite

if kubectl -n "$NS" rollout status deploy/app --timeout=180s; then
  echo "✅ Déploiement réussi"
else
  echo "❌ Les nouveaux pods ne démarrent pas : retour à la version précédente"
  kubectl -n "$NS" rollout undo deploy/app
  exit 1
fi
