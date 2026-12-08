---
impacto: capacidade_nova
secao: corrigido
titulo: QR do WhatsApp deixa de ficar preso em "Preparando o código…"
---

O contêiner WAHA (engine NOWEB) passa a aceitar `WAHA_NOWEB_WA_VERSION` — a revisão atual do WhatsApp Web. Sem ela, quando o WhatsApp sobe a revisão, a sessão ficava em `STARTING` sem gerar QR. No CI o e2e busca a revisão com `scripts/fetch-wa-version.js` antes de subir o WAHA; em VPS/local, preencha no `.env` com `node scripts/fetch-wa-version.js` e suba de novo o serviço `waha`.
