#!/bin/bash
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/opt/homebrew/opt/node@24/bin:$PATH"
node scripts/export-cloud.ts && open -R data/capital-cloud.json
read -r -p "按回车关闭…"
