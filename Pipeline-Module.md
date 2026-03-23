# Pipeline Module

`pipeline.py` contains the core fitting pipeline helpers. These functions are called exclusively by `EFIT_OT_fit.execute()` in `operators.py`. Separating them into their own module keeps the algorithm layer readable and testable independently of Blender operator registration.

---

## `_build_face_list`

```python
def _build_face_list(mesh_data) -> list[tuple[int, ...]]
```

Builds polygon vertex-index tuples via three bulk `foreach_get` reads (`"vertex_index"` on `loops`, `"loop_start"` and `"loop_total"` on `polygons`). Returns a list of tuples suitable for `BVHTree.FromPolygons`. This replaces per-polygon Python iteration with C-level bulk reads, which is significantly faster on dense meshes.

---

## `_efit_save_originals`

```python
def _efit_save_originals(cloth) -> (np.ndarray, list)
```

Snapshots all vertex positions into two formats:

- **`all_originals`**: `np.ndarray` of shape `(N, 3)` float64. Row `i` is vertex `i`'s `(x, y, z)` position. Used by all fitting math. Consume sites needing Vector arithmetic must wrap: `mathutils.Vector(all_originals[vi])`.
- **`undo_flat`**: Flat `list[float]` of length `N * 3`. Used for custom property storage (`cloth["_efit_originals"]`).

Uses a single `foreach_get("co", buf)` call for the entire mesh.

---

## `_efit_create_proxy`

```python
def _efit_create_proxy(context, cloth, p) -> (proxy, actual_tris, subdiv_levels)
```

1. Duplicates the clothing mesh via `bpy.ops.object.duplicate`.
2. Strips all modifiers from the copy so it represents rest-pose geometry.
3. Counts triangles using numpy bulk read: `np.sum(np.maximum(0, loop_total - 2))`.
4. Computes subdivision levels via `_calc_subdivisions(current_tris, target_tris)`.
5. Adds a SIMPLE subdivision modifier and applies it.

Returns `(None, 0, 0)` if the duplicate fails.

---

## `_efit_create_hull_proxy`

```python
def _efit_create_hull_proxy(context, body) -> bpy.types.Object or None
```

Creates a convex-hull proxy of the body mesh as a shrinkwrap target. The convex hull fills concave regions (crotch, inner thigh, armpits) so the shrinkwrap step cannot pull clothing vertices into those cavities.

1. Duplicates the body mesh and strips all modifiers.
2. Builds the convex hull using `bmesh.ops.convex_hull`.
3. Deletes interior geometry (faces tagged by `geom_interior` and `geom_unused`).
4. Returns the hull object. The caller is responsible for removing it after use.

---

## `_efit_classify_vertices`

```python
def _efit_classify_vertices(cloth, p, has_preserve, preserve_name)
    -> (fitted_indices, preserved_indices, has_preserve, preserve_name)
```

Classifies each clothing vertex as fitted or preserved. Three paths:

| Mode | Logic |
|------|-------|
| EXCLUSIVE | Union of listed exclusive groups → fitted. Everything else → frozen (`has_preserve=False`). |
| FULL + preserve group | Single pass: vertices in preserve group → preserved, rest → fitted. |
| FULL, no preserve | All vertices → fitted. |

The EXCLUSIVE path uses a single-value tuple iteration idiom to bind the resolved VG name once per group:

```python
target_vg_indices = {
    cloth.vertex_groups[name].index
    for eg in p.exclusive_groups
    for name in (_resolve_vg_name(eg.group_name),)
    if name and cloth.vertex_groups.get(name)
}
```

---

## `_efit_shrinkwrap_proxy`

```python
def _efit_shrinkwrap_proxy(context, proxy, body, all_originals,
                           fitted_indices, preserved_indices, has_preserve, p)
    -> (proxy_pre, proxy_post)
```

1. Captures pre-shrinkwrap positions via bulk `foreach_get` → `reshape(-1,3)` → `mathutils.Vector` list.
2. Adds and applies a `SHRINKWRAP` modifier (`NEAREST_SURFACEPOINT`, `OUTSIDE_SURFACE`, offset from `p.offset`).
3. Captures post-shrinkwrap positions the same way.
4. If a preserve group is active, zeros displacement for proxy vertices topologically closer to a preserved vertex than a fitted one (prevents bleed via BVH interpolation).

KDTrees for preserve/fitted boundary detection are cached in `state._efit_cache` so they can be reused in the preview engine.

---

## `_efit_transfer_displacements`

```python
def _efit_transfer_displacements(cloth, proxy, proxy_pre, proxy_post, body,
                                 fitted_indices, source_groups)
    -> (cloth_displacements, cloth_body_normals, cloth_body_distances,
        offset_group_weights, cloth_adj, vg_membership, proxy_bvh)
```

This is the most complex function. It does five things:

### 1. BVH displacement transfer

Builds a BVH tree from the proxy's pre-shrinkwrap positions. For each fitted clothing vertex, finds the nearest proxy face and computes an inverse-distance weighted average of that face's vertex displacements. See [Math Reference — Inverse-distance weighted average](Math-Reference#inverse-distance-weighted-average).

### 2. Body normal caching

For each fitted vertex, finds the nearest body surface point via a body BVH and caches the surface normal. The body BVH uses the clear-on-miss cache pattern (`state._bvh_cache`).

Body distances are computed with an inside/outside test: a ray is cast outward along the face normal from the query point. If the ray hits the far body wall, the vertex is inside (distance = 0). This handles concave regions correctly — the simpler dot-product sign test fails in areas like the inner thigh where the nearest face normal can point inward relative to an outside query point.

### 3. VG membership cache

Builds `{vg_index: {vi: weight}}` for all vertex groups in a single pass over `cloth.data.vertices`. This cache is passed downstream so per-group weight functions can do zero additional RNA reads.

### 4. Offset group weight computation

Calls `state._compute_offset_group_weights()` with the VG membership cache.

### 5. Edge adjacency

Builds a fitted-only edge adjacency dict using numpy masking:

```python
edge_buf = np.empty(n_edges * 2, dtype=np.int32)
cloth.data.edges.foreach_get("vertices", edge_buf)
edges = edge_buf.reshape(-1, 2)
fitted_mask = np.zeros(n_verts, dtype=bool)
fitted_mask[np.array(fitted_indices, dtype=np.int32)] = True
both_fitted = fitted_mask[edges[:, 0]] & fitted_mask[edges[:, 1]]
```

Edges crossing the preserve boundary are excluded so smoothing cannot bleed into preserved vertices.

The function returns a 7-tuple. All seven elements must be unpacked.

---

## `_efit_apply_smoothing`

```python
def _efit_apply_smoothing(cloth, all_originals, cloth_displacements, cloth_adj,
                          fitted_indices, fit, p, proximity_weights=None)
```

Delegates to `state._smooth_displacements()` for the adaptive multi-pass smoothing, then writes the result to the mesh via a single `foreach_set` call using vectorised ndarray operations:

```python
fi_arr     = np.array(fitted_indices, dtype=np.int32)
fitted_pos = all_originals[fi_arr] + smoothed_arr * fit        # (N_fitted, 3)
# With proximity weights:
fitted_pos = all_originals[fi_arr] + smoothed_arr * (fit * pw_arr[:, None])
```

`all_originals[fi_arr]` is `(N_fitted, 3)` rest-pose positions; `smoothed_arr` aligns by position (`smoothed_arr[i]` = displacement for `fitted_indices[i]`). `fit` is the Fit Amount slider and `pw_arr` is the per-vertex proximity weight array (all 1.0 when falloff is disabled).

---

## `_efit_apply_offset_tuning`

```python
def _efit_apply_offset_tuning(cloth, cloth_body_normals, offset_group_weights,
                              source_groups, p)
```

For each offset group, pushes vertices along their cached body normal by `base_offset * mult_delta * weight`. Uses a bulk `foreach_get` / `foreach_set` pair to batch all adjustments into a single C-level write.

---

## `_efit_apply_preserve_follow`

```python
def _efit_apply_preserve_follow(cloth, all_originals, fitted_indices,
                                preserved_indices, pre_offset_positions, p)
```

For each preserved vertex, finds the K nearest fitted vertices in rest-pose space using a cached KDTree, computes an inverse-distance weighted average of their displacements, and applies it scaled by `follow_strength`.

Reads from `pre_offset_positions` (before offset tuning) so offset changes on fitted areas don't indirectly push preserved vertices. Uses a bulk `foreach_get` / `foreach_set` pair for the final write.

**Two-path implementation:** When `deps.PYKDTREE_AVAILABLE` is True, a pykdtree batch query is used — all preserved vertices are queried in a single vectorised call (`kd.query(pres_arr, k=K)`), reducing preserve-follow from ~60–130 ms to ~1–2 ms on typical meshes. When pykdtree is unavailable (fallback), a sequential `mathutils.KDTree.find_n` loop is used. The fast path is taken on all platforms where the bundled wheel installed successfully at addon load time (`deps.attempt_import()`).
