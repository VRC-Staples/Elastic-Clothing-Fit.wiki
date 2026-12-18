# Follow vertex 7 through `PreparedFit`

> The code examples linked to [`8703a75`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/8703a75f6d1c2428a0319d0dfc844d065dfcd23d) describe that Classic snapshot. See [the nightly guide](Home#curious-about-the-code) for current code paths.

A jacket has nine vertices. Only vertices 7 and 2 move. You stop in the debugger and find two rows of movement. Where is vertex 7? In the [sparse example](Pipeline-Module#how-the-rows-stay-aligned), it is row **0**. The order comes from `fitted_indices`, not the mesh and not a sort <sup>[test_deformation.py:80](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L80-L92)</sup>.

The spatial neighbor search below describes **Classic**. For the dev solver's edge paths and explicit stitches, see [Constrained Preserve-follow](Constrained-Fit#where-the-two-paths-diverge).

## What stays after preparation?

| Value | What it owns | Lifetime and source |
|---|---|---|
| `FitPreparation` | A `PreparedFit`, the preserve name, triangle count, subdivision level and warnings | `prepare_fit` returns it to `start`. `EFIT_OT_fit.execute` reports the counts and warnings [pipeline.py:18](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L18-L24) · [operators.py:68](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L68-L85). |
| `PreparedFit` | The original positions, fitted rows, movement, measurements and caches | `_Preview.prepared` keeps this object for live calculations [fit_session.py:28](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L28-L40) · [deformation.py:134](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L134-L196). |
| Saved fit | The original coordinates plus information that identifies the mesh and vertex order | `stage_preview` records this on the clothing and mesh. Remove Fit can use it after Apply [saved_fit.py:117](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L117-L141) · [L177](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L177-L197). |

The proxy and optional hull are temporary. Once the measurements exist, the initial fit and each live change call the same `evaluate` method. Blender callers handle the mesh writes. This split lets you exercise the calculation with NumPy and pytest outside Blender. Each fit also owns its own edge map and caches <sup>[0001-shared-prepared-fit.md:3](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/docs/adr/0001-shared-prepared-fit.md#L3-L9) · [test_deformation.py:10](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L10-L36) · [L94](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L94-L104)</sup>.

```mermaid
flowchart TD
    A[Blender jacket and body] --> B[pipeline.prepare_fit]
    B --> C[FitPreparation]
    C --> D[PreparedFit]
    D --> E[Evaluate the initial settings]
    D --> F[Evaluate a new slider value]
    E --> G[All jacket coordinates]
    F --> G
    G --> H[Blender mesh write]
    D -->|Original coordinates only| I[Saved fit with mesh identity]
    I -->|Remove Fit| H
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/pipeline.py:50-76, elastic_fit/fit_session.py:83-99, elastic_fit/fit_session.py:333-341, elastic_fit/preview.py:33-45, elastic_fit/saved_fit.py:117-141 -->

## Which part uses Rust?

Only the neighbor search for [preserve-follow](Math-Reference#preserve-group-follow) can use Rust. It answers a question about the original positions: which fitted rows are closest to each preserved vertex? Python uses those rows to combine movements. Changing the wrap target, nearest face or smoothing formula does not require a Rust change <sup>[deformation.py:73](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L73-L115) · [pipeline.py:182](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L182-L207) · [L262](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L262-L316)</sup>.

For a wrong cuff position, start with the Python path below. For a wrong zipper neighbor, go to [search selection and reuse](Pipeline-Module#search-selection-and-reuse).

## From Fit Clothing to the first mesh write

`EFIT_OT_fit.execute` calls `fit_session.start`. The first fit does not call the Preview callback. Here is the handoff inside `start`, after it switches to Object Mode and optionally records UV coordinates <sup>[operators.py:68](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/operators.py#L68-L82) · [fit_session.py:75](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L75-L99)</sup>.

```python
preparation = prepare_fit(context, cloth, body, settings)
prepared = preparation.prepared
weights = state._get_proximity_weights(cloth, settings, prepared, initial_fit=True)
coordinates = prepared.evaluate(settings, proximity_weights=weights, initial_fit=True)
```

If you stop here, `coordinates` contains the proposed result for the whole mesh. The clothing still has its old coordinates. `start` stages the Saved fit, registers a rollback, writes the positions, stages smoothing and publishes the session. The `fail_publish` test forces a failure after the write. It expects the previous coordinates, row markers and modifier settings back <sup>[fit_session.py:88](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/fit_session.py#L88-L99) · [suite_fit_pipeline.py:261](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L261-L296)</sup>.

### Find where a bad value enters

| Breakpoint | Inspect | Source |
|---|---|---|
| `_temporary_fit_mesh` | Separate object and mesh copies. `ExitStack` removes them on exit. The copy has no source modifiers. | [pipeline.py:31](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L31-L47) |
| `_prepare_clothing_proxy` | Simple subdivision keeps the original samples. `actual_tris` precedes validation, which can remove duplicate faces. | [pipeline.py:85](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L85-L110) · [state.py:21](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L21-L33) |
| `_efit_classify_vertices` | Positive group weights determine the [roles](Fitting-Pipeline#which-vertices-move). In exclusive mode, `has_preserve` is false. `prepare_fit` passes `()` for follow targets. | [pipeline.py:135](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L135-L171) · [L59](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L59-L76) |
| `_efit_shrinkwrap_proxy` | `NEAREST_SURFACEPOINT`, `OUTSIDE_SURFACE` and the initial Offset. Non-finite positions or a changed vertex count stop the fit. Only failure to acquire the optional hull copy permits fallback to the body. | [pipeline.py:63](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L63-L74) · [L182](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L182-L207) |
| `_proxy_displacements` | Check the [direct and nearest-face paths](Fitting-Pipeline#how-surface-transfer-works). Both return movement in fitted order. | [pipeline.py:262](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L262-L316) |
| `_efit_transfer_displacements` | Inspect the two distances, original normal, positive group weights and mesh edges before `PreparedFit(...)`. | [pipeline.py:319](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L319-L364) · [state.py:132](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L132-L156) |

### Why the gap can look wrong

`_build_body_bvh` reads `body.data`, not the hull or the body after modifiers. It converts body vertices into clothing coordinates before it builds a surface index. A clothing scale of zero can prevent that conversion. A reflection reverses face directions, so the function returns a sign correction <sup>[pipeline.py:228](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L228-L245)</sup>.

`_measure_body_surface` finds the closest surface and its outward normal, a direction perpendicular to the face. It casts a ray from the sample in that direction. If the first hit exits the body, the function counts the gap as zero. A ray that enters the opposite wall of a notch does not imply that the point starts inside <sup>[pipeline.py:246](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L246-L259) · [suite_proximity.py:552](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proximity.py#L552-L606)</sup>.

**Predict:** A world-space gap is `1`. The clothing has uniform scale `2`. What distance belongs in `body_distances`? **Answer:** `0.5` clothing units. `check_surface` expects `1 / scale` and the same outward normal even with a reflected body <sup>[check_geometry_tools.py:156](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_geometry_tools.py#L156-L175)</sup>.

## How the rows stay aligned

Let `N` count all jacket vertices, `M` the fitted vertices and `E` the original edges. A shape of `(M, 3)` means one `x, y, z` triple per fitted vertex. `(M,)` means one number per fitted vertex <sup>[deformation.py:1](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L1-L8)</sup>.

| Value | Shape | What the first index means | Source |
|---|---|---|---|
| `originals`, returned `coordinates` | `(N, 3)` | Jacket vertex number | `_read_coordinates` [pipeline.py:79](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L79-L82) and `evaluate` [deformation.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L303) |
| `fitted_array` | `(M,)` | Fitted row. The value is a jacket vertex number. | `PreparedFit.__init__` [deformation.py:158](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L158-L181) |
| `fitted_originals`, `displacements`, `body_normals` | `(M, 3)` | Fitted row | `PreparedFit.__init__` [deformation.py:158](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L158-L181) |
| `body_distances`, `post_wrap_distances`, optional `proximity_weights` | `(M,)` when present | Same fitted row, before or after full transfer | `_efit_transfer_displacements` [pipeline.py:319](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L319-L332) and `proximity_for` [deformation.py:198](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L198-L203) |
| Input `edges` | `(E, 2)` | Mesh edge. The two values are jacket vertex numbers. | `_efit_transfer_displacements` [pipeline.py:345](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L345-L364) |

The `numeric` fixture loads `deformation.py` directly. This is the start of `test_sparse_fitted_rows_scatter_to_their_vertices_without_mutating_inputs`. `settings()` supplies Fit Amount `0.5`, no smoothing and no follow <sup>[test_deformation.py:10](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L10-L36) · [L80](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L80-L92)</sup>.

```python
original = np.arange(27, dtype=np.float64).reshape(9, 3)
displacement = np.array([[2.0, 0.0, 0.0], [0.0, 4.0, 0.0]])
prepared = numeric.PreparedFit(original, displacement, [7, 2], np.empty((0, 2), dtype=np.int32), np.zeros((2, 3)))
result = prepared.evaluate(settings())
```

| Fitted row | Jacket vertex | Original | Half the movement | Result |
|---:|---:|---|---|---|
| 0 | 7 | `[21, 22, 23]` | `[1, 0, 0]` | `result[7] = [22, 22, 23]` |
| 1 | 2 | `[6, 7, 8]` | `[0, 2, 0]` | `result[2] = [6, 9, 8]` |

NumPy calls the first operation indexing. Here it gathers a small array from the full one. The last assignment scatters the two results back to their jacket vertices <sup>[deformation.py:177](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L177-L185) · [L271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L278)</sup>.

```mermaid
flowchart LR
    A[Original vertex 7] --> B[Fitted row 0]
    C[Original vertex 2] --> D[Fitted row 1]
    B -->|Add 1 to x| E[Result vertex 7]
    D -->|Add 2 to y| F[Result vertex 2]
    G[Other seven vertices] -->|Copy| H[Same positions]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: tests/test_deformation.py:80-92, elastic_fit/deformation.py:177-185, elastic_fit/deformation.py:271-278 -->

Inside `evaluate`, `proximity_weights[:, None]` turns `(M,)` into `(M, 1)`. NumPy then multiplies all three components of a row by the same weight. Without the extra axis, a length-three weight vector could silently scale `x`, `y` and `z` instead of three vertices <sup>[deformation.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L278)</sup>.

```python
coordinates = self.originals.copy()
if proximity_weights is not None:
    fitted_positions = self.fitted_originals + smoothed * (p.fit_amount * proximity_weights[:, None])
else:
    fitted_positions = self.fitted_originals + smoothed * p.fit_amount
if initial_fit:
    fitted_positions = fitted_positions.astype(np.float32).astype(np.float64)
coordinates[self.fitted_array] = fitted_positions
```

For the reverse direction, `row_of_vertex[7]` gives `0`. The constructor rejects duplicate fitted indices, overlap with preserved indices, invalid vertex numbers and misaligned displacement or normal shapes. Shapes alone cannot catch a permutation. Compare a known row with its expected vertex <sup>[deformation.py:167](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L167-L185) · [test_deformation.py:80](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L80-L92)</sup>.

**Exercise:** With `[7, 2]`, translate edges `(7, 2)`, `(2, 5)`, `(7, 7)` and `(2, 7)`. **Answer:** The first and last both become `(0, 1)`. The constructor drops the edge to non-fitted vertex 5 and the self-edge. Repeated edges still count in `_smooth`. `has_neighbors` keeps isolated vertices unchanged <sup>[deformation.py:179](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L179-L190) · [L217](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L217-L244) · [test_deformation.py:94](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L94-L119)</sup>.

## Search selection and reuse

`register` calls `deps.attempt_import` once. A backend is the implementation that searches for neighbors. The selection order applies at registration, not after a failed query <sup>[__init__.py:177](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/__init__.py#L177-L185) · [deps.py:134](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deps.py#L134-L165)</sup>.

| Order | Backend | Selection rule and source |
|---|---|---|
| 1 | Native Rust | Windows or Linux x64. `load_backend` checks the manifest and binary digest. `_bind` compares the interface version [_native_tree.py:12](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/_native_tree.py#L12-L35) · [L59](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/_native_tree.py#L59-L76). |
| 2 | `pykdtree` | Try an installed copy, then a bundled wheel compatible with the Python version, binary interface and platform. `_install_bundled_wheel` uses `--no-index` and `--no-deps` [deps.py:81](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deps.py#L81-L165) · [_wheel_tags.py:6](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/_wheel_tags.py#L6-L24). |
| 3 | Blender `mathutils` | `follow_backend()` returns `None` if neither batch search loads. `_MathutilsFollow` builds Blender’s `KDTree` [deps.py:15](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deps.py#L15-L25) · [deformation.py:27](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L27-L57). |

Rust’s `ecf_build` indexes points. `ecf_query` writes distances and **fitted rows**, not jacket vertex numbers. `_Tree.query` raises on a nonzero status. `_BatchFollow.neighbors` reshapes even a one-neighbor result into a table with one column <sup>[lib.rs:528](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/native/preserve_follow/src/lib.rs#L528-L539) · [L550](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/native/preserve_follow/src/lib.rs#L550-L580) · [_native_tree.py:115](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/_native_tree.py#L115-L137) · [deformation.py:73](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L73-L90)</sup>.

```mermaid
%%{init: {"theme":"base","themeVariables":{"actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","actorLineColor":"#8b949e","signalColor":"#8b949e","signalTextColor":"#e6edf3","background":"#161b22"}}}%%
sequenceDiagram
    autonumber
    participant E as evaluate
    participant F as Preserve-follow
    participant T as Search backend
    E->>F: Two fitted points, request eight neighbors
    F->>T: Build index and query two neighbors
    T-->>F: Distances and fitted rows
    F-->>E: Move preserved points
    E->>F: Change strength, request two neighbors
    F->>F: Reuse rows and weights with new movement
    E->>F: Request one neighbor
    F->>T: Query one on the existing index
```
<!-- Sources: elastic_fit/deformation.py:107-115, tests/test_deformation.py:39-78 -->

Three kinds of reuse matter when a new setting appears to do nothing:

- `_PreserveFollow.apply` caps the count at the fitted population. A different effective count replaces the table. A different backend replaces the index too. `_apply_follow` skips the search without fitted rows, eligible targets or positive strength <sup>[deformation.py:107](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L107-L115) · [L191](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L191-L192) · [L251](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L251-L256)</sup>.
- `_get_proximity_weights` leaves the initial cache key unset. The first live per-group calculation reads current membership. Later calls compare group numbers and falloff settings, not individual membership edits <sup>[state.py:62](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L62-L112) · [test_deformation.py:285](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L285-L292)</sup>.
- `set_offset_weights` maps group members from jacket numbers to fitted normals. It replaces the previous targets. `_on_offset_group_name_update` rebuilds this data, while an Influence change only evaluates it again <sup>[deformation.py:205](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L205-L215) · [preview.py:91](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/preview.py#L91-L117) · [test_deformation.py:172](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L172-L189)</sup>.

## Tests to read

From the repository root with NumPy and pytest installed, run the sparse example:

```sh
python -m pytest tests/test_deformation.py::test_sparse_fitted_rows_scatter_to_their_vertices_without_mutating_inputs
```

For a small experiment, change `prepared.evaluate(settings())` in this test to `prepared.evaluate(settings(fit_amount=0.25))`. Predict the two failing expectations before you rerun the test. Vertex 7 becomes `[21.5, 22, 23]`. Vertex 2 becomes `[6, 8, 8]`. The first failing assertion stops the test. Restore the original call after the exercise <sup>[test_deformation.py:80](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L80-L92)</sup>.

| If you change… | Start with this test | Source |
|---|---|---|
| Edge mapping | `test_smoothing_keeps_isolated_vertices_and_does_not_borrow_another_session_topology` compares two simultaneous fits. | [test_deformation.py:94](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L94-L104) |
| Neighbor reuse | `test_prepared_fit_reuses_follow_queries_until_count_or_backend_changes` distinguishes building from querying. | [test_deformation.py:39](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L39-L78) |
| Wheel selection | `test_runtime_installs_only_a_compatible_wheel` includes free-threaded Python and near-miss platform tags. | [test_fetch_wheels.py:70](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_fetch_wheels.py#L70-L93) |
| Temporary geometry | `_assert_clean_failure` distinguishes a missing hull copy from a failed hull construction. | [suite_proxy_hull.py:107](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proxy_hull.py#L107-L132) · [L265](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proxy_hull.py#L265-L307) |

## Related pages

- [Fitting Pipeline](Fitting-Pipeline): diagnose the proxy and body measurements.
- [Math Reference](Math-Reference): follow the arithmetic after the rows line up.
- [Live Preview](Live-Preview): trace writes, rollback and the Saved fit.
- [Testing](Testing): choose a focused check for a change.
