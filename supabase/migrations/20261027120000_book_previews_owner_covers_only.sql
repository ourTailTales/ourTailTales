-- Owners may only read and write their saved books' cover thumbnails in
-- `book-previews`, not PDFs.
--
-- The original policies (20260917114038_create_book_projects.sql) let a
-- signed-in user read, upload, replace and delete anything under
-- `<their uid>/...`. The browser used that to upload the clean whole book as
-- `<uid>/<book>/preview.pdf`, and any free account could then read it straight
-- out of the bucket with its own token, whatever the book page chose to serve.
--
-- Saved books' PDFs are now written by the server under `library/...` (no
-- user's uid is ever "library", so no owner can reach those) and signed by the
-- server after it has checked the reader. Books saved before that still point
-- at `<uid>/<book>/preview.pdf`; the page signs those with the service role
-- too, so taking owners' direct access to them away breaks nothing.
--
-- What is left to owners is the one thing only their browser can make: the
-- cover thumbnail, `<uid>/<book>/cover.jpg` or `cover.webp`.

drop policy if exists "Users read their own book previews" on storage.objects;
drop policy if exists "Users upload their own book previews" on storage.objects;
drop policy if exists "Users replace their own book previews" on storage.objects;
drop policy if exists "Users delete their own book previews" on storage.objects;

create policy "Users read their own book covers"
on storage.objects for select
to authenticated
using (
  bucket_id = 'book-previews'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~ '^[^/]+/[^/]+/cover\.(jpg|webp)$'
);

create policy "Users upload their own book covers"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'book-previews'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~ '^[^/]+/[^/]+/cover\.(jpg|webp)$'
);

create policy "Users replace their own book covers"
on storage.objects for update
to authenticated
using (
  bucket_id = 'book-previews'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~ '^[^/]+/[^/]+/cover\.(jpg|webp)$'
)
with check (
  bucket_id = 'book-previews'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~ '^[^/]+/[^/]+/cover\.(jpg|webp)$'
);

create policy "Users delete their own book covers"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'book-previews'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~ '^[^/]+/[^/]+/cover\.(jpg|webp)$'
);
