-- Agendamentos do notifier (aplicado pelo workflow de backend, que troca __FUNCTIONS_URL__ e __CRON_SECRET__).
-- A cada 5 minutos: rotinas atrasadas e alertas criticos. Domingo 10h de Brasilia (13h UTC): e-mail semanal.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobname) from cron.job where jobname in ('luluco_tick', 'luluco_weekly', 'luluco_backup', 'luluco_cleanerson', 'luluco_agenda');

select cron.schedule('luluco_tick', '*/5 * * * *', $job$
  select net.http_post(
    url := '__FUNCTIONS_URL__/notifier',
    headers := '{"Content-Type":"application/json","x-cron-secret":"__CRON_SECRET__"}'::jsonb,
    body := '{"mode":"tick"}'::jsonb,
    timeout_milliseconds := 20000);
$job$);

select cron.schedule('luluco_weekly', '0 13 * * 0', $job$
  select net.http_post(
    url := '__FUNCTIONS_URL__/notifier',
    headers := '{"Content-Type":"application/json","x-cron-secret":"__CRON_SECRET__"}'::jsonb,
    body := '{"mode":"weekly"}'::jsonb,
    timeout_milliseconds := 60000);
$job$);

-- Todo dia 03:17 de Brasilia (06:17 UTC): backup de todos os dados por e-mail.
select cron.schedule('luluco_backup', '17 6 * * *', $job$
  select net.http_post(
    url := '__FUNCTIONS_URL__/notifier',
    headers := '{"Content-Type":"application/json","x-cron-secret":"__CRON_SECRET__"}'::jsonb,
    body := '{"mode":"backup"}'::jsonb,
    timeout_milliseconds := 60000);
$job$);

-- Todo dia 17h07 de Brasilia (20h07 UTC): checagem diaria do Cleanerson (fala sozinho so se tiver assunto).
select cron.schedule('luluco_cleanerson', '7 20 * * *', $job$
  select net.http_post(
    url := '__FUNCTIONS_URL__/assistant',
    headers := '{"Content-Type":"application/json","x-cron-secret":"__CRON_SECRET__"}'::jsonb,
    body := '{"mode":"diaria"}'::jsonb,
    timeout_milliseconds := 120000);
$job$);

-- Google Agenda: a cada 5 minutos, mas so chama se algo mudou no app nos ultimos 6. Uma vez por hora (aos 2 e poucos
-- minutos) roda sempre, para virar o dia e marcar o que atrasou.
select cron.schedule('luluco_agenda', '2-59/5 * * * *', $job$
  select net.http_post(
    url := '__FUNCTIONS_URL__/agenda',
    headers := '{"Content-Type":"application/json","x-cron-secret":"__CRON_SECRET__"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
  where extract(minute from now()) < 5
     or exists (select 1 from public.routines where synced_at > now() - interval '6 minutes')
     or exists (select 1 from public.routine_logs where synced_at > now() - interval '6 minutes')
     or exists (select 1 from public.water_tests where synced_at > now() - interval '6 minutes')
     or exists (select 1 from public.water_changes where synced_at > now() - interval '6 minutes')
     or exists (select 1 from public.products where synced_at > now() - interval '6 minutes')
     or exists (select 1 from public.param_ranges where synced_at > now() - interval '6 minutes')
     or exists (select 1 from public.health_cases where synced_at > now() - interval '6 minutes');
$job$);
