-- Record an email before returning the ticket response. The after-response
-- sender changes pending to sent/failed; a stuck pending row is visible to staff.
ALTER TABLE public.ticket_delivery_logs
  DROP CONSTRAINT IF EXISTS ticket_delivery_logs_status_check;

ALTER TABLE public.ticket_delivery_logs
  ADD CONSTRAINT ticket_delivery_logs_status_check
  CHECK (status IN ('pending', 'sent', 'failed'));

CREATE INDEX IF NOT EXISTS idx_ticket_delivery_pending
  ON public.ticket_delivery_logs (sent_at)
  WHERE status = 'pending';
