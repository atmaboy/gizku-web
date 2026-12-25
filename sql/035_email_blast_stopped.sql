-- User yang minta berhenti menerima email blast. Null = tetap menerima.
alter table users add column if not exists email_blast_stopped_at timestamptz;
