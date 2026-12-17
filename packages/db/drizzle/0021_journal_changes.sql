-- Both the CLI and the web server write this table. Announce only the date
-- and only after a report or note result has been stored.
CREATE FUNCTION notify_journal_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.agent_note_status IS DISTINCT FROM 'pending'
     OR NEW.report_generated_at IS DISTINCT FROM OLD.report_generated_at
     OR NEW.day_metrics IS DISTINCT FROM OLD.day_metrics THEN
    PERFORM pg_notify('journal_changes', to_char(NEW.entry_date, 'YYYY-MM-DD'));
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER journal_changes
AFTER INSERT OR UPDATE OF day_metrics, report_document, agent_note_status, agent_note_brief
ON agent_area FOR EACH ROW EXECUTE FUNCTION notify_journal_change();
