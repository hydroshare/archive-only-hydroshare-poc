output "service_url" {
  description = "URL of the Cloud Run service."
  value       = google_cloud_run_v2_service.app.uri
}

output "image_repository" {
  description = "Artifact Registry path to push images to (the build script builds the full reference)."
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.images.repository_id}"
}

output "runtime_service_account" {
  description = "Service account the service runs as."
  value       = google_service_account.runtime.email
}

output "atlas_connection_url_secret" {
  description = "Secret Manager secret that holds the Atlas connection URL. Add its value with gcloud (see docs/deploy.md)."
  value       = google_secret_manager_secret.atlas_connection_url.secret_id
}

output "storage_reader_service_account" {
  description = "Read-only service account whose HMAC key the browser uses to read the buckets."
  value       = google_service_account.storage_reader.email
}

output "storage_hmac_access_id" {
  description = "Access id of the read-only storage key (public). Used for STORAGE_ACCESS_KEY_ID in local .env."
  value       = google_storage_hmac_key.storage_reader.access_id
}

output "storage_hmac_secret" {
  description = "Secret of the read-only storage key (public by design). Used for STORAGE_SECRET_ACCESS_KEY in local .env. Read it with terraform output -raw storage_hmac_secret."
  value       = google_storage_hmac_key.storage_reader.secret
  sensitive   = true
}
