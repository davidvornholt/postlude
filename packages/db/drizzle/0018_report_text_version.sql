-- Each report's text records which version of reportPlainText wrote it, and
-- the journal migration writes texts below the current version again. A text
-- without a version is version 1: the texts stored before this column, and
-- any an earlier release writes after a rollback. So the column stays out of
-- agent_area_wrap_complete, which that release could not satisfy.
ALTER TABLE "agent_area" ADD COLUMN "report_text_version" integer;--> statement-breakpoint
GRANT INSERT (report_text_version) ON TABLE agent_area TO postlude_agent;--> statement-breakpoint
GRANT UPDATE (report_text_version) ON TABLE agent_area TO postlude_agent;
