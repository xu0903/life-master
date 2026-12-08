-- LifeMaster × Tron-Do：海大 TronClass 作業清單顯示在 LifeMaster 與 iPhone 小工具。
-- 在 memo-widget.sql、today-widget.sql 之後執行，可重複執行。
--
-- TronClass 登入要驗證碼，手機抓不到資料，所以由電腦 Chrome 的 Tron-Do 擴充功能每次同步後上傳到這裡。
-- 擴充功能沒有 LifeMaster 的登入狀態，改用一組隨機的上傳碼（push_key）寫入；
-- 小工具沿用備忘錄小工具的 token 讀取（get_memo_widget 多回傳 tron）。
-- 表本身沒有任何 policy，只能透過下面的函式存取。

create table if not exists public.tron_widgets (
  user_id uuid primary key references auth.users on delete cascade,
  push_key uuid not null unique default gen_random_uuid(),
  data jsonb,
  updated_at timestamptz not null default now()
);
alter table public.tron_widgets enable row level security;

-- App 取得（第一次時建立）上傳碼
create or replace function public.get_tron_push_key()
returns uuid language plpgsql security definer set search_path = public as $$
declare
  k uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into tron_widgets (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select push_key into k from tron_widgets where user_id = auth.uid();
  return k;
end $$;

-- 換一組上傳碼：舊的擴充功能設定立刻失效
create or replace function public.rotate_tron_push_key()
returns uuid language plpgsql security definer set search_path = public as $$
declare
  k uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into tron_widgets (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  update tron_widgets set push_key = gen_random_uuid() where user_id = auth.uid() returning push_key into k;
  return k;
end $$;

-- 中斷連線：清掉雲端的作業清單和上傳碼
create or replace function public.delete_tron_widget()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from tron_widgets where user_id = auth.uid();
end $$;

-- Tron-Do 擴充功能上傳作業清單（anon key + 上傳碼）；上傳碼不對回傳 false
create or replace function public.push_tron_widget(p_key uuid, p_data jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 60000 then
    raise exception 'bad data';
  end if;
  update tron_widgets set data = p_data, updated_at = now() where push_key = p_key;
  return found;
end $$;

-- App 讀自己的作業清單
create or replace function public.get_my_tron()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('data', data, 'updatedAt', updated_at) from tron_widgets where user_id = auth.uid();
$$;

-- 取代 today-widget.sql 的版本：多回傳 tron
create or replace function public.get_memo_widget(p_token uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'memos', m.memos,
    'today', m.today,
    'updatedAt', m.updated_at,
    'tron', t.data,
    'tronAt', t.updated_at
  )
  from memo_widgets m left join tron_widgets t on t.user_id = m.user_id
  where m.token = p_token;
$$;

revoke all on function public.get_tron_push_key() from public, anon;
revoke all on function public.rotate_tron_push_key() from public, anon;
revoke all on function public.delete_tron_widget() from public, anon;
revoke all on function public.get_my_tron() from public, anon;
grant execute on function public.get_tron_push_key() to authenticated;
grant execute on function public.rotate_tron_push_key() to authenticated;
grant execute on function public.delete_tron_widget() to authenticated;
grant execute on function public.get_my_tron() to authenticated;
grant execute on function public.push_tron_widget(uuid, jsonb) to anon, authenticated;
grant execute on function public.get_memo_widget(uuid) to anon, authenticated;
