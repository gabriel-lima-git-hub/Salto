#!/usr/bin/env node
/**
 * Imprime a versão atual do WhatsApp Web (ex.: "2.3000.1234567890") no stdout.
 * Sem saída e exit 1 se falhar — o WAHA então usa a versão embutida.
 *
 * NOWEB anuncia uma versão pinada; quando o WhatsApp sobe a revisão, sessões
 * ficam presas em STARTING sem gerar QR (devlikeapro/waha#2191). Passar o
 * valor via WAHA_NOWEB_WA_VERSION (desde 2026.7.2) resolve sem bump de imagem.
 *
 * Fonte: https://waha.devlike.pro/docs/engines/noweb/
 */
const HEADERS = {
  "sec-fetch-site": "none",
  "user-agent":
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

async function main() {
  const response = await fetch("https://web.whatsapp.com/sw.js", {
    headers: HEADERS,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const text = await response.text();
  const match = text.match(/\\?"client_revision\\?":\s*(\d+)/);
  if (!match) {
    throw new Error("client_revision not found in sw.js");
  }
  console.log(`2.3000.${match[1]}`);
}

main().catch((err) => {
  console.error(`Could not fetch the latest WhatsApp Web version: ${err}`);
  process.exit(1);
});
