project_id = "repository-only-hydroshare"
region     = "us-central1"
app_name   = "Slim HydroShare"

# Who can call the service while it is private.
invoker_members = ["user:cporter-borden@cuahsi.org", "user:sblack@cuahsi.org", "user:mseul@cuahsi.org"]
public_access   = false

# After pushing an image, replace it with the reference the build script prints (name@sha256:...).
image = "us-central1-docker.pkg.dev/repository-only-hydroshare/slim-hs-poc/slim-hs-poc@sha256:36fd2e0a5a374baf0f698073ccb158273b939cca42c1036062f27bc14a9affd7"

min_instance_count = 0
max_instance_count = 2

# MongoDB Atlas: the beta database. The connection URL is a secret, see docs/deploy.md.
atlas_db_name    = "hydrosharebeta"
atlas_collection = "discovery"
docs_enabled     = true

# The existing buckets the landing page reads (in the beta project, created by platform-recipes).
storage_bucket_resource  = "hydroshare-sandbox-dev-cloud-native-resource"
storage_bucket_published = "hydroshare-sandbox-dev-cloud-native-published"
