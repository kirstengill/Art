-- Remove private conversation / price-negotiation access.
--
-- The private conversation feature (artist ↔ collector messaging, offers,
-- and purchase intents recorded inside conversations) was removed from the
-- application. The artwork offer negotiation is no longer part of the
-- product: collectors acquire works through administrator-reviewed purchase
-- requests (the "Buy Now" workflow) instead.
--
-- These tables are intentionally KEPT (not dropped) so historical records
-- are never destroyed, but all client-facing access is revoked. The Express
-- API no longer reads or writes them.

COMMENT ON TABLE public.conversations IS
  'LEGACY — retained after the private conversation feature was removed. No longer used by the application. Do not drop: preserves historical records.';

COMMENT ON TABLE public.messages IS
  'LEGACY — retained after the private conversation feature was removed. No longer used by the application. Do not drop: preserves historical records.';

COMMENT ON TABLE public.artwork_offers IS
  'LEGACY — retained after the private conversation feature was removed. No longer used by the application. Do not drop: preserves historical records.';

-- Remove client-facing grants. Only the server-only service role (used for
-- trusted administration) retains access.
REVOKE ALL ON public.conversations FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.messages FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.artwork_offers FROM PUBLIC, anon, authenticated;

-- Remove the tables from the realtime publication if they were added.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename IN ('conversations', 'messages', 'artwork_offers')
  ) THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.conversations, public.messages, public.artwork_offers;
  END IF;
END
$$;
