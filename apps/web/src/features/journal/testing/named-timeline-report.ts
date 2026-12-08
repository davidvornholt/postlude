const paragraph = {
  kind: 'paragraph',
  text: ['Merged ', { code: 'parser' }],
} as const;

const at = (clock: string) => `2026-10-29T${clock}:00+01:00`;

/** A report whose timeline names one of each thing it can, then a paragraph. */
export const namedTimeline = {
  version: 1,
  blocks: [
    {
      kind: 'timeline',
      heading: 'Timeline',
      notes: ['Mail was read from one mailbox'],
      areas: ['Side projects'],
      groups: [
        {
          title: 'Day',
          rows: [
            {
              label: 'Moments',
              marks: [
                {
                  kind: 'moment',
                  at: at('09:30'),
                  label: 'Decided on Opus',
                },
                { kind: 'prompt', at: at('09:40') },
              ],
            },
            {
              label: 'Appointments',
              marks: [
                {
                  kind: 'appointment',
                  start: at('12:00'),
                  end: at('13:00'),
                  title: 'Lunch with Ana',
                },
              ],
            },
          ],
        },
        {
          title: 'Screen time',
          rows: [
            {
              label: 'Code',
              marks: [
                {
                  kind: 'screen',
                  area: 'Side projects',
                  start: at('09:00'),
                  end: at('10:00'),
                  minutes: 60,
                  projects: ['postlude'],
                  threads: ['Parser refactor'],
                  apps: [{ name: 'Inkwell', minutes: 60 }],
                  windows: ['Notes - Editor'],
                },
              ],
            },
          ],
        },
        {
          title: 'Side projects',
          rows: [
            {
              label: 'Parser refactor',
              note: 'postlude',
              marks: [
                {
                  kind: 'run',
                  start: at('09:10'),
                  end: at('09:50'),
                  pullRequests: [
                    {
                      repository: 'demo',
                      number: 7,
                      title: 'Parse faster',
                    },
                  ],
                },
              ],
            },
            {
              label: 'Other',
              area: 'Side projects',
              rest: true,
              // The row's whole day names what its stretch gives only among the rest.
              inFront: [
                {
                  kind: 'window',
                  app: 'Penwell',
                  title: 'Seed list',
                  seconds: 270,
                },
                { kind: 'thread', name: 'Tidy tests', seconds: 60 },
                {
                  kind: 'window',
                  app: 'Penwell',
                  title: 'Sowing dates',
                  seconds: 20,
                },
                { kind: 'thread', name: 'Water the beds', seconds: 10 },
              ],
              marks: [
                {
                  kind: 'screen',
                  start: at('10:10'),
                  end: at('10:16'),
                  minutes: 6,
                  inFront: [
                    {
                      kind: 'window',
                      app: 'Penwell',
                      title: 'Seed list',
                      seconds: 270,
                    },
                    { kind: 'thread', name: 'Tidy tests', seconds: 60 },
                    { kind: 'more', count: 2, seconds: 30 },
                  ],
                },
              ],
            },
          ],
        },
        {
          title: 'Landed and sent',
          rows: [
            {
              label: 'Pull requests',
              marks: [
                {
                  kind: 'pullRequest',
                  at: at('10:00'),
                  repository: 'demo',
                  number: 7,
                  title: 'Parse faster',
                  summary: 'The parser reads each line once.',
                },
              ],
            },
            {
              label: 'Sent mail',
              marks: [
                {
                  kind: 'mail',
                  at: at('11:00'),
                  mailbox: 'Work',
                  subject: 'Garden plan',
                },
              ],
            },
          ],
        },
      ],
    },
    paragraph,
  ],
};
