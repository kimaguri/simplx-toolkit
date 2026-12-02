# simplx-mcp — publishing

## Decision (owner, 2026-12-02)

- **Registry:** Gitea npm registry `https://git.sadmin.app/api/packages/simplx/npm/`
- **Visibility:** private (org `simplx`). Consumers authenticate with a token
  that has the `read:package` scope.
- **Scope/name:** `@simplx/simplx-mcp`. Public npm is not used (the `@simplx`
  scope there belongs to an unrelated third party).

Nothing has been published yet. `npx @simplx/simplx-mcp` returns 404 until the
first release runs.

## Release flow

Workflow: `.gitea/workflows/publish-simplx-mcp.yml` (Gitea reads only `.gitea/workflows` when that folder exists)

- Triggers: push to `main` touching `packages/simplx-mcp/**`, or manual
  `workflow_dispatch`.
- Auth: `REGISTRY_TOKEN` from Infisical (project test, path `/ci`), fetched
  by the `simplx/dotgithub` `with-secrets` action with the org-level secrets
  `INFISICAL_CLIENT_ID` / `INFISICAL_CLIENT_SECRET` — the same token
  simplx-core uses to publish its packages. The built-in Gitea token got E401
  on publish (run 4330), so it is not used.
- Idempotent: if `@simplx/simplx-mcp@<version>` already exists in the registry,
  the run skips the publish. To release, bump `version` in `package.json`.
- Steps: install (frozen lockfile), build, test, pack, publish.

## Tarball contents

`pnpm pack` output contains `bin/`, `dist/` (`.js`, `.d.ts`, `.js.map`) and
`package.json`. The `files` field also includes `scripts/`, so
`scripts/embed-knowledge.mjs` ships too. This is harmless but differs from the
earlier plan; drop `"scripts"` from `files` if it should not ship.

## Owner actions

1. None for publishing: the Infisical identity and `REGISTRY_TOKEN` already
   exist for the org.
2. Consumers: create a `read:package` token and add to `~/.npmrc`:
   `@simplx:registry=https://git.sadmin.app/api/packages/simplx/npm/` and
   `//git.sadmin.app/api/packages/simplx/npm/:_authToken=<token>`.
