# Hive – AI-Assisted Child Development Platform

Hive is a web-based decision support platform where parents and linked specialists share a child's weekly schedule, tasks and observations, with a role-based AI summary that supports decisions but never makes them.

SENG 383 term project – Group 10, Section-1

## Team

| Name | GitHub | Modules |
|---|---|---|
| Öykü İlbaş | @oykuilbas | M3 – Weekly schedule, M4 – Tasks |
| Muhammed Fatih Karagöz | @muhammedfatihkaragoz | M1 – Login and roles, M5 – Specialist entries, M8 – Role-based AI summary |
| Elif Beliz Özçimen | @belizozc | M2 – Linking specialists, M6 – Documents, M7 – Weekly statistics |

## Project structure

```
client/   React frontend (Vite)
server/   Node.js + Express REST API with SQLite
e2e/      Playwright end-to-end tests
docs/     SRS, SDD, PMP and team conventions
```

## Requirements

- Node.js 22 (recommended; this is the version used in CI). Check with `node -v`.
- npm (comes with Node.js)

## Running the project locally

You need two terminals: one for the backend and one for the frontend.

**1. Backend**

```
cd server
npm install
npm run seed
npm start
```

The API runs at http://localhost:3001. `npm run seed` creates the SQLite database (`server/hive.db`) with synthetic sample data. Running it again resets the database to the same starting state.

**2. Frontend**

```
cd client
npm install
npm run dev
```

Open http://localhost:5173 in your browser and log in with one of the demo accounts below. Each role is taken to its own home page (`/parent`, `/specialist` or `/child`) and cannot open the pages of the other roles.

## Running the tests

```
cd server
npm test
```

`npm test` runs the backend API tests (Jest + Supertest) on a separate in-memory database, so your `hive.db` is not changed. `npm run test:coverage` also shows the code coverage; CI fails if branch coverage is below 60%.

**End-to-end tests (Playwright)** – run them from the project root:

```
npm install
npx playwright install chromium
npx playwright test
```

Playwright starts the backend (with the seed data and `AI_MODE=mock`) and the frontend by itself. If they are already running it reuses them, so close any `npm start` or `npm run dev` window first to test with fresh data in mock mode. There is at least one end-to-end test for each of M1–M8 (11 tests in `e2e/`).

All of these tests run in CI (GitHub Actions) on every pull request and on every push to `main`.

## Releases

| Tag | Content |
|---|---|
| v0.0 | Walking skeleton: database, API and frontend connected, CI set up |
| v0.1 | M1–M4 with API tests and the first end-to-end test (Flow 1) in CI |
| v0.2 | M1–M8, end-to-end tests of the three critical flows, final SRS and SDD |
| v1.0 | An end-to-end test for each of M1–M8, 60% branch coverage threshold in CI |

## Demo accounts

`npm run seed` creates these synthetic accounts. The password for all of them is `Hive2026!`.

| Role | Email | Notes |
|---|---|---|
| Parent | parent@hive.test | Parent of the child Deniz Yılmaz |
| Child | child@hive.test | Deniz Yılmaz's own account |
| Specialist | teacher@hive.test | Linked to the child (the link is added by the M2 seed) |
| Specialist | psychologist@hive.test | Not linked to the child; used to test that access is denied |

## Resetting the database

The database contains only synthetic data. If the table structure changes in a later version, delete `server/hive.db` and run `npm run seed` again.

## Configuration (optional)

The backend runs without any configuration. To override the defaults, copy `server/.env.example` to `server/.env` and edit it. `.env` is ignored by Git and must never be committed.

| Variable | Default | Purpose |
|---|---|---|
| `JWT_SECRET` | a fixed development secret | Secret used to sign login tokens |
| `PORT` | `3001` | Port of the API |
| `AI_MODE` | `mock` | AI summary mode: `mock` (fixed sample summary, nothing is sent outside), `gemini` (real Gemini API) or `unavailable` (simulates an AI outage) |
| `GEMINI_API_KEY` | – | Gemini API key from Google AI Studio, needed only for `AI_MODE=gemini` |
| `GEMINI_MODEL` | `gemini-3.5-flash` | Gemini model used for summaries |

Tests and CI always use the mock mode, so they never need a key. To try the real AI locally, set `AI_MODE=gemini` and your own `GEMINI_API_KEY` in `server/.env`. The key stays on the backend and must never be committed.

## API

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/health | Returns `{ "status": "ok" }` when the backend is running |
| POST | /api/auth/login | Log in with `{ "email", "password" }`; returns `{ token, user }`. Wrong credentials return 401 |
| GET | /api/auth/me | Returns the logged-in user (`id`, `name`, `role`, and `childId` for a child) |

Protected endpoints need the header `Authorization: Bearer <token>`. Without a valid token they return 401; with the wrong role they return 403.

The full list of endpoints, with the roles that may call each one, is in [SDD Section 4](docs/SDD.md#4-api--interfaces).

## Workflow

1. Each piece of work is a Jira issue (project key `HIVE`).
2. Create a branch named after the issue, e.g. `HIVE-77-tasks-page`.
3. Start commit messages with the issue key, e.g. `HIVE-77: add tasks page`.
4. Open a pull request; a teammate reviews it and CI must pass before merging.

## Documentation

- [Software Requirements Specification](docs/SRS.md)
- [Software Design Document](docs/SDD.md)
- [Project Management Plan](docs/PMP.md)
- [Team Conventions](docs/CONVENTIONS.md)