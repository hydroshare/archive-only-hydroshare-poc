project_id = "repository-only-hydroshare"
region     = "us-central1"
app_name   = "Slim HydroShare"

# Who can call the service while it is private.
invoker_members = ["user:cporter-borden@cuahsi.org"]
public_access   = false

# Placeholder for the first apply. After pushing an image, replace it with the reference the build script
# prints (name@sha256:...).
image = "us-central1-docker.pkg.dev/repository-only-hydroshare/slim-hs-poc/slim-hs-poc@sha256:1f915a58cfb9f747557931787e0004dc8e76b79b39f6b86311aaefa801a28eea"

min_instance_count = 0
max_instance_count = 2
