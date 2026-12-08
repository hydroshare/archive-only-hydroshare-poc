project_id = "repository-only-hydroshare"
region     = "us-central1"
app_name   = "Slim HydroShare"

# Who can call the service while it is private.
invoker_members = ["user:cporter-borden@cuahsi.org"]
public_access   = false

# After pushing an image, replace it with the reference the build script prints (name@sha256:...).
image = "us-central1-docker.pkg.dev/repository-only-hydroshare/slim-hs-poc/slim-hs-poc@sha256:5f82e7d9046bba97ab5ea7601d4840cc4c60ab0d3569e6e4efd27af00e3f9411"

min_instance_count = 0
max_instance_count = 2

# MongoDB Atlas: the beta database. The connection URL is a secret, see docs/deploy.md.
atlas_db_name    = "hydrosharebeta"
atlas_collection = "discovery"
docs_enabled     = true
