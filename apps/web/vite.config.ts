import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

import { precompressAssets } from './scripts/precompressed-assets.ts';

/**
 * The browser's libraries go in chunks of their own, apart from the app's
 * code, so their file names change only when the libraries, or the parts of
 * them the app uses, change. Most deploys then send a returning reader just
 * the app's few changed kilobytes instead of every script again. The editor
 * gets a chunk of its own, which only a day's page loads.
 */
const editorPackages =
  /[\\/]node_modules[\\/](?:@tiptap[\\/]|prosemirror-|marked[\\/]|linkifyjs[\\/]|rope-sequence[\\/]|orderedmap[\\/]|w3c-keyname[\\/])/u;
/**
 * TanStack Start's client entry and the modules that start the app import the
 * app's router, so they stay with the app; in the libraries' chunk they would
 * tie its name to every change of the app.
 */
const appStarters =
  /[\\/](?:default-entry[\\/]|hydrateStart\.js$|StartClient\.js$)/u;
const libraryChunks = [
  {
    name: 'libraries',
    test: (id: string): boolean =>
      id.includes('/node_modules/') &&
      !editorPackages.test(id) &&
      !appStarters.test(id),
    priority: 2,
    // Only the libraries themselves, not the app code a library imports.
    includeDependenciesRecursively: false,
  },
  { name: 'editor', test: editorPackages, priority: 1 },
];
const runtimeChunk = /^assets[\\/]rolldown-runtime-/u;

const keepLibrariesApart = (): Plugin => ({
  name: 'postlude:keep-libraries-apart',
  applyToEnvironment: (environment) => environment.name === 'client',
  generateBundle: (_options, bundle) => {
    const isLibraryChunk = (file: string): boolean => {
      const output = bundle[file];
      return (
        runtimeChunk.test(file) ||
        (output?.type === 'chunk' && output.name === 'editor')
      );
    };
    const appImports = Object.values(bundle).flatMap((chunk) =>
      chunk.type === 'chunk' && chunk.name === 'libraries'
        ? [...chunk.imports, ...chunk.dynamicImports].filter(
            (file) => !isLibraryChunk(file),
          )
        : [],
    );
    if (appImports.length > 0) {
      throw new Error(
        `The libraries' chunk imports app code from ${appImports.join(', ')}. Keep the module that imports it out of the libraries group in vite.config.ts.`,
      );
    }
  },
});

const config = defineConfig({
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: { codeSplitting: { groups: libraryChunks } },
        },
      },
    },
    ssr: {
      build: {
        rollupOptions: {
          // Keep the database workspace boundary explicit regardless of install layout.
          external: (id) =>
            id === '@postlude/db' || id.startsWith('@postlude/db/'),
        },
      },
    },
  },
  resolve: { tsconfigPaths: true },
  plugins: [
    tailwindcss(),
    tanstackStart(),
    viteReact(),
    precompressAssets(),
    keepLibrariesApart(),
  ],
});

export default config;
