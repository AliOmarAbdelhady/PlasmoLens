# AGENTS.md — How agents work on PlasmoLens

PlasmoLens detects malaria in single red-blood-cell images with **classical image processing +
scikit-learn**, and ships it as a professional monorepo (notebook + report + website + mobile app).

## 0. Read first, every session

1. **[`RULES.md`](RULES.md) is binding.** Read it before any task. It is the scope, the allowed
   technologies, and how everything is implemented. Never step outside it.
2. Read **[`docs/VISION.md`](docs/VISION.md)** — the full picture (ML core, API, website,
   mobile app, hosting, how we work). **No implementation starts without it**, so every change
   fits the whole product, not just the file in front of you.
3. Then read `docs/DECISIONS.md` (what is decided) and `docs/OPEN_QUESTIONS.md` (what is not).
4. If anything is undecided, **ask — don't choose**. Do not pick a framework, cloud, model
   setting, or architecture on your own.

### Roles

- **Implementation: Claude Opus 5.5 (medium effort) only** — this session or other Claude Opus 5.5 medium sessions.
- **Gemini 4 Neon (high effort): assistant and reviewer** — research, testing, validation and
  the review after every step (§7). Gemini does not write project code.

## 1. Golden rules (summary of RULES.md — the full file wins)

- **No deep learning, no neural networks, no pretrained models, no Keras/PyTorch/TensorFlow** —
  anywhere in the repo, including apps and back end.
- **Only** OpenCV, scikit-image, NumPy, SciPy, Matplotlib, pandas, scikit-learn (+ stdlib) for
  any image/feature/model code.
- Classifiers: scikit-learn kNN, **SVM**, Decision Tree, **Random Forest**, Logistic Regression,
  Naive Bayes. Required: SVM and Random Forest.
- Classifier input = **our own computed features only. Never raw pixels.**
- Pipeline order: raw → enhancement → segmentation → clean-up → features → ML → decision.
- Every step shows its intermediate images.
- Deliverables: one top-to-bottom `.ipynb` with outputs, a features `.csv`, a PDF report,
  per-cell failure explanations.

## 2. Research before implementing (mandatory)

Before implementing **anything** — code, a notebook cell, a config, a dependency, an
architecture choice — the agent must:

1. **Search the web** (Google or equivalent) for how to do it correctly.
2. Find **at least two trusted, professional sources** that agree, for example:
   official docs (OpenCV, scikit-image, scikit-learn, NumPy, SciPy, pandas, Matplotlib, or the
   chosen framework's docs), peer-reviewed papers (PubMed, IEEE, arXiv with citations),
   the dataset's official page, or well-known engineering references.
   Random blogs, unsourced forum answers, and AI-generated pages do not count as trusted.
3. **Verify against `RULES.md`** that the approach stays inside the scope and the allowed
   technologies. If the sources suggest something the rules forbid (for example a CNN), it is
   rejected — do not implement it.
4. **Cite the sources** (URLs) in the PR/commit description, the notebook markdown cell, or
   the response to the user, together with a one-line note on what each source confirmed.

If two trusted sources can't be found, or they disagree, **stop and ask the user** before
implementing.

## 3. Before writing code — checklist

- [ ] Did I search and confirm the approach with ≥ 2 trusted sources (§2), and cite them?
- [ ] Does this add a dependency? → Is it on the allowed list (RULES §3)? If not, **stop and ask**.
- [ ] Does any model see pixels directly? → Not allowed.
- [ ] Is a technology choice being made that's still an open question? → **Ask.**
- [ ] Does this step produce an intermediate image we can show? → It must.

## 4. Repository layout (monorepo)

```
PlasmoLens/
├── RULES.md, AGENTS.md, CLAUDE.md   # contract + agent instructions
├── docs/                            # DECISIONS.md, OPEN_QUESTIONS.md, architecture notes
├── ml/                              # the graded part — Python only, allowed libs only
│   ├── notebooks/                   # THE notebook (single .ipynb deliverable)
│   ├── src/plasmolens/              # reusable pipeline code (imported by notebook + API)
│   ├── data/                        # dataset (git-ignored)
│   ├── outputs/{features,figures,models}/
│   └── report/                      # PDF report + its source
├── apps/                            # web + mobile (stack TBD)
├── services/                        # back end / inference API (stack TBD)
└── packages/                        # shared code between apps (TBD)
```

The pipeline logic lives **once** in `ml/src/plasmolens/`. The notebook, the API, and anything
else import it — never copy or re-implement it.

## 5. Engineering standards

- **Reproducible:** fixed `random_state` everywhere; record dataset split, params, and metrics.
- **Honest evaluation:** test set is held out and touched once at the end; tune with
  cross-validation on the training set only. No leakage (fit scalers/selectors inside a
  `Pipeline`).
- **Explainable:** each feature has a name, a one-line meaning, and a "why it helps" in the
  feature table. Each misclassified cell gets its masks + feature values + a written reason.
- **Small, typed, tested functions** in `ml/src/plasmolens/` (one function per pipeline step,
  each returns its intermediate images for display).
- **Never commit** the dataset, large model files, secrets, or `.env` files.
- Notebook must run clean from top to bottom (`Restart & Run All`) before it is committed as final.
- Clear commit messages; do not commit or push unless the user asks.

## 6. Working with the user

- The user decides the stack, the training environment (Kaggle vs. local Mac), and the
  accuracy strategy. Bring options with a recommendation; wait for approval.
- Record each approved decision in `docs/DECISIONS.md` with date and reason.
- If you are unsure whether something is allowed: it isn't, until the user says so.

## 7. Independent verification after every step (mandatory)

- After **each** implemented step, an independent reviewer — a **Gemini 4 Neon (high effort)**
  session, started through Orca orchestration — must test and verify it before the step
  counts as done. Neon may also be used at any time as an assistant for research, testing
  and validation.
- The reviewer must, at minimum:
  1. run the tests, linters and `ml/tools/check_banned.py`, and run the new code itself;
  2. check the step against **`RULES.md`, `AGENTS.md` and `docs/DECISIONS.md`** line by line
     (allowed libraries, no raw pixels, test set untouched — R7, pipeline order, no dataset or
     secrets committed, ≥ 2 trusted sources cited for the approach);
  3. confirm nothing that already worked is broken;
  4. write a short report to `docs/reviews/<step>.md` with PASS / FAIL per check and evidence.
- A FAIL is fixed and re-reviewed before moving to the next step. Reviewers report; they do
  not change project code unless asked.
