DROP INDEX IF EXISTS public.live_interaction_requests_active_unique_idx;

DO $$
DECLARE
  status_constraint text;
BEGIN
  FOR status_constraint IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.live_interaction_requests'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.live_interaction_requests DROP CONSTRAINT %I',
      status_constraint
    );
  END LOOP;
END $$;

UPDATE public.live_interaction_requests
SET status = CASE status
  WHEN 'requested' THEN 'pending'
  WHEN 'declined' THEN 'rejected'
  WHEN 'ended' THEN 'completed'
  ELSE status
END
WHERE status IN ('requested', 'declined', 'ended');

WITH duplicate_active_requests AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY class_id, requester_id
      ORDER BY
        CASE WHEN status = 'approved' THEN 0 ELSE 1 END,
        created_at DESC,
        id
    ) AS position
  FROM public.live_interaction_requests
  WHERE status IN ('pending', 'approved')
)
UPDATE public.live_interaction_requests AS requests
SET status = 'cancelled',
    updated_at = now()
FROM duplicate_active_requests AS duplicates
WHERE requests.id = duplicates.id
  AND duplicates.position > 1;

ALTER TABLE public.live_interaction_requests
  ALTER COLUMN status SET DEFAULT 'pending',
  ADD CONSTRAINT live_interaction_requests_status_check
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'completed'));

CREATE UNIQUE INDEX live_interaction_requests_active_unique_idx
  ON public.live_interaction_requests (class_id, requester_id)
  WHERE status IN ('pending', 'approved');
