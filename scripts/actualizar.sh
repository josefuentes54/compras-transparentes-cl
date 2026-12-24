#!/usr/bin/env bash
# Procesa y sube a R2 los años dados, uno por uno: scripts/actualizar.sh "2026 2025" [--forzar]
# Cada año queda completo antes de seguir con el próximo: si se corta, se retoma desde ahí.
# Necesita BUCKET (s3://nombre) y las credenciales de R2 en las variables AWS_*.
set -euo pipefail
anios=$1
forzar=${2:-}

aws configure set default.s3.max_concurrent_requests 40
bajar() { aws s3 cp --recursive --only-show-errors "$@"; }
subir() { aws s3 cp --recursive --only-show-errors --content-type application/json "$@"; }

for anio in $anios; do
  echo "::group::$anio"
  t=$(mktemp -d)
  mkdir -p "$t/datos/previo"
  # Con --recursive, lo que aún no existe no es un error, pero una falla de red sí.
  bajar "$BUCKET/estado/" "$t/datos/" --exclude "*" --include ids.json
  bajar "$BUCKET/estado/" "$t/datos/previo/" --exclude "*" --include catalogo.json
  bajar "$BUCKET/estado/$anio/" "$t/datos/estado/"
  bajar "$BUCKET/data/anual/" "$t/datos/previo/anual/"
  bajar "$BUCKET/data/nombres/" "$t/datos/previo/nombres/"
  # Sin los números fijos cambiarían todos los enlaces compartidos.
  test -s "$t/datos/ids.json"

  python3 scripts/actualizar_datos.py descargar "$t/datos" "$anio"
  if ! compgen -G "$t/datos/oc/*.zip" > /dev/null; then
    echo "$anio todavía no tiene archivos"
    echo "::endgroup::"
    continue
  fi
  python3 scripts/preparar_datos.py "$t/datos" "$t/salida"
  python3 scripts/actualizar_datos.py comparar "$t/datos" "$t/salida" "$t/envio" "$anio" $forzar

  aws s3 cp --only-show-errors "$t/datos/ids.json" "$BUCKET/estado/ids.json"
  # Si la subida se corta, la próxima vez se vuelve a enviar todo el año.
  aws s3 rm --only-show-errors "$BUCKET/estado/$anio/huellas.json"
  if [ -d "$t/envio/data" ]; then subir --content-encoding gzip "$t/envio/data" "$BUCKET/data/"; fi
  subir --content-encoding gzip "$t/envio/catalogo" "$BUCKET/data/"
  subir "$t/envio/catalogo" "$BUCKET/estado/"
  subir "$t/envio/estado" "$BUCKET/estado/$anio/"
  rm -rf "$t"
  echo "::endgroup::"
done
