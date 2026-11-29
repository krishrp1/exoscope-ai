# Developer View — Phase 1 audit: ExoScope AI

Commit inspected: `3247973` (29 Nov 2026). Code was read directly; `README.md`, `docs/ARCHITECTURE.md` and `DECISIONS.md` used only to cross-check.

Scope (agreed): one Developer View, mounted in the **frontend**, documenting both apps. The FastAPI backend appears as a separate service.

## 1. Architectural pattern

**Two deployables:**
- Frontend: Next.js App Router app on Vercel (`frontend/`), client-rendered pages calling the API over HTTP and one WebSocket.
- Backend: FastAPI + Uvicorn, single worker, on Render free tier (`render.yaml`, `backend/Dockerfile`). Serves a TensorFlow CNN for inference; optional in-process training.

No database. State lives in process memory and on-disk artifacts.

## 2. Key folders

| Folder | Responsibility |
|---|---|
| `frontend/app/` | `/` landing, `/observatory/*` pages (overview, detect, light-curves, compare, dataset, performance, training, about) |
| `frontend/components/` | `pages/` (page bodies), `landing/`, `charts/` (Plotly with `ssr:false`, Recharts), `predict/`, `shell/`, `common/`, `ui/` |
| `frontend/lib/api.ts` | Typed fetch client; `API_BASE_URL` from `NEXT_PUBLIC_API_BASE_URL` |
| `frontend/hooks/` | `use-api.ts`, `use-training-stream.ts` (WebSocket) |
| `backend/api/` | Routers (`routes_dataset`, `routes_model`, `routes_predict`, `routes_training`), `schemas.py`, `settings.py`, `state.py`, `training_manager.py`, `uploads.py`, `errors.py` |
| `backend/ml/` | `preprocessing`, `dataset`, `model`, `train`, `evaluate`, `predict` (incl. Astropy BLS), `explainability`, `fetch_lightcurves`, `config` |
| `backend/saved_models/`, `backend/artifacts/` | Model weights, metrics, plots, training history |
| root `main.py` | Re-exports `backend.main:app` for `uvicorn main:app` |

## 3. Entry points and routing

- Frontend: `frontend/app/layout.tsx`, `/observatory` layout + `template.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`.
- Backend: `backend/main.py` `app` with `lifespan` (loads model and dataset samples once), `install_error_handlers` (error JSON, rate-limit middleware, catch-all), `CORSMiddleware`, four routers, `GET /api/health`.

## 4. State and persistence

- Frontend: component state and hooks; `localStorage` key for sidebar collapse in `components/shell/app-shell.tsx` (with memory fallback). No global store.
- Backend: module-level state in `backend/api/state.py` (predictor, samples, training manager, recent predictions); files in `artifacts/` and `saved_models/`.

## 5. Data storage

`not_applicable` for a database. On-disk: saved model, `training_history.json`, metrics and plot images; dataset files under `data/` (not inspected file by file).

## 6. Auth

`not_applicable`: no accounts. Training endpoints are disabled by default (`training_enabled = False` in `backend/api/settings.py`; `render.yaml` also sets it false) because they have no login.

## 7. APIs (backend) and integrations

16 HTTP endpoints + 1 WebSocket:
- Dataset: `GET /api/dataset/stats`, `GET /api/dataset/samples`, `GET /api/dataset/samples/{sample_id}`.
- Model: `GET /api/model/status`, `GET /api/model/metrics`, `GET /api/model/plots/{name}`.
- Predict: `POST /api/predict`, `POST /api/predict/upload/inspect`, `POST /api/predict/upload`, `POST /api/predict/batch`, `GET /api/predictions/recent`.
- Training: `POST /api/training/start` (202; 403 when disabled; 409 if running; 422 over epoch cap), `POST /api/training/stop`, `GET /api/training/status`, `GET /api/training/history`, `WS /ws/training` (origin-checked).
- Health: `GET /api/health`.
- Uploads (`backend/api/uploads.py`): extension and content-type allow-lists, size cap, binary check, row cap; parsed as numbers only.
- Rate limit: in-memory per-process deque, `POST /api/predict*`, 20/min per IP (last `X-Forwarded-For` hop).
- Env var names: frontend `NEXT_PUBLIC_API_BASE_URL`; backend `EXOSCOPE_*` (`CORS_ORIGINS`, `CORS_ORIGIN_REGEX`, `TRAINING_ENABLED`, `MAX_TRAIN_EPOCHS`, `MAX_UPLOAD_MB`, `MAX_UPLOAD_ROWS`, `MAX_BATCH_SIZE`, `PREDICT_PER_MINUTE`, `MAX_INLINE_POINTS`, `LOG_LEVEL`) plus TensorFlow tuning vars in `render.yaml`.

## 8. Commands

Frontend: `npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm test` (Vitest, 24 tests). `@axe-core/playwright` is installed as a dev dependency but no Playwright test file was found.
Backend: `pytest` (`pytest.ini`; 88 tests incl. 50 API). Scripts in `scripts/` and `backend/scripts/`.

## 9. UI conventions

Dark observatory design, Tailwind v4 (`@tailwindcss/turbopack`), Base UI, `lucide-react`, `motion`. `next.config.ts` enables `cacheComponents` and `partialPrefetching`.

## 10. Risks and unknowns

- Finding — needs review: `cors_origin_regex` `https://exoscope-ai[a-z0-9-]*\.vercel\.app` also matches other people's Vercel projects whose name starts with `exoscope-ai`. Impact is low (no credentials, `allow_credentials=False`, training off), but the WebSocket origin check reuses it.
- Frontend sets no security headers (no CSP/X-Frame-Options in `frontend/next.config.ts`).
- Rate limiter is per process; correct only while Render runs one worker. Render's `X-Forwarded-For` behaviour was not verified.
- Recent predictions and training state reset on every restart (in memory).
- Not inspected: `data/` contents, notebook-style scripts, `docs/TALKING_POINTS.md`, model internals beyond names.
