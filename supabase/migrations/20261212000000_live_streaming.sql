-- Migration: 20261212000000_live_streaming
-- Description: LiveKit live streaming tables, indexes, RLS policies and realtime publication
-- Author: Louvre Singa System
-- Created: 2026-12-12

-- LiveKit live stream classes
CREATE TABLE IF NOT EXISTS public.live_stream_classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 180),
  description text NOT NULL DEFAULT '',
  cover_image_url text,
  category text NOT NULL DEFAULT 'other' CHECK (
    category IN ('painting', 'sculpture', 'music', 'dance', 'performance', 'other')
  ),
  is_public boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'scheduled', 'ready', 'live', 'ending', 'completed', 'cancelled', 'failed')
  ),
  scheduled_at timestamptz,
  actual_start_at timestamptz,
  ended_at timestamptz,
  livekit_room text,
  viewer_count integer NOT NULL DEFAULT 0,
  peak_viewer_count integer NOT NULL DEFAULT 0,
  total_viewer_minutes numeric NOT NULL DEFAULT 0,
  created_by text REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT live_stream_classes_scheduled_time_check CHECK (
    status <> 'scheduled' OR scheduled_at IS NOT NULL
  ),
  CONSTRAINT live_stream_classes_start_time_check CHECK (
    status NOT IN ('live', 'ending') OR actual_start_at IS NOT NULL
  ),
  CONSTRAINT live_stream_classes_end_time_check CHECK (
    status NOT IN ('completed', 'cancelled') OR ended_at IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS live_stream_classes_status_idx
  ON public.live_stream_classes (status);
CREATE INDEX IF NOT EXISTS live_stream_classes_public_status_idx
  ON public.live_stream_classes (is_public, status);
CREATE INDEX IF NOT EXISTS live_stream_classes_created_by_idx
  ON public.live_stream_classes (created_by);

CREATE OR REPLACE FUNCTION public.live_stream_classes_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS live_stream_classes_set_updated_at ON public.live_stream_classes;
CREATE TRIGGER live_stream_classes_set_updated_at
  BEFORE UPDATE ON public.live_stream_classes
  FOR EACH ROW EXECUTE FUNCTION public.live_stream_classes_set_updated_at();

-- Live chat messages
CREATE TABLE IF NOT EXISTS public.live_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.live_stream_classes(id) ON DELETE CASCADE,
  sender_id text,
  sender_name text,
  sender_role text NOT NULL DEFAULT 'viewer' CHECK (
    sender_role IN ('artist', 'viewer', 'admin')
  ),
  kind text NOT NULL DEFAULT 'chat' CHECK (
    kind IN ('chat', 'announcement', 'system')
  ),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  is_hidden boolean NOT NULL DEFAULT false,
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS live_chat_messages_class_created_idx
  ON public.live_chat_messages (class_id, created_at DESC);

-- Live reactions
CREATE TABLE IF NOT EXISTS public.live_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.live_stream_classes(id) ON DELETE CASCADE,
  sender_id text NOT NULL,
  type text NOT NULL CHECK (
    type IN ('like', 'heart', 'clap', 'fire')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT live_reactions_unique UNIQUE (class_id, sender_id, type)
);

CREATE INDEX IF NOT EXISTS live_reactions_class_idx
  ON public.live_reactions (class_id);

-- Live session reports
CREATE TABLE IF NOT EXISTS public.live_session_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.live_stream_classes(id) ON DELETE CASCADE,
  reporter_id text NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 300),
  status text NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'resolved', 'dismissed')
  ),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS live_session_reports_class_idx
  ON public.live_session_reports (class_id);

-- Live session participants (viewer presence)
CREATE TABLE IF NOT EXISTS public.live_session_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.live_stream_classes(id) ON DELETE CASCADE,
  participant_id text NOT NULL,
  role text NOT NULL DEFAULT 'viewer' CHECK (
    role IN ('artist', 'viewer')
  ),
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS live_session_participants_class_participant_idx
  ON public.live_session_participants (class_id, participant_id);

CREATE INDEX IF NOT EXISTS live_session_participants_class_idx
  ON public.live_session_participants (class_id);

-- RLS: live_stream_classes
ALTER TABLE public.live_stream_classes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.live_stream_classes FROM PUBLIC, anon;
GRANT SELECT ON public.live_stream_classes TO authenticated;

DROP POLICY IF EXISTS "Live stream classes are publicly readable"
  ON public.live_stream_classes;
CREATE POLICY "Live stream classes are publicly readable"
  ON public.live_stream_classes FOR SELECT
  TO anon, authenticated
  USING (is_public AND status NOT IN ('draft'));

DROP POLICY IF EXISTS "Artists manage only their own live stream classes"
  ON public.live_stream_classes;
CREATE POLICY "Artists manage only their own live stream classes"
  ON public.live_stream_classes FOR ALL
  TO authenticated
  USING (
    created_by = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()::text
        AND p.role IN ('artist', 'admin')
        AND p.account_status IN ('active', 'pending')
        AND p.is_demo = false
    )
  )
  WITH CHECK (
    created_by = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()::text
        AND p.role IN ('artist', 'admin')
        AND p.account_status IN ('active', 'pending')
        AND p.is_demo = false
    )
  );

DROP POLICY IF EXISTS "Administrators manage all live stream classes"
  ON public.live_stream_classes;
CREATE POLICY "Administrators manage all live stream classes"
  ON public.live_stream_classes FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()::text
        AND p.role = 'admin'
        AND p.account_status = 'active'
        AND p.is_demo = false
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()::text
        AND p.role = 'admin'
        AND p.account_status = 'active'
        AND p.is_demo = false
    )
  );

-- RLS: live_chat_messages
ALTER TABLE public.live_chat_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.live_chat_messages FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.live_chat_messages TO authenticated;

DROP POLICY IF EXISTS "Live chat messages are visible for public classes"
  ON public.live_chat_messages;
CREATE POLICY "Live chat messages are visible for public classes"
  ON public.live_chat_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.live_stream_classes c
      WHERE c.id = public.live_chat_messages.class_id
        AND c.is_public
        AND c.status NOT IN ('draft')
    )
  );

DROP POLICY IF EXISTS "Authenticated users can post live chat messages"
  ON public.live_chat_messages;
CREATE POLICY "Authenticated users can post live chat messages"
  ON public.live_chat_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid()::text IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.live_stream_classes c
      WHERE c.id = public.live_chat_messages.class_id
        AND c.is_public
        AND c.status NOT IN ('draft')
    )
  );

DROP POLICY IF EXISTS "Message senders or administrators can hide messages"
  ON public.live_chat_messages;
CREATE POLICY "Message senders or administrators can hide messages"
  ON public.live_chat_messages FOR UPDATE
  TO authenticated
  USING (
    auth.uid()::text = public.live_chat_messages.sender_id
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()::text
        AND p.role = 'admin'
        AND p.account_status = 'active'
        AND p.is_demo = false
    )
  )
  WITH CHECK (auth.uid()::text = public.live_chat_messages.sender_id
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()::text
        AND p.role = 'admin'
        AND p.account_status = 'active'
        AND p.is_demo = false
    ));

-- RLS: live_reactions
ALTER TABLE public.live_reactions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.live_reactions FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.live_reactions TO authenticated;

DROP POLICY IF EXISTS "Live reactions are visible for public classes"
  ON public.live_reactions;
CREATE POLICY "Live reactions are visible for public classes"
  ON public.live_reactions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.live_stream_classes c
      WHERE c.id = public.live_reactions.class_id
        AND c.is_public
        AND c.status NOT IN ('draft')
    )
  );

DROP POLICY IF EXISTS "Authenticated users can react to live classes"
  ON public.live_reactions;
CREATE POLICY "Authenticated users can react to live classes"
  ON public.live_reactions FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid()::text IS NOT NULL
    AND auth.uid()::text = public.live_reactions.sender_id
    AND EXISTS (
      SELECT 1 FROM public.live_stream_classes c
      WHERE c.id = public.live_reactions.class_id
        AND c.is_public
        AND c.status NOT IN ('draft')
    )
  );

-- RLS: live_session_reports
ALTER TABLE public.live_session_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.live_session_reports FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.live_session_reports TO authenticated;

DROP POLICY IF EXISTS "Administrators can review live session reports"
  ON public.live_session_reports;
CREATE POLICY "Administrators can review live session reports"
  ON public.live_session_reports FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()::text
        AND p.role = 'admin'
        AND p.account_status = 'active'
        AND p.is_demo = false
    )
  );

DROP POLICY IF EXISTS "Authenticated users can report live classes"
  ON public.live_session_reports;
CREATE POLICY "Authenticated users can report live classes"
  ON public.live_session_reports FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid()::text IS NOT NULL
    AND auth.uid()::text = public.live_session_reports.reporter_id
    AND EXISTS (
      SELECT 1 FROM public.live_stream_classes c
      WHERE c.id = public.live_session_reports.class_id
    )
  );

-- RLS: live_session_participants
ALTER TABLE public.live_session_participants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.live_session_participants FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.live_session_participants TO authenticated;

DROP POLICY IF EXISTS "Live session participants are visible for public classes"
  ON public.live_session_participants;
CREATE POLICY "Live session participants are visible for public classes"
  ON public.live_session_participants FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.live_stream_classes c
      WHERE c.id = public.live_session_participants.class_id
        AND c.is_public
        AND c.status NOT IN ('draft')
    )
  );

DROP POLICY IF EXISTS "Users can register as live session participants"
  ON public.live_session_participants;
CREATE POLICY "Users can register as live session participants"
  ON public.live_session_participants FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.live_stream_classes c
      WHERE c.id = public.live_session_participants.class_id
        AND c.is_public
        AND c.status NOT IN ('draft')
    )
  );

-- Realtime publication for live streaming data
DO $$
DECLARE
  t text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOR t IN SELECT 'public.live_stream_classes'::text
      UNION ALL SELECT 'public.live_chat_messages'::text
      UNION ALL SELECT 'public.live_reactions'::text
      UNION ALL SELECT 'public.live_session_participants'::text
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = split_part(t, '.', 2)
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %s', t);
      END IF;
    END LOOP;
  END IF;
END $$;
