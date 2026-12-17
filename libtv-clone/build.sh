#!/bin/sh
set -eu

# 构建产物：dist/ 即运行时根目录（零外部依赖，无需安装 node_modules）
rm -rf dist
mkdir -p dist
cp -R server dist/server
cp -R public dist/public
cp package.json dist/package.json
cp run.sh dist/run.sh
chmod 755 dist/run.sh

test -f dist/server/index.js
test -f dist/public/index.html
test -x dist/run.sh
echo "build ok"
