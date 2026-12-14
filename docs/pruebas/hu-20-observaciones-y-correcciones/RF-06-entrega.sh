#!/usr/bin/env bash
set -euo pipefail

# Verificación automatizada de HU-20 RF-06
npm run typecheck -w apps/api
npm test -w apps/api -- test/paradas-avisos.e2e-spec.ts
echo "✅ Verificación HU-20 RF-06 aprobada."
