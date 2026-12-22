locals {
  # Google's sample image. It listens on PORT and answers on / only.
  placeholder_image = "us-docker.pkg.dev/cloudrun/container/hello"
  health_path       = var.image == local.placeholder_image ? "/" : "/health"
}

resource "google_cloud_run_v2_service" "app" {
  name     = var.service_name
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  # POC: allow `terraform destroy`.
  deletion_protection = false

  template {
    service_account = google_service_account.runtime.email

    scaling {
      min_instance_count = var.min_instance_count
      max_instance_count = var.max_instance_count
    }

    containers {
      image = var.image

      ports {
        container_port = 8080
      }

      env {
        name  = "APP_NAME"
        value = var.app_name
      }

      env {
        name  = "ATLAS_DB_NAME"
        value = var.atlas_db_name
      }

      env {
        name  = "ATLAS_COLLECTION"
        value = var.atlas_collection
      }

      env {
        name  = "DOCS_ENABLED"
        value = tostring(var.docs_enabled)
      }

      # The storage key is public by design (see storage.tf), so it is a plain value, not a secret.
      env {
        name  = "STORAGE_ENDPOINT_URL"
        value = var.storage_endpoint_url
      }

      env {
        name  = "STORAGE_BUCKET_RESOURCE"
        value = var.storage_bucket_resource
      }

      env {
        name  = "STORAGE_BUCKET_PUBLISHED"
        value = var.storage_bucket_published
      }

      env {
        name  = "STORAGE_ACCESS_KEY_ID"
        value = google_storage_hmac_key.storage_reader.access_id
      }

      env {
        name  = "STORAGE_SECRET_ACCESS_KEY"
        value = google_storage_hmac_key.storage_reader.secret
      }

      env {
        name = "ATLAS_CONNECTION_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.atlas_connection_url.secret_id
            version = "latest"
          }
        }
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }

      startup_probe {
        http_get {
          path = local.health_path
        }
      }

      liveness_probe {
        http_get {
          path = local.health_path
        }
      }
    }
  }

  depends_on = [
    google_project_service.apis,
    google_secret_manager_secret_iam_member.runtime_reads_atlas_connection_url,
  ]
}
