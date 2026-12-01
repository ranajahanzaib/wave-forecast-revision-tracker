# WaveTrace web application

This Next.js application presents the WaveTrace forecast revision research workspace. It reads the prepared dataset through the Go API and does not require private credentials.

For complete installation, data-processing and API instructions, see the [repository README](../../README.md).

## Local development

From the repository root, run:

```bash
make dev
```

The frontend is served at `http://localhost:3000` and expects the API at `http://localhost:8080/api/v1`. To run the frontend separately, start the API first and use:

```bash
pnpm --dir apps/web dev
```

## Checks

```bash
pnpm --dir apps/web lint
pnpm --dir apps/web exec tsc --noEmit
pnpm --dir apps/web test:e2e
```

The end-to-end suite starts the API and a production build automatically. The harbour map uses OpenFreeMap and requires network access to load its basemap tiles.
