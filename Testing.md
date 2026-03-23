# Testing

This page documents the test infrastructure, how to run tests, and the conventions used across the test suite.

---

## Test infrastructure overview

The project has two test tiers:

| Tier | Runner | Environment | What it tests |
|------|--------|-------------|---------------|
| **Pytest unit tests** | `pytest` via `.venv` | Standard Python (no Blender) | Pure functions extracted from `state.py`, `updater.py`, and helpers |
| **Blender headless suites** | `tests/run_all.py` | Blender's embedded Python | Full pipeline integration, operators, UI state, panel logic |

Both tiers run independently. The pytest suite does not require Blender installed. The Blender suites require a Blender executable on the PATH.

---

## Pytest unit tests

Located in `tests/test_*.py` files. Run inside the project's `.venv` virtual environment.

### Test files

| File | What it tests |
|------|---------------|
| `test_disp_smoothing.py` | `state._apply_disp_smoothing()` — gradient computation, blending, COO edge indexing, double-buffer ping-pong |
| `test_disp_smoothing_cache.py` | Smoothing topology cache — `smooth_src_rows`, `smooth_dst_rows`, `smooth_degree`, `smooth_has_nbrs` build and reuse |
| `test_disp_smoothing_vectorised.py` | Vectorised averaging correctness — `np.maximum.at` scatter, repeated-index handling |
| `test_ndarray_contract.py` | ndarray contract for `cloth_displacements`, `cloth_body_normals`, `pre_offset_positions` — shape, dtype, and positional-index invariants |
| `test_pipeline_vectorization.py` | Pipeline vectorisation correctness — bulk vertex I/O, COO scatter, proximity weight accumulation |
| `test_offset_group_weights.py` | `state._compute_offset_group_weights()` — parity, fitted-set filtering, edge cases, multiple groups, zero-RNA-read fast path |
| `test_proximity_group_weights.py` | `state._compute_proximity_group_weights()` — per-group falloff, ungrouped vertex handling, multiple group last-wins |
| `test_updater_helpers.py` | `updater._parse_version()`, `_parse_blender_min()`, tag validation |
| `test_updater_security.py` | URL allowlisting, redirect handler, retry narrowing, tag sanitization |
| `test_updater_accessor.py` | `get_state()`, `get_status()` thread safety |
| `test_state_utils.py` | `_calc_subdivisions()`, `_has_blockers()`, UV save/restore |
| `test_deploy_tool.py` | Deployment packaging tool |
| `test_deployment_install.py` | Add-on installation flow *(excluded from pytest collection — see `conftest.collect_ignore`)* |
| `test_deployment_phase1.py` | Deployment phase 1 checks *(excluded from pytest collection — see `conftest.collect_ignore`)* |
| `test_deployment_phase2.py` | Deployment phase 2 checks *(excluded from pytest collection — see `conftest.collect_ignore`)* |
| `test_deployment_uninstall.py` | Add-on uninstallation flow *(excluded from pytest collection — see `conftest.collect_ignore`)* |
| `test_run_all_timeout.py` | `run_all.py` harness timeout handling |
| `test_blender_screenshot_prune.py` | Screenshot output directory pruning |

### Key patterns

**No bpy dependency:** The test venv does not have bpy available (numpy IS installed and used freely in tests). Functions that take `bpy` objects as arguments are tested using mock objects that implement only the attributes needed.

**Poisoned-object pattern:** When a fast path must NOT access a bpy RNA property, a poisoned object triggers an immediate `AssertionError`:

```python
class _PoisonedVertices:
    def __getitem__(self, idx):
        raise AssertionError("fast-path must not access vertices")
```

This guarantees zero RNA reads at the unit-test level without needing Blender installed.

**Dict-to-array-to-dict wrapper pattern:** Functions like `_apply_disp_smoothing` operate on numpy `(N,3)` arrays internally. The wrapper `_smooth_displacements` converts from `{vi: Vector}` → numpy array → calls the core → converts back to `{vi: Vector}`. Tests target the inner numpy core directly.

### Running pytest

```bash
cd Elastic-Clothing-Fit
.venv/Scripts/activate    # Windows
# or: source .venv/bin/activate  # macOS/Linux
python -m pytest tests/ -v
```

Expected: 265 tests collected, all pass in ~0.5s.

---

## Blender headless suites

Located in `tests/blender_suites/`. Each suite is a standalone Python script that runs inside Blender's embedded Python interpreter with a specific `.blend` test file.

### Suite runner: `tests/run_all.py`

`run_all.py` orchestrates all Blender suites:

1. Discovers the Blender executable (from PATH or environment variable).
2. Runs each suite as a subprocess: `blender --background <blend_file> --python <suite_script> -- <args>`.
3. Parses `[PASS]` and `[FAIL]` lines from stdout.
4. Prints a summary table and exits with code 0 if all suites passed.

**Suite registration:** New suites are added by appending to the suite list in `run_all.py` and optionally adding a screenshot hook via the `SCREENSHOT_BLEND` mapping dict.

### Suite conventions

**Tagged stdout lines:** All suites use bracket-prefixed tags for machine-parseable output:
- `[PASS] <description>` — test passed
- `[FAIL] <description>` — test failed
- `[WARN] <message>` — non-fatal warning
- `[ERROR] <message>` — fatal error before `sys.exit(1)`

**Argument parsing:** All headless scripts parse arguments with:
```python
_argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
```

If `"--"` is absent, `_argv` is empty and argument checks produce the expected `[ERROR]` output.

**Object names are case-sensitive:** `ECF_Test3.blend` contains `'Body'` and `'Outfit'` (capital O). Scripts must use exact names.

### Suite list

| Suite | What it tests |
|-------|---------------|
| `suite_fit_pipeline.py` | Full fit pipeline: fit, apply, cancel, remove, exclusive mode, offset groups, preserve group |
| `suite_proximity.py` | Proximity falloff (global and per-group) |
| `suite_proxy_hull.py` | Convex hull proxy fitting |
| `suite_ux_tabs.py` | Tab switching, panel state, UI invariants |
| `suite_vg_stability.py` | Vertex group StringProperty stability across add/remove/reorder |
| `suite_armature_tools.py` | Armature display and merge operators |
| `suite_mesh_tools.py` | Mesh split and join operators |

### Running Blender suites

```bash
cd Elastic-Clothing-Fit
python tests/run_all.py
```

Or run a single suite directly:
```bash
blender --background tests/ECF_Test.blend --python tests/blender_suites/suite_fit_pipeline.py
```

### Screenshot hook

After certain suites, `run_all.py` optionally runs `tools/blender_screenshot.py` to capture 6-view orthographic renders of the fitted mesh. The screenshot hook:
- Does not affect suite pass/fail (warn-only on failure).
- Uses a `(value, error)` tuple return pattern.
- Is registered via the `SCREENSHOT_BLEND` mapping dict in `run_all.py`.

### False-green warning

If a Blender suite crashes before emitting any `[PASS]` or `[FAIL]` lines (e.g. `IndentationError` on import), `run_all.py` records `passed=0, failed=0` and exits 0. The total check count drops but `total_failed` stays 0. **Always verify the total check count against the expected baseline — a lower total with 0 failures is a red flag, not a green light.**

---

## Standalone verification scripts

### `tests/verify_updater.py`

A standalone AST-based verification script that checks `updater.py` structural invariants:
- **(a)** No `bpy.*` calls inside thread function bodies.
- **(b)** Minimum `_state_lock` usage count.

Run with: `python tests/verify_updater.py`

### `tests/test_blender_screenshot_prune.py`

Tests the screenshot output directory pruning logic (keeps only the N most recent runs).

---

## Adding new tests

### New pytest test
1. Create `tests/test_<name>.py`.
2. Import the function under test directly (no bpy imports).
3. Use mock objects for any bpy-dependent arguments.
4. Verify the test count increases (check with `pytest --collect-only`).

### New Blender suite
1. Create `tests/blender_suites/suite_<name>.py`.
2. Follow the `_argv` parsing convention.
3. Use `[PASS]`/`[FAIL]` tags for all assertions.
4. Register in `run_all.py`'s suite list.
5. Optionally add a screenshot hook via `SCREENSHOT_BLEND`.
