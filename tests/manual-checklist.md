# Manual test checklist

These checks need real infrastructure (Atlas, Cloud Run, IAM, a browser), so they are done by hand before a
release and are not part of CI. Unit tests are run with `make test`.

The checklist grows with the milestones. This version covers the API (search, typeahead, readiness, access and the
API documentation) and the resource landing page. The branding checks from the tech design (Testing) are added
when that milestone is built.

Date: ______  Deployed image: ______  Tester: ______

## Search and typeahead against Django

The service and the Django endpoint read the same Atlas database, so the same request must return the same
results, in the same order, with the same fields.

- [ ] Start the proxy to the deployed service: `make proxy-app` (leave it running).
- [ ] In another terminal run `make compare`. This sends about 50 requests to the service and to
      `https://beta.hydroshare.org/hsapi/discovery-atlas` and compares the status, the results, their order and
      every field. All cases must match. If any differ, run it again before investigating, because data can change
      between the two calls.
- [ ] Read the notes the script prints. A case that returns no results on either side is a weak check. If many are,
      add a request that finds data (edit `build_cases()` in `scripts/compare-with-django.py`).
- [ ] Error responses: the script checks that an invalid request gets the same status (400) and a body of
      `{"detail": ...}`. The message text may differ, which it reports as a note.
- [ ] Spot check by eye in the API docs (`http://localhost:8081/api/docs`, "Try it out"): a term search, a filter,
      a sort and typeahead return sensible results, and the zero-result case looks right.

## Readiness and access

- [ ] `curl localhost:8081/health` returns 200 `{"status":"ok"}`.
- [ ] `curl localhost:8081/ready` returns 200 `{"status":"ok"}`, which means the service reached Atlas through the
      secret and the read-only user.
- [ ] While `public_access` is `false`, an anonymous request to the Cloud Run URL is rejected with 403:
      `curl -i "$(terraform -chdir=terraform output -raw service_url)/health"`.
- [ ] The Cloud Run logs show the requests, and no Atlas password or connection URL appears in them:
      `gcloud run services logs read slim-hs-poc --project repository-only-hydroshare --region us-central1 --limit 50`.
- [ ] Only GET works: `curl -i -X POST localhost:8081/api/search` returns 405.

## Atlas access is read-only

- [ ] The Atlas database user used by the service has only read access (the `readAnyDatabase` role or narrower),
      with no write role (Atlas, Database Access).
- [ ] The connection URL exists only in Secret Manager (and your own untracked `.env` if you test locally). It is not
      in the repository, the image or `terraform.tfvars`.

## Resource landing page and bucket access

The browser reads the buckets directly with a public, read-only key. Run these through the proxy
(`http://localhost:8081`) with the browser developer tools open.

- [ ] `curl localhost:8081/config.json` includes `storage` with both bucket names and the key, and does not
      contain the Atlas connection URL or any other secret.
- [ ] Open a resource from a search result. The page shows its title, authors, abstract, dates, keywords, license
      and funding, and the file list. The console shows no CORS errors and no failed requests other than an
      expected 404 for a resource that is not in the published bucket.
- [ ] A published resource (in the published bucket) and a resource that is not published (resource bucket) both
      load.
- [ ] A resource id that does not exist shows "not available in this read-only deployment", and so does a
      resource with no `.hsjsonld/dataset_metadata.json`.
- [ ] A resource with no files shows an empty file list, not an error.
- [ ] A collection shows its contents table (and no file explorer). A resource in a collection shows the
      collections it belongs to. Links in the tables open the other resource's page.
- [ ] A resource that has been replaced, and one that replaces another, show the version alert with a link to the
      other resource.
- [ ] There is no Edit, Delete, Download, Preview or sharing control, no view or download counts, and no owner
      profile links.
- [ ] A link in the metadata whose address is not http or https is shown as text, not as a link.
- [ ] The key is limited. With an S3 client using the key and the storage endpoint: listing a bucket works, reading
      `<id>/.hsjsonld/dataset_metadata.json` works, and reading a content file under `data/contents/` returns 403.
      Writing or deleting an object fails.

## Rough performance

- [ ] Time a few searches through the proxy and note the latencies:
      `curl -s -o /dev/null -w '%{time_total}s\n' "localhost:8081/api/search?term=water"`. Compare with the same
      request to the Django endpoint. There is no formal load test in the POC.

## Local development

- [ ] `make local-dev` starts the local Atlas container, the local store, the API on :8080 and the Vite server,
      and the search endpoints return the seven sample resources.
- [ ] From search, each sample resource opens a landing page: the collection (`hasPart` table, no file explorer),
      streamflow version 1 (replaced-by alert) and version 2 (previous-version alert), snowpack (no files), the
      groundwater file with special characters in its name, and a resource with a bounding box (extent labelled
      north, east, south, west).
- [ ] `make local-storage` can be run again, and the buckets still hold exactly the seed resources.
- [ ] `make up` brings up the same stack in containers (run `make local-atlas` and `make local-storage` first for
      the index and data).
