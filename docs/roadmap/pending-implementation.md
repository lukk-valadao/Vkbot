# VKBot Pending Implementation

## Confirmed Follow-Ups

- Confirmar tecnicamente o bundle publico atual apos cada Actions.
- Adicionar validacao pos-deploy automatica para:
  - `/health`
  - bundle frontend
  - status dos containers
- Avaliar se o workflow atual reinicia o bot e qual e o risco real de QR novo.
- Criar protecao operacional para evitar deploy no host errado.
- Tratar ou ignorar mensagens `status@broadcast` se os logs confirmarem recorrencia.
- Garantir testes para troca de senha.
- Garantir testes para PDF de periodo.
- Manter separacao clara entre VKBot e Nexus.

## Probable Improvements

- Melhorar o workflow para deploy seletivo por servico, se possivel.
- Tornar a validacao publica do frontend parte obrigatoria do fluxo de liberacao.
- Registrar bundle, `ETag` e `Last-Modified` no fim do workflow para facilitar auditoria.
