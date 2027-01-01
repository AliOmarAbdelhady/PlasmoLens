<div align="center">

<img src="docs/design/logo/r3-winner-lockup-en.svg" alt="PlasmoLens" width="460">

### Malaria cell analysis you can see, step by step

Classical image processing and scikit-learn. No deep learning.

[![CI and deployment](https://github.com/AliOmarAbdelhady/PlasmoLens/actions/workflows/pipeline.yml/badge.svg)](https://github.com/AliOmarAbdelhady/PlasmoLens/actions/workflows/pipeline.yml)
![Python 3.12](https://img.shields.io/badge/Python-3.12-13344A)
![scikit-learn](https://img.shields.io/badge/scikit--learn-Random_Forest_%2B_SVM-0A6970)
![React 19](https://img.shields.io/badge/React-19-0A6970)
![Expo SDK 58](https://img.shields.io/badge/Expo-SDK_58-13344A)

[Live demo](https://plasmolens.pages.dev) · [All features](https://plasmolens.pages.dev/studio) · [Copilot](https://plasmolens.pages.dev/copilot) · [Host a game](https://plasmolens.pages.dev/live) · [Report (PDF)](ml/report/PlasmoLens_report.pdf)

</div>

PlasmoLens looks at one red blood cell and decides whether it is **Parasitized** or **Uninfected**. It shows every processing step behind the answer, and it explains the cells it got wrong.

> [!IMPORTANT]
> For education and research only. The classifier examines one cell. It cannot diagnose a patient.

## Demo

The website and the mobile app in 51 seconds (no sound).

https://github.com/user-attachments/assets/876d0279-2d81-471d-850f-f5b5f42eb748

[Download the video](docs/media/demo.mp4?raw=true)

### Website

<div align="center">
<a href="https://plasmolens.pages.dev"><img src="docs/media/website.gif" alt="The website analysing a cell, opening a mask, replaying the steps and mapping sensitivity" width="820"></a>
</div>

| Result | Evidence |
| --- | --- |
| ![Result page with the verdict, confidence and eight steps](docs/media/web-result.png) | ![Measurements that point to each class](docs/media/web-evidence.png) |
| **Sensitivity map** | **Failure cases** |
| ![Sensitivity map of a cell](docs/media/web-sensitivity.png) | ![A misclassified test cell with its eight steps](docs/media/web-failures.png) |

### Mobile app

<div align="center">
<img src="docs/media/mobile.gif" alt="The iPhone app analysing a cell, replaying the steps and switching to dark mode" width="280">
</div>

| Result | AI Rewind | Failure cases | All features |
| --- | --- | --- | --- |
| ![Result screen](docs/media/mobile-result.png) | ![AI Rewind screen](docs/media/mobile-rewind.png) | ![Failure case screen](docs/media/mobile-failures.png) | ![Feature directory in dark mode](docs/media/mobile-studio.png) |

## How it works

```mermaid
flowchart LR
  A[Raw image] --> B[Enhancement] --> C[Segmentation] --> D[Clean-up] --> E[88 features] --> F[Random Forest] --> G[Decision]
```

1. **Enhance** the image so that stains look alike across microscopes.
2. **Segment** the cell with an Otsu threshold and shrink the mask to leave out the border.
3. **Find** dark purple spots inside the cell, then remove noise with morphological opening.
4. **Measure** the spots, colour, texture and shape. The model sees these measurements, never raw pixels.
5. **Decide** with a Random Forest, and show the evidence for and against.

## Results

The test set holds 5,555 cells from 41 patients who never appear in training. It was evaluated once, with the final frozen model.

| Metric | Random Forest |
| --- | --- |
| Accuracy | **96.6%** (95% CI 95.7% to 97.6%) |
| Sensitivity | 95.6% |
| Specificity | 97.6% |
| Precision | 97.5% |

| | Predicted Parasitized | Predicted Uninfected |
| --- | --- | --- |
| **Actually Parasitized** | 2,632 | 120 |
| **Actually Uninfected** | 68 | 2,735 |

The [report](ml/report/PlasmoLens_report.pdf) covers the method and the 188 misclassified cells. A selection is in the [failure gallery](https://plasmolens.pages.dev/failures).

## Explore the project

| Area | What you can do |
| --- | --- |
| Explore | Compare microscope layers, view an occlusion sensitivity map, measure candidate spots and follow a tree decision. |
| Lab | Replay the analysis, test image quality changes, compare similar cells and explore validation results. |
| Review | Compare the SVM and Random Forest, inspect stability, review a batch and verify an experiment passport. |
| Learn | Try Human vs AI, take a lesson, host a live QR game, prepare a presentation or print specimen cards. |
| Copilot | Search for a task in English or Arabic. The local guide opens the matching tool. |

The [notebook](ml/notebooks/plasmolens.ipynb) and [report](ml/report/PlasmoLens_report.pdf) explain the scientific work. Development instructions are under [Run the website](#run-the-website) and [Run the mobile app](#run-the-mobile-app).

Dataset: [Cell Images for Detecting Malaria](https://www.kaggle.com/datasets/iarunava/cell-images-for-detecting-malaria)
(27,558 images, Parasitized / Uninfected). Not committed — download into `ml/data/`.

## Architecture

The website and the mobile app share one API, which runs the same pipeline code as the notebook. Neither app processes images or runs a model.

```mermaid
flowchart LR
  W[Website<br/>React + Vite] --> P[Cloudflare Pages<br/>gateway]
  M[Mobile app<br/>Expo] --> P
  P --> A[FastAPI]
  A --> L[ml/src/plasmolens]
  N[Notebook] --> L
```

| Path | Contents |
| --- | --- |
| [`ml/`](ml) | Pipeline, training, notebook, features and report |
| [`services/api/`](services/api) | FastAPI service around the pipeline |
| [`apps/web/`](apps/web) | Website: React 19, TanStack Router, Tailwind CSS |
| [`apps/mobile/`](apps/mobile) | iOS and Android app: Expo, React Native |
| [`packages/`](packages) | Shared API client, design tokens, domain helpers and translations |

## Setup (Python / ML)

```bash
uv sync                                        # Python 3.12 + allowed libraries only
uvx --python 3.12 --with six kaggle datasets download -d iarunava/cell-images-for-detecting-malaria -p ml/data/raw
unzip ml/data/raw/cell-images-for-detecting-malaria.zip -d ml/data/raw
rm -rf ml/data/raw/cell_images/cell_images ml/data/raw/*.zip   # byte-identical nested copy + archive
uv run python ml/tools/check_dataset.py         # 27,558 images, 200 patients
uv run python ml/tools/check_banned.py          # no deep-learning libraries
uv run pytest ml/tests
```
Kaggle token: `~/.kaggle/access_token` (never commit it). `--with six` works around a missing
dependency in the Kaggle CLI on Python 3.12+.

Sources: [uv workspaces](https://docs.astral.sh/uv/concepts/projects/workspaces/),
[Kaggle API](https://github.com/Kaggle/kaggle-api) (KGAT_ tokens in `~/.kaggle/access_token`),
[NIH LHNCBC malaria datasheet](https://lhncbc.nlm.nih.gov/LHC-research/LHC-projects/image-processing/malaria-datasheet.html) (150 infected + 50 healthy patients).

## Run the website

Analysis needs the trained model and teaching assets described under [Verification and delivery](#verification-and-delivery).

```bash
pnpm install
uv run uvicorn plasmolens_api.main:app --port 8000     # the API
pnpm --filter @plasmolens/web dev                      # http://localhost:5173
```

## Run the mobile app

The app uses the live service at `https://plasmolens.pages.dev` unless `EXPO_PUBLIC_SITE_URL` is set.

```bash
cd apps/mobile
pnpm exec expo run:ios        # needs Xcode
pnpm exec expo run:android    # needs the Android SDK
```

## Verification and delivery

Use Node 24 and the pnpm version pinned in package.json. The public checks run without the image dataset, private credentials or model files.

```bash
uv sync --frozen
uv run python ml/tools/check_banned.py
uv run pytest -q ml/tests
uv run python scripts/ci/api_without_models.py
pnpm install --frozen-lockfile --ignore-scripts
pnpm -r typecheck
pnpm -r lint
pnpm -C apps/web test
pnpm -C apps/mobile test --runInBand
pnpm -C apps/web build
```

For local inference, prepare the dataset as described above. With the saved patient split and tuning parameters, run these commands before building the teaching assets. Keep the existing evaluation lock. Do not repeat the held-out evaluation.

```bash
uv run python ml/scripts/build_features.py
uv run python ml/scripts/train_models.py --reuse-tuning
uv run python ml/scripts/build_reference.py
uv run python ml/scripts/build_demo.py
uv run python ml/scripts/build_similar.py
uv run python services/api/scripts/build_teaching.py
```

The [pipeline](.github/workflows/pipeline.yml) checks pull requests and main pushes. Client checks include production Expo bundles, the browser build and browser navigation. Python checks cover the OpenAPI contract, model-independent tests and room protocol. Tests requiring a frozen model run locally with the full artifacts.

Only a passing main build in the original repository may publish the website and Pages Functions. The release restores the training gallery from the existing site, checks SHA-256 digests, verifies API availability and checks the published bundle and WebSocket after deployment. Keep the Pages token in the GitHub Actions secret `CLOUDFLARE_API_TOKEN` and the account ID in the Actions variable `CLOUDFLARE_ACCOUNT_ID`. The pipeline also deploys the API to its server when backend files change. Native signing remains separate.

[GitHub workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax) covers branch restrictions and job dependencies. [Cloudflare Direct Upload](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/) describes CI deployment using Wrangler. [uv integration](https://docs.astral.sh/uv/guides/integration/github/) documents locked Python environments on hosted runners.

## Report a problem

[Open an issue](https://github.com/AliOmarAbdelhady/PlasmoLens/issues/new/choose) and say where it happened, what you did and what you saw. English and Arabic are both fine.
