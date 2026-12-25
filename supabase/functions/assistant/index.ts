// Edge Function `assistant`: unica porta do app para a IA (spec 11). O app nunca fala com a Anthropic.
import { createClient } from "npm:@supabase/supabase-js@2";
import { ANALYSIS_REQUEST, askClaude, askClaudeTurns, CHAT_RULES, checkLimit, CONSULTOR_REQUEST, CORS, json, LimitError } from "../_shared/ai.ts";
import { loadCtx, summarize } from "../_shared/context.ts";
import { CHAT_RULES_CLEANERSON, drama, gatilhos, SAUDADE_DIAS, notasNoContexto, pedidoEspontaneo, PERSONA, saudadeDeReserva, separarNotas } from "../_shared/cleanerson.ts";
import { local, ms, type Row } from "../_shared/rules.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const DIA_MS = 86_400_000;
const smartModel = () => Deno.env.get("ANTHROPIC_MODEL_SMART") || "claude-sonnet-5-5";

/**
 * Cleanerson fala sozinho: na checagem diaria (com busca de novidade) ou quando o Lucas volta depois
 * de 24 horas sem abrir o app. Fica UMA mensagem espontanea pendente: se ja existe uma nao lida, ela e
 * reescrita no lugar, juntando o que importa. Devolve a mensagem pendente (nova, atualizada ou a de antes).
 */
async function falarSozinho(db: SupabaseClient, service: SupabaseClient, userId: string, now: number, modo: "diaria" | "volta", acessoAnterior: number | null): Promise<Row | null> {
  const { data: st } = await db.from("assistant_state").select("*").eq("user_id", userId).maybeSingle();
  const { data: pend } = await db.from("assistant_messages").select("*").eq("user_id", userId).eq("tipo", "espontanea")
    .is("lida_em", null).is("deleted_at", null).order("created_at", { ascending: false }).limit(1);
  const pendente = (pend ?? [])[0] ?? null;
  // Na volta ele puxa conversa nova, com saudade. So vale o recado que ja esta esperando se foi escrito
  // quando ele ja estava sumido (ai a saudade ja esta nele).
  const sumiuDesde = acessoAnterior ?? (st?.ultimo_acesso_app ? ms(st.ultimo_acesso_app) : null);
  // e se o tom ainda serve: subiu de nivel de drama, ele escreve outro.
  const diasEm = (t: number) => Math.floor((t - sumiuDesde!) / DIA_MS);
  if (modo === "volta" && pendente && sumiuDesde && diasEm(ms(pendente.updated_at)) >= SAUDADE_DIAS && drama(diasEm(ms(pendente.updated_at))) === drama(diasEm(now)) && now - ms(pendente.updated_at) < 24 * 3600_000) return pendente;

  const ctx = await loadCtx(db, userId, now);
  const assuntos = (st?.assuntos ?? {}) as Record<string, string>;
  const g = gatilhos(ctx, now, sumiuDesde, assuntos);
  const sumiu = g.some((x) => x.chave === "ausencia_app");
  if (modo === "volta" && !sumiu) return pendente;

  const { data: notas } = await db.from("assistant_notes").select("texto").eq("user_id", userId).is("deleted_at", null).order("created_at").limit(80);
  const { data: ult } = sumiu ? await db.from("assistant_messages").select("texto").eq("user_id", userId).eq("tipo", "espontanea")
    .not("lida_em", "is", null).order("created_at", { ascending: false }).limit(3) : { data: [] };
  const context = `${summarize(ctx, now)}\n${notasNoContexto(notas ?? [])}`;
  const buscar = modo === "diaria";
  let texto = "";
  try {
    if (modo === "volta") await checkLimit(service, userId);
    texto = separarNotas(await askClaudeTurns(context, [{ role: "user", content: pedidoEspontaneo(g, pendente?.texto ?? null, buscar, (ult ?? []).map((x: Row) => String(x.texto ?? ""))) }], 700,
      { model: smartModel(), web: buscar, buscas: 2, persona: PERSONA, rapido: modo === "volta" })).texto; // na volta ele esta esperando na tela
  } catch (e) {
    // com saudade ele fala de qualquer jeito; sem ausencia, o recado do dia pode falhar
    if (!sumiu) throw e;
    console.error("cleanerson: recado de reserva", e);
  }
  if (sumiu && (!texto || /^NADA\.?$/i.test(texto.trim()))) texto = saudadeDeReserva(g, Math.max(1, Math.floor((now - sumiuDesde!) / DIA_MS)), now);

  const agora = new Date(now).toISOString();
  const novos: Record<string, string> = { ...assuntos };
  for (const x of g) novos[x.chave] = agora;
  await db.from("assistant_state").upsert({ user_id: userId, updated_at: agora, ultima_checagem: local(now).date, assuntos: novos });

  if (!texto || /^NADA\.?$/i.test(texto.trim())) return pendente;
  if (pendente && !sumiu) {
    // created_at anda junto para a mensagem aparecer no fim da conversa
    const { data } = await db.from("assistant_messages").update({ texto, updated_at: agora, created_at: agora }).eq("id", pendente.id).select("*").single();
    return data;
  }
  // Recado novo: na conversa aberta se ela for das ultimas 24 horas; senao (ou com saudade) ele comeca outra.
  let conversaId: string | null = null;
  if (!sumiu) {
    const { data: convs } = await db.from("assistant_conversations").select("id").eq("user_id", userId).is("deleted_at", null)
      .eq("aberta", true).gt("updated_at", new Date(now - DIA_MS).toISOString()).order("updated_at", { ascending: false }).limit(1);
    conversaId = (convs ?? [])[0]?.id ?? null;
  }
  // o recado que ele nao chegou a ler da lugar ao novo, na mesma conversa se ela so tinha isso
  if (pendente) {
    await db.from("assistant_messages").update({ deleted_at: agora, updated_at: agora }).eq("id", pendente.id);
    if (pendente.conversa_id) {
      const { count } = await db.from("assistant_messages").select("id", { count: "exact", head: true }).eq("conversa_id", pendente.conversa_id).is("deleted_at", null);
      if (!count) conversaId = pendente.conversa_id;
    }
  }
  if (!conversaId) {
    const dia = local(now).date.split("-").reverse().slice(0, 2).join("/");
    const { data: nova } = await db.from("assistant_conversations").insert({ user_id: userId, titulo: `${sumiu ? "Saudade" : "Recado"}, ${dia}` }).select("id").single();
    conversaId = nova?.id ?? null;
  }
  const { data } = await db.from("assistant_messages").insert({ user_id: userId, de: "cleanerson", tipo: "espontanea", texto, conversa_id: conversaId }).select("*").single();
  if (conversaId) await db.from("assistant_conversations").update({ updated_at: agora, aberta: true }).eq("id", conversaId);
  return data;
}

/** Titulo automatico a partir da primeira mensagem (o Lucas pode renomear depois). */
function tituloDe(texto: string): string {
  const t = texto.replace(/\s+/g, " ").trim();
  return t.length <= 40 ? t : t.slice(0, 38).replace(/\s+\S*$/, "") + "…";
}
import { parseSpecies, SPECIES_REQUEST } from "../_shared/species.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    // checagem diaria do Cleanerson, chamada pelo pg_cron (uma vez por dia por usuario)
    const secret = Deno.env.get("CRON_SECRET");
    if (secret && req.headers.get("x-cron-secret") === secret) {
      const service = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const now = Date.now();
      const { data: tanks, error } = await service.from("tank_config").select("user_id").is("deleted_at", null);
      if (error) throw new Error(error.message);
      const results: Record<string, string> = {};
      for (const t of tanks ?? []) {
        try {
          const { data: st } = await service.from("assistant_state").select("ultima_checagem").eq("user_id", t.user_id).maybeSingle();
          if (st?.ultima_checagem === local(now).date) { results[t.user_id] = "já checou hoje"; continue; }
          await checkLimit(service, t.user_id);
          const m = await falarSozinho(service, service, t.user_id, now, "diaria", null);
          results[t.user_id] = m ? "mensagem pendente" : "nada a dizer";
        } catch (e) {
          console.error("cleanerson diaria", e);
          results[t.user_id] = `erro: ${e instanceof Error ? e.message : e}`;
        }
      }
      return json({ ok: true, results });
    }

    const auth = req.headers.get("Authorization") ?? "";
    // client do usuario: tudo que le e grava passa pelo RLS dele
    const db = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const service = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: u } = await db.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
    const userId = u?.user?.id;
    if (!userId) return json({ error: "Não autenticado." }, 401);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    if (!["analise", "pergunta", "saude", "especie", "consultor", "chat", "abrir", "conversa"].includes(action)) return json({ error: "Ação inválida." }, 400);

    // O app do iPhone abriu: anota a visita e, se ele sumiu 24 horas ou mais, o Cleanerson puxa conversa.
    if (action === "abrir") {
      const now = Date.now();
      const { data: st } = await db.from("assistant_state").select("ultimo_acesso_app").eq("user_id", userId).maybeSingle();
      const antes = st?.ultimo_acesso_app ? ms(st.ultimo_acesso_app) : null;
      await db.from("assistant_state").upsert({ user_id: userId, ultimo_acesso_app: new Date(now).toISOString(), updated_at: new Date(now).toISOString() });
      let mensagem: Row | null = null, humor: string | null = null;
      if (antes && now - antes >= SAUDADE_DIAS * DIA_MS) {
        humor = drama(Math.floor((now - antes) / DIA_MS)).humor;
        try { mensagem = await falarSozinho(db, service, userId, now, "volta", antes); }
        catch (e) { console.error("cleanerson volta", e); }
      }
      if (!mensagem) {
        const { data: pend } = await db.from("assistant_messages").select("*").eq("tipo", "espontanea").is("lida_em", null).is("deleted_at", null).order("created_at", { ascending: false }).limit(1);
        mensagem = (pend ?? [])[0] ?? null;
      }
      return json({ mensagem, humor });
    }

    // Conversa com o Cleanerson: o historico vem do banco (vale em qualquer aparelho), com as anotacoes dele.
    if (action === "conversa") {
      const texto = String(body.texto ?? "").trim().slice(0, 2000);
      if (!texto) return json({ error: "Escreva a mensagem." }, 400);
      await checkLimit(service, userId);
      const agora = new Date().toISOString();
      // cada conversa (aba) tem o seu historico; sem id, comeca uma nova com titulo automatico
      let conversa: Row | null = null;
      if (body.conversa_id) {
        const { data: c } = await db.from("assistant_conversations").select("*").eq("id", String(body.conversa_id)).is("deleted_at", null).maybeSingle();
        conversa = c;
      }
      if (!conversa) {
        const { data: c, error: ec } = await db.from("assistant_conversations").insert({ user_id: userId, titulo: tituloDe(texto) }).select("*").single();
        if (ec) throw new Error(ec.message);
        conversa = c;
      }
      const conversaId = conversa!.id;
      await db.from("assistant_messages").update({ lida_em: agora }).eq("de", "cleanerson").is("lida_em", null);
      const { error: e1 } = await db.from("assistant_messages").insert({ user_id: userId, de: "lucas", texto, lida_em: agora, conversa_id: conversaId });
      if (e1) throw new Error(e1.message);
      const upd: Record<string, unknown> = { updated_at: agora, aberta: true };
      if (!conversa!.titulo) upd.titulo = tituloDe(texto);
      const { data: convAtual } = await db.from("assistant_conversations").update(upd).eq("id", conversaId).select("*").single();
      const { data: hist } = await db.from("assistant_messages").select("de, texto").eq("conversa_id", conversaId).is("deleted_at", null).order("created_at", { ascending: false }).limit(24);
      const merged: { role: "user" | "assistant"; content: string }[] = [];
      for (const m of (hist ?? []).reverse()) {
        const role = m.de === "lucas" ? "user" as const : "assistant" as const;
        const last = merged[merged.length - 1];
        if (last && last.role === role) last.content += "\n\n" + m.texto; else merged.push({ role, content: String(m.texto) });
      }
      const now = Date.now();
      const ctx = await loadCtx(db, null, now);
      const { data: notas } = await db.from("assistant_notes").select("texto").is("deleted_at", null).order("created_at").limit(80);
      const context = `${summarize(ctx, now, { ids: true })}\n${notasNoContexto(notas ?? [])}\n\nCOMO RESPONDER NO CHAT:\n${CHAT_RULES_CLEANERSON}`;
      // Busca na web so quando o assunto pede (produto novo, marca, novidade). Buscar em toda mensagem
      // deixava a resposta lenta e, as vezes, cortada no meio.
      const precisaWeb = /compr(ei|ar|ou)|produto novo|marca|novidade|pesquis|internet|bula|link|site|loja/i.test(texto);
      const bruto = await askClaudeTurns(context, merged, 1200, { model: smartModel(), web: precisaWeb, buscas: 2, persona: PERSONA });
      const sep = separarNotas(bruto);
      if (sep.notas.length) await db.from("assistant_notes").insert(sep.notas.map((t) => ({ user_id: userId, texto: t })));
      const { data: resp, error: e2 } = await db.from("assistant_messages").insert({ user_id: userId, de: "cleanerson", texto: sep.texto || "Hmm, me perdi aqui. Pode repetir?", lida_em: agora, conversa_id: conversaId }).select("*").single();
      if (e2) throw new Error(e2.message);
      return json({ mensagem: resp, notas: sep.notas, conversa: convAtual ?? conversa });
    }

    const now = Date.now();
    const ctx = await loadCtx(db, null, now);
    const context = summarize(ctx, now, { ids: action === "chat" });
    await checkLimit(service, userId);
    // consultor e chat (celular): modelo mais capaz que o padrao, porque e onde ele investiga
    const smart = Deno.env.get("ANTHROPIC_MODEL_SMART") || "claude-sonnet-5-5";

    if (action === "consultor") {
      const texto = await askClaudeTurns(context, [{ role: "user", content: CONSULTOR_REQUEST }], 700, { model: smart });
      await db.from("ai_analyses").insert({ gatilho: "manual", pergunta: "depois do teste", texto });
      return json({ texto });
    }
    if (action === "chat") {
      const hist = Array.isArray(body.historico) ? body.historico.slice(-10) : [];
      const turns = hist
        .map((m: { de?: string; texto?: string }) => ({ role: m.de === "eu" ? "user" as const : "assistant" as const, content: String(m.texto ?? "").slice(0, 2000) }))
        .filter((t: { content: string }) => t.content.trim());
      // junta turnos seguidos do mesmo lado (a API exige alternar)
      const merged: { role: "user" | "assistant"; content: string }[] = [];
      for (const t of turns) {
        const last = merged[merged.length - 1];
        if (last && last.role === t.role) last.content += "\n\n" + t.content; else merged.push({ ...t });
      }
      if (!merged.length || merged[merged.length - 1].role !== "user") return json({ error: "Escreva a pergunta." }, 400);
      merged[0] = merged[0].role === "user" ? { role: "user", content: `${CHAT_RULES}\n\n${merged[0].content}` } : merged[0];
      if (merged[0].role !== "user") merged.unshift({ role: "user", content: CHAT_RULES });
      const texto = await askClaudeTurns(context, merged, 1500, { model: smart, web: true });
      await db.from("ai_analyses").insert({ gatilho: "chat", pergunta: merged[merged.length - 1].content.slice(0, 1000), texto });
      return json({ texto });
    }

    if (action === "especie") {
      const l = ctx.livestock.find((x) => x.id === body.livestock_id);
      if (!l) return json({ error: "Habitante não encontrado (ainda não sincronizou?)." }, 404);
      const text = await askClaude(context, SPECIES_REQUEST(l.nome_popular, l.nome_cientifico, l.tipo, l.categoria), 1500);
      const ficha = parseSpecies(text);
      // uma ficha por habitante: a nova substitui a anterior
      await db.from("species_info").update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("livestock_id", l.id).is("deleted_at", null);
      const { data: saved, error } = await db.from("species_info").insert({ livestock_id: l.id, conteudo_json: ficha }).select("id").single();
      if (error) throw new Error(error.message);
      await db.from("ai_analyses").insert({ gatilho: "especie", pergunta: l.nome_popular, texto: String(ficha.compatibilidade) });
      return json({ id: saved.id, ficha });
    }

    let question: string;
    let gatilho: string;
    let pergunta: string | null = null;
    if (action === "analise") {
      question = ANALYSIS_REQUEST;
      gatilho = "manual";
    } else if (action === "pergunta") {
      pergunta = String(body.pergunta ?? "").trim().slice(0, 1000);
      if (!pergunta) return json({ error: "Escreva a pergunta." }, 400);
      question = pergunta;
      gatilho = "chat";
    } else {
      const k = ctx.cases.find((x) => x.id === body.case_id);
      if (!k) return json({ error: "Caso não encontrado (ainda não sincronizou?)." }, 404);
      const who = ctx.livestock.find((x) => x.id === k.livestock_id);
      pergunta = `Caso: ${k.titulo}`;
      question = `Dê uma orientação preliminar para o caso de saúde "${k.titulo}" (${k.tipo}; ${who ? `${who.nome_popular}${who.nome_cientifico ? ` [${who.nome_cientifico}]` : ""}` : "aquário todo"}), usando as entradas do caso e os parâmetros recentes do contexto. Diga: causas mais prováveis, o que observar nos próximos dias, o que NÃO fazer, e quando procurar ajuda de quem possa ver o animal. Deixe claro que é orientação preliminar. No máximo 220 palavras.`;
      gatilho = "saude";
    }
    const texto = await askClaude(context, question, 1200);
    const { data: saved, error } = await db.from("ai_analyses").insert({ gatilho, pergunta, texto }).select("id").single();
    if (error) throw new Error(error.message);
    return json({ id: saved.id, texto });
  } catch (e) {
    if (e instanceof LimitError) return json({ error: e.message }, 429);
    console.error(e);
    return json({ error: e instanceof Error ? e.message : "Erro inesperado." }, 500);
  }
});
