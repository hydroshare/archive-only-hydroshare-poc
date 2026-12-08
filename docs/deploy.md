# Deploying to Cloud Run

The service runs on Cloud Run in the `repository-only-hydroshare` project, region `us-central1`. It starts
private: only the members listed in `invoker_members` (in `terraform/terraform.tfvars`) can call it, and anonymous
requests get a 403.

Deploys are manual. You build and push the image with a script, then run Terraform with the image digest.

## Requirements

`gcloud`, `docker` and `terraform` (version constraint in `terraform/versions.tf`), and
permission to manage the project. Owner on the project is the simplest for the POC. Otherwise you need
roles to enable services, and to manage Cloud Run, Artifact Registry, service accounts and the state bucket.

## One-time setup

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

## First deploy

The Artifact Registry repository is created by Terraform, so the first apply uses a placeholder image
(already set as `image` in `terraform.tfvars`).

```sh
cd terraform
terraform init
terraform plan      # review it
terraform apply
cd ..
```

Then build and push the real image:

```sh
scripts/build-and-push.sh                  # or: scripts/build-and-push.sh --tag my-test
```

The script prints a line like `Image for Terraform: us-central1-docker.pkg.dev/.../slim-hs-poc@sha256:...`.
Put that value in the `image` line of `terraform/terraform.tfvars`, then:

```sh
cd terraform
terraform plan
terraform apply
```

## Later deploys

Build and push, copy the new image reference into `image` in `terraform.tfvars`, plan and apply. To change the app
name, edit `app_name` in `terraform.tfvars` and apply.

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
curl localhost:8081/config.json    # {"appName":"Slim HydroShare"}
curl "localhost:8081/api/search?term=water"
```

An anonymous request must be rejected while `public_access` is `false`:

```sh
curl -i "$(terraform -chdir=terraform output -raw service_url)/health"    # HTTP 403
```

To confirm a config change flows through, change `app_name` in `terraform.tfvars`, apply, and check
`/config.json` again.

## Making it public

Set `public_access = true` in `terraform.tfvars` and apply. That grants `allUsers` the invoker role. Note that
`/config.json` is public by design, so never put secrets in it.

## Tear down

`terraform destroy` removes the service, the repository and the service account (and
the images in it). The state bucket is not managed by Terraform and stays.
