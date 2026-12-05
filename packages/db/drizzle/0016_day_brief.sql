-- The day in brief is written with the agent note and lives beside it. Notes
-- written before this change keep their text without a brief, so the column
-- starts empty, and a brief is only ever stored together with its note.
ALTER TABLE "agent_area" DROP CONSTRAINT "agent_area_note_without_status";--> statement-breakpoint
ALTER TABLE "agent_area" ADD COLUMN "agent_note_brief" text;--> statement-breakpoint
ALTER TABLE "agent_area" ADD CONSTRAINT "agent_area_brief_with_note" CHECK ("agent_area"."agent_note_brief" is null or "agent_area"."agent_note" is not null);--> statement-breakpoint
ALTER TABLE "agent_area" ADD CONSTRAINT "agent_area_note_without_status" CHECK ("agent_area"."agent_note_status" is not null or num_nonnulls("agent_area"."agent_note", "agent_area"."agent_note_brief", "agent_area"."agent_note_model", "agent_area"."agent_note_revision", "agent_area"."agent_note_error", "agent_area"."agent_note_requested_at", "agent_area"."agent_note_generated_at") = 0);