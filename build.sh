#!/usr/bin/env bash
# Rigenera briscola-in-5.html. Richiede Node >= 22.18 e TypeScript (npm i -D typescript).
set -euo pipefail
npx tsc engine.ts --target es2022 --module es2022 --outDir build --ignoreConfig
sed 's/^export //' build/engine.js > build/core.js
{ cat head.html; echo '<script>'; cat build/core.js img.js bots.js ui.js; echo '</script></body></html>'; } > briscola-in-5.html
