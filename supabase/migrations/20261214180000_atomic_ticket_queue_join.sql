-- One transaction for a queue join, including the event/control checks and
-- an idempotent insert. This reduces Data API round trips during a surge.

CREATE OR REPLACE FUNCTION public.join_ticket_queue(
  p_event_id uuid,
  p_session_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_entry public.ticket_queue_entries%ROWTYPE;
BEGIN
  IF p_session_hash IS NULL OR length(p_session_hash) <> 64 THEN
    RAISE EXCEPTION 'Invalid queue session' USING ERRCODE = 'check_violation';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.events e
    WHERE e.id = p_event_id AND e.status IN ('published', 'ongoing')
  ) THEN
    RAISE EXCEPTION 'Event not available' USING ERRCODE = 'no_data_found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.ticket_queue_controls c
    WHERE c.event_id = p_event_id AND c.enabled
  ) THEN
    RAISE EXCEPTION 'Ticket queue unavailable' USING ERRCODE = 'object_not_in_prerequisite_state';
  END IF;

  INSERT INTO public.ticket_queue_entries (event_id, session_hash)
  VALUES (p_event_id, p_session_hash)
  ON CONFLICT (event_id, session_hash) DO NOTHING;

  SELECT * INTO v_entry
  FROM public.ticket_queue_entries
  WHERE event_id = p_event_id AND session_hash = p_session_hash;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Queue join failed' USING ERRCODE = 'no_data_found';
  END IF;

  RETURN jsonb_build_object(
    'id', v_entry.id,
    'status', v_entry.status,
    'queue_number', v_entry.queue_number,
    'reservation_id', v_entry.reservation_id,
    'lease_until', v_entry.lease_until
  );
END;
$$;

REVOKE ALL ON FUNCTION public.join_ticket_queue(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_ticket_queue(uuid, text) TO service_role;
