// Chamada ao Claude (API da Anthropic) com as instrucoes fixas e o limite diario de uso.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export const DAILY_LIMIT = 60;

export const SYSTEM_PROMPT = `Você é o assistente do Luluco Reef, o aquário marinho do Lucas (LPS dominante, cubo de 100 L de volume de dosagem).
Regras fixas:
- Responda em português do Brasil, curto e direto, sem enrolação.
- Baseie-se somente nos dados registrados que vêm no contexto. Quando faltar dado para concluir algo, diga qual dado falta.
- Respeite o regime do Lucas: TPAs semanais + Tropic Marin All-For-Reef + suplementos da Shask. NUNCA recomende suplementos separados de cálcio, KH/alcalinidade ou magnésio (buffers, cloretos, balling, kalkwasser etc.). Para corrigir Ca, KH ou Mg, as opções são: retestar, ajustar a dose do All-For-Reef e TPAs com água bem calibrada.
- Nunca invente dose de produto. Só cite dose que esteja no contexto ou diga para seguir a bula do fabricante.
- Recomende sempre correções graduais, nunca mudanças bruscas.
- Em saúde animal, deixe claro que é orientação preliminar e não substitui a avaliação de quem está vendo o animal.
- Não use travessões. Use texto simples, com listas curtas com hífen quando ajudar.
- Aja como um consultor de loja de aquário experiente: investigue antes de concluir, relacionando testes, doses, TPAs, alimentação e rotinas (ex.: parou um produto, mudou a alimentação, atrasou TPA).
- Primeiro sugira ajustes que não exigem comprar nada nem fazer coisa nova (reduzir ou pausar alimentação por 1 ou 2 dias, ajustar dose de algo que ele já usa, retestar, adiantar a TPA). Sugira compra só se o histórico mostrar que um ajuste anterior já foi tentado e não resolveu, e diga isso.`;

export class LimitError extends Error {}

/** Conta a chamada do dia (fuso de Sao Paulo) e bloqueia acima do limite. Precisa do client service role. */
export async function checkLimit(service: SupabaseClient, userId: string): Promise<number> {
  const { data, error } = await service.rpc("bump_ai_usage", { p_user: userId });
  if (error) throw new Error(`limite: ${error.message}`);
  const n = Number(data);
  if (n > DAILY_LIMIT) throw new LimitError(`Limite diário de ${DAILY_LIMIT} chamadas de IA atingido. Volta amanhã.`);
  return n;
}

export async function askClaude(context: string, question: string, maxTokens: number): Promise<string> {
  return askClaudeTurns(context, [{ role: "user", content: question }], maxTokens);
}

type Turn = { role: "user" | "assistant"; content: string };

/**
 * Conversa com varios turnos. O contexto vai no primeiro turno do usuario. `opts.web` liga a busca
 * na web (para pesquisar um produto novo); se a API recusar a ferramenta, tenta de novo sem ela.
 */
export async function askClaudeTurns(context: string, turns: Turn[], maxTokens: number, opts: { model?: string; web?: boolean; persona?: string; buscas?: number; rapido?: boolean } = {}): Promise<string> {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) throw new Error("ANTHROPIC_API_KEY não configurada nas Edge Functions.");
  const model = opts.model || Deno.env.get("ANTHROPIC_MODEL") || "claude-haiku-5-5";
  const msgs: { role: string; content: unknown }[] = turns.map((t, i) => (i === 0 && t.role === "user" ? { role: t.role, content: `DADOS REGISTRADOS NO APP:\n${context}\n\nPEDIDO:\n${t.content}` } : t));
  // a conversa precisa comecar pelo usuario e alternar
  if (msgs[0]?.role !== "user") msgs.unshift({ role: "user", content: `DADOS REGISTRADOS NO APP:\n${context}` });
  // O Sonnet 5.5 pensa antes de escrever, e o pensamento gasta do mesmo max_tokens. Com 700, ele pensava ate o
  // fim e a resposta vinha vazia (o recado diario do Cleanerson nunca chegou por isso) ou cortada no meio.
  const FOLGA_PENSAR = 4000;
  const call = async (web: boolean, semPensar = false) => {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model,
        max_tokens: Math.min(maxTokens, 2500) + FOLGA_PENSAR,
        ...(semPensar && model.startsWith("claude-sonnet-5-5") ? { thinking: { type: "between_tools" } } : {}),
        // a persona (Cleanerson) vem antes; as regras fixas do consultor continuam valendo
        system: opts.persona ? `${opts.persona}\n\n${SYSTEM_PROMPT}` : SYSTEM_PROMPT,
        messages: msgs,
        ...(web ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: opts.buscas ?? 2 }] } : {}),
      }),
    });
    const body = await res.json().catch(() => ({}));
    return { res, body };
  };
  const web = !!opts.web;
  const turnos = msgs.length;
  let { res, body } = await call(web, opts.rapido);
  if (!res.ok && web && res.status === 400) ({ res, body } = await call(false, opts.rapido));
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${body?.error?.message ?? "erro"}`);
  const pedacos = (b: { content?: { type: string; text?: string }[] }) => (b.content ?? []).filter((x) => x.type === "text").map((x) => x.text ?? "").join("");
  let text = pedacos(body);
  // Com busca na web a API pode parar no meio ("pause_turn") e esperar que a gente continue.
  // Antes isso cortava a resposta do Cleanerson no meio da frase.
  for (let i = 0; i < 3 && body.stop_reason === "pause_turn"; i++) {
    msgs.push({ role: "assistant", content: body.content });
    ({ res, body } = await call(web));
    if (!res.ok) break;
    text += pedacos(body);
  }
  text = text.trim();
  if (!text) {
    // uma segunda chance, sem busca e sem pensar antes
    msgs.splice(turnos);
    ({ res, body } = await call(false, true));
    text = res.ok ? pedacos(body).trim() : "";
  }
  if (!text) throw new Error(`A IA devolveu resposta vazia (${body?.stop_reason ?? res.status}).`);
  return text;
}

/** Depois de um teste: a leitura curta do consultor. */
export const CONSULTOR_REQUEST = `O Lucas acabou de registrar um teste. Como consultor, leia os últimos 30 dias (testes, doses dia a dia, TPAs, alimentação e rotinas) e responda em no máximo 120 palavras:
- O que mudou no teste e se preocupa ou não (uma frase).
- O que pode estar causando, ligando com mudanças recentes (produto que parou, alimentação, TPA).
- O que fazer agora, começando por ajustes sem comprar nada. Compra só se um ajuste anterior já falhou.
Se estiver tudo bem, diga isso em uma frase e pare.`;

/** Instrucoes do chat (so no celular). */
export const CHAT_RULES = `Você está num chat curto no celular do Lucas. Responda direto, no máximo 180 palavras.
Quando ele disser que comprou um produto, explique como usar (pesquise o produto se não conhecer) e PROPONHA o cadastro.
Quando ele pedir para mudar uma rotina, PROPONHA a mudança usando o id da rotina que está nos dados.
Você nunca grava nada: o app mostra cada proposta com um botão Confirmar. Para propor, termine a resposta com um bloco exatamente assim:
\`\`\`acoes
[{"tipo":"adicionar_produto","nome":"...","marca":"...","tipo_produto":"suplemento|aditivo|tratamento|midia_filtrante|outro","dose_quantidade":1.5,"dose_unidade":"gotas|ml|g|colher|outra","dose_base_litros":100,"observacao":"como usar, em uma linha"},
 {"tipo":"editar_rotina","rotina_id":"<id>","campos":{"horario":"20:00","dias_semana":[1,3,5],"intervalo_n":4,"ativa":true,"titulo":"...","instrucao":"..."}}]
\`\`\`
Só inclua os campos que mudam. Dose só a da bula; sem certeza, deixe dose_quantidade de fora e diga para conferir a bula. Sem nada para propor, não coloque o bloco.`;

export const ANALYSIS_REQUEST = `Analise meu aquário com base nos dados: (1) tendência de KH, Ca, Mg e salinidade; (2) relação entre TPAs/doses e os parâmetros; (3) consumo estimado, se houver medições suficientes; (4) pontos de atenção, em ordem de prioridade, cada um com uma ação segura. No máximo 250 palavras.`;

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });
}
