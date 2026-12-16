# PlasmoLens API

A thin FastAPI wrapper around `ml/src/plasmolens/analysis.py`. It uses the same pipeline and the
same frozen Random Forest as the notebook. Optional teaching routes compare those results
with the approved SVM and examples from the training split.

```bash
uv run uvicorn plasmolens_api.main:app --reload          # http://127.0.0.1:8000/docs
uv run python -m plasmolens_api.export_openapi           # refresh openapi.json (committed)
uv run pytest services/api/tests
```

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/health` | status, model SHA-256, pipeline hash, inference mode, `similar_cells` (index loaded) |
| `GET /api/v1/model` | model card, one-time test metrics, model comparison, feature table (how-it-works page) |
| `GET /api/v1/invite/{code}.png` | Six digits including leading zeros → QR invitation to the manual lobby. |
| WS /api/v1/rooms | Single-process live host, join, reconnect, answer, reveal and leaderboard updates. |
| GET /api/v1/rooms/{code}/qr.png | Scannable live room invite. |
| GET /api/v1/booth/{number}/qr.png | Scannable specimen card for 1–20. |
| `POST /api/v1/inspections?tool=trees` | One image → forest paths. Select `evidence` for spot measurements, `stress` for simulated images or `audit` for quality and stability signals. Strength levels run from 1 to 3. |
| `GET /api/v1/teaching` | 20 training demo cells with patient-grouped out-of-fold forest predictions |
| `POST /api/v1/comparison?tool=opinion` | multipart `file` → official forest score and calibrated SVM score |
| `POST /api/v1/comparison?tool=compare` | multipart `file` → closest opposite-label training example by shared leaves and measurement differences (example minus upload) |
| `POST /api/v1/analyses` | multipart `file` (PNG/JPEG/WebP) → decision, probability, 8 step images, overlay, explanation, quality warnings, positions among training cells, 8 most similar training cells (with thumbnails when `include_images`) |
| `POST /api/v1/analyses/report` | one `file` → A4 PDF: decision, why, warnings, every step, position among training cells; a 3rd page with the most similar training cells when `similar.npz` is loaded |
| `POST /api/v1/analyses/share-card` | one `file` → 1200×630 PNG share card |
| `POST /api/v1/batches` | many `files` → per-file results (a bad file is a per-item error) + parasitemia summary (Wilson 95% CI, Rogan–Gladen corrected) |
| `POST /api/v1/exports?format=csv\|json\|pdf` | many `files` → downloadable CSV (one row per file, 88 features), JSON or batch PDF |

Errors are RFC 9457 `application/problem+json`, with a stable `code` that the apps translate (EN/AR).

## Teaching assets

With the frozen model, local dataset, saved split and features CSV in place, run these
commands before starting the API or building its image.

```bash
uv run python ml/scripts/build_demo.py
uv run python ml/scripts/build_similar.py
uv run python services/api/scripts/build_teaching.py
```

The last command writes ignored `teaching.json` and `opinion.joblib` files alongside the
frozen model. It uses the approved forest settings with five patient-grouped folds (seed 1)
and calibrates the comparison SVM on grouped training folds. Only training rows enter
either fit. The demo scores are for practice and cannot estimate generalisation performance.
Missing teaching assets return HTTP 503 on the affected routes. The main analysis endpoint
remains available.

## Docker

```bash
uv run python ml/scripts/build_similar.py                     # optional: similar-cells index
docker build -f services/api/Dockerfile -t plasmolens-api .    # from the repository root
docker run -p 8000:8000 plasmolens-api                         # Render sets PORT (default 10000)
```

This is a multi-stage build: `uv sync --frozen --no-dev --no-editable` runs in a build stage,
and the runtime stage is `python:3.12-slim` running as a non-root `app` user with a
`HEALTHCHECK` on `/api/v1/health`. `.dockerignore` is an allow-list: only the lock file, the two
packages, and the model artefacts and result files the API reads go into the image. The dataset
never does. Image size is about 1.1 GB, mostly NumPy, SciPy, scikit-learn, scikit-image,
OpenCV and Matplotlib.

## Latency (POST /api/v1/analyses, Docker, 512 MB, real training cells, sequential)

| CPU limit | with step images p50 / p95 | without images p50 / p95 | start-up |
|---|---|---|---|
| 1 CPU | 24 / 30 ms | 25 / 40 ms | a few s |
| 0.5 CPU | 74 / 172 ms | 30 / 80 ms | – |
| 0.1 CPU (≈ Render Free) | 1,206 / 2,527 ms | 1,105 / 2,311 ms | 57 s |

The p95 ≤ 300 ms target is met at 0.5 CPU or more. On the free tier, latency is best effort
(DECISIONS 2026-12-11). Re-run with `services/api/scripts/bench.py`; the raw numbers are in
`services/api/scripts/bench_*.json`.

## Contract fuzzing

`services/api/tests/test_fuzz.py` runs Schemathesis on every operation in the OpenAPI
contract. Each operation must return no 5xx, and its status codes, content types and response
schemas must match the contract. One check is disabled: whether a schema-valid binary is a
usable image depends on its content.

## Model artefacts

`ml/outputs/models/`: `model.joblib` (git-ignored; SHA-256 in `model_card.json`) and
`reference.json` (committed; training statistics only). `similar.npz` is optional and git-ignored:
it holds a pool of 8,000 TRAINING cells with Random Forest leaf ids and 96-px thumbnails made
from the dataset (RULES §4: never committed), and is built with `uv run python
ml/scripts/build_similar.py`. If it is missing, `similar` is `null` and `/health` reports
`similar_cells: false`.

## Settings (environment)

| Variable | Default | |
|---|---|---|
| `INFERENCE_MODE` | `inprocess` | `pool` = process pool (`INFERENCE_WORKERS`, default 2) |
| `MAX_UPLOAD_BYTES` | 5 MiB | also bounds the whole request body (`BodyLimitMiddleware`, +64 KiB multipart overhead) |
| `MAX_IMAGE_SIDE` / `MAX_IMAGE_PIXELS` | 2048 / 4 Mpx | checked from the header, then again after decoding |
| `OPENCV_IO_MAX_IMAGE_PIXELS` | 4 Mpx | OpenCV decoder cap, set before `cv2` is imported |
| `BATCH_MAX_FILES` / `BATCH_MAX_BYTES` | 100 / 20 MiB | per batch or export request |
| `RATE_LIMIT_PER_MINUTE` | 200 | images per minute per IP (a batch costs one per file; must be ≥ `BATCH_MAX_FILES`, checked at startup), in memory; the gateway also limits |
| `CLIENT_IP_HEADER` | none | e.g. `cf-connecting-ip`; only behind a trusted proxy (rightmost value used) |
| `CORS_ORIGINS` | none | comma-separated list |
| `PLASMOLENS_MODELS_DIR` | `ml/outputs/models` | `model.joblib` is checked against the SHA-256 in `model_card.json` |

Server-made PDFs and share cards are English only for now. Matplotlib cannot shape Arabic
text. The apps show Arabic on screen (DECISIONS 2026-12-12, option a).

## Sources

- Parasitemia = parasitized RBCs / total RBCs × 100, counted over 500–2,000 RBCs: CDC DPDx, https://www.cdc.gov/dpdx/diagnosticprocedures/blood/microexam.html; WHO MM-SOP-08/09, https://www.who.int/publications/i/item/HTM-GMP-MM-SOP-08
- Wilson interval: Wilson (1927), JASA 22(158):209–212, doi:10.1080/01621459.1927.10502953; Brown, Cai & DasGupta (2001), https://projecteuclid.org/euclid.ss/1009213286; Agresti & Coull (1998), The American Statistician 52(2):119–126, doi:10.1080/00031305.1998.10480550
- Prevalence corrected for sensitivity/specificity: Rogan & Gladen (1978), https://pubmed.ncbi.nlm.nih.gov/623091/; epiR `epi.prev` documentation, https://search.r-project.org/CRAN/refmans/epiR/html/epi.prev.html
- Random Forest proximity (share of trees where two cases share a leaf): Breiman & Cutler, https://www.stat.berkeley.edu/~breiman/RandomForests/cc_home.htm; Rhodes, Cutler & Moon (2022), https://arxiv.org/abs/2201.12682; scikit-learn `RandomForestClassifier.apply` (leaf indices), https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.RandomForestClassifier.html#sklearn.ensemble.RandomForestClassifier.apply
- CSV injection: OWASP, https://owasp.org/www-community/attacks/CSV_Injection
- Matplotlib PdfPages: https://matplotlib.org/stable/api/backend_pdf_api.html

- FastAPI, request files (python-multipart) and request body limits: https://fastapi.tiangolo.com/tutorial/request-files/
- RFC 9457 Problem Details for HTTP APIs: https://www.rfc-editor.org/rfc/rfc9457.html
- OWASP File Upload Cheat Sheet (allow-list, signature check, size limits): https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- OpenCV environment variables (`OPENCV_IO_MAX_IMAGE_PIXELS`): https://docs.opencv.org/4.x/d6/dea/tutorial_env_reference.html
- scikit-learn shrunk covariance (Ledoit-Wolf) and outlier detection (Mahalanobis OOD): https://scikit-learn.org/stable/modules/covariance.html, https://scikit-learn.org/stable/modules/outlier_detection.html

## Exhibition hosting

Run one Uvicorn process for live rooms. The API-only websockets dependency handles upgrades. A room has one host and up to 150 player seats. Each of five training cells earns one point for a correct answer. The service discards empty rooms after five minutes and clears all rooms on restart. Idle sockets time out after an hour. Names are visible to other participants, so ask guests to use nicknames. The games are for teaching and use the same public samples as the website.

Set PUBLIC_SITE_URL to the public Pages origin. Configure PROXY_SECRET on both services and CLIENT_IP_HEADER=x-client-ip on the protected API. With the guard enabled, all HTTP and WebSocket requests require the gateway header. Keep secrets out of the mobile and web builds. See [Pages configuration](../../apps/web/README.md). A Quick Tunnel only lasts while cloudflared and the local API are running. When its URL changes, update the Pages origin binding and redeploy.
