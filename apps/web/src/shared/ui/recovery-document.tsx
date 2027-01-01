import { useId } from 'react';
import { ActionAnchor } from './action.tsx';
import { applicationIconLinks } from './application-icons.ts';
import type { ApplicationStyleSheetHrefs } from './application-style-sheets.ts';
import { pageTitleClass, readingMeasureClass } from './design-classes.ts';
import { PageFrame } from './page-frame.tsx';

export type RecoveryDocumentProps = {
  readonly actionHref: string;
  readonly actionLabel: string;
  readonly heading: string;
  readonly message: string;
  readonly styleSheetHrefs: ApplicationStyleSheetHrefs;
  readonly title: string;
};

// Server rendering escapes content and shares the same controls as hydrated recovery pages.
export const RecoveryDocument = ({
  actionHref,
  actionLabel,
  heading,
  message,
  styleSheetHrefs,
  title,
}: RecoveryDocumentProps) => {
  const headingId = useId();
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        {applicationIconLinks.map((link) => (
          <link key={link.href} {...link} />
        ))}
        {styleSheetHrefs.map((href) => (
          <link key={href} rel="stylesheet" href={href} />
        ))}
      </head>
      <body>
        <main className="bg-background flex min-h-svh flex-col justify-center py-16">
          <PageFrame>
            <section aria-labelledby={headingId}>
              {/* The wordmark as the bar sets it, since this page has no bar. */}
              <p className="text-ink text-[0.9375rem] font-semibold">
                Postlude
              </p>
              <h1 className={`text-ink mt-8 ${pageTitleClass}`} id={headingId}>
                {heading}
              </h1>
              <p className={`${readingMeasureClass} text-ink mt-6 text-lg`}>
                {message}
              </p>
              <p className="mt-10">
                <ActionAnchor autoFocus={true} href={actionHref}>
                  {actionLabel}
                </ActionAnchor>
              </p>
            </section>
          </PageFrame>
        </main>
      </body>
    </html>
  );
};
