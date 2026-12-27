import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { inlineScript } from './inline-script.mts';

const script = inlineScript('find-preview-for-check-run.yml', 'Find open PR and Cloudflare preview URL');

const sha = '0123456789abcdef0123456789abcdef01234567';
const branch = 'dependabot/npm_and_yarn/all-dependencies-0123456789';
const slug = 'dependabot-npm-and-yarn-all-depende-abcd';
const worker = 'example-preview-worker';
const subdomain = 'example-team';
const expectedUrl = `https://${slug}-${worker}.${subdomain}.workers.dev`;
const detailsUrl = `https://dash.cloudflare.com/account/workers/services/view/${worker}/production/previews/${slug}/builds/build-id`;

// Cloudflare reports builds in two formats. Workers with versioned previews list
// their URLs in the check summary. Others only expose the preview's slug, in the
// check's details URL.
const slugSummary = `
Build ID: [build-id](${detailsUrl})
Script: [${worker}](https://dash.cloudflare.com/account/workers/services/view/${worker}/production)
`;
const versionedUrl = `https://01234567-${worker}.${subdomain}.workers.dev`;
const versionedDetailsUrl = `https://dash.cloudflare.com/account/workers/services/view/${worker}/production/builds/build-id`;
const versionedSummary = `
Build ID: [build-id](${versionedDetailsUrl})
Script: [${worker}](https://dash.cloudflare.com/account/workers/services/view/${worker}/production)
Version ID: 01234567-89ab-cdef-0123-456789abcdef
Preview URL: ${versionedUrl}
Preview Alias URL: https://${slug}-${worker}.${subdomain}.workers.dev
`;

const findPreview = async ({
  event = 'check_run',
  details = detailsUrl,
  summary = slugSummary,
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
  const pr = { number: 1, head: { sha, ref: headBranch } };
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
  test(`${event}: uses Cloudflare's actual slug for a long Dependabot branch`, async () => {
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

for (const event of ['check_run', 'pull_request']) {
  test(`${event}: uses the versioned preview URL from the check summary without inputs`, async () => {
    const outputs = await findPreview({
      event,
      details: versionedDetailsUrl,
      summary: versionedSummary,
      configuredWorker: '',
      configuredSubdomain: '',
    });
    assert.equal(outputs['preview-url'], versionedUrl);
  });
}

test('prefers the check summary URL over a derived URL', async () => {
  const outputs = await findPreview({ summary: versionedSummary });
  assert.equal(outputs['preview-url'], versionedUrl);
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
