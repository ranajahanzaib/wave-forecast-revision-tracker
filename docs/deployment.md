# Deployment

The Docker Compose setup builds the Next.js frontend and Go API. The API reads a prepared release from `/app/data/processed`. Run ingestion, Polars processing and warehouse publication before creating the API image. No private key is needed for the public forecast workflow.

```bash
make data-download
make data-process
make warehouse
make docker-up
```

Ports are 3000 (web) and 8080 (API). Persistent raw data, processed Parquet, manifests and DuckDB should be mounted from the host in a production deployment. Use one writer for warehouse creation; API processes serve a read-only release. To roll back, restore the prior raw release and its matching processed outputs/manifest, rebuild the warehouse atomically, then restart the API.

The API exposes `/api/v1/health` and `/api/v1/ready`. Automated source refresh should be scheduled only after checking upstream schema, source checksums, quality output and analytical build. Publishing a release is a separate step from downloading it.
