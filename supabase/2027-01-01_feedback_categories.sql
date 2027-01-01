-- Feedback: zwei neue Arten "Lob" (praise) und "Kritik" (criticism), Menuepunkt "Deine Meinung" (452.41).
-- Idempotent. Erst Test, dann Prod. Ohne diese Migration schickt die App Lob/Kritik als "Sonstiges" mit Vorsatz.
alter table public.feedback drop constraint if exists feedback_category_check;
alter table public.feedback add constraint feedback_category_check
  check (category in ('bug', 'idea', 'other', 'praise', 'criticism'));
