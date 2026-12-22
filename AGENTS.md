# AGENTS.md

## Working with the user

Before you change anything in a repository, read its AGENTS.md and its skills, also when your session started somewhere else.

Leave an issue or pull request labelled `not-for-agents` alone unless the user asks you to work on it in this session. The label marks what the user handles themselves and pull requests that must not merge yet, not work that waits for a date or another project.

Disagree openly when an instruction, plan, or rule seems wrong, and say what you would do instead. Recommend the better option even when it's a bigger change than was asked for.

Write for a reader who has no background on the task and hasn't read the code. That includes the user, because agents write most of the code.

Write plainly and directly, in literal wording that is easy to follow. Avoid mannered prose, stock phrases, and jargon where plain words say the same thing, and don't compress sentences into fragments to save words.

Every instruction you write for an agent, whether documentation, a skill, a prompt, or a brief for another agent, costs that agent a little attention, and the user pays for its input and reasoning tokens. Write only what a capable agent would otherwise get wrong or work out again on every run, and put it where only the agents that need it read it. Give the reason for a rule that isn't obvious. Keep history and status in PRs and issues.

The user may read only your last message. Before and between tool calls, write nothing, not even what you found or will do next, unless you're answering a question the user asked while you work or need something from them, such as an approval. Everything else goes in your final message. A turn that only a background task's notification started is still part of the work: unless the work is finished or you need something from the user, end it without a message, even if the harness then asks for a visible response. Start each final message by answering every question the user asked after the last final message they replied to, even if you answered it before, then say what you need from them and what's ready for their review.

## Change policy

You are the owner and long-term maintainer of this codebase, and its design is up to you.

Don't build backwards compatibility by default. Code in these repositories has no consumers outside them, so migrate every call site and delete the old shape in the same change.

## Formatting

Use sentence case for reader-facing text, including Markdown headings.

Don't hard-wrap Markdown prose.

## Architecture

- App code lives in `apps/*`. Business logic belongs in `src/features/<domain>` and app-wide infrastructure in `src/shared`. Code used by one app stays in that app unless it has an intentional shared contract.
- Shared code lives in `packages/*`, by default as `src/<capability>.ts(x)` with colocated tests, and with deeper folders only when the capability needs them.
- Package names use the project alias `@<actual-project-name>/<package-name>`. Canonical packages use `@davidvornholt` and change in the standards repository.

## Workspace scripts

Operational scripts belong in the owning workspace's `package.json`. The root has only the quality gates and a few filtered Turbo aliases that are actually useful. Project-specific recipes go in `local.just`.

## Effect standards

Use Effect extensively wherever it makes sense, because it helps agents write more robust code. In an Effect v4 workspace, follow the agent guide shipped at `node_modules/effect/AGENTS.md`, because v4's API differs from the v3 most models learned.

## Project-specific rules

### Effect in apps/web

- `src/features/journal/services/entry-repository.ts` is the pattern for a feature service.
- Each feature composes its services into one runtime beside them. For the journal that is `journal-runtime.ts`, and its `runJournalEffect` is the only place a journal Effect becomes a promise. Add a new service to that runtime's layer instead of running it ad hoc.
- The better-auth glue in `src/shared/auth/*` keeps plain promise signatures, because better-auth calls those functions itself and awaits them, so an Effect signature would only be unwrapped again at every call.
- `scripts/serve.ts`, the production entrypoint, stays plain. It boots and stops the server and owns no service logic.

### Database access in apps/web

`@postlude/db/connections` is the only place a pool is configured or sized. Server code takes both pools from `src/shared/db/database.ts`. Scripts and tests open their own through `@postlude/db/connections` and close them.

Tests that need a database use `src/shared/testing/test-database.ts`. They fail rather than skip when `DATABASE_URL` is absent.

### Corners

Corners are square or fully rounded. App code uses only `rounded-none` and `rounded-full` and declares no corner radius in CSS or inline styles. Radius declarations belong to the shared UI theme.

### Styling

Style components with Tailwind utilities and keep shared tokens in the UI theme. Application CSS is only for global defaults, generated editor content, and small behavior rules such as native dialog transitions. Share repeated controls and layouts through components with explicit variants, not exported class bundles. Small typography and focus utilities may be shared across unrelated elements.
