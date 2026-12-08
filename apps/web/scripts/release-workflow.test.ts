import { describe, expect, it } from 'bun:test';

const repositoryRoot = new URL('../../../', import.meta.url);

const readWorkflow = (name: string): Promise<string> =>
  globalThis.Bun.file(
    new URL(`.github/workflows/${name}`, repositoryRoot),
  ).text();

// The next step of the same job, or the next job.
const stepBoundary = /\n(?: {6}- name: | {2}\S)/u;

const extractStep = (workflow: string, stepName: string): string => {
  const stepStart = workflow.indexOf(`      - name: ${stepName}\n`);
  if (stepStart === -1) {
    throw new Error(`Workflow step not found: ${stepName}`);
  }
  const rest = workflow.slice(stepStart + 1);
  const next = rest.search(stepBoundary);
  return workflow.slice(
    stepStart,
    next === -1 ? undefined : stepStart + 1 + next,
  );
};

const extractRunScript = (workflow: string, stepName: string): string => {
  const step = extractStep(workflow, stepName);
  const runStart = step.indexOf('        run: |\n');
  if (runStart === -1) {
    throw new Error(`Workflow step has no run script: ${stepName}`);
  }
  const lines = step.slice(runStart + '        run: |\n'.length).split('\n');
  const scriptLines: Array<string> = [];
  for (const line of lines) {
    if (!(line.startsWith('          ') || line.length === 0)) {
      break;
    }
    scriptLines.push(line.slice(10));
  }
  return scriptLines.join('\n');
};

const producer = await readWorkflow('publish-container.yml');
const rollBack = await readWorkflow('roll-back.yml');
const githubExpression = (expression: string): string =>
  `\${{ ${expression} }}`;

describe('production release boundary', () => {
  const buildJob = producer.slice(
    producer.indexOf('  build:'),
    producer.indexOf('  release:'),
  );
  const releaseJob = producer.slice(producer.indexOf('  release:'));
  const releaseQueue = [
    '    concurrency:',
    '      group: app-release-postlude',
    '      cancel-in-progress: false',
    '      queue: max',
  ].join('\n');
  const releasePermissions = [
    '    permissions:',
    '      contents: read',
    '      id-token: write',
    '      packages: write',
  ].join('\n');
  const knownHost =
    'known-host: prod-1.vornholt.online ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFkom7Y24gnBa9X+gUDBZvlCnXiuKTo87ROOtlMpgNH5';
  const canonicalRepository = "github.repository == 'davidvornholt/postlude'";
  const mainRef = "github.ref == 'refs/heads/main'";

  it('builds the pushed commit beside the gate with its revision bound', () => {
    expect(buildJob).toContain("    if: github.event_name == 'push'");
    expect(buildJob).not.toContain('needs:');
    expect(buildJob).toContain(
      `org.opencontainers.image.revision=${githubExpression('github.sha')}`,
    );
    expect(buildJob).toContain('provenance: false');
    expect(buildJob).toContain(
      'cache-to: type=registry,ref=ghcr.io/davidvornholt/postlude:buildcache,mode=max,image-manifest=true,oci-mediatypes=true,compression=zstd',
    );
    expect(buildJob).not.toContain('id-token');
  });

  it('releases only the gated exact commit digest through the queued host action', () => {
    expect(releaseJob).toContain('    needs:\n      - gate\n      - build');
    expect(releaseJob).toContain(
      [
        '    if: >-',
        `      ${canonicalRepository} &&`,
        `      ${mainRef} &&`,
        '      needs.gate.outputs.gated-sha == github.sha\n',
      ].join('\n'),
    );
    expect(releaseJob).toContain(releasePermissions);
    expect(releaseJob).toContain(releaseQueue);
    expect(releaseJob).toContain('          persist-credentials: false');
    expect(releaseJob).toContain(`ref: ${githubExpression('github.sha')}`);
    expect(releaseJob).toContain('uses: ./.github/actions/app-release');
    expect(releaseJob).toContain('          unit: postlude');
    expect(releaseJob).toContain(knownHost);
    expect(releaseJob).toContain(
      `images: postlude@${githubExpression('needs.build.outputs.digest')}`,
    );
    expect(releaseJob).not.toContain('buildcache');
  });

  it('moves main only to a digest the host reports as live', () => {
    const stepName = 'Point the main tag at the released image';
    const moveMain = extractRunScript(producer, stepName);

    expect(extractStep(producer, stepName)).toContain(
      "        if: steps.release.outputs.result == 'released' || steps.release.outputs.result == 'unchanged'\n",
    );
    expect(moveMain).toContain(
      'test "$(jq -er .postlude.digest <<<"$APPS_JSON")" = "$BUILD_DIGEST"',
    );
    expect(moveMain).toContain('test "$resolved" = "$BUILD_DIGEST"');
  });

  it('no longer announces images to an infrastructure repository', () => {
    expect(producer).not.toContain('IMAGE_PROMOTION');
    expect(producer).not.toContain('image-bump');
    expect(producer).not.toContain('create-github-app-token');
  });

  it('rolls back from main of this repository in the same queue as releases', () => {
    expect(rollBack).toContain('name: Roll back');
    expect(rollBack).toContain('on:\n  workflow_dispatch:\n\npermissions: {}');
    expect(rollBack).toContain(
      `\njobs:\n  roll-back:\n    if: ${canonicalRepository} && ${mainRef}\n`,
    );
    expect(rollBack).toContain(releasePermissions);
    expect(rollBack).toContain(releaseQueue);
    expect(rollBack).toContain('          ref: main');
    expect(rollBack).toContain('          command: rollback');
    expect(rollBack).toContain(knownHost);
  });
});
