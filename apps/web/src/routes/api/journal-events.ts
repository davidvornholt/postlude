import { createFileRoute } from '@tanstack/react-router';
import { journalEvents } from '#/features/journal/services/journal-events.ts';
import { sessionRequired } from '#/shared/auth/auth-middleware.ts';

export const Route = createFileRoute('/api/journal-events')({
  server: {
    middleware: [sessionRequired],
    handlers: { GET: ({ request }) => journalEvents(request) },
  },
});
