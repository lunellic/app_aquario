// Sincroniza a agenda "AQUÁRIO" do Google Agenda com as rotinas do app.
//
// Quem chama e a Edge Function `agenda` (pg_cron, ver supabase/cron.sql) e, a mao, o
// tools/agenda/sincronizar.ts no GitHub Actions. A agenda e do Lucas; quem escreve e a conta de
// servico com quem ele a compartilhou. Aqui so se devolve contagem: nunca nome, e-mail ou id.
import { eventoDaSaude } from "./saude.ts";
import { local, type Row } from "../rules.ts";
import { APP, DIAS_ANTES, DIAS_DEPOIS, eventosDesejados } from "./eventos.ts";

const CAL = "https://www.googleapis.com/calendar/v3";

export interface Dados {
  rotinas: Row[];
  logs: Row[];
  produtos: Row[];
  volume: number | null;
  testes: Row[];
  faixas: Row[];
  tpas: Row[];
  casos: Row[];
}
export interface Resultado {
  aviso?: string;
  desejados: number;
  criados: number;
  atualizados: number;
  apagados: number;
  iguais: number;
  erros: number;
  faltou: number;
}

/** `limiteMs`: para antes disso e deixa o resto para a proxima rodada (a Edge Function tem tempo maximo). */
export async function sincronizarAgenda(
  dados: Dados,
  sa: { client_email: string; token_uri: string; private_key: string },
  agendaId: string,
  limiteMs = Infinity,
): Promise<Resultado> {
  const inicio = Date.now();
  const zero: Resultado = { desejados: 0, criados: 0, atualizados: 0, apagados: 0, iguais: 0, erros: 0, faltou: 0 };
  const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  async function tokenGoogle(): Promise<string> {
    const agora = Math.floor(Date.now() / 1000);
    const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
    const corpo = `${enc({ alg: "RS256", typ: "JWT" })}.${
      enc({
        iss: sa.client_email,
        scope: "https://www.googleapis.com/auth/calendar",
        aud: sa.token_uri,
        iat: agora,
        exp: agora + 3600,
      })
    }`;
    const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
    const chave = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
    const assinatura = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", chave, new TextEncoder().encode(corpo)));
    const r = await fetch(sa.token_uri, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${corpo}.${b64url(assinatura)}` }),
    });
    if (!r.ok) throw new Error(`token do Google: HTTP ${r.status}`);
    return (await r.json()).access_token;
  }

  let token = "";
  const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

  /** Chamada a API do Google Agenda, com nova tentativa em limite de uso e erro do servidor. */
  async function g(metodo: string, caminho: string, corpo?: unknown): Promise<{ status: number; json: any }> {
    for (let tentativa = 0;; tentativa++) {
      const r = await fetch(CAL + caminho, {
        method: metodo,
        headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) },
        body: corpo ? JSON.stringify(corpo) : undefined,
      });
      const json = r.status === 204 ? null : await r.json().catch(() => null);
      const limite = r.status === 429 || r.status >= 500 ||
        (r.status === 403 && /rateLimit|userRateLimit|quotaExceeded/.test(JSON.stringify(json?.error?.errors ?? "")));
      if (limite && tentativa < 6) {
        await espera(1000 * 2 ** tentativa);
        continue;
      }
      return { status: r.status, json };
    }
  }

  const agora = Date.now();
  const desejados = await eventosDesejados(dados.rotinas, dados.logs, dados.produtos, Number(dados.volume) || 125, agora);
  // nota de saude e parametros para o widget do iPhone (ver saude.ts)
  const saude = await eventoDaSaude(dados.testes, dados.faixas, dados.tpas, dados.rotinas, dados.logs, dados.casos, agora);
  if (saude) desejados.push(saude);

  token = await tokenGoogle();

  const cal = `/calendars/${encodeURIComponent(agendaId)}`;
  const teste = await g("GET", cal);
  if (teste.status === 403 && /has not been used|is disabled/.test(teste.json?.error?.message ?? "")) {
    return {
      ...zero,
      aviso: "A API do Google Agenda está desligada no projeto da conta de serviço. Ative em https://console.cloud.google.com/apis/library/calendar-json.googleapis.com.",
    };
  }
  if (teste.status === 404 || teste.status === 403) {
    // sem acesso ainda: a agenda precisa ser compartilhada com a conta de servico
    return { ...zero, aviso: `A conta de serviço não tem acesso à agenda AQUÁRIO (HTTP ${teste.status}). Compartilhe com "Fazer alterações nos eventos".` };
  }
  if (teste.status !== 200) throw new Error(`agenda: HTTP ${teste.status}`);

  // o que ja esta la, so do app e so na janela
  const hoje = local(agora).date;
  const de = new Date(Date.parse(`${hoje}T00:00:00-03:00`) - (DIAS_ANTES + 1) * 86_400_000).toISOString();
  const ate = new Date(Date.parse(`${hoje}T00:00:00-03:00`) + (DIAS_DEPOIS + 2) * 86_400_000).toISOString();
  const existentes = new Map<string, any>();
  let pagina = "";
  do {
    const q = new URLSearchParams({ timeMin: de, timeMax: ate, maxResults: "2500", singleEvents: "true", privateExtendedProperty: `app=${APP}` });
    if (pagina) q.set("pageToken", pagina);
    const r = await g("GET", `${cal}/events?${q}`);
    if (r.status !== 200) throw new Error(`listar eventos: HTTP ${r.status}`);
    for (const e of r.json.items ?? []) existentes.set(e.id, e);
    pagina = r.json.nextPageToken ?? "";
  } while (pagina);

  let faltou = 0;
  let criados = 0, atualizados = 0, apagados = 0, iguais = 0, erros = 0;
  const ids = new Set<string>();
  for (const d of desejados) {
    ids.add(d.id);
    const e = existentes.get(d.id);
    if (e && e.extendedProperties?.private?.h === d.corpo.extendedProperties.private.h) {
      iguais++;
      continue;
    }
    if (Date.now() - inicio > limiteMs) {
      faltou++;
      continue;
    }
    let r = e ? await g("PUT", `${cal}/events/${d.id}`, d.corpo) : await g("POST", `${cal}/events`, { id: d.id, ...d.corpo });
    // id que ja existiu e foi apagado: o Google guarda e devolve conflito; reaproveita o mesmo
    if (!e && r.status === 409) r = await g("PUT", `${cal}/events/${d.id}`, { ...d.corpo, status: "confirmed" });
    if (r.status === 200) e ? atualizados++ : criados++;
    else {
      erros++;
      if (erros <= 3) console.log(`evento: HTTP ${r.status} ${r.json?.error?.errors?.[0]?.reason ?? ""}`);
    }
    await espera(120);
  }
  for (const [id] of existentes) {
    if (ids.has(id)) continue;
    if (Date.now() - inicio > limiteMs) {
      faltou++;
      continue;
    }
    const r = await g("DELETE", `${cal}/events/${id}`);
    if (r.status === 204 || r.status === 410) apagados++;
    else erros++;
    await espera(120);
  }
  return { desejados: desejados.length, criados, atualizados, apagados, iguais, erros, faltou };
}
