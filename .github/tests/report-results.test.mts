import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { runInNewContext } from 'node:vm';
import { inlineScript } from './inline-script.mts';

const unit = (passed: number, failed: number) => ({
  numPassedTests: passed, numFailedTests: failed, numPendingTests: 0, numTotalTests: passed + failed,
});
const e2e = (passed: number, failed: number) => ({
  stats: { expected: passed, unexpected: failed, flaky: 0, skipped: 0 },
});
const workflows = [
  { file: 'unit-tests-jest.yml', step: 'Report unit test results', results: unit },
  { file: 'unit-tests-vitest.yml', step: 'Report unit test results', results: unit },
  { file: 'e2e-ci.yml', step: 'Report E2E test results', results: e2e },
  { file: 'e2e-from-url.yml', step: 'Report E2E test results', results: e2e },
  { file: 'e2e-preview.yml', step: 'Report E2E test results', results: e2e },
];
const marker = '<!-- results -->';

const report = async (
  t: TestContext,
  { file, step }: { file: string; step: string },
  { outcome, results, comments = [] }: {
    outcome: string;
    results?: object;
    comments?: { id: number; body: string }[];
  },
) => {
  const directory = mkdtempSync(join(tmpdir(), 'report-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const resultsFile = join(directory, 'results.json');
  if (results) writeFileSync(resultsFile, JSON.stringify(results));

  const summary = { addHeading: () => summary, addTable: () => summary, write: async () => {} };
  const calls: { created?: any; updated?: any; check?: any } = {};
  await runInNewContext(`(async () => {\n${inlineScript(file, step)}\n})()`, {
    require: createRequire(import.meta.url),
    process: {
      env: {
        WORKING_DIRECTORY: '.',
        RESULTS_FILE: resultsFile,
        TEST_OUTCOME: outcome,
        COMMENT_MARKER: marker,
        HEADING: 'Unit Test Results',
        LABEL: 'Label',
        PR_NUMBER: '1',
        CHECK_RUN_ID: '2',
      },
    },
    core: { summary },
    context: {
      repo: { owner: 'example', repo: 'example' },
      runId: 3,
      serverUrl: 'https://github.com',
      payload: { pull_request: { number: 1 } },
    },
    github: {
      rest: {
        issues: {
          listComments: async () => ({ data: comments }),
          createComment: async (args: any) => { calls.created = args; },
          updateComment: async (args: any) => { calls.updated = args; },
        },
        checks: { update: async (args: any) => { calls.check = args; } },
      },
    },
  });
  return calls;
};

for (const workflow of workflows) {
  test(`${workflow.file}: reports passing tests`, async (t) => {
    const { created } = await report(t, workflow, { outcome: 'success', results: workflow.results(2, 0) });
    assert.match(created.body, /## ✅/);
    assert.match(created.body, /Passed \| 2 \|/);
    assert.doesNotMatch(created.body, /without reporting/);
  });

  test(`${workflow.file}: reports failing tests`, async (t) => {
    const { created } = await report(t, workflow, { outcome: 'failure', results: workflow.results(1, 1) });
    assert.match(created.body, /## ❌/);
    assert.match(created.body, /Failed \| 1 \|/);
    assert.doesNotMatch(created.body, /without reporting/);
  });

  test(`${workflow.file}: reports a failure when the tests never ran`, async (t) => {
    const { created } = await report(t, workflow, { outcome: 'skipped' });
    assert.match(created.body, /## ❌/);
    assert.match(created.body, /without reporting a failing test/);
  });

  test(`${workflow.file}: updates its existing comment`, async (t) => {
    const { created, updated } = await report(t, workflow, {
      outcome: 'success',
      results: workflow.results(1, 0),
      comments: [{ id: 7, body: 'unrelated' }, { id: 8, body: `${marker}\nold` }],
    });
    assert.equal(created, undefined);
    assert.equal(updated.comment_id, 8);
  });
}

for (const [outcome, results, conclusion, title] of [
  ['success', e2e(2, 0), 'success', '2 test(s) passed'],
  ['failure', e2e(1, 1), 'failure', '1 test(s) failed'],
  ['failure', e2e(0, 0), 'failure', 'Test run failed'],
  ['skipped', undefined, 'failure', 'Test run failed'],
] as const) {
  test(`e2e-from-url.yml: check run is "${title}" when tests end in ${outcome}`, async (t) => {
    const { check } = await report(t, workflows[3], { outcome, results });
    assert.equal(check.conclusion, conclusion);
    assert.equal(check.output.title, title);
  });
}
