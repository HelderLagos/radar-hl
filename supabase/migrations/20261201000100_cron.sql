-- Coleta diária: de 5 em 5 minutos entre 7h00 e 7h55 de Brasília (10h UTC, sem horário de verão).
-- Cada chamada continua de onde a anterior parou. O endereço e o token vêm do Vault.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'radar-coleta-diaria',
  '*/5 10 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'radar_url') || '/functions/v1/coletar',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-radar-token', (select decrypted_secret from vault.decrypted_secrets where name = 'radar_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 140000
  );
  $$
);
