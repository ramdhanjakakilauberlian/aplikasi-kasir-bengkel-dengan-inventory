#!/bin/sh
# Rebuild erp-app/ from the ERP source (sistem-bengkel) with React served locally.
set -e
cd "$(dirname "$0")"
SRC=${1:-../sistem-bengkel}
NM=${2:-node_modules}
rm -rf erp-app && mkdir -p erp-app/vendor
cp -r "$SRC/index.html" "$SRC/antri.html" "$SRC/pantau.html" "$SRC/js" "$SRC/img" erp-app/
cp host/kb-host.js erp-app/kb-host.js
cp "$NM/react/umd/react.production.min.js" "$NM/react-dom/umd/react-dom.production.min.js" "$NM/htm/dist/htm.umd.js" erp-app/vendor/
sed -i \
  -e 's#https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js#vendor/react.production.min.js#' \
  -e 's#https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js#vendor/react-dom.production.min.js#' \
  -e 's#https://cdn.jsdelivr.net/npm/htm@3.1.1/dist/htm.umd.js#vendor/htm.umd.js#' erp-app/index.html
grep -q 'vendor/react.production' erp-app/index.html && grep -q 'vendor/htm' erp-app/index.html
echo "erp-app siap"
