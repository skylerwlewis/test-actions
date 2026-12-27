# AGENTS.md

Guidelines for AI agents working in this repo: reusable GitHub Actions workflows, called from other repositories at a moving major tag (`@v1`). See [README.md](README.md) for usage, testing, and releasing.

**Agents: keep this file current and terse.** Document only non-obvious conventions and gotchas that are true now.

## Compatibility

- Workflow file names, inputs, outputs, defaults, comment markers, and the `E2E Tests (Preview)` check name are a public contract. Removing or changing one needs a major release. New inputs must be optional and keep existing behavior by default.
- Callers grant permissions; a called workflow cannot raise them. Requiring a new permission breaks callers.
- Merging to `main` does not affect callers. Running the **Release** workflow does, immediately, for everyone on that major tag.

## Workflow scripts

- Steps are inlined because `actions/checkout` in a reusable workflow checks out the caller's repository, so files in this one are unavailable at run time.
- The result-reporting script is therefore repeated in the unit test and E2E workflows. Apply a fix to every copy.
- Tests find inline scripts by step name and 12-space indentation. Renaming a step or re-indenting its script breaks them.
- Decide success from the test step's `outcome`, never from result counts. Counts are zero when an install or launch fails.

## GitHub limits

- `check_run` workflows run from the default branch, so a PR cannot test its own changes to that path.
- `GITHUB_TOKEN` cannot set a check run's `details_url`, and check runs it creates do not trigger `check_run` workflows.
- `GITHUB_TOKEN` cannot push a tag to a commit whose workflow files differ from every branch tip, so releases tag the tip of `main`.

## Testing

- Run `node --test .github/tests/*.test.mts` after any change.
- `smoke.yml` can only cover passing runs. Cover failures, `check_run` events, and slug-based Cloudflare previews in `.github/tests`.
- `smoke.yml` expects specific test counts from the sample apps. Keep them different between Jest and Vitest so mixed-up results are caught.

## Dependabot

`.github/dependabot.yml` groups updates daily into one PR per ecosystem and type (version or security): the workflows' actions, and the sample apps' npm packages. Every `ignore` entry needs a comment with the blocker and the condition that clears it.
