-- Coleta automática: chama a função "sensores" de 30 em 30 minutos, com ou sem visitas no site.
-- Troque SEU-PROJETO pelo ID do seu projeto Supabase e SUA-CHAVE-ANON pela chave pública (anon).
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'coleta-sensores',
  '*/30 * * * *',
  $$
  select net.http_post(
    url := 'https://SEU-PROJETO.supabase.co/functions/v1/sensores',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer SUA-CHAVE-ANON'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Para desligar a coleta automática:
-- select cron.unschedule('coleta-sensores');
