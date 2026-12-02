terraform {
  required_version = ">= 1.9"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.12"
    }
  }

  # State for this environment. The bucket is created once by hand (see docs/deploy.md).
  backend "gcs" {
    bucket = "repository-only-hydroshare-tfstate"
    prefix = "slim-hs-poc/beta"
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}
