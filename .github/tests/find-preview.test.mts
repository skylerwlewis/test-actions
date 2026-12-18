import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const workflow = readFileSync(
  new URL('../workflows/find-preview-for-check-run.yml', import.meta.url),
  'utf8',
);
const scriptBlock = workflow.match(/          script: \|\n((?: {12}[^\n]*\n|\n)+)/)?.[1];
assert.ok(scriptBlock, 'The preview finder must have an inline script');
const script = scriptBlock.replace(/^ {12}/gm, '');

const sha = '03af00b783c7a075b9a7fc9e3dbe44bd8b936d52';
const branch = 'dependabot/npm_and_yarn/all-dependencies-e4ac0a6742';
const slug = 'dependabot-npm-and-yarn-all-dependencies';
const worker = 'rebalancing-calculator';
const subdomain = 'team-skyler';
const expectedUrl = `https://${slug}-${worker}.${subdomain}.workers.dev`;
const detailsUrl = `https://dash.cloudflare.com/account/workers/services/view/${worker}/production/previews/${slug}/builds/build-id`;

const findPreview = async ({
  event = 'check_run',
  details = detailsUrl,
  summary = '',
  comment = '',
  headBranch = branch,
  configuredName = '',
  configuredWorker = worker,
  configuredSubdomain = subdomain,
  buildCompleted = true,
} = {}) => {
  const outputs: Record<string, string> = {};
  const checkRun = {
    name: `Workers Builds: ${worker}`,
    head_sha: sha,
    status: buildCompleted ? 'completed' : 'in_progress',
    conclusion: buildCompleted ? 'success' : null,
    details_url: details,
    output: { summary },
  };
  const pr = { number: 145, head: { sha, ref: headBranch } };
  await runInNewContext(`(async () => {\n${script}\n})()`, {
    URL,
    process: {
      env: {
        WORKER_NAME: configuredWorker,
        PREVIEW_SUBDOMAIN: configuredSubdomain,
        PREVIEW_NAME: configuredName,
      },
    },
    core: {
      info() {},
      warning() {},
      setOutput(key: string, value: string) { outputs[key] = value; },
    },
    context: {
      repo: { owner: 'example', repo: 'example' },
      eventName: event,
      payload: { check_run: checkRun, pull_request: pr },
    },
    github: {
      rest: {
        pulls: { list: async () => ({ data: [pr] }) },
        checks: { listForRef: async () => ({ data: { check_runs: [checkRun] } }) },
        issues: {
          listComments: async () => ({
            data: comment ? [{ user: { login: 'cloudflare-workers-and-pages[bot]' }, body: comment }] : [],
          }),
        },
      },
    },
    setTimeout(callback: () => void) { callback(); },
  });
  return outputs;
};

for (const event of ['check_run', 'pull_request']) {
  test(`${event}: uses Cloudflare's actual slug for PR 145's long Dependabot branch`, async () => {
    const outputs = await findPreview({ event });
    assert.equal(outputs['preview-url'], expectedUrl);
    assert.equal(outputs['head-sha'], sha);
    assert.equal(new URL(outputs['preview-url']).hostname.split('.')[0].length, 63);
  });
}

test('preserves the former short-branch URL', async () => {
  const outputs = await findPreview({ details: '', headBranch: 'test/preview-e2e-proof' });
  assert.equal(outputs['preview-url'], `https://test-preview-e2e-proof-${worker}.${subdomain}.workers.dev`);
});

test('honors an explicit preview-name override', async () => {
  const outputs = await findPreview({ configuredName: 'custom-preview' });
  assert.equal(outputs['preview-url'], `https://custom-preview-${worker}.${subdomain}.workers.dev`);
});

test('retains the legacy check-output URL ahead of derived URLs', async () => {
  const url = `https://commit-${worker}.${subdomain}.workers.dev`;
  const outputs = await findPreview({ summary: `Preview URL: ${url}` });
  assert.equal(outputs['preview-url'], url);
});

test('retains the legacy Commit Preview URL without new inputs', async () => {
  const url = `https://commit-${worker}.${subdomain}.workers.dev`;
  const outputs = await findPreview({
    configuredWorker: '',
    configuredSubdomain: '',
    comment: `${sha.slice(0, 7)} <a href='${url}'>Commit Preview URL</a>`,
  });
  assert.equal(outputs['preview-url'], url);
});

test('does not guess a truncated URL when build metadata is absent', async () => {
  await assert.rejects(findPreview({ details: '' }), /63|hostname|slug/i);
});

test('does not run against a preview before its build completes', async () => {
  const outputs = await findPreview({ event: 'pull_request', buildCompleted: false });
  assert.equal(outputs['preview-url'], '');
});
