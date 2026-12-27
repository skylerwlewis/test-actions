# test-actions

Reusable GitHub Actions workflows for typechecking, linting, and unit and
Playwright tests.

## Cloudflare preview discovery

`find-preview-for-check-run.yml` accepts completed Cloudflare build checks or
pull-request events. It returns the matching PR number, head SHA, preview URL,
and the ID of an in-progress preview test check.

- A `Preview URL:` in the build output takes precedence.
- With `worker-name` and `preview-subdomain`, the finder reads the actual
  preview slug from the Cloudflare check's dashboard URL. Cloudflare may shorten
  long branch names; do not reconstruct that slug from a long Git branch name.
- `preview-name` explicitly overrides the detected slug. Without build metadata,
  short branch names retain their previous URL behavior. An overlength hostname
  fails explicitly rather than guessing how Cloudflare shortened it.
- Legacy Cloudflare bot comments containing `Commit Preview URL` remain
  supported without the new inputs.

Finding a URL creates an in-progress GitHub check. The separate
`e2e-from-url.yml` workflow runs Playwright and updates the check and PR comment.
The branch preview URL serves the branch's latest deployment, not an immutable
commit deployment.

## Projects in a subdirectory

The typecheck, lint, unit test, `e2e-ci.yml`, and `e2e-from-url.yml` workflows
accept `working-directory` for an npm project outside the repository root.

## Tests

Script tests run the workflows' actual inline scripts with mocked GitHub
responses, and the release script against a temporary local Git remote. They
require Node.js 24 and no dependency installation:

```sh
node --test .github/tests/*.test.mts
```

On pull requests, `smoke.yml` also runs the PR's version of the reusable
workflows against the sample apps in `.github/fixtures`, with a mocked Cloudflare
build, and checks the comments and check run they produce.

## Releasing

After merging to `main`, run the **Release** workflow on `main` from the Actions
tab, or:

```sh
gh workflow run release.yml --ref main -f bump=patch # or minor, major
```

It increases the latest `vX.Y.Z` tag and tags the tip of `main`. For example,
from `v1.5.3`:

| `bump` | New tags | Moved tags |
|---|---|---|
| `patch` | `v1.5.4` | `v1.5`, `v1` |
| `minor` | `v1.6.0`, `v1.6` | `v1` |
| `major` | `v2.0.0`, `v2.0`, `v2` | none |

A moved tag is created if it does not exist. The run fails without changing any
tag if the commit is already released or is no longer the tip of `main`.
