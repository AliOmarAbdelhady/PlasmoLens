"""Fail if any banned library or estimator is used or installed (RULES.md R1-R6, §3).

Run: uv run python ml/tools/check_banned.py
Checks (1) every .py / .ipynb in the repo for banned imports, banned sub-modules, banned
estimators and dynamic imports of banned modules, and (2) the installed environment for banned
distributions. Unparseable files are reported, never silently skipped.
"""

from __future__ import annotations

import ast
import importlib.metadata as md
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# Top-level modules that must never be imported (R1-R3 deep learning, R6 boosting/AutoML).
BANNED_MODULES = {
    "torch", "torchvision", "torchaudio", "tensorflow", "keras", "jax", "jaxlib", "flax",
    "onnx", "onnxruntime", "skl2onnx", "xgboost", "lightgbm", "catboost", "mxnet", "paddle",
    "timm", "transformers", "ultralytics", "tflite_runtime", "autosklearn", "tpot", "pycaret",
    "coremltools", "openvino", "fastai", "lightning", "pytorch_lightning", "flaml", "autogluon",
    "h2o", "huggingface_hub",
    # RULES §3: image libraries pulled in transitively must not be used directly.
    "PIL", "imageio", "tifffile",
}
# Dotted sub-modules that are banned even though their parent is allowed.
BANNED_SUBMODULES = {"sklearn.neural_network", "cv2.dnn", "cv2.dnn_superres"}
# Estimators outside the R5 list (R1 neural nets, R6 boosting / non-listed ensembles).
BANNED_NAMES = {
    "MLPClassifier", "MLPRegressor", "BernoulliRBM",
    "GradientBoostingClassifier", "HistGradientBoostingClassifier", "AdaBoostClassifier",
    "ExtraTreesClassifier", "BaggingClassifier",
}
# Installed distribution name prefixes (PyPI names normalised to lowercase with "_").
BANNED_DIST_PREFIXES = (
    "torch", "tensorflow", "keras", "jax", "flax", "onnx", "skl2onnx", "xgboost", "lightgbm",
    "catboost", "mxnet", "paddle", "timm", "transformers", "ultralytics", "tflite", "auto_sklearn",
    "autosklearn", "tpot", "pycaret", "coremltools", "openvino", "fastai", "lightning",
    "pytorch_lightning", "flaml", "autogluon", "h2o", "huggingface_hub",
)
SKIP_DIRS = {".venv", "node_modules", ".git", ".ipynb_checkpoints"}
DATA_DIR = ROOT / "ml" / "data"
_MAGIC_PIP = re.compile(r"^\s*[%!]\s*(?:pip|uv pip|conda)\s+install\s+(.+)$")


def _is_banned_module(name: str) -> bool:
    if name.split(".")[0] in BANNED_MODULES:
        return True
    return any(name == s or name.startswith(s + ".") for s in BANNED_SUBMODULES)


def _check_names(names: list[str], where: str, lineno: int) -> list[str]:
    out = []
    for n in names:
        if _is_banned_module(n) or n.split(".")[-1] in BANNED_NAMES:
            out.append(f"{where}:{lineno}: banned import '{n}'")
    return out


def _violations_in_source(src: str, where: str) -> list[str]:
    """Return banned usages in Python source. Raises SyntaxError if it cannot be parsed."""
    tree = ast.parse(src)
    out: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            out += _check_names([a.name for a in node.names], where, node.lineno)
        elif isinstance(node, ast.ImportFrom) and node.module:
            full = [f"{node.module}.{a.name}" for a in node.names if a.name != "*"]
            out += _check_names([node.module, *full], where, node.lineno)
        elif isinstance(node, ast.Call):
            func = node.func
            is_dynamic = (isinstance(func, ast.Name) and func.id == "__import__") or (
                isinstance(func, ast.Attribute) and func.attr == "import_module"
            )
            if is_dynamic and node.args and isinstance(node.args[0], ast.Constant):
                arg = node.args[0].value
                if isinstance(arg, str) and _is_banned_module(arg):
                    out.append(f"{where}:{node.lineno}: banned dynamic import '{arg}'")
        elif isinstance(node, ast.Attribute):
            if isinstance(node.value, ast.Name) and f"{node.value.id}.{node.attr}" in BANNED_SUBMODULES:
                out.append(f"{where}:{node.lineno}: banned use '{node.value.id}.{node.attr}'")
        elif isinstance(node, ast.Name) and node.id in BANNED_NAMES:
            out.append(f"{where}:{node.lineno}: banned estimator '{node.id}'")
    return sorted(set(out))


def _notebook_violations(nb: dict, where: str) -> list[str]:
    out: list[str] = []
    for i, cell in enumerate(nb.get("cells", [])):
        if cell.get("cell_type") != "code":
            continue
        src = cell.get("source", "")
        lines = src.splitlines(keepends=True) if isinstance(src, str) else list(src)
        code_lines = []
        for line in lines:
            m = _MAGIC_PIP.match(line)
            if m:
                for pkg in re.split(r"[\s,]+", m.group(1)):
                    base = re.split(r"[<>=\[~!]", pkg)[0].lower().replace("-", "_")
                    if base and base.startswith(BANNED_DIST_PREFIXES):
                        out.append(f"{where}[cell {i}]: banned install '{pkg}'")
            # Shell/magic lines are not Python: blank them, keep line numbers.
            code_lines.append("\n" if line.lstrip().startswith(("%", "!")) else line)
        cell_where = f"{where}[cell {i}]"
        try:
            out += _violations_in_source("".join(code_lines), cell_where)
        except SyntaxError as e:
            out.append(f"{cell_where}: cannot parse cell ({e.msg}) — fix it so it can be checked")
    return out


def _skipped(p: Path) -> bool:
    return any(part in SKIP_DIRS for part in p.parts) or p.is_relative_to(DATA_DIR)


def scan_files(root: Path = ROOT) -> list[str]:
    out: list[str] = []
    for p in sorted(root.rglob("*")):
        if not p.is_file() or _skipped(p) or p.resolve() == Path(__file__).resolve():
            continue
        rel = str(p.relative_to(root))
        if p.suffix == ".py":
            try:
                out += _violations_in_source(p.read_text(encoding="utf-8"), rel)
            except SyntaxError as e:
                out.append(f"{rel}: cannot parse ({e.msg})")
        elif p.suffix == ".ipynb":
            out += _notebook_violations(json.loads(p.read_text(encoding="utf-8")), rel)
    return out


def scan_env() -> list[str]:
    names = {(d.metadata["Name"] or "").lower().replace("-", "_") for d in md.distributions()}
    return [f"installed banned package '{n}'" for n in sorted(names) if n.startswith(BANNED_DIST_PREFIXES)]


# JS packages (apps, RULES R3 / §8): DL runtimes, in-app models and client-side image editing never
# enter the lockfile.
BANNED_JS = re.compile(
    r"^\s{2}'?(@tensorflow/|@tensorflow-models/|onnxruntime|@mediapipe/|ml5@|brain\.js@|synaptic@|"
    r"@xenova/transformers|@huggingface/transformers|@huggingface/inference|react-native-fast-tflite|"
    r"react-native-pytorch|expo-ml|@react-native-ml-kit/|tfjs|react-native-executorch|"
    # The mobile app never edits or captures images itself (RULES §3, §8; no camera in v1).
    r"expo-image-manipulator|expo-camera|react-native-vision-camera)", re.MULTILINE)


def scan_js(root: Path = ROOT) -> list[str]:
    """Banned packages anywhere in pnpm-lock.yaml (direct or transitive)."""
    lock = root / "pnpm-lock.yaml"
    if not lock.exists():
        return []
    return [f"pnpm-lock.yaml: {m.group(0).strip()}" for m in BANNED_JS.finditer(lock.read_text())]


def main() -> int:
    problems = scan_files() + scan_env() + scan_js()
    for p in problems:
        print("BANNED:", p)
    print("OK: no banned libraries" if not problems else f"FAIL: {len(problems)} problem(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
