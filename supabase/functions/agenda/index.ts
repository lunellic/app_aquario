// Edge Function `agenda`: leva as rotinas do app para a agenda AQUÁRIO do Google Agenda.
// So o pg_cron chama (segredo no cabecalho): poucos minutos depois de cada mudanca e uma vez por hora.
import { createClient } from "npm:@supabase/supabase-js@2";
import { json } from "../_shared/ai.ts";
import { type Dados, sincronizarAgenda } from "../_shared/agenda/sincronizar.ts";
import type { Row } from "../_shared/rules.ts";

Deno.serve(async (req) => {
  const segredo = Deno.env.get("CRON_SECRET");
  if (!segredo || req.headers.get("x-cron-secret") !== segredo) return json({ error: "Não autorizado." }, 401);
  try {
    const sa = JSON.parse(Deno.env.get("GOOGLE_SA_JSON") ?? "null");
    const agendaId = Deno.env.get("AGENDA_ID");
    if (!sa || !agendaId) return json({ error: "Faltam GOOGLE_SA_JSON ou AGENDA_ID." }, 503);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const desde = new Date(Date.now() - 120 * 86_400_000).toISOString();
    // a API devolve no maximo 1000 linhas por vez
    const ler = async (tabela: string, colunas = "*", filtro?: [string, string]): Promise<Row[]> => {
      const tudo: Row[] = [];
      for (let i = 0; ; i += 1000) {
        let q = db.from(tabela).select(colunas).is("deleted_at", null).order("id").range(i, i + 999);
        if (filtro) q = q.gt(filtro[0], filtro[1]);
        const { data, error } = await q;
        if (error) throw new Error(`${tabela}: ${error.message}`);
        tudo.push(...(data as unknown as Row[]));
        if (data.length < 1000) return tudo;
      }
    };
    const [rotinas, logs, produtos, tanques, testes, faixas, tpas, casos] = await Promise.all([
      ler("routines"), ler("routine_logs", "*", ["previsto_para", desde]), ler("products"), ler("tank_config", "id, volume_dosagem_l, updated_at"),
      ler("water_tests", "id, parametro, valor, medido_em, baixa_confianca", ["medido_em", desde]), ler("param_ranges"),
      ler("water_changes", "id, feita_em"), ler("health_cases", "id, fechado_em"),
    ]);
    const volume = tanques.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0]?.volume_dosagem_l ?? null;
    const dados: Dados = { rotinas, logs, produtos, volume, testes, faixas, tpas, casos };
    const r = await sincronizarAgenda(dados, sa, agendaId, 90_000);
    if (r.erros || r.aviso) console.error("agenda", JSON.stringify(r));
    return json({ ok: !r.erros && !r.aviso, ...r });
  } catch (e) {
    console.error("agenda", e);
    return json({ error: e instanceof Error ? e.message : "Erro inesperado." }, 500);
  }
});
