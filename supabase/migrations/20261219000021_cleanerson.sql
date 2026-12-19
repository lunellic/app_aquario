-- Cleanerson, o assistente com personalidade (spec no projeto: aquario-assistente-spec).
-- Conversa guardada no banco (memoria entre aparelhos), anotacoes que ele faz sozinho e o estado
-- dele (ultima vez que o Lucas abriu o app do iPhone, assuntos ja falados). Idempotente.

-- Mensagens da conversa. "espontanea" e a que ele manda sem ser perguntado: fica uma so pendente,
-- atualizada no lugar, para nao acumular quando o Lucas some.
create table if not exists public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  de text not null check (de in ('cleanerson', 'lucas')),
  tipo text not null default 'chat' check (tipo in ('chat', 'espontanea')),
  texto text not null,
  lida_em timestamptz,
  -- propostas ja respondidas: {"0": "feito", "1": "recusado"}
  acoes_feitas jsonb not null default '{}'::jsonb
);
create index if not exists assistant_messages_user_created on public.assistant_messages (user_id, created_at desc);

-- O que ele aprendeu conversando ("prefere TPA antes de dosar"). O Lucas ve e apaga em Ajustes.
create table if not exists public.assistant_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  texto text not null
);

-- Uma linha por usuario.
create table if not exists public.assistant_state (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now(),
  -- o app do iPhone grava aqui ao abrir; o Cleanerson fica chateado depois de 2 dias sem isso
  ultimo_acesso_app timestamptz,
  -- dia (Sao Paulo) da ultima checagem diaria, para rodar uma vez so por dia
  ultima_checagem date,
  -- assunto -> quando falou dele (nao repetir por alguns dias)
  assuntos jsonb not null default '{}'::jsonb
);

do $$
declare t text;
begin
  foreach t in array array['assistant_messages', 'assistant_notes', 'assistant_state']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_dono', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_dono', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- a checagem diaria grava espontanea por conta propria
alter table public.ai_analyses drop constraint if exists ai_analyses_gatilho_check;
alter table public.ai_analyses add constraint ai_analyses_gatilho_check
  check (gatilho in ('manual', 'semanal', 'especie', 'saude', 'chat', 'diaria'));
