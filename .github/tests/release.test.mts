import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/release.sh', import.meta.url));
const env = {
  PATH: process.env.PATH,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
};

// A remote whose main has one unreleased commit after the given tags.
const setup = (t: TestContext, tags: string[]) => {
  const root = mkdtempSync(join(tmpdir(), 'release-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const remote = join(root, 'remote.git');
  const work = join(root, 'work');
  execFileSync('git', ['init', '-q', '--bare', remote], { env });
  execFileSync('git', ['init', '-q', '-b', 'main', work], { env });
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: work, env, encoding: 'utf8', stdio: 'pipe' }).trim();
  const commit = (message: string) => {
    git('commit', '-q', '--allow-empty', '-m', message);
    return git('rev-parse', 'HEAD');
  };

  git('remote', 'add', 'origin', remote);
  const oldSha = commit('released');
  for (const tag of tags) git('tag', tag);
  const newSha = commit('unreleased');
  git('push', '-q', 'origin', 'main', '--tags');

  const remoteTags = () => Object.fromEntries(
    git('ls-remote', '--tags', 'origin').split('\n').filter(Boolean).map((line) => {
      const [sha, ref] = line.split('\t');
      return [ref.replace('refs/tags/', ''), sha];
    }),
  );
  const release = (bump: string) =>
    spawnSync(script, [bump], { cwd: work, env, encoding: 'utf8' });
  return { git, commit, oldSha, newSha, remoteTags, release };
};

const existing = ['v1', 'v1.9', 'v1.9.0', 'v1.10', 'v1.10.0'];

for (const [bump, moved] of [
  ['patch', ['v1.10.1', 'v1.10', 'v1']],
  ['minor', ['v1.11.0', 'v1.11', 'v1']],
  ['major', ['v2.0.0', 'v2.0', 'v2']],
] as const) {
  test(`${bump}: tags the release and leaves every other tag alone`, (t) => {
    const { oldSha, newSha, remoteTags, release } = setup(t, existing);
    const result = release(bump);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.deepEqual(remoteTags(), {
      ...Object.fromEntries(existing.map((tag) => [tag, oldSha])),
      ...Object.fromEntries(moved.map((tag) => [tag, newSha])),
    });
  });
}

test('patch: creates the minor tag when it does not exist yet', (t) => {
  const { newSha, remoteTags, release } = setup(t, ['v1', 'v1.5.3']);
  assert.equal(release('patch').status, 0);
  assert.equal(remoteTags()['v1.5'], newSha);
  assert.equal(remoteTags()['v1.5.4'], newSha);
});

test('refuses to release the same commit twice', (t) => {
  const { git, remoteTags, release } = setup(t, existing);
  assert.equal(release('patch').status, 0);
  git('fetch', '-q', '--tags', '--force', 'origin');
  const before = remoteTags();
  const result = release('patch');
  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /already released as v1\.10\.1/);
  assert.deepEqual(remoteTags(), before);
});

test('refuses to release a commit that is not the tip of main', (t) => {
  const { commit, remoteTags, release } = setup(t, existing);
  commit('unmerged');
  const before = remoteTags();
  const result = release('patch');
  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /tip of main/);
  assert.deepEqual(remoteTags(), before);
});

test('moves no tags when the version tag already exists on the remote', (t) => {
  const { git, oldSha, remoteTags, release } = setup(t, existing);
  git('push', '-q', 'origin', `${oldSha}:refs/tags/v1.10.1`);
  const before = remoteTags();
  assert.notEqual(release('patch').status, 0);
  assert.deepEqual(remoteTags(), before);
});
