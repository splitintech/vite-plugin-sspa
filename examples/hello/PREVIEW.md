# Qualify the hello example on a Vercel preview

The example uses Vercel's Build Output API. Its [route configuration](preview-config.json) serves explicit public pages, checks for real files, and then rewrites extensionless `/app` paths. Adapt the public and app route rules when deploying your own consumer. [Vercel Build Output API](https://vercel.com/docs/build-output-api/configuration)

| Request | Built file | Status | Response before JavaScript |
| --- | --- | --- | --- |
| `/` | `index.html` | 200 | `Hello` heading |
| `/about` or `/about/` | `about/index.html` | 200 | `About` heading and release-specific paragraph |
| `/guides/install` or `/guides/install/` | `guides/install/index.html` | 200 | `Install` heading |
| `/app` or `/app/jobs/deep` | `app-shell.html` | 200 | Empty `#root` and `noindex,nofollow` directive |
| `/assets/<built filename>` | The named Vite asset | 200 | JavaScript or CSS |
| `/not-a-page`, `/assets/no-such-file.js`, `/app/no-such-file.js` | — | 404 | Host 404 |

The route rules require revalidation for HTML and assign a one-year immutable cache to `/assets/*`. Reserve that directory for content-hashed assets. Keep prior hashes available through the HTML cache lifetime and while open tabs can request older chunks.

## Build a fresh consumer

From the plugin checkout, run the tests and pack the source. Install the tarball in an independent directory with Vite 6.

```sh
npm ci
npm test
npm run build:example

repo="$PWD"
work=$(mktemp -d)
npm pack --pack-destination "$work"
mkdir -p "$work/consumer" "$work/preview"
cp "$repo/examples/hello/index.html" "$repo/examples/hello/vite.config.js" "$work/consumer/"
cp -R "$repo/examples/hello/src" "$work/consumer/"

cd "$work/consumer"
npm init -y
npm pkg set type=module
npm install vite@6 "$work/vite-plugin-sspa-0.1.1.tgz"
node --input-type=module <<'JS'
import { readFileSync, writeFileSync } from "node:fs";
const file = "vite.config.js";
writeFileSync(file, readFileSync(file, "utf8").replace("../../dist/index.js", "vite-plugin-sspa"));
JS
npx --no-install vite build
cp -R dist "$work/release-a"
```

## Deploy and verify release A

Set `PREVIEW_PROJECT`, `PREVIEW_SCOPE`, and `PREVIEW_ALIAS` to a disposable Vercel project, team, and dedicated alias. Set the alias to a hostname without an `https://` prefix. Link and deploy the static files as a preview. [Vercel CLI deploy](https://vercel.com/docs/cli/deploy)

```sh
cd "$work/preview"
vercel link --project "$PREVIEW_PROJECT" --scope "$PREVIEW_SCOPE" --yes
output="$PWD/.vercel/output"
mkdir -p "$output/static"
cp "$repo/examples/hello/preview-config.json" "$output/config.json"
cp -R "$work/release-a/." "$output/static/"
deployment_a=$(vercel deploy --prebuilt --scope "$PREVIEW_SCOPE" --yes)
vercel alias set "$deployment_a" "$PREVIEW_ALIAS" --scope "$PREVIEW_SCOPE"
```

Check the route table with the browser's network inspector or `vercel curl`. For example, save the headers and original HTML for the nested public route. [Vercel CLI curl](https://vercel.com/docs/cli/curl)

```sh
vercel curl /guides/install/ --deployment "https://$PREVIEW_ALIAS" --scope "$PREVIEW_SCOPE" -- \
  --silent --show-error --dump-header "$work/guide.headers" --output "$work/guide.html"
```

Check every script and stylesheet URL in the public documents and app shell. Request them directly and verify `200` and `Cache-Control` with `immutable`. Verify that HTML has `max-age=0, must-revalidate` and that missing files and unknown paths return `404`. For protected previews, authenticate through Vercel before opening the alias in a browser.

Disable JavaScript and open `/guides/install/` to verify `Install` remains visible. Enable JavaScript, reload, and verify `#root[data-mounted="true"]`. Click `App`, verify it shows `App` at `/app/jobs`, then reload and use Back. Verify the app mounts after reload and Back restores `Install`. Also open `/app/jobs/deep` directly and verify the app mounts.

## Upgrade and roll back

Build release B with a changed public paragraph and a changed client script.

```sh
cd "$work/consumer"
node --input-type=module <<'JS'
import { readFileSync, writeFileSync } from "node:fs";
const config = "vite.config.js";
writeFileSync(config, readFileSync(config, "utf8").replace("A real heading before JavaScript.", "Updated preview content."));
const script = "src/main.js";
writeFileSync(script, readFileSync(script, "utf8").replace('root.dataset.mounted = "true";', 'root.dataset.mounted = "true";\n  root.dataset.revision = "second";'));
JS
npx --no-install vite build
cp -R dist "$work/release-b"

cd "$work/preview"
cp -R "$work/release-b/." "$output/static/"
deployment_b=$(vercel deploy --prebuilt --scope "$PREVIEW_SCOPE" --yes)
vercel alias set "$deployment_b" "$PREVIEW_ALIAS" --scope "$PREVIEW_SCOPE"
```

The preview staging directory retains release A's hashed assets. For consumers that remove routes, stage B in a clean directory and copy only the required prior hashed assets from A. Verify the alias serves the new `/about/` paragraph and uses a different JavaScript URL. Check that both JavaScript URLs return `200` and that HTML still requires revalidation. Repeat the route and browser checks.

Restore the alias to the original deployment and repeat the checks. `/about/` should use the original paragraph and JavaScript hash.

```sh
vercel alias set "$deployment_a" "$PREVIEW_ALIAS" --scope "$PREVIEW_SCOPE"
```

Qualify the same behavior on the intended consumer host with its own routes and cache rules before promoting a production release. Install the source-built tarball until a registry release is available.
