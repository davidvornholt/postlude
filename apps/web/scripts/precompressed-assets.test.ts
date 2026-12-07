import { afterAll, describe, expect, it } from 'bun:test';
import { rm } from 'node:fs/promises';
import { brotliDecompressSync } from 'node:zlib';

import { acceptedEncodings, encodings } from './precompressed-assets.ts';
import { createFetchHandler } from './serve.ts';

const script = 'console.log("postlude");'.repeat(100);
const assetPath = '/assets/app-abcd1234.js';
const root = `${Bun.env.TMPDIR ?? '/tmp'}/postlude-precompressed-${crypto.randomUUID()}`;
const clientDir = `${root}/client`;

await Bun.write(`${clientDir}${assetPath}`, script);
await Promise.all(
  encodings.map(async ({ suffix, compress }) =>
    Bun.write(
      `${clientDir}${assetPath}${suffix}`,
      await compress(Buffer.from(script)),
    ),
  ),
);

const handler = await createFetchHandler(
  clientDir,
  () => new Response('ssr-handled'),
);

const fetchAsset = (acceptEncoding?: string) =>
  handler(
    new Request(`http://127.0.0.1${assetPath}`, {
      headers:
        acceptEncoding === undefined
          ? {}
          : { 'accept-encoding': acceptEncoding },
    }),
  );

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('precompressed assets', () => {
  it('sends the brotli copy to a browser that accepts it', async () => {
    const response = await fetchAsset('gzip, deflate, br, zstd');

    expect(response.headers.get('content-encoding')).toBe('br');
    expect(response.headers.get('content-type')).toStartWith('text/javascript');
    expect(response.headers.get('vary')).toBe('accept-encoding');
    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=31536000, immutable',
    );
    expect(
      brotliDecompressSync(
        Buffer.from(await response.arrayBuffer()),
      ).toString(),
    ).toBe(script);
  });

  it('falls back to gzip, then to the file itself', async () => {
    const gzipped = await fetchAsset('gzip, br;q=0');
    expect(gzipped.headers.get('content-encoding')).toBe('gzip');

    const plain = await fetchAsset();
    expect(plain.headers.get('content-encoding')).toBeNull();
    expect(await plain.text()).toBe(script);
  });

  it('ignores encodings refused with q=0', () => {
    expect([...acceptedEncodings('GZIP;q=0.0, br ;q=0.5, zstd')]).toEqual([
      'br',
      'zstd',
    ]);
  });
});
