-- Agents write one note a week, on its Sunday, instead of one on every day.
-- Every closed day still gets its day in brief, now without a note beside it.
-- The notes on single days stay in "agent_note", which nothing writes any more.
ALTER TABLE "agent_area" DROP CONSTRAINT "agent_area_brief_with_note";--> statement-breakpoint
ALTER TABLE "agent_area" DROP CONSTRAINT "agent_area_note_without_status";--> statement-breakpoint
ALTER TABLE "agent_area" DROP CONSTRAINT "agent_area_note_ready";--> statement-breakpoint
ALTER TABLE "agent_area" ADD COLUMN "agent_week_note" text;--> statement-breakpoint
ALTER TABLE "agent_area" ADD CONSTRAINT "agent_area_week_note_on_sunday" CHECK ("agent_area"."agent_week_note" is null or extract(isodow from "agent_area"."entry_date") = 7);--> statement-breakpoint
ALTER TABLE "agent_area" ADD CONSTRAINT "agent_area_note_without_status" CHECK ("agent_area"."agent_note_status" is not null or num_nonnulls("agent_area"."agent_note", "agent_area"."agent_week_note", "agent_area"."agent_note_brief", "agent_area"."agent_note_model", "agent_area"."agent_note_revision", "agent_area"."agent_note_error", "agent_area"."agent_note_requested_at", "agent_area"."agent_note_generated_at") = 0);--> statement-breakpoint
ALTER TABLE "agent_area" ADD CONSTRAINT "agent_area_note_ready" CHECK ("agent_area"."agent_note_status" is distinct from 'ready' or (num_nonnulls("agent_area"."agent_note_brief", "agent_area"."agent_note") >= 1 and num_nonnulls("agent_area"."agent_note_model", "agent_area"."agent_note_revision", "agent_area"."agent_note_generated_at") = 3));