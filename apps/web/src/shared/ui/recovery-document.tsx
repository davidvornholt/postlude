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
      {/* biome-ignore lint/style/noHeadElement: This is a complete standalone HTTP recovery document, not a Next.js page. */}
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
        <main className="flex min-h-svh flex-col justify-center bg-background py-16">
          <PageFrame>
            <section aria-labelledby={headingId}>
              {/* The wordmark as the bar sets it, since this page has no bar. */}
              <p className="font-semibold text-[0.9375rem] text-ink">
                Postlude
              </p>
              <h1 className={`mt-8 text-ink ${pageTitleClass}`} id={headingId}>
                {heading}
              </h1>
              <p className={`${readingMeasureClass} mt-6 text-ink text-lg`}>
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
