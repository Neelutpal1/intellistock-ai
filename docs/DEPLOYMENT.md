# Deployment preparation

The repository includes Dockerfiles, Docker Compose, a Render service template and a frontend configuration for a Vercel build. No external deployment has been performed.

## Local containers

Set `POSTGRES_PASSWORD` in the local Compose environment, then run

```sh
docker compose up --build -d
docker compose exec backend python -m app.seed
```

The frontend is available at `http://127.0.0.1:3000` and the API at `http://127.0.0.1:8000/docs`. Compose also starts Redis, PostgreSQL, a worker and a scheduler. The named database volume persists between restarts.

## Hosting configuration

The Render template describes the API and worker. Set `DATABASE_URL` to the hosted PostgreSQL connection and `REDIS_URL` to the managed Redis connection. The API container applies migrations at startup. A separate Celery beat process runs scheduled stock alerts.

Provider references include the [Render Blueprint reference](https://render.com/docs/blueprint-spec) and [Vercel build configuration](https://vercel.com/docs/builds/configure-a-build).

For a Vercel frontend build, select the `frontend` directory and set `API_INTERNAL_URL` to the API base URL before building. The rewrite is generated at build time.

## Current limitations

The application has no account authentication, role permissions or organization isolation. Public deployment remains incomplete. Hosting credentials, an authorized repository and the missing application features are required before a public release can be verified.

