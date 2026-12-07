-- Each report's text records which version of reportPlainText wrote it. The
-- texts stored so far are version 1, which left out what the timeline names;
-- the journal migration then writes them again at the current version.
ALTER TABLE "agent_area" DROP CONSTRAINT "agent_area_wrap_complete";--> statement-breakpoint
ALTER TABLE "agent_area" ADD COLUMN "report_text_version" integer;--> statement-breakpoint
UPDATE "agent_area" SET "report_text_version" = 1 WHERE "report_text" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_area" ADD CONSTRAINT "agent_area_wrap_complete" CHECK (num_nonnulls("agent_area"."day_metrics", "agent_area"."metrics_version", "agent_area"."report_document", "agent_area"."report_text", "agent_area"."report_text_version", "agent_area"."report_model", "agent_area"."report_generated_at") in (0, 7));
--> statement-breakpoint
GRANT INSERT (report_text_version) ON TABLE agent_area TO postlude_agent;--> statement-breakpoint
GRANT UPDATE (report_text_version) ON TABLE agent_area TO postlude_agent;
