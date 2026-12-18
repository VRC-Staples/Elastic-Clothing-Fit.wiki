# Run a fit without an avatar

Start with nine vertices and two movements. You can predict the answer on paper, run the real calculation, then watch Blender exercise the same path on a generated garment.

## Run one test without Blender

Use a trusted checkout of the [dev branch of the add-on](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/dev), not the separate wiki repository or an installed ZIP. Open a terminal in the folder that contains both `elastic_fit/` and `tests/`.

Use Python 3.11, as in the build workflow. If the project already has an environment with NumPy and pytest, activate it and skip setup. Otherwise, create one. <sup>[test_deformation.py:1](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L1-L18) · [build.yml:165](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/.github/workflows/build.yml#L165-L168) · [L212](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/.github/workflows/build.yml#L212-L218)</sup>

**Windows, PowerShell**

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**Linux, Bash**

```bash
python3.11 -m venv .venv
source .venv/bin/activate
```

In the new environment, install only the packages for this exercise. This is not the full CI environment.

```sh
python -m pip install pytest numpy
```

Run this from the same directory in either shell:

```sh
python -m pytest -q tests/test_deformation.py -k sparse_fitted_rows
```

Expect **one passing test**. Other tests in the file are deselected, not failures. If the terminal cannot find `tests/test_deformation.py`, check the working directory. If it cannot import NumPy, check which interpreter runs `python -m pip`.

**Why no Blender?** The add-on imports `bpy`, Blender’s Python interface. The `numeric` pytest fixture loads `deformation.py` directly instead. The test still runs the real `PreparedFit.evaluate`. It does not register the add-on or write any mesh. <sup>[__init__.py:34](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L34-L39) · [test_deformation.py:10](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L10-L36) · [deformation.py:1](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L1-L14)</sup>

## Read the test before the implementation

Open `test_sparse_fitted_rows_scatter_to_their_vertices_without_mutating_inputs`. Read the setup, then cover the assertions. Here are the first two arrays from the test. <sup>[test_deformation.py:80](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L80-L91)</sup>

```python
original = np.arange(27, dtype=np.float64).reshape(9, 3)
displacement = np.array([[2.0, 0.0, 0.0], [0.0, 4.0, 0.0]])
```

`original` has nine rows of three coordinates, starting with `[0, 1, 2]`. The constructor receives `[7, 2]` for `fitted_indices`. Read that list as addresses: send the first movement to vertex 7 and the second to vertex 2. The test helper `settings()` uses half strength, no smoothing and no follow. These are **test values**, not the sidebar defaults. <sup>[test_deformation.py:21](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L21-L36) · [deformation.py:1](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L1-L8)</sup>

**Predict the result:** Which coordinate changes on vertex 2? What happens to vertex 0?

<details>
<summary>Check your answer</summary>

| Vertex | Start | Half the assigned movement | Result |
|---|---|---|---|
| 7 | `[21, 22, 23]` | `[1, 0, 0]` | `[22, 22, 23]` |
| 2 | `[6, 7, 8]` | `[0, 2, 0]` | `[6, 9, 8]` |
| 0 | `[0, 1, 2]` | No movement assigned | `[0, 1, 2]` |

Vertex 2 moves along Y. Vertex 0 stays still even though displacement row 0 is nonzero. A loop that writes to vertex `i` instead of `fitted_indices[i]` would move the wrong points. The last assertion evaluates the same fit at zero strength and expects the originals. <sup>[test_deformation.py:83](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L83-L91)</sup>

</details>

## Run the Blender side

If Blender 5.2.5 is on your command path, run the next command from the add-on root. Otherwise append `--blender` and the quoted path to your Blender executable. This is a source test, not an installation. <sup>[check_project_contracts.py:66](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L66-L93) · [L304](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L304-L317)</sup>

```sh
python -B tools/check_project_contracts.py --check fit
```

Look for `Passed fit` and `Result: 1/1 selected groups passed.` The other groups should say `NOT RUN`. A failed check is different from an unselected one. <sup>[check_project_contracts.py:151](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L151-L157) · [L279](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L279-L301)</sup>

Read `garment` and `check_trace` alongside the output. They create a mesh, assign UVs, call real operators and compare coordinates and UVs after each action. For example, Fit → slider edit → Apply → Remove Fit should return this unsmoothed garment to its exact starting data. That is something the Python test alone cannot establish. <sup>[check_fit_contracts.py:91](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_fit_contracts.py#L91-L159)</sup>

## Install and find the panel

For [Constrained](Constrained-Fit) and [avatar tools](Avatar-Tools), use the [nightly build](https://github.com/VRC-Staples/Elastic-Clothing-Fit/releases/tag/nightly). To test a checkout without installing it, [run the generated cases](Dev-CLI).

This optional exercise uses **installed code**. Editing your checkout does not replace that copy. If local tests pass but the UI behaves differently, compare the installed build with the revision you tested.

1. Download the `ElasticClothingFit-v…zip` asset from the [nightly release](https://github.com/VRC-Staples/Elastic-Clothing-Fit/releases/tag/nightly), not the source archive.
2. In Blender, open **Edit → Preferences → Add-ons → Install from Disk**. Older versions call this **Install**.
3. Select the ZIP and enable **.Staples. Elastic Clothing Fit**.
4. In the 3D Viewport, press **N** and open **.Staples. ECF → Fit**.

The add-on declares Blender 3.2 as its minimum. The next release targets Windows x64 and Linux x64. The packaged add-on does not require a local Rust compiler. <sup>[README.md:40](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/README.md#L40-L51) · [__init__.py:175](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L175-L189)</sup>

## Before you click Fit Clothing

Save a separate working copy. Use two different mesh objects with independent mesh data. Pick a garment near the body, without shape keys or extra modifiers. An armature modifier can stay. <sup>[operators.py:17](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L17-L59) · [fit_session.py:57](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L57-L75)</sup>

> **Do not clear blockers to get past an error.** The operator deletes shape keys and blocking modifiers. Cancel does not recover them. On v1.0.6, also read the [older cleanup warning](Home#curious-about-the-code). Disabling Replace Previous does not disable that release’s Remove Fit cleanup. <sup>[operators.py:160](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L160-L202)</sup>

In Object Mode, choose **Body** and **Clothing**. Leave exclusive mode off. Turn off **Advanced Settings → Reset & Cleanup → Replace Previous**. Development builds then stop if they find recognized old smoothing. Leave **Preserve UVs** on, click **Fit Clothing** and look for **Apply** and **Cancel**. <sup>[preview_smoothing.py:36](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview_smoothing.py#L36-L52) · [README.md:65](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/README.md#L65-L79)</sup>

## Try one change at a time

With group offsets neutral, watch one seam. Change Fit Amount from `0.30` to `0.80`, then back to `0.30`. The seam should return to its first Preview position. Click **Cancel** to restore the pre-Fit coordinates. If the seam never moved, [trace the callback](Troubleshooting#the-slider-moves-but-the-jacket-does-not). <sup>[deformation.py:258](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L258-L303) · [fit_session.py:315](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L315-L330)</sup>

## Keep a result

Start another fit. Inspect the chest, armpits and cuffs before you click **Apply**. Save the result separately. Apply can bake smoothing, so the final base mesh may differ from the raw Preview coordinates. **Remove Fit** restores coordinates, not an entire file. <sup>[fit_session.py:276](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L276-L300) · [L333](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L333-L341)</sup>

## Related pages

Next: [Trace Fit Amount](Architecture). For the exact arithmetic, read [Math by example](Math-Reference). For installation versus source tests, see [Testing](Testing#offline-does-not-always-mean-no-installation).
