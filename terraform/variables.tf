variable "project_id" {
  description = "GCP project that hosts the service."
  type        = string
}

variable "region" {
  description = "Region for Cloud Run and Artifact Registry."
  type        = string
}

variable "service_name" {
  description = "Cloud Run service name, also used for the Artifact Registry repository and the runtime service account."
  type        = string
  default     = "slim-hs-poc"
}

variable "image" {
  description = "Container image to deploy, ideally pinned by digest (the build script prints it). The first apply uses a placeholder image, because the repository must exist before an image can be pushed."
  type        = string
}

variable "app_name" {
  description = "Value of the APP_NAME environment variable, shown in the app."
  type        = string
}

variable "invoker_members" {
  description = "IAM members allowed to call the service while it is private, for example [\"user:someone@example.org\"]."
  type        = list(string)
  default     = []
}

variable "public_access" {
  description = "Allow unauthenticated requests (allUsers can invoke the service)."
  type        = bool
  default     = false
}

variable "min_instance_count" {
  description = "Minimum Cloud Run instances. 0 lets the service scale to zero."
  type        = number
  default     = 0
}

variable "max_instance_count" {
  description = "Maximum Cloud Run instances."
  type        = number
  default     = 2
}

variable "atlas_db_name" {
  description = "Name of the MongoDB Atlas database the search reads from (ATLAS_DB_NAME)."
  type        = string
}

variable "atlas_collection" {
  description = "Name of the discovery collection (ATLAS_COLLECTION)."
  type        = string
  default     = "discovery"
}

variable "docs_enabled" {
  description = "Serve the OpenAPI spec and docs page at /api/openapi.json and /api/docs (DOCS_ENABLED)."
  type        = bool
  default     = true
}

variable "storage_bucket_resource" {
  description = "Name of the existing bucket for non-published resources, which the landing page reads (STORAGE_BUCKET_RESOURCE). It lives in another project."
  type        = string
}

variable "storage_bucket_published" {
  description = "Name of the existing bucket for published resources (STORAGE_BUCKET_PUBLISHED)."
  type        = string
}

variable "storage_endpoint_url" {
  description = "S3-compatible endpoint the browser reads the buckets through (STORAGE_ENDPOINT_URL)."
  type        = string
  default     = "https://storage.googleapis.com"
}
