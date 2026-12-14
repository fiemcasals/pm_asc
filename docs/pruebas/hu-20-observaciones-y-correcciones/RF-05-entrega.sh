#!/usr/bin/env bash
set -euo pipefail

# Verificación de HU-20 RF-05: tests automatizados web y typecheck
npm run typecheck -w apps/web
npm test -w apps/web -- src/firmante/paradas-y-auditoria.test.ts
echo "✅ Verificación HU-20 RF-05 aprobada."
