#!/bin/sh
# Abre a app com contas neste computador, em http://localhost:5280. Os dados ficam guardados de uma vez para a outra.
# "./abrir.sh parar" desliga-a sem apagar nada.
set -e
cd "$(dirname "$0")/servidor"
if ! docker info >/dev/null 2>&1; then
  echo "A ligar o Docker"
  open -a Docker
  until docker info >/dev/null 2>&1; do sleep 2; done
fi
if [ "$1" = parar ]; then docker compose --profile app stop; echo "Desligada. Os dados ficaram guardados."; exit; fi
echo "A preparar a app. Da primeira vez demora uns minutos."
docker compose --profile app up -d --build --wait
until curl -sf http://localhost:5280/saude >/dev/null; do sleep 1; done
echo "Pronta em http://localhost:5280"
[ "$1" = calada ] || open http://localhost:5280
