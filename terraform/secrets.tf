# The MongoDB Atlas connection URL. Terraform creates the secret but not its value, so the URL never
# appears in the state or the repository. Add the value with gcloud (see docs/deploy.md).
resource "google_secret_manager_secret" "atlas_connection_url" {
  secret_id = "atlas-connection-url"

  replication {
    auto {}
  }

  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret_iam_member" "runtime_reads_atlas_connection_url" {
  secret_id = google_secret_manager_secret.atlas_connection_url.id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime.email}"
}
