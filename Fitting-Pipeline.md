# Fitting Pipeline

This page walks through every step of `EFIT_OT_fit.execute()` in `operators.py`. This is the core of the add-on — understanding it makes everything else easier.

The actual algorithm implementations live in `pipeline.py`. The operator in `operators.py` orchestrates the calls and manages the preview cache. See [Pipeline Module](Pipeline-Module) for function-level documentation of each helper.

---

## Why not just shrinkwrap the clothing directly?

The obvious approach to fitting clothing is to add a Shrinkwrap modifier directly to the clothing mesh. The problem is that Shrinkwrap snaps every vertex to the nearest point on the body surface. For clothing with many loops and detail geometry, the result looks fine. But for clothing with a low polygon count — which is common in game-ready assets — you get only a few vertices snapping, leaving flat polygons floating away from the body.

The proxy approach solves this: create a high-resolution temporary mesh from the clothing, shrinkwrap that high-res mesh (so every tiny region of the clothing gets a displacement vector), then use that dense displacement field to move the original clothing vertices more accurately. Even a low-poly clothing mesh gets a well-interpolated fit.

---

## Step 1 - Validation

The operator checks several conditions before the fit can start:

1. **Both meshes selected and different** — clothing and body must each be a valid mesh object, and they cannot be the same object.
2. **Objects in the active View Layer** — objects in excluded collections are invisible to `bpy.ops` calls and would crash the pipeline.
3. **No shape keys** — shape keys store per-vertex offsets that would fight with the fit.
4. **No blocking modifiers** — non-armature, non-EFit modifiers like Subdivision Surface change the displayed mesh but not the base mesh that the add-on writes to.
5. **At least one valid group in EXCLUSIVE mode** — the `poll()` method greys out the button, and `execute()` double-checks.

```python
has_sk, blocker_mods = _has_blockers(cloth)
if has_sk:
    self.report({'ERROR'}, "Clothing has shape keys. Use 'Clear Blockers'...")
    return {'CANCELLED'}
```

---

## Step 2 - Saving original vertex positions

```python
all_originals, undo_flat = _efit_save_originals(cloth)
```

`_efit_save_originals` in `pipeline.py` does a single bulk read using `foreach_get`:

```python
n   = len(cloth.data.vertices)
buf = np.empty(n * 3, dtype=np.float64)
cloth.data.vertices.foreach_get("co", buf)
return buf.reshape(-1, 3), buf.tolist()
```

Two formats are returned:

- `all_originals` — an `np.ndarray` of shape `(N, 3)`. Row `i` is vertex `i`'s position. Used throughout the fitting math.
- `undo_flat` — a flat `list` of floats `[x0, y0, z0, x1, y1, z1, ...]`. Used for storage in Blender custom properties (which can store lists of floats but not numpy arrays).

Both are saved in two places for redundancy:
- `cloth["_efit_originals"]` — custom property, survives saving/reopening the `.blend` file.
- `state._efit_originals[cloth.name]` — Python dict, fast and reliable within the current session.

---

## Step 3 - Creating and subdividing the proxy

```python
proxy, actual_tris, subdiv_levels = _efit_create_proxy(context, cloth, p)
```

The function duplicates the clothing, strips all modifiers (so the proxy matches rest-pose geometry), and subdivides to reach the target triangle count.

Triangle counting uses a numpy bulk read:

```python
_lt = np.empty(len(proxy.data.polygons), dtype=np.int32)
proxy.data.polygons.foreach_get("loop_total", _lt)
current_tris = int(np.sum(np.maximum(0, _lt - 2)))
```

A polygon with N vertices produces N − 2 triangles (a triangle → 1, a quad → 2, a pentagon → 3). The `np.maximum(0, ...)` guards against malformed data.

The subdivision level is computed by `_calc_subdivisions`:

```python
ratio  = target_tris / current_tris
levels = math.log(ratio) / math.log(4)
return max(1, round(levels))
```

See [Math Reference — Subdivision level calculation](Math-Reference#subdivision-level-calculation) for a worked example.

The modifier uses `subdivision_type = 'SIMPLE'` (not Catmull-Clark). Simple subdivision splits each polygon into four without surface smoothing, so proxy vertices stay exactly on the original surface. Catmull-Clark would round corners and corrupt the displacement transfer.

---

## Step 4 - Optional hull proxy

When **Hull Fit** is enabled (`p.use_proxy_hull`), a convex hull of the body is built as the shrinkwrap target:

```python
hull_body = _efit_create_hull_proxy(context, body)
```

The convex hull fills concave regions — crotch, inner thigh, armpits — so the shrinkwrap step cannot pull clothing vertices into those cavities. This prevents pant legs from being sucked between the body's legs, for example.

The hull is built using `bmesh.ops.convex_hull`. Interior geometry (faces inside the hull) is deleted, leaving a watertight convex mesh. After shrinkwrapping completes, the hull object is removed immediately.

---

## Step 5 - Classifying preserved vs fitted vertices

```python
fitted_indices, preserved_indices, has_preserve, preserve_name = \
    _efit_classify_vertices(cloth, p, has_preserve, preserve_name)
```

Three paths exist:

**Full Mesh Fit, no preserve group:** Every vertex is fitted.

**Full Mesh Fit with preserve group:** A single pass over `cloth.data.vertices` classifies each vertex by checking `v.groups` membership against the preserve group's `vg.index`. This avoids the exception-heavy `vg.weight(vi)` approach.

**Exclusive Vertex Group Fit:** Only vertices in the listed exclusive groups are fitted. Everything else is frozen in place with no follow step (`has_preserve = False`). The function builds a set of target VG indices first, then does a single pass over all vertices:

```python
target_vg_indices = {
    cloth.vertex_groups[name].index
    for eg in p.exclusive_groups
    for name in (_resolve_vg_name(eg.group_name),)
    if name and cloth.vertex_groups.get(name)
}
```

The `for name in (expr,)` pattern is a single-value tuple iteration that binds `name` once per group — a Python 3.6-compatible alternative to the walrus operator.

---

## Step 6 - Shrinkwrapping the proxy

```python
proxy_pre, proxy_post = _efit_shrinkwrap_proxy(
    context, proxy, hull_body, all_originals,
    fitted_indices, preserved_indices, has_preserve, p)
```

Pre- and post-shrinkwrap positions are captured using bulk `foreach_get` into numpy, then wrapped into `mathutils.Vector` lists:

```python
proxy_pre  = [mathutils.Vector(row) for row in _buf_pre.reshape(-1, 3)]
# ... shrinkwrap modifier applied ...
proxy_post = [mathutils.Vector(row) for row in _buf_post.reshape(-1, 3)]
```

The shrinkwrap uses `NEAREST_SURFACEPOINT` with `OUTSIDE_SURFACE` so vertices snap to the body and push outward by the offset distance.

**Preserve boundary zeroing:** After shrinkwrap, proxy vertices topologically closer to a preserved clothing vertex than a fitted one have their displacement nullified:

```python
for pi in range(len(proxy_pre)):
    _, _, d_pres = kd_preserve.find(pos)
    _, _, d_fit  = kd_fitted.find(pos)
    if d_pres < d_fit:
        proxy_post[pi] = proxy_pre[pi].copy()  # zero displacement
```

This prevents shrinkwrap displacement from bleeding into the preserved region during BVH interpolation.

---

## Step 7 - BVH displacement transfer

```python
cloth_displacements, cloth_body_normals, cloth_body_distances,
    offset_group_weights, cloth_adj, vg_membership, _proxy_bvh = \
    _efit_transfer_displacements(cloth, proxy, proxy_pre, proxy_post,
                                 body, fitted_indices, source_groups)
```

This is the heart of the proxy approach. A BVH tree is built from the proxy's **pre-shrinkwrap** positions. For each fitted clothing vertex, the nearest proxy face is found and the displacement is computed as an inverse-distance weighted average of that face's vertex displacements.

See [Math Reference — Inverse-distance weighted average](Math-Reference#inverse-distance-weighted-average) for a worked example.

The BVH is built from pre-shrinkwrap positions (not post) because after shrinkwrap, a pants leg might overlap the other leg geometrically. Using pre-shrinkwrap positions ensures the spatial layout matches the original clothing topology.

This step also:
- Caches the nearest body-surface normal per fitted vertex (for the live offset slider).
- Computes signed body distances using ray-casting to distinguish inside/outside vertices.
- Precomputes per-vertex weights for offset influence groups using a VG membership cache.
- Builds the fitted-only edge adjacency dict using numpy masking.

**Output types:** `cloth_displacements` and `cloth_body_normals` are both `np.ndarray (N_fitted, 3)` float64. Row `i` corresponds to `fitted_indices[i]` (positional indexing — NOT keyed by vertex index). `cloth_body_distances` is a `{vi: float}` dict (keyed by vertex index, used for proximity weight lookup). The preview engine uses these ndarrays directly in vectorised operations: `adjusted = cloth_displacements + cloth_body_normals * offset_delta`.

---

## Step 8 - Proximity falloff weights

```python
if p.use_proximity_falloff:
    if p.use_proximity_group_tuning and len(p.proximity_groups) > 0:
        proximity_weights = state._compute_proximity_group_weights(
            cloth, p.proximity_groups, cloth_body_distances, fitted_indices,
            vg_membership=vg_membership)
    else:
        proximity_weights = state._compute_proximity_weights(
            cloth_body_distances, fitted_indices,
            p.proximity_start, p.proximity_end, p.proximity_curve)
```

Two paths:

**Global falloff:** All fitted vertices use the same Start/End/Curve settings. Vertices closer than Start get weight 1.0 (full pull). Vertices beyond End get weight 0.0 (no pull). The curve function shapes the transition.

**Per-group falloff:** Each proximity group entry has its own Start/End/Curve. Vertices not covered by any group receive weight 1.0. When a vertex belongs to multiple groups, the last group wins (deterministic ordering).

See [Math Reference — Proximity falloff curves](Math-Reference#proximity-falloff-curves) for the curve formulas and worked examples.

---

## Step 9 - Adaptive displacement smoothing

```python
_efit_apply_smoothing(cloth, all_originals, cloth_displacements,
                      cloth_adj, fitted_indices, p.fit_amount, p,
                      proximity_weights=proximity_weights)
```

The smoother detects sharp creases (e.g. crotch, armpits) and blends displacement toward the local average, leaving smooth areas untouched. It runs multiple passes (default 15), each using a gradient-based threshold to decide how much to blend.

The implementation uses numpy double-buffered ping-pong arrays with COO edge indexing for vectorised gradient computation. See [Math Reference — Adaptive displacement smoothing](Math-Reference#adaptive-displacement-smoothing) for the algorithm and a worked example.

---

## Step 10 - Applying the smoothed displacement

Vertex positions are written using a vectorised ndarray operation followed by a single `foreach_set` call:

```python
fi_arr = np.array(fitted_indices, dtype=np.int32)

if proximity_weights is not None:
    pw_arr = np.fromiter(
        (proximity_weights[vi] for vi in fitted_indices),
        dtype=np.float64, count=len(fitted_indices))
    fitted_pos = all_originals[fi_arr] + smoothed_arr * (fit * pw_arr[:, None])
else:
    fitted_pos = all_originals[fi_arr] + smoothed_arr * fit

base_arr = fi_arr * 3
co_buf[base_arr]     = fitted_pos[:, 0]
co_buf[base_arr + 1] = fitted_pos[:, 1]
co_buf[base_arr + 2] = fitted_pos[:, 2]
cloth.data.vertices.foreach_set("co", co_buf)
```

`fit` is the **Fit Amount** slider (0.0 to 1.0). `all_originals[fi_arr]` is an `(N_fitted, 3)` ndarray of rest-pose positions; `smoothed_arr` aligns with `fitted_indices` by position (row `i` = `fitted_indices[i]`). The formula always starts from the original position, so dragging sliders back and forth never accumulates drift.

---

## Step 11 - Offset fine-tuning

```python
_efit_apply_offset_tuning(cloth, cloth_body_normals, offset_group_weights,
                          source_groups, p)
```

Each offset group entry has an Influence value (0–1000%). The vertex is pushed along its cached body normal by `base_offset * mult_delta * weight`. See [Math Reference — Offset fine-tuning](Math-Reference#offset-fine-tuning) for the formula and worked examples.

---

## Step 12 - Preserve group follow

```python
_efit_apply_preserve_follow(cloth, all_originals, fitted_indices,
                            preserved_indices, pre_offset_positions, p)
```

Preserved vertices are moved to gently follow nearby fitted areas. A KDTree of fitted vertices in rest-pose space finds the K nearest fitted neighbors. Their displacements are averaged with inverse-distance weighting. See [Math Reference — Preserve group follow](Math-Reference#preserve-group-follow) for a worked example.

The KDTree uses rest-pose positions so it can be built once and cached — the spatial relationship between vertices doesn't change as they deform.

The follow step reads from `pre_offset_positions` (positions before offset fine-tuning), so offset adjustments on fitted areas don't indirectly push preserved vertices.

---

## Step 13 - Populating the cache

After the fit completes, all computed data is stored in `state._efit_cache`. The proxy mesh has already been deleted — everything needed for the preview engine is held in Python memory.

The cache population uses a full dict-replace pattern. KDTree entries built earlier in the pipeline must be preserved across the replace:

```python
_kd_preserve = state._efit_cache.get('kd_preserve')
_kd_fitted   = state._efit_cache.get('kd_fitted')
_fitted_set  = state._efit_cache.get('fitted_set', set(fitted_indices))

state._efit_cache = { ... new dict ... }

if _kd_preserve is not None:
    state._efit_cache['kd_preserve'] = _kd_preserve
```

Any future cache key written inside a pipeline function must be added to this preserve/restore block, or it will be lost.

---

## Cleanup path (Replace Previous)

If `p.cleanup` is `True` (the **Replace Previous** checkbox), before the fit runs, the operator:

1. Removes existing `EFit_` modifiers from the clothing.
2. Deletes the stored originals without restoring vertex positions.
3. Removes any orphaned `EFit_Proxy` or `EFit_HullProxy` objects.

The key detail: this does NOT restore vertex positions. Re-fitting starts from the current (already-fitted) positions, which can give a tighter result in difficult areas.
