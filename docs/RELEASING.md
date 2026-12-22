# Release the npm packages

The repository uses npm workspaces and Changesets. The root, demos and backend are private workspaces. The eight packages in `packages/` ship separately. Use Node.js 24 and npm.

## Prepare a release

Run `npm run changeset` with each change that affects a published package. Select the affected packages and describe the change for users.

From a clean checkout with the changesets ready, run the following commands.

```sh
npm ci
npm run version:packages
npm install --package-lock-only
npm run gate
```

Review and commit the version changes, changelogs, consumed changesets and lockfile. The gate verifies the tarballs in a separate consumer, including framework imports, React server rendering and TypeScript inference. It also tests a standalone backend installation.

## Publish

Check ownership of the `@smartfront` scope and `smartfront` CLI name. Verify that [Vinicius-C/smartfront](https://github.com/Vinicius-C/smartfront) is public and the issue tracker is available. Each package manifest supplies `repository.url`, its own `repository.directory`, `homepage` and `bugs.url`. The CLI lives in `packages/cli`.

The root README appears on GitHub. Each npm page uses its package's own README and metadata. Include those edits in a patch changeset so they reach npm with the next [package release](https://docs.npmjs.com/about-package-readme-files/).

Configure [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) for each package using the GitHub repository, `release.yml` workflow and `npm-release` environment. Allow the `npm publish` action for each trusted publisher. Set required reviewers for that environment.

Run the [Publish SDK workflow](../.github/workflows/release.yml) manually on the reviewed revision. It reruns the gate and publishes in dependency order with provenance. Angular ships from `packages/angular/dist` and the other packages ship from their package roots.

## Resume an interrupted release

On npm `E429`, the script waits 1, 2 and 4 minutes before retrying the affected package. If the limit persists, wait for it to clear and rerun **Publish SDK** on the same revision. A successful provenance signature alone does not confirm that npm accepted the package.

Before each attempt, the script checks the exact package version on npm. It skips an existing version only when its integrity matches the tarball from the quality gate. If the contents differ, inspect the published package and the build before preparing a new version. Other lookup or publish errors stop the release immediately.
