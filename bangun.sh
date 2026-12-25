#!/bin/sh
# Builds the ERP app (erp-app/) for both installers from sistem-bengkel/, with React served locally.
set -e
cd "$(dirname "$0")"
npm install --no-save --prefix .build react@18.3.1 react-dom@18.3.1 htm@3.1.1 >/dev/null
sh pasang-erp/bangun.sh ../sistem-bengkel ../.build/node_modules
rm -rf pasang-erp-python/erp-app && cp -r pasang-erp/erp-app pasang-erp-python/erp-app
echo "erp-app siap di pasang-erp/ dan pasang-erp-python/"
