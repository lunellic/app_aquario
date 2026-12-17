-- Rotina "junto com a TPA" passa a contar TPAs, e nao semanas.
--
-- Pedido do Lucas (17/12/2026): carvao na quarta TPA depois da ultima troca, midias na oitava. Contar
-- semanas quase dava no mesmo, mas a TPA dele muda de dia: com a troca numa quinta, quatro semanas
-- depois tambem e quinta, e a primeira TPA dali em diante ja seria a quinta TPA.
--
-- Regra, para junto_da_tpa com recorrencia 'a_cada_n_semanas' (intervalo_n = quantas TPAs): contam
-- as TPAs ja feitas depois da ultima vez em que a rotina foi feita (ou pulada/adiada), e as que
-- faltam saem da agenda de TPA. TPA pulada nao conta, TPA extra registrada conta. Chegou na ultima,
-- a data fica nela ate a rotina ser resolvida. O dia vira as 6h, como nos apps: TPA de madrugada e
-- do dia anterior. A TPA dos baiacus nao conta. Idempotente, e roda depois da 19.

-- Mesma funcao da 19, olhando 400 dias para frente (oito TPAs nao cabem em seis semanas).
create or replace function public.dias_de_tpa(p_user uuid, p_desde date)
returns setof date language sql stable security definer set search_path = public as $$
  with tpas as (
    select * from public.routines
     where user_id = p_user and tipo = 'tpa' and ativa and deleted_at is null
       and coalesce(titulo, '') not ilike '%baiac%'
  ), dias as (select (p_desde + n) as d from generate_series(0, 400) n)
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

-- Dias em que houve TPA do aquario principal depois de p_depois: marcada na rotina ou registrada.
create or replace function public.tpas_feitas(p_user uuid, p_depois date)
returns setof date language sql stable security definer set search_path = public as $$
  select d from (
    select ((coalesce(l.feito_em, l.previsto_para) at time zone 'America/Sao_Paulo') - interval '6 hours')::date as d
      from public.routine_logs l join public.routines r on r.id = l.routine_id
     where l.user_id = p_user and l.deleted_at is null and l.status = 'feito'
       and r.tipo = 'tpa' and coalesce(r.titulo, '') not ilike '%baiac%'
    union
    select ((w.feita_em at time zone 'America/Sao_Paulo') - interval '6 hours')::date
      from public.water_changes w
     where w.user_id = p_user and w.deleted_at is null
  ) x where d > p_depois
$$;

create or replace function public.proxima_junto_da_tpa(p_id uuid, p_user uuid, p_recorrencia text, p_intervalo integer, p_horario time)
returns timestamptz language plpgsql stable security definer set search_path = public as $$
declare
  hoje date := ((now() at time zone 'America/Sao_Paulo') - interval '6 hours')::date;
  n integer := greatest(coalesce(p_intervalo, 1), 1);
  base date;
  alvo date;
  dia date;
  feitas date[];
begin
  select max(case when l.feito_em is null then (l.previsto_para at time zone 'America/Sao_Paulo')::date
                  else ((l.feito_em at time zone 'America/Sao_Paulo') - interval '6 hours')::date end) into base
    from public.routine_logs l
   where l.routine_id = p_id and l.deleted_at is null and l.status in ('feito', 'pulado');

  if base is null or p_recorrencia = 'a_cada_n_dias' then
    -- nunca feita: a primeira TPA de hoje em diante. Em dias: a primeira TPA depois do intervalo
    alvo := coalesce(base + n, hoje);
    select min(d) into dia from public.dias_de_tpa(p_user, alvo) d;
  else
    alvo := base + 7 * n;
    select coalesce(array_agg(d order by d), '{}') into feitas from public.tpas_feitas(p_user, base) d;
    if cardinality(feitas) >= n then
      dia := feitas[n];
    else
      select d into dia from public.dias_de_tpa(p_user, greatest(base + 1, hoje)) d
       where d <> all (feitas)
         -- a TPA prevista para esse dia ja foi feita em outro (atrasada): nao conta de novo
         and not exists (select 1 from public.routine_logs l join public.routines r on r.id = l.routine_id
                          where l.user_id = p_user and l.deleted_at is null and l.status = 'feito' and r.tipo = 'tpa'
                            and coalesce(r.titulo, '') not ilike '%baiac%'
                            and (l.previsto_para at time zone 'America/Sao_Paulo')::date = d)
       order by d offset n - cardinality(feitas) - 1 limit 1;
    end if;
  end if;
  return (coalesce(dia, alvo) + coalesce(p_horario, time '19:00')) at time zone 'America/Sao_Paulo';
end $$;

-- TPA registrada, corrigida ou apagada tambem muda a conta (a 19 so olhava a rotina e os registros dela).
create or replace function public.troca_mudou_junto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.recalcular_junto_da_tpa(new.user_id);
  return null;
end $$;

drop trigger if exists troca_mudou_junto on public.water_changes;
create trigger troca_mudou_junto
  after insert or update of feita_em, deleted_at on public.water_changes
  for each row execute function public.troca_mudou_junto();

-- So os gatilhos usam.
revoke all on function public.tpas_feitas(uuid, date) from public, anon, authenticated;
