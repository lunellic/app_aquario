-- Fecha por fora as funcoes que so os gatilhos do banco usam.
-- Elas rodam com o poder do dono (security definer) e estavam abertas para quem tivesse a chave
-- publica do app, mesmo sem login. Nem o celular nem o tablet chamam nenhuma delas.
-- Os gatilhos continuam iguais: quem executa e o dono das funcoes. Idempotente.
revoke all on function public.agendar_testes_pos_tpa(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.dias_de_tpa(uuid, date) from public, anon, authenticated;
revoke all on function public.proxima_junto_da_tpa(uuid, uuid, text, integer, time) from public, anon, authenticated;
revoke all on function public.recalcular_junto_da_tpa(uuid, uuid) from public, anon, authenticated;
revoke all on function public.registro_mudou_junto() from public, anon, authenticated;
revoke all on function public.routines_junto_da_tpa() from public, anon, authenticated;
revoke all on function public.tpa_feita_agenda_testes() from public, anon, authenticated;
revoke all on function public.tpa_mudou_junto() from public, anon, authenticated;
revoke all on function public.tpa_registrada_agenda_testes() from public, anon, authenticated;
revoke all on function public.troca_mudou_junto() from public, anon, authenticated;

-- Diario de erros do tablet: sem login ninguem grava nem le, e o app logado so insere.
revoke all on public.app_diagnosticos from anon, authenticated;
grant insert on public.app_diagnosticos to authenticated;
