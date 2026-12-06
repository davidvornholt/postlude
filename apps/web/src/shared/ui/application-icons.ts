/**
 * The icon links for every Postlude document. Vite copies the files from
 * `public/` to the site root. The ICO declares one size so browsers that read
 * SVG icons prefer the SVG; it remains for the ones that do not.
 *
 * The icon is a lit window on the night wall: dark glass, three lamp-coloured
 * slats rising from the sill. Its colours are the night scheme's, written as
 * hex because an icon file cannot read the theme, and its shapes sit on a
 * 4-unit grid of a 64-unit square so they stay sharp at 16 and 32 pixels. The
 * ICO and the touch icon are renderings of the same drawing, so a change to
 * one is a change to all three.
 */
export const applicationIconLinks = [
  { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
  { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
  { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
] as const;
