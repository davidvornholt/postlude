-- "Would you repeat this day?" is no longer optional, so a closed day needs it
-- as well as energy and progress. Every day closed before this change has it.
ALTER TABLE "day_rating" DROP CONSTRAINT "day_rating_closed_when_rated";--> statement-breakpoint
ALTER TABLE "day_rating" ADD CONSTRAINT "day_rating_closed_when_rated" CHECK ("day_rating"."closed_at" is null or ("day_rating"."energy" is not null and "day_rating"."progress" is not null and "day_rating"."repeat_day" is not null));