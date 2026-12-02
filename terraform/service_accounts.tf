# Identity the Cloud Run service runs as. It has no roles yet: the service reads nothing from GCP.
resource "google_service_account" "runtime" {
  account_id   = "${var.service_name}-runtime"
  display_name = "Slim HydroShare POC runtime"

  depends_on = [google_project_service.apis]
}
