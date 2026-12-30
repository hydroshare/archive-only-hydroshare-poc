# Deploying to Cloud Run

The service runs on Cloud Run in the `repository-only-hydroshare` project, region `us-central1`. It starts
private: only the members listed in `invoker_members` (in `terraform/terraform.tfvars`) can call it, and anonymous
requests get a 403.

Deploys are manual. You build and push the image with a script, then run Terraform with the image digest.

Which section do you need?

- **A new project or environment:** [First-time setup](#first-time-setup-once), once.
- **Every release:** [Regular deploy](#regular-deploy-every-release).
- **Checking a deployed service:** [View or call the app through the proxy](#view-or-call-the-app-through-the-proxy).
- **Occasional tasks:** [Rotate the Atlas password](#rotate-the-atlas-password),
  [Making it public](#making-it-public), [Tear down](#tear-down).

## Requirements

`gcloud`, `docker` and `terraform` (version constraint in `terraform/versions.tf`), and
permission to manage the project. Owner on the project is the simplest for the POC. Otherwise you need
roles to enable services, and to manage Cloud Run, Artifact Registry, service accounts and the state bucket.

## First-time setup (once)

Do these steps once, in order, for a new project or environment. They are not needed again for later releases.

### 1. Accounts, APIs, state bucket and Docker

1. Log in. Terraform and `gcloud` use two separate logins.

   ```sh
   gcloud auth login
   gcloud auth application-default login
   gcloud config set project repository-only-hydroshare
   ```

2. Enable the two APIs Terraform needs before it can enable the rest.

   ```sh
   gcloud services enable serviceusage.googleapis.com cloudresourcemanager.googleapis.com
   ```

3. Create the Terraform state bucket. It holds the record of what Terraform manages, and has to exist before
   `terraform init`. Versioning keeps previous states.

   ```sh
   gcloud storage buckets create gs://repository-only-hydroshare-tfstate \
     --location us-central1 --uniform-bucket-level-access --public-access-prevention
   gcloud storage buckets update gs://repository-only-hydroshare-tfstate --versioning
   ```

4. Let Docker push to Artifact Registry.

   ```sh
   gcloud auth configure-docker us-central1-docker.pkg.dev
   ```

### 2. Connect the service to Atlas

The service reads the discovery collection from MongoDB Atlas and will not start without its connection URL.
The URL is a secret: Terraform creates an empty Secret Manager secret (`atlas-connection-url`), and you add the
value yourself, so it never reaches the Terraform state or the repository. The database and collection names
are plain settings (`atlas_db_name` and `atlas_collection` in `terraform.tfvars`).

The Atlas cluster already accepts connections from any address (`0.0.0.0/0` in its IP access list), so no network
change is needed. If that list is ever restricted, add this service's egress address (see the tech design,
"Changes and diversions").

1. Create a read-only user in Atlas. In the Atlas project, go to Database Access, Add New Database User, with
   password authentication, a name like `slim-hs-poc-readonly`, and the built-in role `Only read any database`
   (`readAnyDatabase`). The service only reads, so it needs no write role. Remove any default write role such as
   `readWriteAnyDatabase`. The service queries only the database in `atlas_db_name`, but the user can read the
   cluster's other databases too (the cluster is shared with production), so keep its password in Secret Manager
   only. To restrict the user to one collection, use a custom role with the `find` action on that collection
   (search and the lookup that returns the full document both need only `find`).

2. Create the secret (and enable the Secret Manager API). Cloud Run needs a secret version to exist before it can
   start a revision that uses the secret, so this one resource is applied first.

   ```sh
   cd terraform
   terraform init
   terraform apply -target=google_secret_manager_secret.atlas_connection_url
   cd ..
   ```

3. Add the connection URL as the secret's first version. Type it into the prompt, so it is not saved in your shell
   history. Copy the SRV connection string from Atlas (Connect, Drivers) and put the user's password in it. It looks
   like `mongodb+srv://slim-hs-poc-readonly:<password>@<cluster-host>/?retryWrites=true&w=majority`.

   ```sh
   read -rs ATLAS_URL
   printf %s "$ATLAS_URL" | gcloud secrets versions add atlas-connection-url --data-file=-
   unset ATLAS_URL
   ```

### 3. Read access to the resource buckets

The landing page reads each resource's metadata file and file list from the buckets, from the visitor's browser.
Terraform (`terraform/storage.tf`) creates a service account (`<service_name>-storage-reader`) with an HMAC key, and
binds it on both buckets: list objects, and read only `.hsjsonld/dataset_metadata.json` objects. It can write
nothing and cannot read file contents. The service passes the key to the browser in `/config.json`.

- **The key is public.** Every visitor receives it, and its secret is in the Terraform state, so restrict access to
  the state bucket. Never grant this service account anything else.
- **The buckets are in another project.** Set `storage_bucket_resource` and `storage_bucket_published` in
  `terraform.tfvars`. The person who applies needs permission to change IAM on those buckets, or the bindings must
  be applied by whoever owns them.
- **No CORS change is needed.** The browser makes a plain GET authenticated by a signature in the query string,
  made with the HMAC key, so there is no preflight and the buckets' existing CORS
  rule (`*` origins) is enough.

The bindings are created by the apply in the next step.

### 4. First deploy

The Artifact Registry repository is created by Terraform, so the first apply uses a placeholder image
(already set as `image` in `terraform.tfvars`). It also gives the runtime service account access to the Atlas
secret and passes it to the service as `ATLAS_CONNECTION_URL`.

```sh
cd terraform
terraform plan      # review it
terraform apply
cd ..
```

Now the repository exists. Follow [Regular deploy](#regular-deploy-every-release) once to put the real image on
the service, and use the checks there (`/ready` returns 200 only if the service can reach Atlas).

## Regular deploy (every release)

Do this for every release. It needs no setup beyond [First-time setup](#first-time-setup-once).

1. Commit your changes. The image tag defaults to the git SHA of `HEAD`, so commit first to make the tag match
   the code. Run the checks:

   ```sh
   make test
   make lint
   make tf-check      # only if you changed Terraform
   ```

2. Build and push the image:

   ```sh
   scripts/build-and-push.sh                  # or: scripts/build-and-push.sh --tag my-test
   ```

   It prints a line like `Image for Terraform: us-central1-docker.pkg.dev/.../slim-hs-poc@sha256:...`.
   (`--build-only` builds the image locally without pushing, and needs no GCP login.)

3. Put that value in the `image` line of `terraform/terraform.tfvars`.

4. Plan and apply. For a release that only changes the app, the plan should change only the Cloud Run service's
   image.

   ```sh
   cd terraform
   terraform plan      # review it
   terraform apply
   cd ..
   ```

5. Check the deployed service. In one terminal run `make proxy-app` and leave it running. In another:

   ```sh
   curl localhost:8081/ready                      # {"status":"ok"} only if Atlas can be reached
   curl "localhost:8081/api/search?term=water"    # a smoke search
   curl localhost:8081/config.json                # includes "storage" (the public read-only key)
   ```

   Open `http://localhost:8081/` in a browser to look at the deployed website, and open a resource page from a
   search result to check the landing page reads the buckets.

To change a setting without a new image (for example `app_name`), edit `terraform.tfvars`, then plan and apply as in
step 4. Skip the build.

## View or call the app through the proxy

The service is private, so use the Cloud Run proxy. It runs requests as you. The port is 8081 here so that it
does not clash with `make up`, which uses 8080.

```sh
make proxy-app
```

This runs `gcloud run services proxy slim-hs-poc --project repository-only-hydroshare --region us-central1
--port 8081`.

Open `http://localhost:8081` in a browser to see the app, including `/search/` and `/resource/abc123`.

To call the API, in a second terminal:

```sh
curl localhost:8081/health         # {"status":"ok"}
curl localhost:8081/ready          # {"status":"ok"} only if Atlas can be reached
curl localhost:8081/config.json    # {"appName":"Slim HydroShare"}
curl "localhost:8081/api/search?term=water"
```

The API documentation is at `http://localhost:8081/api/docs`.

An anonymous request must be rejected while `public_access` is `false`:

```sh
curl -i "$(terraform -chdir=terraform output -raw service_url)/health"    # HTTP 403
```

To confirm a config change flows through, change `app_name` in `terraform.tfvars`, apply, and check
`/config.json` again.

## Compare with the Django endpoint

With the proxy running, compare the deployed service with the Django discovery endpoint. Both read the same Atlas
database (the service reads `atlas_db_name`, so compare with the Django environment that uses that database;
beta by default).

```sh
make compare                                   # about 50 requests, every one must match
make compare ARGS="--only sort"                # only the cases whose name contains "sort"
make compare ARGS="--django-url https://other.example.org/hsapi/discovery-atlas"
```

It reports the status, the results, their order and every field for each request, and exits with an error if any
differ. Data can change between the two calls, so run it again before treating a difference as a bug. The full
post-deploy checklist is in [tests/manual-checklist.md](../tests/manual-checklist.md).

## Rotate the Atlas password

Change the password of the read-only Atlas user, then add a new secret version with the same command as in
[Connect the service to Atlas](#2-connect-the-service-to-atlas) (step 3), and deploy a new revision. Cloud Run reads
`latest` when a revision starts, so a new revision picks up the new value.

## Making it public

Set `public_access = true` in `terraform.tfvars` and apply. That grants `allUsers` the invoker role. Note that
`/config.json` is public by design, so never put secrets in it.

## Tear down

`terraform destroy` removes the service, the repository and the service accounts (and
the images in it). The state bucket is not managed by Terraform and stays.
