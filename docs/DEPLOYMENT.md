# Deployment preparation

The repository includes Dockerfiles, Docker Compose, a Render service template and a Vercel-compatible frontend. The [standalone read-only demo](https://intellistock-ai-demo.vercel.app) is live. The full-stack deployment has not been verified.

## Local containers

Set `POSTGRES_PASSWORD` in the local Compose environment, then run

```sh
docker compose up --build -d
docker compose exec backend python -m app.seed
```

The frontend is available at `http://127.0.0.1:3000` and the API at `http://127.0.0.1:8000/docs`. Compose also starts Redis, PostgreSQL, a worker and a scheduler. The named database volume persists between restarts.

## Hosting

The Render template describes the API, worker and scheduler. Configure `DATABASE_URL` for hosted PostgreSQL and `REDIS_URL` for the managed Redis service. The API container applies migrations at startup. The Vercel project uses the `frontend` directory and needs `API_INTERNAL_URL` set to the hosted API base URL before building. The frontend rewrite is generated at build time.

For a disposable portfolio demo, set `DEMO_SEED=1` on the API container to load 36 synthetic products into an empty database at startup. The seed is skipped when products already exist. This mode is intended for demonstration data only.

Optional language-model interpretation uses `OPENAI_API_KEY` and `OPENAI_MODEL` in the backend environment.

Scheduled notifications use the following optional environment variables on both the API and worker.

| Channel | Variables |
| --- | --- |
| Email through Resend | `RESEND_API_KEY`, `NOTIFICATION_EMAIL_FROM`, `NOTIFICATION_EMAIL_TO` |
| Mobile push through Pushover | `PUSHOVER_APP_TOKEN`, `PUSHOVER_USER_KEY` |

After configuring a provider, enable the channel in Alerts under Workspace delivery. Delivery applies to new matching alerts. The scheduler and worker must both be running. Browser-local preferences affect the in-app inbox separately.

Provider references include the [Render Blueprint reference](https://render.com/docs/blueprint-spec), [Vercel build configuration](https://vercel.com/docs/builds/configure-a-build), [Resend email API](https://resend.com/features/email-api) and [Pushover API](https://pushover.net/api).

## Release status

The application currently lacks account administration, role permissions and organization isolation. Public production deployment remains incomplete. Hosted services and external delivery have not been verified.
