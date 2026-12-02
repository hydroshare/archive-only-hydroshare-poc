resource "google_artifact_registry_repository" "images" {
  repository_id = var.service_name
  location      = var.region
  format        = "DOCKER"
  description   = "Container images for the Slim HydroShare POC"

  depends_on = [google_project_service.apis]
}
