# MediSlot — Multi-Speciality Clinic Appointment Platform

This workspace is organized into two standalone applications:

- [`frontend/`](frontend) — React + Vite client application
- [`backend/`](backend) — Express + Mongoose REST API

## Project Setup

### 1. Backend (`backend/`)

Configure [`backend/.env`](backend/.env.example):

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/medislot
JWT_SECRET=medislot-dev-secret-change-in-production
CORS_ORIGIN=http://localhost:3000
```

Run backend commands from `backend/` (or using `--prefix backend`):

- `npm --prefix backend install` — Install backend dependencies
- `npm --prefix backend run seed` — Seed sample doctors and users into MongoDB
- `npm --prefix backend run dev` — Start Express server with file watch
- `npm --prefix backend test` — Run API & middleware tests

### 2. Frontend (`frontend/`)

Configure [`frontend/.env`](frontend/.env.example) pointing to the Express API:

```env
VITE_API_URL=http://localhost:5000
```

Run frontend commands from `frontend/` (or using `--prefix frontend`):

- `npm --prefix frontend install` — Install frontend dependencies
- `npm --prefix frontend run dev` — Start Vite development server
- `npm --prefix frontend run build` — Build production bundle into `frontend/dist/`
- `npm --prefix frontend run lint` — Run Oxlint checks

## Performance Evidence (Task 2)

### (a) Main JS Bundle Size Before vs. After Lazy Loading (`DoctorPanel`)

Measured using `npm run build` (`vite v8.4.2`):

| Build Variant | Main JS Bundle | Main JS (gzip) | Lazy `DoctorPanel` Chunk |
| --- | --- | --- | --- |
| Before lazy loading (eager import) | `283.29 kB` (`dist/assets/index-B_50J6FD.js`) | `88.79 kB` | None (inlined in main bundle) |
| After lazy loading (`React.lazy` + `Suspense`) | `284.07 kB` (`dist/assets/index-CpLaTJsv.js`) | `89.33 kB` | `1.12 kB` (`dist/assets/DoctorPanel-CIOo79MN.js`, `0.59 kB` gzip) |

> Note: Introducing the first `React.lazy()` dynamic import adds Vite's ~0.8 kB module-preload helper to the main entry chunk while isolating `DoctorPanel` into a separate chunk downloaded only when `/doctor` is visited by a `doctor`-role user.

### (b) Build Output Screenshot

Run `npm --prefix frontend run build` and capture the terminal output showing `dist/assets/DoctorPanel-*.js` emitted as a separate chunk:

```text
dist/index.html                        0.49 kB │ gzip:  0.32 kB
dist/assets/index-BYyId-cW.css        22.28 kB │ gzip:  5.12 kB
dist/assets/DoctorPanel-CIOo79MN.js    1.12 kB │ gzip:  0.59 kB
dist/assets/index-CpLaTJsv.js        284.07 kB │ gzip: 89.33 kB
```

### (c) DevTools Network Tab (Slow 3G) Verification

1. Run `npm --prefix frontend run build` and `npm --prefix frontend run preview` (or `npm --prefix frontend run dev`).
2. Open Chrome DevTools → **Network** tab → set throttling to **Slow 3G**.
3. Sign in as a doctor (or use **Doctor Demo** on `/`) and confirm `DoctorPanel-*.js` is **not** downloaded on `/` or `/book`.
4. Navigate to `/doctor`, observe the `"Loading doctor tools…"` Suspense fallback, and screenshot the Network tab showing `DoctorPanel-*.js` downloading on demand.

## REST API Architecture & Richardson Maturity Model (Task 3)

The Express backend lives in [`backend/`](backend) (`PORT=5000`, `MONGO_URI`, `JWT_SECRET`).

**Richardson Maturity Model Level: Level 2 (HTTP Verbs & Status Codes)**

This API reaches **Level 2** because it exposes distinct domain resource URIs (`/api/v1/auth`, `/api/v1/doctors`, `/api/v1/appointments`) and uses explicit HTTP verbs (`GET`, `POST`, `PATCH`) paired with semantic HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `500`). It does not reach Level 3 because JSON responses do not include HATEOAS hypermedia control links (`_links`) describing next available actions.

## Caching, Event-Driven Background Work & Scaling Analysis (Task 5)

### (b) Postman Response-Time Evidence (`GET /api/v1/doctors`)

Record 3 `MISS` times (first request, after 60s TTL, or after `PATCH /api/v1/doctors/:id` invalidation) and 3 `HIT` times in Postman:

| Run | `X-Cache: MISS` (ms) | `X-Cache: HIT` (ms) |
| --- | --- | --- |
| 1 | _record in Postman_ | _record in Postman_ |
| 2 | _record in Postman_ | _record in Postman_ |
| 3 | _record in Postman_ | _record in Postman_ |
| **Average** | **_avg MISS ms_** | **_avg HIT ms_** |

_Interpretation:_ Cache `HIT` responses are significantly faster than `MISS` responses because `node-cache` serves pre-serialized doctor data directly from in-process RAM instead of round-tripping to MongoDB and executing query/serialization work on each request.

### (d) Scaling Analysis (3 Instances Behind a Load Balancer)

Running 3 backend instances behind a load balancer breaks `node-cache`, the in-process `EventEmitter`, and read-before-write slot checks because each instance maintains isolated process memory and race-prone timing. A `PATCH /api/v1/doctors/:id` invalidation only clears that single instance's `node-cache` (leaving stale data on the other two), an in-process `EventEmitter` drops pending 2-second reminder jobs on restart and cannot balance work across instances, and concurrent `findOne()` slot checks on two instances can both read "available" before either inserts. To preserve **stateless service design**, replace `node-cache` with a shared external **Redis** cache (centralized TTL and invalidation), replace the in-process `EventEmitter` with a durable **message queue** (e.g., BullMQ/Redis or RabbitMQ) so reminders run reliably out-of-process, and enforce slot uniqueness atomically in MongoDB via the partial unique index `{ doctorId: 1, date: 1, timeSlot: 1 }` (`status: { $ne: 'cancelled' }`, mapping duplicate key `11000` to `409`) so any instance can handle any request safely.

