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
- Auth: `secrets.GITEA_TOKEN` (Gitea built-in Actions token), used as
  `NODE_AUTH_TOKEN`. The job requests `packages: write`.
- Idempotent: if `@simplx/simplx-mcp@<version>` already exists in the registry,
  the run skips the publish. To release, bump `version` in `package.json`.
- Steps: install (frozen lockfile), build, test, pack, publish.

## Tarball contents

`pnpm pack` output contains `bin/`, `dist/` (`.js`, `.d.ts`, `.js.map`) and
`package.json`. The `files` field also includes `scripts/`, so
`scripts/embed-knowledge.mjs` ships too. This is harmless but differs from the
earlier plan; drop `"scripts"` from `files` if it should not ship.

## Owner actions

1. Confirm the built-in `GITEA_TOKEN` can publish npm packages on
   git.sadmin.app. If it cannot, create a PAT with `write:package`, store it
   as the Actions secret `SIMPLX_MCP_PUBLISH_TOKEN`, and set `NODE_AUTH_TOKEN`
   in the workflow to that secret.
2. Consumers: create a `read:package` token and add to `~/.npmrc`:
   `@simplx:registry=https://git.sadmin.app/api/packages/simplx/npm/` and
   `//git.sadmin.app/api/packages/simplx/npm/:_authToken=<token>`.
