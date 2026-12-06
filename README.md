# ADS Practice — Public Source

This repository contains the application framework and synthetic demonstration data. Production question banks, reference implementations, hidden grading data, private figures, personal submissions, credentials, and deployment identifiers are intentionally excluded.

## Local development

Use the package manager pinned in `package.json`:

```sh
pnpm install --frozen-lockfile
pnpm content:validate
pnpm test
pnpm exec tsc --noEmit
pnpm build
pnpm test:api
```

The preparation script creates an ignored local hosting configuration from `.openai/hosting.example.json`. Replace its placeholder only in a private deployment workspace. Register your own Site and database; this repository does not point to an existing production service.

The default catalog is `demo-content/`. A private deployment may supply its own ignored `content/` directory; private items must provide their grading fixtures through `judge.tests`. Keep private data and deployment configuration outside Git and out of public archives.

## Evaluation configuration

Set evaluator URLs and authentication through runtime secrets. There is no default external evaluator and no bundled production credential. `JUDGE0_URL` configures the primary evaluator; `LOCAL_JUDGE_KEY` authenticates an optional outbound local worker. The application preserves completed grades when an infrastructure failure occurs. User programs require a separately isolated evaluator; this source tree contains no host-execution fallback.

## Public repository privacy

`pnpm privacy:check` rejects tracked private-data paths, real email addresses, user-home paths, machine identifiers, production Site identifiers, and credential formats. CI runs the same check. Configure Git with a GitHub noreply or reserved placeholder email before contributing.

Repository history has been rewritten to remove private content and identifying commit metadata. Re-clone before contributing; do not merge or push old history. The application, personal records and private production data are maintained separately and are not changed by this public-source cleanup.
