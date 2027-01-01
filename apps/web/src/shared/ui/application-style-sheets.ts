import signikaCss from '@fontsource-variable/signika/full.css?url';
import vollkornItalicCss from '@fontsource-variable/vollkorn/wght-italic.css?url';
import vollkornCss from '@fontsource-variable/vollkorn/wght.css?url';

import appCss from '../../styles.css?url';

export type ApplicationStyleSheetHrefs = readonly [string, ...Array<string>];

/** The complete ordered stylesheet set for every Postlude document. */
export const applicationStyleSheetHrefs: ApplicationStyleSheetHrefs = [
  signikaCss,
  vollkornCss,
  vollkornItalicCss,
  appCss,
];
