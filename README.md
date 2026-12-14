# Z PM Tool

Project schedule tracking for the next 30, 60, and 90 days. One workspace holds the dashboard, master plan, task assignments, meetings, documents, trackers, issues, search, and a relationship graph.

The UI is a React app (`client/`). The API is Express (`server/`) and stores the project in Postgres. Link and graph views use Neo4j. Chat, search answers, and meeting drafts call OpenAI when `OPENAI_API_KEY` is set.

## Requirements

- [Node.js](https://nodejs.org/) 22
- [Docker](https://docs.docker.com/get-docker/) with Compose (for the database stack, or to run the whole app in containers)
- Python 3, only if you run the API on the host and want the Neo4j graph views

## Run with Docker

This builds the UI, starts Postgres, Neo4j, and the API, and serves the app on port 4000.

```bash
npm install
copy server\.env.example server\.env
npm run docker:up
```

On macOS or Linux, use `cp server/.env.example server/.env` instead of `copy`.

Open [http://localhost:4000](http://localhost:4000).

| Command | What it does |
| --- | --- |
| `npm run docker:up` | Build and start the stack in the background |
| `npm run docker:logs` | Follow the app container logs |
| `npm run docker:down` | Stop the stack |

Local Compose also publishes Postgres on **5433**, Neo4j Browser on **7474**, and Bolt on **7687**.

Set `OPENAI_API_KEY` in `server/.env` before you use chat, search answers, or meeting drafts. The rest of the app runs without it.

## Run in development

Use this when you want the Vite dev server and a restarting API. Postgres and Neo4j still come from Docker.

```bash
npm install
npm install --prefix server
npm install --prefix client
copy server\.env.example server\.env
docker compose up -d postgres neo4j
npm run dev
```

- UI: [http://localhost:5174](http://localhost:5174) (proxies `/api` to the API)
- API: [http://localhost:4000](http://localhost:4000)

`npm run dev` starts both processes. `server/.env` must include `DATABASE_URL`. The example file points at the Compose Postgres port:

```env
DATABASE_URL=postgresql://zpm:zpm@localhost:5433/zpm
```

Graph pages call a Python script. Create the virtualenv once, from the repo root:

```bash
py -3 -m venv server\.venv
server\.venv\Scripts\pip install -r server\graph\requirements.txt
```

On macOS or Linux:

```bash
python3 -m venv server/.venv
server/.venv/bin/pip install -r server/graph/requirements.txt
```

The API looks for that venv automatically. Neo4j settings in `server/.env.example` match the local Compose defaults (`bolt://localhost:7687`, user `neo4j`, password `zpmneo4j`).

## Production on this machine

Build the client, then start the API. It serves `client/dist` when that folder exists.

```bash
npm run build --prefix client
npm start
```

`npm start` runs the API on port 4000 (override with `PORT`). Postgres must already be reachable at `DATABASE_URL`.

## Tests

```bash
npm test
```

## Sign in

The first start loads sample users. Most accounts use the password `demo`.

| Email | Password | Role |
| --- | --- | --- |
| `steve@zpm.local` | `number1pmapp` | Super Admin |
| `bill.ding@zpm.local` | `demo` | Project Manager |
| `john.smith@zpm.local` | `demo` | Tracker Editor |
| `pat.moss@zpm.local` | `demo` | User Admin |

The **Dev mode** switch on the sign-in screen skips the password check and opens the app as the sample super admin. Turn it off with `ALLOW_DEV_MODE=0`.

## Configuration

Copy `server/.env.example` to `server/.env`.

| Variable | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Chat, search answers, and meeting drafts |
| `OPENAI_MODEL` | Chat model (example: `gpt-6-luna`) |
| `OPENAI_EMBED_MODEL` | Embedding model |
| `DATABASE_URL` | Postgres connection string for a host-run API |
| `POSTGRES_PASSWORD` | Password Compose gives the `zpm` database user |
| `NEO4J_URI` | Bolt URI (`bolt://localhost:7687` locally; Compose sets the in-network URI for the app container) |
| `NEO4J_USER` / `NEO4J_PASSWORD` | Neo4j credentials |
| `PORT` | API port (default `4000`) |
| `ALLOW_DEV_MODE` | `0` disables the Dev mode switch |

Inside Compose, the app container gets its own `DATABASE_URL` and Neo4j settings. The values in `server/.env` are for processes you run on the host, and for `POSTGRES_PASSWORD` / `NEO4J_PASSWORD` when Compose starts the databases.

## AWS Lightsail

The same Compose stack can run on a Lightsail VM, with the UI on port 80. Setup, firewall rules, and updates are in [deploy/LIGHTSAIL.md](deploy/LIGHTSAIL.md).

```bash
npm run docker:lightsail
```

That command expects `server/.env` on the instance and uses `docker-compose.lightsail.yml`, which publishes port 80 and does not expose Postgres.
