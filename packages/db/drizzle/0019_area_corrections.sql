-- /wrap stores the wrapping agent's area corrections with each day, so it can
-- measure a stored day again with them. Days stored before this column have
-- none, and so do days an earlier release stores after a rollback, so it stays
-- out of agent_area_wrap_complete.
ALTER TABLE "agent_area" ADD COLUMN "area_corrections" jsonb;--> statement-breakpoint
ALTER TABLE "agent_area" ADD CONSTRAINT "agent_area_area_corrections_object" CHECK ("agent_area"."area_corrections" is null or jsonb_typeof("agent_area"."area_corrections") = 'object');--> statement-breakpoint
GRANT SELECT (area_corrections) ON TABLE agent_area TO postlude_agent;--> statement-breakpoint
GRANT INSERT (area_corrections) ON TABLE agent_area TO postlude_agent;--> statement-breakpoint
GRANT UPDATE (area_corrections) ON TABLE agent_area TO postlude_agent;