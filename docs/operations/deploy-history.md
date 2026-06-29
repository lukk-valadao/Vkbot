# VKBot Deploy History

## 2026-06 Production Cycle

- Commit `ca778e0`: ajuste visual do PDF de periodo.
- Deploy cirurgico de API realizado sem reiniciar o bot.
- PDF validado por HTTP usando `x-api-key`.
- Commits de QR e visual promovidos ate `a474df7`.
- Branch `production` criada e publicada apontando para `a474df7`.
- GitHub Actions `Deploy VPS` confirmado com status `Success` no commit `a474df7`.
- Durante o polling inicial, a URL publica `http://204.216.140.213:8000/` ainda serviu temporariamente o bundle `/assets/index-DkK6Z2v-.js`.
- Em verificacao posterior, a mesma URL passou a servir `/assets/index-DVTmIp_G.js`.
- O usuario confirmou visualmente que o frontend publico ficou correto.

## Lessons Learned

- Distinguir com clareza ambiente local/privado e VPS publica antes de diagnosticar bundle publico.
- Validar bundle JS publico e `Last-Modified` depois do Actions, nao apenas no host local.
- Nao assumir que `Actions success` implica visibilidade imediata do novo bundle na borda publica.
- Manter um runbook claro para deploy seletivo por servico e para deploy oficial por `production`.
