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

  depends_on = [google_project_service.apis]
}
