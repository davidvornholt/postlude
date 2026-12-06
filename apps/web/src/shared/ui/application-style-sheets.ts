import signikaCss from '@fontsource-variable/signika/full.css?url';
import vollkornCss from '@fontsource-variable/vollkorn/wght.css?url';
import vollkornItalicCss from '@fontsource-variable/vollkorn/wght-italic.css?url';

// biome-ignore lint/correctness/noUnresolvedImports: Vite turns this canonical app stylesheet into its hashed production asset URL.
import appCss from '../../styles.css?url';

export type ApplicationStyleSheetHrefs = readonly [string, ...Array<string>];

/** The complete ordered stylesheet set for every Postlude document. */
export const applicationStyleSheetHrefs: ApplicationStyleSheetHrefs = [
  signikaCss,
  vollkornCss,
  vollkornItalicCss,
  appCss,
];
