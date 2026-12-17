-- Shopify integration faults are operational incidents, not client notifications.
-- Keep webhook_events (and all errors) available to the authenticated platform admin.
CREATE OR REPLACE FUNCTION public.queue_portal_sync_notification()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.queue_portal_sync_notification() FROM public, anon, authenticated;
