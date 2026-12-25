// Roda a mao, pelo GitHub Actions (.github/workflows/agenda.yml), a mesma sincronizacao da Edge Function
// `agenda`. No dia a dia quem roda e o Supabase: o GitHub so executava o cron de 15 minutos umas 4 vezes por dia.
// O repositorio e publico e o log tambem: aqui so se imprime contagem, nunca nome, e-mail ou id.
import { sincronizarAgenda } from "../../supabase/functions/_shared/agenda/sincronizar.ts";

const sa = JSON.parse(Deno.env.get("GDRIVE_SA_JSON") ?? "null");
const tokenSupabase = Deno.env.get("SUPABASE_ACCESS_TOKEN");
const projeto = Deno.env.get("PROJECT_REF");
const agendaId = Deno.env.get("AGENDA_ID");
if (!sa || !tokenSupabase || !projeto || !agendaId) {
  console.log("::warning::Faltam GDRIVE_SA_JSON, SUPABASE_ACCESS_TOKEN, PROJECT_REF ou AGENDA_ID. Nada sincronizado.");
  Deno.exit(0);
}

async function sql(query: string): Promise<any[]> {
  const r = await fetch(`https://api.supabase.com/v1/projects/${projeto}/database/query`, {
    method: "POST", headers: { Authorization: `Bearer ${tokenSupabase}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!r.ok) throw new Error(`Supabase: HTTP ${r.status}`);
  return await r.json();
}

const [dados] = await sql(`select
  (select coalesce(json_agg(r), '[]') from public.routines r where r.deleted_at is null) as rotinas,
  (select coalesce(json_agg(l), '[]') from public.routine_logs l where l.deleted_at is null and l.previsto_para > now() - interval '120 days') as logs,
  (select coalesce(json_agg(p), '[]') from public.products p where p.deleted_at is null) as produtos,
  (select volume_dosagem_l from public.tank_config where deleted_at is null order by updated_at desc limit 1) as volume,
  (select coalesce(json_agg(t), '[]') from (select parametro, valor, medido_em, baixa_confianca from public.water_tests
     where deleted_at is null and medido_em > now() - interval '120 days') t) as testes,
  (select coalesce(json_agg(f), '[]') from public.param_ranges f where f.deleted_at is null) as faixas,
  (select coalesce(json_agg(w), '[]') from (select feita_em from public.water_changes where deleted_at is null) w) as tpas,
  (select coalesce(json_agg(c), '[]') from (select fechado_em from public.health_cases where deleted_at is null) c) as casos`);
const r = await sincronizarAgenda(dados, sa, agendaId);
if (r.aviso) console.log(`::warning::${r.aviso}`);
console.log(`eventos: ${r.desejados} desejados, ${r.criados} criados, ${r.atualizados} atualizados, ${r.apagados} apagados, ${r.iguais} sem mudança, ${r.erros} erros`);
if (r.erros) Deno.exit(1);
