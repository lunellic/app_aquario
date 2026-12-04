// Sincroniza a agenda "Aquario" do Google Agenda com as rotinas do app. Roda de hora em hora no
// GitHub Actions (.github/workflows/agenda.yml).
//
// Quem escreve e a conta de servico que ja sobe o APK no Drive (secret GDRIVE_SA_JSON). Ela e dona
// da agenda e a compartilha com o e-mail da conta do app, que ve a agenda na lista dele. Os dados
// vem do Supabase pela API de gestao (secret SUPABASE_ACCESS_TOKEN).
//
// O repositorio e publico e o log tambem: aqui so se imprime contagem, nunca nome, e-mail ou id.
import { local } from "../../supabase/functions/_shared/rules.ts";
import { APP, DIAS_ANTES, DIAS_DEPOIS, eventosDesejados } from "./eventos.ts";

const CAL = "https://www.googleapis.com/calendar/v3";
const NOME = "Aquário";
const DESCRICAO = "Rotinas do aquário (app Luluco Reef): dosagens, TPAs, testes e manutenção. Atualizada sozinha de hora em hora a partir do app.";

const sa = JSON.parse(Deno.env.get("GDRIVE_SA_JSON") ?? "null");
const tokenSupabase = Deno.env.get("SUPABASE_ACCESS_TOKEN");
const projeto = Deno.env.get("PROJECT_REF");
if (!sa || !tokenSupabase || !projeto) {
  console.log("::warning::Faltam GDRIVE_SA_JSON, SUPABASE_ACCESS_TOKEN ou PROJECT_REF. Nada sincronizado.");
  Deno.exit(0);
}

// ---------------------------------------------------------------- Google

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function tokenGoogle(): Promise<string> {
  const agora = Math.floor(Date.now() / 1000);
  const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const corpo = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/calendar", aud: sa.token_uri, iat: agora, exp: agora + 3600,
  })}`;
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const chave = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const assinatura = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", chave, new TextEncoder().encode(corpo)));
  const r = await fetch(sa.token_uri, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${corpo}.${b64url(assinatura)}` }),
  });
  if (!r.ok) throw new Error(`token do Google: HTTP ${r.status}`);
  return (await r.json()).access_token;
}

let token = "";
const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** Chamada a API do Google Agenda, com nova tentativa em limite de uso e erro do servidor. */
async function g(metodo: string, caminho: string, corpo?: unknown): Promise<{ status: number; json: any }> {
  for (let tentativa = 0; ; tentativa++) {
    const r = await fetch(CAL + caminho, {
      method: metodo,
      headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const json = r.status === 204 ? null : await r.json().catch(() => null);
    const limite = r.status === 429 || r.status >= 500 ||
      (r.status === 403 && /rateLimit|userRateLimit|quotaExceeded/.test(JSON.stringify(json?.error?.errors ?? "")));
    if (limite && tentativa < 6) { await espera(1000 * 2 ** tentativa); continue; }
    return { status: r.status, json };
  }
}

// ---------------------------------------------------------------- Supabase

async function sql(query: string): Promise<any[]> {
  const r = await fetch(`https://api.supabase.com/v1/projects/${projeto}/database/query`, {
    method: "POST", headers: { Authorization: `Bearer ${tokenSupabase}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!r.ok) throw new Error(`Supabase: HTTP ${r.status}`);
  return await r.json();
}

// ---------------------------------------------------------------- execucao

const [dados] = await sql(`select
  (select coalesce(json_agg(r), '[]') from public.routines r where r.deleted_at is null) as rotinas,
  (select coalesce(json_agg(l), '[]') from public.routine_logs l where l.deleted_at is null and l.previsto_para > now() - interval '120 days') as logs,
  (select coalesce(json_agg(p), '[]') from public.products p where p.deleted_at is null) as produtos,
  (select volume_dosagem_l from public.tank_config where deleted_at is null order by updated_at desc limit 1) as volume,
  (select u.email from auth.users u where u.id = (select user_id from public.routines limit 1)) as email`);
const agora = Date.now();
const desejados = await eventosDesejados(dados.rotinas, dados.logs, dados.produtos, Number(dados.volume) || 125, agora);

token = await tokenGoogle();

// a agenda: a conta de servico so tem esta, entao e a que ela e dona (o nome pode mudar no Google)
const lista = await g("GET", "/users/me/calendarList?minAccessRole=owner&maxResults=250");
if (lista.status === 403 && /has not been used|is disabled/.test(lista.json?.error?.message ?? "")) {
  console.log("::warning::A API do Google Agenda está desligada no projeto da conta de serviço. Ative em https://console.cloud.google.com/apis/library/calendar-json.googleapis.com e rode de novo.");
  Deno.exit(0);
}
if (lista.status !== 200) throw new Error(`lista de agendas: HTTP ${lista.status}`);
let agenda = (lista.json.items ?? []).find((c: any) => !c.primary && c.accessRole === "owner");
if (!agenda) {
  const nova = await g("POST", "/calendars", { summary: NOME, description: DESCRICAO, timeZone: "America/Sao_Paulo" });
  if (nova.status !== 200) throw new Error(`criar agenda: HTTP ${nova.status}`);
  agenda = nova.json;
  console.log("agenda criada");
}
const cal = `/calendars/${encodeURIComponent(agenda.id)}`;

// compartilhada com o dono do app (Deno.env AGENDA_EMAIL troca, se um dia precisar)
const email = String(Deno.env.get("AGENDA_EMAIL") || dados.email || "").toLowerCase();
if (email) {
  const acl = await g("GET", `${cal}/acl`);
  const regra = (acl.json?.items ?? []).find((a: any) => a.scope?.type === "user" && String(a.scope.value).toLowerCase() === email);
  if (!regra || regra.role !== "owner") {
    const r = await g("POST", `${cal}/acl?sendNotifications=true`, { role: "owner", scope: { type: "user", value: email } });
    console.log(`compartilhamento: HTTP ${r.status}`);
  }
}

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

let criados = 0, atualizados = 0, apagados = 0, iguais = 0, erros = 0;
const ids = new Set<string>();
for (const d of desejados) {
  ids.add(d.id);
  const e = existentes.get(d.id);
  if (e && e.extendedProperties?.private?.h === d.corpo.extendedProperties.private.h) { iguais++; continue; }
  let r = e ? await g("PUT", `${cal}/events/${d.id}`, d.corpo) : await g("POST", `${cal}/events`, { id: d.id, ...d.corpo });
  // id que ja existiu e foi apagado: o Google guarda e devolve conflito; reaproveita o mesmo
  if (!e && r.status === 409) r = await g("PUT", `${cal}/events/${d.id}`, { ...d.corpo, status: "confirmed" });
  if (r.status === 200) e ? atualizados++ : criados++;
  else { erros++; if (erros <= 3) console.log(`evento: HTTP ${r.status} ${r.json?.error?.errors?.[0]?.reason ?? ""}`); }
  await espera(120);
}
for (const [id] of existentes) {
  if (ids.has(id)) continue;
  const r = await g("DELETE", `${cal}/events/${id}`);
  if (r.status === 204 || r.status === 410) apagados++;
  else erros++;
  await espera(120);
}
console.log(`eventos: ${desejados.length} desejados, ${criados} criados, ${atualizados} atualizados, ${apagados} apagados, ${iguais} sem mudança, ${erros} erros`);
if (erros) Deno.exit(1);
