-- Cleanerson: varias conversas (abas), como um historico. Cada conversa tem titulo editavel e pode
-- ficar aberta (aba no topo da janela) ou fechada (so no historico). A memoria dele (assistant_notes)
-- continua uma so, valendo para todas. Idempotente.

create table if not exists public.assistant_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  titulo text,
  aberta boolean not null default true
);
create index if not exists assistant_conversations_user on public.assistant_conversations (user_id, updated_at desc);

alter table public.assistant_conversations enable row level security;
drop policy if exists assistant_conversations_dono on public.assistant_conversations;
create policy assistant_conversations_dono on public.assistant_conversations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.assistant_conversations from anon;
grant select, insert, update, delete on public.assistant_conversations to authenticated;

alter table public.assistant_messages add column if not exists conversa_id uuid references public.assistant_conversations(id) on delete set null;
create index if not exists assistant_messages_conversa on public.assistant_messages (conversa_id, created_at);

-- o que ja foi conversado vira a primeira conversa de cada usuario
do $$
declare u record; c uuid;
begin
  for u in select distinct user_id from public.assistant_messages where conversa_id is null loop
    insert into public.assistant_conversations (user_id, titulo, created_at)
      select u.user_id, 'Fosfato e produtos', min(created_at) from public.assistant_messages where user_id = u.user_id and conversa_id is null
      returning id into c;
    update public.assistant_messages set conversa_id = c where user_id = u.user_id and conversa_id is null;
  end loop;
end $$;
