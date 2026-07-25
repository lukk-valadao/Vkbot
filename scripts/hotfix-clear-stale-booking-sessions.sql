-- Hotfix: Sanitização de sessões de agendamento abandonadas / travadas há mais de 1 hora
UPDATE sessions
SET fluxo_atual = NULL,
    etapa = 'menu',
    contexto = contexto - 'booking'
WHERE fluxo_atual = 'agendamento'
  AND updated_at < NOW() - INTERVAL '1 hour';
