# Live Preview

After a fit runs, the add-on enters *preview mode*. In preview mode, every slider change in the panel instantly updates the mesh in the 3D view without re-running the full fit. This page explains how that works.

---

## What triggers a preview update?

Blender properties can have an `update=` argument. When the property value changes — whether the user drags a slider or types a value — Blender calls that function immediately.

In `properties.py`, the main fit sliders all point to the same shim callback:

```python
fit_amount: FloatProperty(
    ...
    update=_on_preview_prop_update,
)
```

The shim in `properties.py` delegates to the handler registry:

```python
def _on_preview_prop_update(self, context):
    state.call_handler('preview_prop_update', self, context)
```

The real callback in `preview.py`:

```python
def _on_preview_prop_update(self, context):
    if state._efit_cache:               # only act if a preview is active
        _efit_preview_update(context)
```

`state._efit_cache` being non-empty is the signal that a preview is active. If you move a slider before fitting anything, the callback fires but does nothing.

The smooth modifiers have a different callback (`_on_smooth_mod_update`) because they control live modifiers on the object, not vertex positions. Offset group changes, proximity group changes, and proximity group name changes each have their own callbacks. All of them ultimately call `_efit_preview_update(context)`.

---

## The re-entrant guard

When `_efit_preview_update` writes new vertex positions to the mesh, this can trigger property update callbacks again. Without a guard, this would cause infinite recursion.

```python
def _efit_preview_update(context):
    if state._efit_updating:
        return              # already running — bail out
    state._efit_updating = True
    try:
        # ... do the work ...
    except Exception as exc:
        state._efit_last_error = str(exc)
        print(f"[ECF] preview update failed: {exc}")
        traceback.print_exc()
    finally:
        state._efit_updating = False    # always reset
```

The `finally` block ensures the flag is always cleared, even if an exception occurs. Without it, a single error would permanently lock the preview.

`state._efit_last_error` persists the last exception message so it can be inspected in the Blender Python console after the fact — you don't need to reproduce the error. The `[ECF]` prefix makes all add-on error lines grep-able.

---

## What `_efit_preview_update` does

The function performs a fast version of the fitting pipeline using only the cached data, skipping the expensive parts (proxy creation, subdivision, shrinkwrap, BVH). Everything is written into a single numpy buffer and committed with one `foreach_set` call.

### Step 1 — Apply offset delta

When you move the Offset slider, the add-on does not re-run shrinkwrap. Instead it adjusts each vertex along the cached body surface normal using a single vectorised ndarray operation:

```python
offset_delta = p.offset - c.get('original_offset', p.offset)

if offset_delta != 0.0:
    adjusted = cloth_displacements + cloth_body_normals * offset_delta
else:
    adjusted = cloth_displacements
```

`cloth_displacements` and `cloth_body_normals` are both `np.ndarray (N_fitted, 3)`. The addition broadcasts `offset_delta` across all rows in a single C-level operation. `original_offset` is the offset value that was active when the fit first ran. If the original fit used 0.005 and you drag to 0.010, `offset_delta = 0.005`, and every fitted vertex gets pushed 0.005 further along its cached body normal. This makes the offset slider feel instantaneous.

### Step 2 — Re-run adaptive displacement smoothing

```python
smoothed = state._smooth_displacements(
    adjusted_displacements, fitted_indices, cloth_adj, p)
```

This uses the same algorithm as the initial fit (see [Math Reference — Adaptive displacement smoothing](Math-Reference#adaptive-displacement-smoothing)). The numpy implementation with double-buffered ping-pong arrays runs fast enough for interactive use.

### Step 3 — Recompute proximity weights

If Proximity Falloff is enabled, weights are recomputed from the cached body distances using the current slider values:

```python
if p.use_proximity_falloff:
    if p.use_proximity_group_tuning and len(p.proximity_groups) > 0:
        proximity_weights = state._compute_proximity_group_weights(
            cloth, p.proximity_groups, cloth_body_distances, fitted_indices,
            vg_membership=c.get('vg_membership'))
    else:
        proximity_weights = state._compute_proximity_weights(
            cloth_body_distances, fitted_indices,
            p.proximity_start, p.proximity_end, p.proximity_curve)
```

This happens live on every slider drag — the proximity sliders and per-group overrides are fully reactive during preview.

### Step 4 — Write smoothed positions to numpy buffer

Positions are written into a numpy buffer using vectorised operations, not a per-vertex Python loop:

```python
n_verts = len(cloth.data.vertices)
co_buf  = np.empty(n_verts * 3, dtype=np.float64)
cloth.data.vertices.foreach_get("co", co_buf)

fi_arr      = np.array(fitted_indices, dtype=np.int32)
orig_arr    = all_originals[fi_arr]                   # (N_fitted, 3) — rest-pose positions
smooth_arr  = smoothed_arr                            # (N_fitted, 3) — smoothed displacements
pw_arr      = proximity_weight_arr                    # (N_fitted,) float — falloff weights

fitted_pos = orig_arr + smooth_arr * fit * pw_arr[:, None]

co_view = co_buf.reshape(-1, 3)
co_view[fi_arr] = fitted_pos
```

`all_originals[fi_arr]` is always the rest-pose positions — the formula starts fresh from the original every time, never accumulating on top of the current position.

### Step 5 — Snapshot pre-offset positions

If offset tuning or preserve-follow is needed, the pre-offset positions are kept as a positional ndarray extracted directly from the buffer:

```python
_co_3 = co_buf.reshape(-1, 3)
_fi_arr = np.array(fitted_indices, dtype=np.int32)
pre_offset_positions = _co_3[_fi_arr]   # (N_fitted, 3) ndarray — indexed by position, not vertex index
```

`pre_offset_positions[i]` corresponds to `fitted_indices[i]` — it is a **positional** index, not a vertex index. No additional mesh read is needed — the buffer already holds the smoothed result.

### Step 6 — Accumulate offset tuning into buffer

Offset group deltas are added directly to `co_buf`:

```python
for vi, w in weights.items():
    n     = cloth_body_normals[vi]
    delta = original_offset * mult_delta * w
    co_buf[base]     += n.x * delta
    co_buf[base + 1] += n.y * delta
    co_buf[base + 2] += n.z * delta
```

### Step 7 — Accumulate preserve-follow into buffer

Preserved vertex positions are computed and written into `co_buf`. The KDTree (`kd_follow`) is lazily built on the first call and cached for subsequent updates.

### Step 8 — Single write and redraw

```python
cloth.data.vertices.foreach_set("co", co_buf)
cloth.data.update()
for area in context.screen.areas:
    if area.type == 'VIEW_3D':
        area.tag_redraw()
```

All modifications (smoothing, offset, preserve-follow) are committed in one `foreach_set` call, followed by `cloth.data.update()` and viewport redraw tagging.

---

## Live smooth modifiers

Shape correction and extra smoothing use real Blender modifiers that update live during preview:

```python
def _sync_preview_modifiers(cloth, p, has_preserve, preserve_name):
```

**Corrective Smooth (`EFit_Smooth`):** Added when `smooth_iterations > 0`. Uses `SIMPLE` smooth type. If a preserve group is active, the modifier is assigned that group with `invert_vertex_group = True` so it only affects fitted vertices.

**Laplacian Smooth (`EFit_Laplacian`):** Added when `post_laplacian` is True. Uses `volume_preserve = True` and `use_normalized = True`. Same preserve group handling as above.

Both modifiers are created during the initial fit and updated live when their sliders change via `_on_smooth_mod_update`. Setting `smooth_iterations` to 0 removes the corrective smooth modifier entirely.

---

## When preview mode ends

### Apply

`EFIT_OT_preview_apply.execute()`:

1. Applies `EFit_Smooth` modifier (bakes into mesh).
2. Applies `EFit_Laplacian` modifier (bakes into mesh).
3. Restores UVs if they were saved.
4. Clears `state._efit_cache` → exits preview mode.
5. Resets `fit_mode`, `use_exclusive_mode`, and `ui_tab` to defaults.

Note: `state._efit_originals` is NOT cleared — the saved positions remain so Remove Fit can still restore the mesh.

### Cancel

`EFIT_OT_preview_cancel.execute()`:

1. Removes preview modifiers (`EFit_Smooth`, `EFit_Laplacian`).
2. Restores vertex positions from `state._efit_originals` using `foreach_set`.
3. Clears BOTH `state._efit_cache` and `state._efit_originals` (and the custom property). Both are cleared because the mesh is back to its original state.
4. Resets `fit_mode`, `use_exclusive_mode`, and `ui_tab` to defaults.

---

## Viewport redraw

When the preview engine modifies vertex positions, Blender does not automatically redraw the 3D view. After writing to the mesh:

```python
cloth.data.update()
if context.screen:
    for area in context.screen.areas:
        if area.type == 'VIEW_3D':
            area.tag_redraw()
```

`cloth.data.update()` tells Blender the mesh data changed and GPU buffers need refreshing. `area.tag_redraw()` queues a viewport redraw.

The updater module uses a different approach for redraws from background threads:

```python
def _schedule_redraw():
    def _do_redraw():
        for window in bpy.context.window_manager.windows:
            for area in window.screen.areas:
                if area.type == 'VIEW_3D':
                    area.tag_redraw()
        return None   # returning None unregisters the timer

    bpy.app.timers.register(_do_redraw, first_interval=0.0)
```

`bpy.app.timers.register` schedules the function to run on the main thread on the next frame, which is safe. Calling `tag_redraw()` directly from a background thread would crash Blender.

---

## Performance optimisations in the preview tick

### pykdtree fast path for preserve-follow

The preserve-follow section has two code paths selected at runtime by `deps.PYKDTREE_AVAILABLE`:

**Fast path (pykdtree available):** All preserved vertices are queried in a single vectorised call:

```python
pres_arr = all_originals[pres_indices].astype(np.float32)
dists, idxs = kd_follow.query(pres_arr, k=K_follow)   # (N_pres, K)
inv_d    = 1.0 / np.maximum(dists, 1e-4)              # (N_pres, K)
w_sum    = inv_d.sum(axis=1, keepdims=True)
k_disp   = fitted_disp[idxs]                          # (N_pres, K, 3)
weighted = (k_disp * inv_d[:, :, None]).sum(axis=1) / w_sum
```

Only preserved vertices with `|displacement| ≥ 1e-7` are written to `co_buf`, avoiding redundant writes for stationary verts.

**Fallback path (pykdtree unavailable):** A sequential `mathutils.KDTree.find_n` loop iterates one preserved vertex at a time. Functionally identical, but costs ~60–130 ms on ECF_Test-scale meshes versus ~1–2 ms for the fast path.

The `kd_follow` tree is built lazily on the first preview tick and cached in `state._efit_cache['kd_follow']` for the session lifetime. In the fast path it is a `deps.BatchKDTree` (pykdtree); in the fallback it is a balanced `mathutils.KDTree`.

### Proximity weight shadow cache

Recomputing proximity weights on every slider drag is unnecessary when the proximity inputs haven't changed — for example, moving the Offset slider does not affect falloff curves. `_efit_preview_update` maintains a shadow key `'_prox_key'` in `state._efit_cache` that encodes the current proximity slider state:

```python
_prox_key = (
    p.use_proximity_falloff,
    p.proximity_mode, p.proximity_start, p.proximity_end, p.proximity_curve,
    p.use_proximity_group_tuning,
    tuple((g.group_name, g.proximity_mode, g.proximity_start,
           g.proximity_end, g.proximity_curve)
          for g in p.proximity_groups),
)
if c.get('_prox_key') == _prox_key and c.get('proximity_weights') is not None:
    proximity_weights = c['proximity_weights']   # reuse — skip recomputation
```

When any proximity input changes, `_on_proximity_group_prop_update` and `_on_proximity_group_name_update` bust the key with `state._efit_cache.pop('_prox_key', None)` before calling `_efit_preview_update`, so the next tick recomputes. Any new proximity slider added to the add-on must also be included in `_prox_key` and its update callback must bust the key.

### Gated profiling

`_efit_preview_update` contains per-section timing instrumentation gated behind `_dev_mode`. When developer mode is enabled in add-on preferences, each section is bracketed:

```python
if _dev_mode:
    _t0 = time.perf_counter()
# ... section work ...
if _dev_mode:
    _t_SECTION = time.perf_counter() - _t0
```

The `if _dev_mode:` guards guarantee **zero extra Python operations** on the normal path — not even a `perf_counter` call. This matters because `_efit_preview_update` fires on every slider move.

After a tick completes with developer mode on, the per-section timings are written to a module-level variable:

```python
import elastic_fit.preview as preview
print(preview._last_tick_timings)
# e.g. {'smooth': 2.1, 'offset': 0.3, 'preserve': 1.8, 'write': 0.4, ...}  (ms)
```

`_last_tick_timings` persists until the next tick, so it can be inspected after the fact in the Blender Python console. It is `None` until the first tick with developer mode enabled completes.
