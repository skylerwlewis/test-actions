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

## Regression tests

Requires Node.js 24. No dependency installation is needed:

```sh
node --test .github/tests/*.test.mts
```

Tests execute the workflow's actual inline finder script with mocked GitHub
responses, covering long branch slugs and legacy discovery paths.
