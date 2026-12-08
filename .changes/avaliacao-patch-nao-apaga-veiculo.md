---
impacto: nada_mudou
secao: corrigido
titulo: Edição de nome/WhatsApp na ficha não apaga dados da placa
---

No módulo **avaliacao**, salvar só o nome ou o WhatsApp na ficha deixava de sobrescrever o bloco do veículo (placa, marca, câmbio, cor etc.) com objeto vazio. Os dados trazidos pela consulta de placa e os copiados do agendamento passam a permanecer. O câmbio também passa a aceitar os aliases que a API Brasil usa além de `caixaCambio`.
