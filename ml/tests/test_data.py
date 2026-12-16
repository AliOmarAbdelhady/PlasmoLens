import pandas as pd
import pytest

from plasmolens.data import make_split, patient_id, validate_split


@pytest.mark.parametrize(
    ("name", "pid"),
    [
        ("C100P61ThinF_IMG_20150918_144104_cell_162.png", "C100P61"),
        ("C13NThinF_IMG_20150614_131318_cell_179.png", "C13N"),
        ("C205ThinF_IMG_20151106_152003_cell_21.png", "C205"),
        ("C51AP12thinF_IMG_20150724_153313_cell_109.png", "C51AP12"),
        ("C167P128ReThinF_IMG_20151201_105354_cell_237.png", "C167P128"),
        ("C42P5thin_original_IMG_20150623_134426_cell_185.png", "C42P5"),
        ("C47P8thin_Original_Motic_IMG_20150714_093806_cell_184.png", "C47P8"),
    ],
)
def test_patient_id(name, pid):
    assert patient_id(name) == pid


def test_patient_id_rejects_unknown():
    with pytest.raises(ValueError):
        patient_id("random.png")


def _fake_index(n_patients=40, cells=10):
    rows = []
    for p in range(n_patients):
        for c in range(cells):
            label = int(p % 4 != 0 and c % 2 == 0)
            rows.append({"path": f"x/{p}_{c}.png", "label": label, "patient_id": f"C{p}"})
    return pd.DataFrame(rows)


def test_split_has_no_patient_leakage():
    df = make_split(_fake_index())
    assert set(df["split"]) == {"train", "test"}
    tr, te = df[df.split == "train"], df[df.split == "test"]
    assert not set(tr.patient_id) & set(te.patient_id)
    assert (te.cv_fold == -1).all() and set(tr.cv_fold) == {0, 1, 2, 3, 4}
    assert 0.1 < len(te) / len(df) < 0.3


def test_split_is_deterministic():
    a, b = make_split(_fake_index()), make_split(_fake_index())
    pd.testing.assert_frame_equal(a, b)


def test_validate_split_catches_leak():
    df = make_split(_fake_index())
    leaked = df.copy()
    leaked.loc[leaked.index[0], "split"] = "test"
    leaked.loc[leaked.index[0], "cv_fold"] = -1
    first_pid = leaked.loc[leaked.index[0], "patient_id"]
    # _fake_index gives every patient 10 cells, so the rest of this patient stays in its split.
    assert (leaked[leaked.patient_id == first_pid].split != "test").any()
    with pytest.raises(AssertionError):
        validate_split(leaked)


def test_train_rows_excludes_test():
    from plasmolens.data import train_rows

    df = make_split(_fake_index())
    tr = train_rows(df)
    assert (tr.split == "train").all() and len(tr) == (df.split == "train").sum()
