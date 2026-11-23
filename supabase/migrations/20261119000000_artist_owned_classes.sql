-- Migration: 20261119000000_artist_owned_classes
-- Description: Artists create, publish, edit, and delete their own online
--   classes without admin approval. Admins keep full management control.
--   Public visitors (including anonymous) can view published classes.
--   Existing class records, enrollments, and the thumbnails bucket are kept.

-- ============================================
-- INDEX for ownership lookups
-- ============================================
CREATE INDEX IF NOT EXISTS online_classes_created_by_idx
  ON public.online_classes (created_by, created_at DESC);

-- ============================================
-- TABLE POLICIES
-- ============================================
DROP POLICY IF EXISTS online_classes_read_published ON public.online_classes;

-- Public visitors (anon and signed-in) can view published classes.
CREATE POLICY online_classes_read_published
  ON public.online_classes
  FOR SELECT
  TO anon, authenticated
  USING (published = true);

-- Artists always see their own classes, including unpublished drafts.
CREATE POLICY online_classes_artist_read_own
  ON public.online_classes
  FOR SELECT
  TO authenticated
  USING (
    created_by = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      WHERE profile.id = auth.uid()::text
        AND profile.role IN ('artist', 'admin')
        AND profile.account_status IN ('active', 'pending')
        AND profile.is_demo = false
    )
  );

-- Active artists publish immediately: no approval queue.
CREATE POLICY online_classes_artist_insert_own
  ON public.online_classes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      WHERE profile.id = auth.uid()::text
        AND profile.role = 'artist'
        AND profile.account_status = 'active'
        AND profile.is_demo = false
    )
  );

-- Artists edit only their own classes; admins keep full control.
CREATE POLICY online_classes_artist_update_own
  ON public.online_classes
  FOR UPDATE
  TO authenticated
  USING (
    created_by = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      WHERE profile.id = auth.uid()::text
        AND profile.role = 'artist'
        AND profile.account_status = 'active'
        AND profile.is_demo = false
    )
  )
  WITH CHECK (
    created_by = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      WHERE profile.id = auth.uid()::text
        AND profile.role = 'artist'
        AND profile.account_status = 'active'
        AND profile.is_demo = false
    )
  );

CREATE POLICY online_classes_artist_delete_own
  ON public.online_classes
  FOR DELETE
  TO authenticated
  USING (
    created_by = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      WHERE profile.id = auth.uid()::text
        AND profile.role = 'artist'
        AND profile.account_status = 'active'
        AND profile.is_demo = false
    )
  );

-- ============================================
-- THUMBNAIL STORAGE: artists upload into their own folder
-- (admin policies below stay in place)
-- ============================================
CREATE POLICY online_class_thumbnails_artist_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'online-class-thumbnails'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.profiles AS profile
      WHERE profile.id = auth.uid()::text
        AND profile.role = 'artist'
        AND profile.account_status = 'active'
        AND profile.is_demo = false
    )
  );

CREATE POLICY online_class_thumbnails_artist_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'online-class-thumbnails'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.profiles AS profile
      WHERE profile.id = auth.uid()::text
        AND (profile.role = 'artist' OR profile.role = 'admin')
        AND profile.account_status IN ('active', 'pending')
        AND profile.is_demo = false
    )
  )
  WITH CHECK (
    bucket_id = 'online-class-thumbnails'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.profiles AS profile
      WHERE profile.id = auth.uid()::text
        AND (profile.role = 'artist' OR profile.role = 'admin')
        AND profile.account_status IN ('active', 'pending')
        AND profile.is_demo = false
    )
  );

CREATE POLICY online_class_thumbnails_artist_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'online-class-thumbnails'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.profiles AS profile
      WHERE profile.id = auth.uid()::text
        AND (profile.role = 'artist' OR profile.role = 'admin')
        AND profile.account_status IN ('active', 'pending')
        AND profile.is_demo = false
    )
  );
