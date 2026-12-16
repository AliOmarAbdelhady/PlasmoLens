import importlib.util
import json
from pathlib import Path

import pytest

_spec = importlib.util.spec_from_file_location(
    "check_banned", Path(__file__).resolve().parents[1] / "tools" / "check_banned.py"
)
assert _spec is not None and _spec.loader is not None
cb = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(cb)


@pytest.mark.parametrize(
    "src",
    [
        "import torch",
        "from tensorflow import keras",
        "from sklearn.neural_network import MLPClassifier",
        "import sklearn.neural_network",
        "from sklearn import neural_network",
        "from sklearn.neural_network import *",
        "import cv2.dnn",
        "from cv2 import dnn",
        "import cv2\nnet = cv2.dnn.readNet('x')",
        "__import__('torch')",
        "import importlib\nimportlib.import_module('tensorflow')",
        "from sklearn.ensemble import GradientBoostingClassifier",
        "from sklearn.ensemble import HistGradientBoostingClassifier",
        "import xgboost",
        "from PIL import Image",
    ],
)
def test_detects_banned(src):
    assert cb._violations_in_source(src, "x")


def test_allows_allowed_libraries():
    src = (
        "import cv2, numpy, scipy, pandas, matplotlib, skimage, joblib\n"
        "from sklearn.svm import SVC\n"
        "from sklearn.ensemble import RandomForestClassifier, VotingClassifier, StackingClassifier\n"
        "from sklearn.linear_model import LogisticRegression\n"
        "img = cv2.imread('x')\n"
    )
    assert cb._violations_in_source(src, "x") == []


def _nb(*sources):
    return {"cells": [{"cell_type": "code", "source": s} for s in sources]}


def test_notebook_string_source_with_magic_and_operators():
    nb = _nb("%matplotlib inline\nif 1 != 2:\n    import torch\n", ["x = 1\n", "import keras\n"])
    v = cb._notebook_violations(nb, "nb.ipynb")
    assert any("torch" in x for x in v) and any("keras" in x for x in v)


def test_notebook_unparseable_cell_is_reported():
    v = cb._notebook_violations(_nb("a = %timeit 1+1\nimport torch\n"), "nb.ipynb")
    assert v and "cannot parse" in v[0]


def test_notebook_pip_install_banned():
    v = cb._notebook_violations(_nb("!pip install tensorflow-macos==2.16\n"), "nb.ipynb")
    assert any("banned install" in x for x in v)


def test_scan_files_does_not_skip_package_named_data(tmp_path):
    pkg = tmp_path / "ml" / "src" / "plasmolens" / "data"
    pkg.mkdir(parents=True)
    (pkg / "m.py").write_text("import torch\n")
    (tmp_path / "nb.ipynb").write_text(json.dumps(_nb("import jax\n")))
    v = cb.scan_files(tmp_path)
    assert any("torch" in x for x in v) and any("jax" in x for x in v)


def test_repo_and_environment_are_clean():
    assert cb.scan_files() == []
    assert cb.scan_env() == []
    assert cb.scan_js() == []


def test_js_lockfile_dl_runtimes_detected(tmp_path):
    (tmp_path / "pnpm-lock.yaml").write_text(
        "packages:\n\n  '@tensorflow/tfjs@4.0.0':\n    r: 1\n  onnxruntime-web@1.0.0:\n    r: 1\n"
        "  '@mediapipe/tasks-vision@0.10.0':\n    r: 1\n  react@19.0.0:\n    r: 1\n")
    found = cb.scan_js(tmp_path)
    assert len(found) == 3 and not any("react" in f for f in found)


def test_js_lockfile_mobile_image_editing_detected(tmp_path):
    """The mobile app uploads picked files unchanged: no manipulator, camera or on-device model."""
    (tmp_path / "pnpm-lock.yaml").write_text(
        "packages:\n\n  expo-image-manipulator@14.0.0:\n    r: 1\n  expo-camera@17.0.0:\n    r: 1\n"
        "  react-native-executorch@0.5.0:\n    r: 1\n  expo-image-picker@58.0.10:\n    r: 1\n")
    found = cb.scan_js(tmp_path)
    assert len(found) == 3 and not any("picker" in f for f in found)
