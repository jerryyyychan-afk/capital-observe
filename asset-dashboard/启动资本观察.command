#!/bin/bash
cd -- "$(dirname -- "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo '需要先安装 Node.js 24 或更新版本。'
  read -r -p '按回车关闭。'
  exit 1
fi
if [ ! -d node_modules ]; then
  echo '正在安装依赖…'
  npm ci || exit 1
fi
if [ ! -f dist/index.html ]; then
  npm run build || exit 1
fi
echo '启动后请打开 http://127.0.0.1:4317'
echo '关闭本窗口可停止网站，已保存数据不会丢失。'
npm start
