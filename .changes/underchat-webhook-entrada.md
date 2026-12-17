---
impacto: capacidade_nova
secao: adicionado
titulo: Webhook da Underchat grava cada evento recebido
---

Em **Webhooks › Underchat** o gestor cria o endereço, cola o segredo da Underchat e vê a lista dos eventos que chegaram. A URL pública é `/api/v1/webhooks/underchat/<token>` no domínio da instalação. Cada evento assinado vira um registro; reentrega do mesmo id não duplica. Esta etapa não cria contato nem lead.
