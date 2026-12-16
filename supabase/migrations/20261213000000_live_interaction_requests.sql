CREATE TABLE IF NOT EXISTS public.live_interaction_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.live_stream_classes(id) ON DELETE CASCADE,
  requester_id text NOT NULL,
  requester_name text,
  media_type text NOT NULL CHECK (media_type IN ('audio', 'video')),
  status text NOT NULL DEFAULT 'requested' CHECK (
    status IN ('requested', 'approved', 'declined', 'ended')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS live_interaction_requests_active_unique_idx
  ON public.live_interaction_requests (class_id, requester_id)
  WHERE status IN ('requested', 'approved');

CREATE INDEX IF NOT EXISTS live_interaction_requests_class_status_idx
  ON public.live_interaction_requests (class_id, status, created_at);

ALTER TABLE public.live_interaction_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.live_interaction_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.live_interaction_requests TO service_role;
