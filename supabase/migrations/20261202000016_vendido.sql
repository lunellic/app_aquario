-- Habitante vendido: a venda lancada em Financas da baixa no aquario com status proprio, separado
-- de "removido" e "morto". Idempotente: recria a regra com o valor novo.
do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'public.livestock'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%status%'
  loop
    execute format('alter table public.livestock drop constraint %I', c);
  end loop;
end $$;
alter table public.livestock add constraint livestock_status_check check (status in ('ativo', 'removido', 'morto', 'vendido'));
