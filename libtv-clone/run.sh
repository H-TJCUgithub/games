#!/bin/sh
set -eu

# 前台启动单个 Node 进程，监听 PORT（默认 8000）
exec node server/index.js
