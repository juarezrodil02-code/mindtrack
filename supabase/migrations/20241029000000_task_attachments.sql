-- ─── Task Attachments ────────────────────────────────────────────────────────
-- Stores metadata for files uploaded to the "task-attachments" storage bucket.

create table if not exists public.task_attachments (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references public.tasks(id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  file_name     text not null,
  file_size     bigint not null,
  mime_type     text not null default 'application/octet-stream',
  storage_path  text not null,  -- path inside the "task-attachments" bucket
  created_at    timestamptz not null default now()
);

-- Enable RLS
alter table public.task_attachments enable row level security;

-- Users can only see/manage their own attachments
drop policy if exists "Users manage own attachments" on public.task_attachments;
create policy "Users manage own attachments"
  on public.task_attachments
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Index for fast lookup by task
create index if not exists task_attachments_task_id_idx on public.task_attachments(task_id);

-- ─── Storage bucket & RLS policies ───────────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('task-attachments', 'task-attachments', false)
on conflict (id) do nothing;

-- Users can upload, read, and delete files under their own "<user_id>/..." folder
drop policy if exists "Users read own task attachments" on storage.objects;
create policy "Users read own task attachments"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'task-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users upload own task attachments" on storage.objects;
create policy "Users upload own task attachments"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'task-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own task attachments" on storage.objects;
create policy "Users delete own task attachments"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'task-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
