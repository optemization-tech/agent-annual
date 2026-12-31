# Optional Agent Annual services

The private recap works with services off. `createServices(report)` returns an empty object by default. It can provide independent comparison and publishing callbacks. Each opens a dialog with a payload preview. Opening or closing a dialog sends no request.

## Integration

Import `createServices` from `web/services.mjs` in the entry module. Pass the callbacks to the two optional actions. Leave the controls off until each service has release approval.

After approval, the host can render this metadata with the approved service origin and action flags.

```html
<meta name="agent-annual-services"
      content="https://annual.example/api/annual"
      data-compare="on"
      data-publish="on">
```

Use `data-compare` and `data-publish` independently. If the local reader sets Content Security Policy, permit connections to this origin only for the configured build. The services module needs no other browser modules.

Use a Node.js Vercel Function for `api/annual.mjs`. Include `web/public.html` in its bundle and serve `web/privacy.html` as the privacy page. Add `mysql2` to the hosted install and lockfile. The local reader and test suite need no new packages.

## Data and operation

- Comparison accepts version 2, the selected year, a bounded message count, an optional score band, and allowlisted public skill IDs. The version 2 band comes from the tone model, which is not released yet, so a normal recap sends no band. Version 1 used courtesy words. Groups use year and version, so they never mix versions. Groups need 20 current contributions. The response rounds the rank down to a 10-point band.
- Publishing accepts version 1, the selected year, a chosen display name, an optional handle, and selected numeric cards. All cards start unchecked. The Judgment Day card needs a local score, so it does not appear until the score is released.
- Public links contain an opaque page ID. Pages send noindex headers and use no third-party scripts or assets. People can still share the link or keep a copy.
- Each action gets a separate removal key. The client creates the key before it sends the request. This lets the user keep a removal link if the response fails. The key stays in the link fragment until the user confirms removal. The database stores only its hash.
- The write limit allows one submission per action, network address, and UTC day. The rate record contains a daily keyed digest and date. It contains no raw address or submission ID. People on the same network can share a limit.
- Removal deletes the related entry. Comparison queries use current entries and do not cache results. Removal does not restore the day's submission slot.

## Activation checks

1. Confirm funded Vercel and PlanetScale capacity. Confirm domain access and release approval for each action.
2. Apply `src/services/schema.sql` through the approved PlanetScale Vitess migration process.
3. Set `ANNUAL_SERVICE_ORIGIN` to the exact HTTPS service origin. Set `ANNUAL_DB_HOST`, `ANNUAL_DB_NAME`, `ANNUAL_DB_USER`, and `ANNUAL_DB_PASSWORD` for that database. Set `ANNUAL_RATE_SECRET` from 1Password. Use a random value of at least 32 characters.
4. Verify the Vercel proxy sets the trusted client IP header. Set a platform request limit. Disable logs that include request bodies or the removal key header. Arrange daily cleanup of expired rows in `annual_limits` using its date index.
5. Use fictional data to check the live TLS connection, transaction rollback, field validation, rate limit, and removal. Verify public indexing headers and confirm local previews send nothing before consent.
6. Enable `ANNUAL_COMPARE=on` or `ANNUAL_PUBLISH=on` only for the approved action. Enable `ANNUAL_LOOPBACK=on` if the supported local entry serves from `http://127.0.0.1:<port>` or `http://localhost:<port>`.

To stop new writes, clear the respective action flags and remove the local opt-in metadata. Keep the storage configuration and removal route available for existing submissions.

Run the local checks with `node --test test/services.test.mjs`.
