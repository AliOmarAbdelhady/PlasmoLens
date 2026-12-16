"""Response models — they define the OpenAPI contract the web and mobile apps are generated from."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class Message(BaseModel):
    code: str = Field(description="Stable code; the apps translate it (EN / AR).")
    text: str = Field(description="English text.")
    params: dict[str, Any] = {}


class FeatureEvidence(BaseModel):
    feature: str
    value: float | None
    median_true: float = Field(description="Training median of the class argued against.")
    median_pred: float = Field(description="Training median of the class argued for.")
    position: float = Field(description="0 = typical of the other class, 1 = typical of this.")
    importance: float
    score: float
    meaning: str
    why: str

    model_config = {"extra": "allow"}


class Explanation(BaseModel):
    decision: Literal["Parasitized", "Uninfected"]
    confidence: Literal["high", "moderate", "borderline"]
    reason: Message
    supporting: list[FeatureEvidence]
    opposing: list[FeatureEvidence]
    note: str


class Position(BaseModel):
    feature: str
    value: float | None
    meaning: str
    why: str
    percentile_uninfected: float
    percentile_parasitized: float
    median_uninfected: float
    median_parasitized: float
    quantiles_uninfected: list[float] = Field(description="p5, p25, p50, p75, p95")
    quantiles_parasitized: list[float] = Field(description="p5, p25, p50, p75, p95")


class StepImage(BaseModel):
    key: Literal["original", "enhanced", "cell_mask", "eroded_mask", "purple_mask",
                 "opened_mask", "edges", "components"]
    title: str
    png_base64: str


class SimilarCell(BaseModel):
    label: Literal["Parasitized", "Uninfected"]
    proximity: float = Field(ge=0, le=1, description="Share of trees with a shared leaf.")
    filename: str
    patient_id: str
    n_spots: float
    spot_area_ratio: float
    same_image: bool = Field(description="Bit-identical features: this is the uploaded image.")
    thumbnail_jpeg_base64: str | None


class Similar(BaseModel):
    k: int
    pool_size: int
    n_parasitized: int
    in_training_pool: bool = Field(description="The uploaded image is itself a pool cell.")
    items: list[SimilarCell]
    note: str


class AnalysisResult(BaseModel):
    decision: Literal["Parasitized", "Uninfected"]
    probability_parasitized: float = Field(ge=0, le=1)
    threshold: float
    borderline: bool
    reliable: bool = Field(description="False when any quality / out-of-distribution warning.")
    explanation: Explanation
    quality: list[Message]
    positions: list[Position]
    features: dict[str, float | None]
    metrics: dict[str, float]
    model_sha256: str
    pipeline_hash: str
    similar: Similar | None = Field(
        None, description="Most similar training cells (Random Forest proximity), if built.")
    steps: list[StepImage] | None = None
    overlay_png_base64: str | None = None


class Health(BaseModel):
    status: Literal["ok"]
    similar_cells: bool = Field(description="Whether the similar-cells index is loaded.")
    version: str
    model_sha256: str
    pipeline_hash: str
    inference_mode: str


class Problem(BaseModel):
    """RFC 9457 problem details."""

    type: str
    title: str
    status: int
    detail: str
    instance: str
    code: str

    model_config = {"extra": "allow"}


# ── GET /api/v1/model (how-it-works / model-card page) ─────────────────────────────────
class BestOther(BaseModel):
    model: str
    cv_accuracy_mean: float
    corrected_t: float
    p_value: float


class ModelCard(BaseModel):
    model: str
    threshold: float
    sha256: str
    size_mb: float
    cv_accuracy_mean: float
    cv_accuracy_std: float
    cv_scheme: str
    selection: str
    best_other: BestOther
    params: dict[str, dict[str, Any]]
    n_train: int
    n_train_patients: int
    features_config_hash: str
    versions: dict[str, str]
    test_set_used: bool


class ConfusionMatrix(BaseModel):
    tn: int
    fp: int
    fn: int
    tp: int


class TestMetrics(BaseModel):
    model: str
    model_sha256: str
    threshold: float
    n_test: int
    n_test_patients: int
    accuracy: float
    accuracy_95ci_patient_bootstrap: list[float]
    sensitivity: float
    specificity: float
    precision: float
    confusion_matrix: ConfusionMatrix
    n_misclassified: int
    cv_accuracy_train: float
    evaluated_at: str


class ComparisonRow(BaseModel):
    model: str
    cv_accuracy: float
    cv_std: float


class FamilyImportance(BaseModel):
    family: str
    importance: float
    std: float


class FeatureDoc(BaseModel):
    name: str
    meaning: str
    why: str


class PipelineInfo(BaseModel):
    hash: str
    steps: list[str]


class ModelInfo(BaseModel):
    model: ModelCard
    test: TestMetrics
    comparison: list[ComparisonRow]
    family_importance: list[FamilyImportance]
    features: list[FeatureDoc]
    pipeline: PipelineInfo
    ood_threshold: float
    limitations: list[str]


# ── batches ──────────────────────────────────────────────────────────────────────────────
class BatchNote(BaseModel):
    code: Literal["few_cells", "unreliable_included", "corrected_interval_approx"]
    text: str
    params: dict[str, Any] = {}


class BatchSummary(BaseModel):
    n_cells: int = Field(description="Cells analysed successfully.")
    n_parasitized: int
    n_uninfected: int
    n_borderline: int
    n_unreliable: int = Field(description="Cells with quality / out-of-distribution warnings.")
    parasitemia_pct: float = Field(description="Parasitized / analysed × 100 (CDC thin film).")
    parasitemia_ci95_pct: list[float] = Field(description="Wilson 95% interval.")
    corrected_parasitemia_pct: float = Field(
        description="Rogan–Gladen estimate corrected for test sensitivity / specificity.")
    corrected_ci95_pct: list[float]
    sensitivity: float
    specificity: float
    notes: list[BatchNote]


class FileError(BaseModel):
    status: int
    code: str
    title: str
    detail: str


class BatchItem(BaseModel):
    index: int
    filename: str
    ok: bool
    result: AnalysisResult | None
    error: FileError | None


class BatchResult(BaseModel):
    items: list[BatchItem]
    summary: BatchSummary
    model_sha256: str
    pipeline_hash: str
