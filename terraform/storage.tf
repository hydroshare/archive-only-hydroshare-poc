# Read-only access to the resource buckets for the browser (the resource landing page).
#
# The buckets live in another project and are owned by another stack, so this file only adds IAM
# bindings on them. Bucket IAM members are additive and do not conflict with the other stack's.
#
# The HMAC key below is PUBLIC: it is sent to every visitor in /config.json. It is a recorded POC
# shortcut (see the tech design, Follow-ups), so this identity must only ever have the permissions
# granted here: list the buckets and read the `.hsjsonld/dataset_metadata.json` objects. It can write
# nothing and cannot read the content files.
#
# The key's secret is stored in the Terraform state, so restrict access to the state bucket.

locals {
  storage_buckets = {
    resource  = var.storage_bucket_resource
    published = var.storage_bucket_published
  }
}

resource "google_service_account" "storage_reader" {
  account_id   = "${var.service_name}-storage-reader"
  display_name = "Slim HydroShare POC read-only storage (public key)"

  depends_on = [google_project_service.apis]
}

resource "google_storage_hmac_key" "storage_reader" {
  service_account_email = google_service_account.storage_reader.email

  depends_on = [google_project_service.apis]
}

# List objects (and read bucket metadata). The file explorer lists `<id>/data/contents/`.
resource "google_storage_bucket_iam_member" "storage_reader_list" {
  for_each = local.storage_buckets

  bucket = each.value
  role   = "roles/storage.legacyBucketReader"
  member = "serviceAccount:${google_service_account.storage_reader.email}"
}

# Read objects, only the metadata file `<id>/.hsjsonld/dataset_metadata.json`. Content files are not
# readable. IAM conditions on `resource.name` support only startsWith, endsWith and extract (not
# contains or regex matching), so this matches the end of the object name. A user file with the same
# trailing path would match too, which is acceptable for a POC.
resource "google_storage_bucket_iam_member" "storage_reader_get_metadata" {
  for_each = local.storage_buckets

  bucket = each.value
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.storage_reader.email}"

  condition {
    title       = "hsjsonld-metadata-only"
    description = "Read only the system-generated metadata objects."
    expression  = "resource.type == \"storage.googleapis.com/Object\" && resource.name.startsWith(\"projects/_/buckets/${each.value}/objects/\") && resource.name.endsWith(\"/.hsjsonld/dataset_metadata.json\")"
  }
}
