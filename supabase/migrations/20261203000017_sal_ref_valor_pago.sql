-- Referencia do sal (o que a agua nova da TPA leva para o aquario) passa a ficar no banco, para o
-- Lucas atualizar pelo tablet ou pelo celular quando testar um lote novo. Antes estava fixa no codigo.
-- Valores a 1,025. E o valor pago por habitante, no cadastro. Idempotente.
alter table public.tank_config add column if not exists sal_ref_kh numeric;
alter table public.tank_config add column if not exists sal_ref_ca numeric;
alter table public.tank_config add column if not exists sal_ref_mg numeric;
alter table public.tank_config add column if not exists sal_ref_em date;
alter table public.livestock add column if not exists valor_pago numeric;

-- amostra do sal novo, testada em 03/12/2026 a 1,025 (kits Aquaforest). So preenche se estiver vazio:
-- depois disso quem manda e o que o Lucas editar no app.
update public.tank_config
   set sal_ref_kh = 7.6, sal_ref_ca = 365, sal_ref_mg = 1260, sal_ref_em = date '2026-12-03', updated_at = now()
 where sal_ref_kh is null and sal_ref_ca is null and sal_ref_mg is null;
