-- ─── Task Attachments ────────────────────────────────────────────────────────
-- Stores metadata for files uploaded to the "task-attachments" storage bucket.

create table if not exists public.task_attachments (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references public.tasks(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  file_name     text not null,
  file_size     bigint not null,
  mime_type     text not null default 'application/octet-stream',
  storage_path  text not null,  -- path inside the "task-attachments" bucket
  created_at    timestamptz not null default now()
);

-- Enable RLS
alter table public.task_attachments enable row level security;

-- Users can only see/manage their own attachments
create policy "Users manage own attachments"
  on public.task_attachments
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Index for fast lookup by task
create index if not exists task_attachments_task_id_idx on public.task_attachments(task_id);

-- ─── Storage bucket ──────────────────────────────────────────────────────────
-- Create the storage bucket (run via dashboard if Supabase CLI not wired).
-- INSERT INTO storage.buckets (id, name, public) VALUES ('task-attachments', 'task-attachments', false)
-- ON CONFLICT (id) DO NOTHING;

-- Storage RLS: users can only access files under their own user_id prefix
-- (paths are stored as "<user_id>/<task_id>/<filename>")
-- insert into storage.policies ... handled via Supabase dashboard or storage API.
