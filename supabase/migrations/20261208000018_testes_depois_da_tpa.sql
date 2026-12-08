-- Testes no dia seguinte a TPA.
--
-- Rotina com depois_da_tpa = true e uma atividade de uma vez so (recorrencia 'unica') cuja data
-- (proxima_em) se marca sozinha: quando uma TPA e marcada como feita (registro de rotina do tipo
-- 'tpa') ou registrada (water_changes), a data dela vira o dia seguinte, no horario da rotina. A
-- regra mora no banco para valer igual no tablet (mesmo offline: roda quando ele sincroniza), no
-- celular e no registro de TPA. So anda para frente: corrigir uma TPA antiga nao puxa o teste para
-- tras. A TPA dos baiacus (outro aquario) nao conta. Idempotente.
alter table public.routines add column if not exists depois_da_tpa boolean not null default false;

create or replace function public.agendar_testes_pos_tpa(p_user uuid, p_quando timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.routines r
     set proxima_em = ((((p_quando at time zone 'America/Sao_Paulo')::date + 1) + coalesce(r.horario, time '19:00')) at time zone 'America/Sao_Paulo'),
         ativa = true,
         updated_at = now()
   where r.user_id = p_user
     and r.depois_da_tpa
     and r.deleted_at is null
     and coalesce(r.proxima_em, '-infinity'::timestamptz)
         < ((((p_quando at time zone 'America/Sao_Paulo')::date + 1) + coalesce(r.horario, time '19:00')) at time zone 'America/Sao_Paulo');
end $$;

create or replace function public.tpa_feita_agenda_testes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'feito' and new.deleted_at is null and exists (
    select 1 from public.routines r
     where r.id = new.routine_id and r.tipo = 'tpa' and coalesce(r.titulo, '') not ilike '%baiac%'
  ) then
    perform public.agendar_testes_pos_tpa(new.user_id, coalesce(new.feito_em, new.previsto_para));
  end if;
  return new;
end $$;

drop trigger if exists tpa_feita_agenda_testes on public.routine_logs;
create trigger tpa_feita_agenda_testes
  after insert or update of status, feito_em, deleted_at on public.routine_logs
  for each row execute function public.tpa_feita_agenda_testes();

create or replace function public.tpa_registrada_agenda_testes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is null then
    perform public.agendar_testes_pos_tpa(new.user_id, new.feita_em);
  end if;
  return new;
end $$;

drop trigger if exists tpa_registrada_agenda_testes on public.water_changes;
create trigger tpa_registrada_agenda_testes
  after insert on public.water_changes
  for each row execute function public.tpa_registrada_agenda_testes();
