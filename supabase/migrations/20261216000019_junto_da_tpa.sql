-- Rotinas "junto com a TPA": troca do carvao ativado (a cada 3 semanas) e limpeza das midias
-- (a cada 9 semanas, perto de 2 meses), sempre no dia de uma TPA.
--
-- Rotina com junto_da_tpa = true e recorrencia 'a_cada_n_semanas' (ou 'a_cada_n_dias'): a data dela
-- (proxima_em) e calculada pelo banco, nunca pelo app. Regra: a partir da ultima vez que ela foi
-- feita (ou pulada/adiada), conta o intervalo; a data e a primeira TPA do aquario nesse dia ou depois.
-- Se o dia da TPA mudar (outro dia da semana, uma TPA adiada, uma TPA pulada), a rotina vai junto.
-- Nunca feita: a primeira TPA de hoje em diante. Sem TPA nenhuma: a data do intervalo mesmo.
--
-- Mora no banco para valer igual no tablet (mesmo offline: o banco corrige quando ele sincroniza),
-- no celular e na agenda do Google. O app pode gravar a data que quiser: o gatilho a refaz.
-- A TPA dos baiacus (outro aquario) nao conta. Idempotente.
alter table public.routines add column if not exists junto_da_tpa boolean not null default false;

-- As proximas TPAs do aquario, a partir de um dia, como datas locais. Olha 6 semanas para frente.
create or replace function public.dias_de_tpa(p_user uuid, p_desde date)
returns setof date language sql stable security definer set search_path = public as $$
  with tpas as (
    select * from public.routines
     where user_id = p_user and tipo = 'tpa' and ativa and deleted_at is null
       and coalesce(titulo, '') not ilike '%baiac%'
  ), dias as (select (p_desde + n) as d from generate_series(0, 42) n)
  -- uma vez so (inclui a TPA adiada pelo app)
  select (t.proxima_em at time zone 'America/Sao_Paulo')::date
    from tpas t
   where t.recorrencia = 'unica' and t.proxima_em is not null
     and (t.proxima_em at time zone 'America/Sao_Paulo')::date >= p_desde
     and not exists (select 1 from public.routine_logs l
                      where l.routine_id = t.id and l.deleted_at is null and l.status in ('feito', 'pulado'))
  union
  -- todo dia / dias da semana, sem o dia que foi pulado ou adiado
  select x.d
    from tpas t cross join dias x
   where (t.recorrencia = 'diaria'
          or (t.recorrencia = 'dias_da_semana' and extract(isodow from x.d)::int = any (t.dias_semana)))
     and not exists (select 1 from public.routine_logs l
                      where l.routine_id = t.id and l.deleted_at is null and l.status = 'pulado'
                        and (l.previsto_para at time zone 'America/Sao_Paulo')::date = x.d)
  union
  -- a cada N dias / N semanas, contando da proxima data da propria TPA
  select x.d
    from tpas t cross join dias x
   where t.recorrencia in ('a_cada_n_dias', 'a_cada_n_semanas') and t.proxima_em is not null
     and x.d >= (t.proxima_em at time zone 'America/Sao_Paulo')::date
     and mod(x.d - (t.proxima_em at time zone 'America/Sao_Paulo')::date,
             coalesce(t.intervalo_n, 1) * case when t.recorrencia = 'a_cada_n_semanas' then 7 else 1 end) = 0
     and not exists (select 1 from public.routine_logs l
                      where l.routine_id = t.id and l.deleted_at is null and l.status = 'pulado'
                        and (l.previsto_para at time zone 'America/Sao_Paulo')::date = x.d)
$$;

-- A data de uma rotina junto_da_tpa.
create or replace function public.proxima_junto_da_tpa(p_id uuid, p_user uuid, p_recorrencia text, p_intervalo integer, p_horario time)
returns timestamptz language plpgsql stable security definer set search_path = public as $$
declare
  base date;
  alvo date;
  dia date;
begin
  select max((coalesce(l.feito_em, l.previsto_para) at time zone 'America/Sao_Paulo')::date) into base
    from public.routine_logs l
   where l.routine_id = p_id and l.deleted_at is null and l.status in ('feito', 'pulado');
  if base is null then
    alvo := (now() at time zone 'America/Sao_Paulo')::date;
  else
    alvo := base + coalesce(p_intervalo, 1) * case when p_recorrencia = 'a_cada_n_dias' then 1 else 7 end;
  end if;
  select min(d) into dia from public.dias_de_tpa(p_user, alvo) d;
  return (coalesce(dia, alvo) + coalesce(p_horario, time '19:00')) at time zone 'America/Sao_Paulo';
end $$;

-- Na propria rotina: qualquer gravacao (do app, do tablet, de um ajuste) sai com a data certa.
create or replace function public.routines_junto_da_tpa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.junto_da_tpa and new.deleted_at is null and new.recorrencia in ('a_cada_n_semanas', 'a_cada_n_dias') then
    new.proxima_em := public.proxima_junto_da_tpa(new.id, new.user_id, new.recorrencia, new.intervalo_n, new.horario);
  end if;
  return new;
end $$;

drop trigger if exists routines_junto_da_tpa on public.routines;
create trigger routines_junto_da_tpa
  before insert or update on public.routines
  for each row execute function public.routines_junto_da_tpa();

-- Refaz as datas das rotinas junto_da_tpa de um usuario (tocar a linha basta: o gatilho acima recalcula).
create or replace function public.recalcular_junto_da_tpa(p_user uuid, p_so uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.routines r
     set updated_at = now()
   where r.user_id = p_user and r.junto_da_tpa and r.deleted_at is null
     and (p_so is null or r.id = p_so)
     and r.proxima_em is distinct from public.proxima_junto_da_tpa(r.id, r.user_id, r.recorrencia, r.intervalo_n, r.horario);
end $$;

-- A TPA mudou (dia, horario, adiada, nova, apagada): as rotinas junto vao junto.
create or replace function public.tpa_mudou_junto() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  linha public.routines := coalesce(new, old);
begin
  if linha.tipo = 'tpa' or (tg_op = 'UPDATE' and old.tipo = 'tpa') then
    perform public.recalcular_junto_da_tpa(linha.user_id);
  end if;
  return null;
end $$;

drop trigger if exists tpa_mudou_junto on public.routines;
create trigger tpa_mudou_junto
  after insert or update or delete on public.routines
  for each row when (pg_trigger_depth() < 2)
  execute function public.tpa_mudou_junto();

-- Um registro (feito, pulado, adiado, desfeito) da propria rotina junto, ou de uma TPA.
create or replace function public.registro_mudou_junto() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r public.routines;
begin
  select * into r from public.routines where id = new.routine_id;
  if r.junto_da_tpa then
    perform public.recalcular_junto_da_tpa(new.user_id, r.id);
  elsif r.tipo = 'tpa' then
    perform public.recalcular_junto_da_tpa(new.user_id);
  end if;
  return null;
end $$;

drop trigger if exists registro_mudou_junto on public.routine_logs;
create trigger registro_mudou_junto
  after insert or update of status, feito_em, previsto_para, deleted_at on public.routine_logs
  for each row execute function public.registro_mudou_junto();
