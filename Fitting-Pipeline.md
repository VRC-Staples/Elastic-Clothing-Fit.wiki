# Fitting Pipeline

This page walks through every step of `EFIT_OT_fit.execute()` in `operators.py`. This is the core of the add-on - understanding it makes everything else easier.

---

## Why not just shrinkwrap the clothing directly?

The obvious approach to fitting clothing is to add a Shrinkwrap modifier directly to the clothing mesh. The problem is that Shrinkwrap snaps every vertex to the nearest point on the body surface. For clothing with many loops and detail geometry, the result looks fine. But for clothing with a low polygon count - which is common in game-ready assets - you get only a few vertices snapping, leaving flat polygons floating away from the body.

The proxy approach solves this: create a high-resolution temporary mesh from the clothing, shrinkwrap that high-res mesh (so every tiny region of the clothing gets a displacement vector), then use that dense displacement field to move the original clothing vertices more accurately. Even a low-poly clothing mesh gets a well-interpolated fit.

---

## Step 1 - Validation

```python
has_sk, blocker_mods = _has_blockers(cloth)
if has_sk:
    self.report({'ERROR'}, "Clothing has shape keys. Use 'Clear Blockers'...")
    return {'CANCELLED'}
```

`_has_blockers()` in `state.py` checks two things:

1. **Shape keys** - The fitting pipeline writes directly to vertex positions. Shape keys store per-vertex offsets on top of those positions. If shape keys exist, the fit and the shape keys would fight each other, producing garbled results.

2. **Non-armature, non-EFit modifiers** - Modifiers like Subdivision Surface or Solidify change the evaluated mesh that Blender *displays* but not the base mesh the add-on reads. This would cause a mismatch between what the user sees and what the add-on fits. Armature modifiers are excluded because they are safe - they only pose the mesh, they don't change its topology.

---

## Step 2 - Saving original vertex positions

```python
all_originals = {}
undo_flat = [0.0] * (len(cloth.data.vertices) * 3)
for v in cloth.data.vertices:
    all_originals[v.index] = v.co.copy()
    idx = v.index * 3
    undo_flat[idx]     = v.co.x
    undo_flat[idx + 1] = v.co.y
    undo_flat[idx + 2] = v.co.z

cloth["_efit_originals"] = undo_flat
state._efit_originals[cloth.name] = undo_flat
```

Two formats are saved:

- `all_originals` - a `dict { index: Vector }` used throughout the fitting math. Looking up a vertex by index is O(1) and the Vector type supports arithmetic directly.
- `undo_flat` - a flat `list` of floats: `[x0, y0, z0, x1, y1, z1, ...]`. This format is used for *storage* because Blender custom properties can store lists of floats but not dicts of Vectors.

Both are saved in two places:
- `cloth["_efit_originals"]` - survives saving and reopening the `.blend` file.
- `state._efit_originals[cloth.name]` - Python dict, fast and reliable within the current session.

---

## Step 3 - Creating and subdividing the proxy

```python
bpy.ops.object.duplicate(linked=False)
proxy = context.active_object
proxy.name = f"{EFIT_PREFIX}Proxy"

for m in list(proxy.modifiers):
    proxy.modifiers.remove(m)
```

`bpy.ops.object.duplicate` creates a full copy of the clothing mesh and makes it the active object. All modifiers are immediately removed from the copy - we want the proxy to represent the *rest-pose* geometry, not the evaluated (rigged, deformed) geometry.

```python
current_tris  = sum(max(0, len(f.vertices) - 2) for f in proxy.data.polygons)
subdiv_levels = _calc_subdivisions(current_tris, p.proxy_triangles)
```

`_calc_subdivisions()` in `state.py` calculates how many levels of subdivision are needed to reach the target triangle count:

```python
def _calc_subdivisions(current_tris, target_tris):
    if current_tris <= 0:
        return 1
    ratio = target_tris / current_tris
    if ratio <= 1:
        return 0          # mesh already meets or exceeds the target - no subdivision needed
    levels = math.log(ratio) / math.log(4)  # each level multiplies tris by ~4
    return max(1, round(levels))
```

The user-facing **Proxy Resolution** property (`proxy_triangles`, default 300,000) controls the target. Higher values give smoother displacement transfer but take longer.

**Worked example - how the subdivision level is calculated:**

Say the clothing mesh has 2,000 triangles and the target is 300,000.

```
ratio  = 300,000 / 2,000 = 150
levels = log(150) / log(4)
       = 5.011 / 1.386
       ≈ 3.61  →  rounds to 4 subdivision levels
```

After 4 levels, each existing triangle is split recursively (each level multiplies the count by ~4):
```
2,000 * 4^4 = 2,000 * 256 = 512,000 triangles
```

The result is above the 300,000 target because we rounded up from 3.61 to 4. The actual count is reported in the Info bar.

**Why divide by log(4)?**

Each subdivision level multiplies the triangle count by approximately 4. To go from `c` triangles to `t` triangles you need to solve:

```
c * 4^levels = t
4^levels     = t / c
levels       = log(t / c) / log(4)
```

This is the change-of-base rule for logarithms: log base 4 of x equals ln(x) / ln(4). Python's `math.log` computes the natural log (base e), so dividing by `math.log(4)` converts it to base 4.

**Why `max(0, len(f.vertices) - 2)`?**

A polygon with N vertices can be split into N - 2 triangles (a triangle has 1, a quad has 2, a pentagon has 3, etc.). The `max(0, ...)` is a safety guard - no polygon should have fewer than 3 vertices, but it prevents a negative triangle count if the mesh data is somehow malformed.

The modifier uses `subdivision_type = 'SIMPLE'` (not Catmull-Clark). Simple subdivision splits each polygon into four without any surface smoothing, so the proxy vertices stay exactly on the original surface. Catmull-Clark would round corners and shift positions, which would corrupt the displacement transfer in Step 6.

After subdivision, `bpy.ops.object.modifier_apply` is used to bake the subdivision into real geometry.

---

## Step 4 - Classifying preserved vs fitted vertices

The add-on needs to know which clothing vertices should be moved and which should be left alone (or handled differently). This depends on the fit mode.

### Full Mesh Fit mode with no preserve group

```python
fitted_indices = list(range(len(cloth.data.vertices)))
```

Every vertex is fitted. Simple.

### Full Mesh Fit mode with a preserve group

```python
preserve_vg = cloth.vertex_groups[preserve_name]
for vi in range(len(cloth.data.vertices)):
    try:
        w = preserve_vg.weight(vi)
    except RuntimeError:
        w = 0.0
    if w > 0.0:
        preserved_indices.append(vi)
    else:
        fitted_indices.append(vi)
```

**Why RuntimeError?**

Blender's `VertexGroup.weight(vertex_index)` does not return `None` or `0.0` when a vertex is not assigned to a group. It raises `RuntimeError: Vertex not in group`. There is no "check membership first" method in the API - the only way to test whether a vertex belongs to a group is to call `weight()` and catch the exception. This is intentional control flow, not error recovery. Every vertex that is not in the preserve group lands in `fitted_indices` via the `w = 0.0` fallback in the except block.

### Exclusive Vertex Group Fit mode

```python
fitted_set = set()
for eg in p.exclusive_groups:
    if not eg.group_name:
        continue
    vg = cloth.vertex_groups.get(eg.group_name)
    if vg is None:
        continue
    for v in cloth.data.vertices:
        try:
            if vg.weight(v.index) > 0.0:
                fitted_set.add(v.index)
        except RuntimeError:
            pass   # vertex not in this group - skip it

fitted_indices    = list(fitted_set)
preserved_indices = [v.index for v in cloth.data.vertices if v.index not in fitted_set]
has_preserve  = False   # no follow step - unselected verts are simply frozen
preserve_name = ""
```

The same `RuntimeError` pattern applies here. Without the `try/except`, any vertex not assigned to the group would raise an unhandled exception and crash the fit. The `pass` in the except block means "this vertex is not in this group, move on."

Two guards run before the inner loop:
- `if not eg.group_name: continue` - skips empty rows in the Groups to Fit list (rows that were added but never had a group selected).
- `if vg is None: continue` - skips rows where the named group no longer exists on the mesh (e.g. it was deleted after being added to the list).

Only the union of all listed groups is fitted. Everything else is completely frozen. There is no follow step because `has_preserve` is forced to `False` - unselected vertices stay exactly where they are with no blending at the boundary.

---

## Step 5 - Shrinkwrapping the proxy

```python
proxy_pre = [v.co.copy() for v in proxy.data.vertices]  # positions BEFORE shrinkwrap

mod_sw             = proxy.modifiers.new(f"{EFIT_PREFIX}Shrinkwrap", 'SHRINKWRAP')
mod_sw.target      = body
mod_sw.wrap_method = 'NEAREST_SURFACEPOINT'
mod_sw.wrap_mode   = 'OUTSIDE_SURFACE'
mod_sw.offset      = p.offset

bpy.ops.object.modifier_apply(modifier=mod_sw.name)
proxy_post = [v.co.copy() for v in proxy.data.vertices]  # positions AFTER shrinkwrap
```

`proxy_pre` and `proxy_post` capture the full displacement field. For every proxy vertex, `proxy_post[i] - proxy_pre[i]` is how far and in what direction that vertex moved.

`NEAREST_SURFACEPOINT` with `OUTSIDE_SURFACE` means each vertex snaps to the nearest point on the body surface and then pushes outward by `offset` along the surface normal - this is what creates the gap between body and clothing.

### Preserving the boundary

Before the displacement transfer, proxy vertices that are topologically *closer* to a preserved clothing vertex than a fitted one have their displacement zeroed out:

```python
for pi in range(len(proxy_pre)):
    pos = proxy_pre[pi]
    _, _, d_pres = kd_preserve.find(pos)
    _, _, d_fit  = kd_fitted.find(pos)
    if d_pres < d_fit:
        proxy_post[pi] = proxy_pre[pi].copy()  # zero displacement
```

This prevents the shrinkwrap displacement from leaking into the preserved region during the BVH interpolation step.

---

## Step 6 - BVH displacement transfer

This is the core of the proxy approach. We need to get the displacement from the high-res proxy onto the lower-res clothing.

```python
bvh = BVHTree.FromPolygons(proxy_pre, proxy_faces)
```

A **BVH tree** (Bounding Volume Hierarchy) is a spatial data structure that lets you answer the question "which face is nearest to this point?" in O(log N) time instead of O(N).

Crucially, the BVH is built from `proxy_pre` (pre-shrinkwrap positions). This is important: if you built it from `proxy_post`, a pants leg that overlaps the other leg after shrinkwrapping would be found as "nearest" to vertices on the wrong leg. Using pre-shrinkwrap positions means the spatial layout matches the original clothing topology.

```python
for vi in fitted_indices:
    v = cloth.data.vertices[vi]
    loc, normal, face_idx, dist = bvh.find_nearest(v.co)

    face = proxy_polys[face_idx]
    fv   = list(face.vertices)

    # Weight each proxy vertex by 1 / distance from the clothing vertex
    weights = [1.0 / max((v.co - proxy_pre[fi]).length, 0.00001) for fi in fv]
    w_sum   = sum(weights)

    avg_disp = mathutils.Vector((0.0, 0.0, 0.0))
    for fi, w in zip(fv, weights):
        avg_disp += (proxy_post[fi] - proxy_pre[fi]) * (w / w_sum)

    cloth_displacements[vi] = avg_disp
```

For each fitted clothing vertex:
1. Find the nearest face on the proxy (using the BVH).
2. Get the displacement of each of that face's vertices.
3. Average those displacements weighted by `1/distance` - vertices closer to the clothing vertex contribute more.

The result is `cloth_displacements`: a dict mapping each fitted vertex index to its displacement vector.

**Worked example - inverse-distance weighted average:**

Say a clothing vertex is at position `(1.0, 0.0, 0.0)`. The nearest proxy face is a triangle with three vertices at:
```
A = (0.8, 0.0, 0.0)   distance = 0.20
B = (1.1, 0.1, 0.0)   distance = sqrt(0.01 + 0.01) ≈ 0.141
C = (1.0, -0.1, 0.0)  distance = 0.10
```

Their shrinkwrap displacements (how far each moved) are:
```
disp_A = (0.01, 0.02, 0.0)
disp_B = (0.02, 0.01, 0.0)
disp_C = (0.015, 0.015, 0.0)
```

Step 1: compute weights as 1/distance:
```
w_A = 1/0.20  = 5.0
w_B = 1/0.141 ≈ 7.09
w_C = 1/0.10  = 10.0
w_sum = 22.09
```

Step 2: compute the weighted average displacement (x-component shown):
```
avg_x = (5.0 * 0.01 + 7.09 * 0.02 + 10.0 * 0.015) / 22.09
      = (0.050 + 0.142 + 0.150) / 22.09
      = 0.342 / 22.09
      ≈ 0.0155
```

Vertex C is closest (distance 0.1) so it has the largest weight (10.0) and contributes the most to the result. Vertex A is farthest and contributes the least. This is exactly the behavior you want: the clothing vertex should behave most like the proxy vertex that is geographically nearest to it.

**The 0.00001 floor:**

```python
weights = [1.0 / max((v.co - proxy_pre[fi]).length, 0.00001) for fi in fv]
```

If a clothing vertex lands exactly on top of a proxy vertex (distance = 0), dividing by zero would crash. The `max(..., 0.00001)` clamps the minimum distance to a tiny value (0.01mm) so the weight becomes `1/0.00001 = 100,000` - enormous, but finite. In practice this means a perfect coincidence gives essentially all the weight to that one vertex.

---

## Step 7 - Caching body surface normals

```python
bvh_body = BVHTree.FromPolygons(body_verts, body_faces)
for vi in fitted_indices:
    v = cloth.data.vertices[vi]
    loc, normal, face_idx, dist = bvh_body.find_nearest(v.co)
    cloth_body_normals[vi] = normal.normalized()
```

The nearest body surface normal is cached for each fitted vertex. This is used later by the preview engine to adjust the offset live: if you drag the Offset slider, instead of re-running shrinkwrap, the preview just pushes each vertex along its cached body normal by the delta amount. This makes the offset slider feel instant.

---

## Step 8 - Adaptive displacement smoothing

In concave areas like the crotch of pants or under the arms of a shirt, the shrinkwrap produces a sharp discontinuity in the displacement field - vertices on either side of the crease get pulled in opposite directions. This creates a visible pinch.

The adaptive smoother detects these sharp areas and blends the displacement toward the local average, leaving smooth areas untouched.

```python
for _pass in range(ds_passes):
    # Step 1: compute the "gradient" for each vertex - how different is its
    # displacement from its edge neighbors?
    gradient = {}
    for vi in fitted_indices:
        neighbors = cloth_adj[vi]   # adjacent vertices (edge-connected)
        d = smoothed[vi]
        max_diff = max((d - smoothed[ni]).length for ni in neighbors)
        gradient[vi] = max_diff

    # Step 2: find the median gradient across all vertices
    grad_values = sorted(gradient.values())
    median_grad = grad_values[len(grad_values) // 2]

    # Step 3: blend each vertex toward its neighbor average
    # How much to blend depends on whether it is above the median * threshold
    for vi in fitted_indices:
        neighbors = cloth_adj[vi]
        g         = gradient[vi]
        threshold = median_grad * ds_thresh_mult

        if g <= threshold:
            blend = ds_min    # barely blend in flat areas
        else:
            t     = min(1.0, (g - threshold) / threshold)
            blend = ds_min + (ds_max - ds_min) * t   # blend harder in crease areas

        avg  = sum(smoothed[ni] for ni in neighbors) / len(neighbors)
        smoothed[vi] = smoothed[vi] * (1.0 - blend) + avg * blend
```

The `cloth_adj` dict is the edge-adjacency structure built earlier:

```python
fitted_set = set(fitted_indices)
cloth_adj  = {vi: [] for vi in fitted_indices}
for edge in cloth.data.edges:
    a, b = edge.vertices
    if a in fitted_set and b in fitted_set:
        cloth_adj[a].append(b)
        cloth_adj[b].append(a)
```

Edges that cross the preserve boundary are excluded so smoothing cannot bleed into preserved vertices.

**Worked example - one smoothing pass on a row of 5 vertices:**

Imagine 5 clothing vertices in a line: v0, v1, v2, v3, v4, each connected to its immediate neighbors. Their displacements after BVH transfer are (x-axis only for simplicity):

```
d0 = 0.10,  d1 = 0.11,  d2 = 2.50,  d3 = 0.12,  d4 = 0.10
```

Vertex v2 is at a crease. It got a much larger displacement than its neighbors (like the crotch of pants being pushed hard inward).

**Pass 1, Step 1 - compute gradient (max displacement difference to edge neighbors):**

```
gradient[v0] = |d0 - d1| = |0.10 - 0.11| = 0.01
gradient[v1] = max(|d1-d0|, |d1-d2|) = max(0.01, 2.39) = 2.39
gradient[v2] = max(|d2-d1|, |d2-d3|) = max(2.39, 2.38) = 2.39
gradient[v3] = max(|d3-d2|, |d3-d4|) = max(2.38, 0.02) = 2.38
gradient[v4] = |d4 - d3| = |0.10 - 0.12| = 0.02
```

**Pass 1, Step 2 - find the median gradient:**

```
Sorted: [0.01, 0.02, 2.38, 2.39, 2.39]
Median (middle value at index 2) = 2.38
```

**Pass 1, Step 3 - compute blend weights (using defaults: thresh_mult=2.0, ds_min=0.05, ds_max=0.80):**

```
threshold = max(2.38 * 2.0, 0.0001) = 4.76
```

Every vertex has a gradient below 4.76, so every vertex blends at `ds_min = 0.05` (barely). This seems counterintuitive - v2 has a giant displacement but still only blends 5%?

That is the point. The first pass uses the full displacement field including the spike. The median is dominated by the crease vertices, which pushes the threshold high. After several passes, the spike gradually diffuses into its neighbors. Each pass re-computes the gradient on the *smoothed* values from the previous pass. As the spike shrinks, the median drops, the threshold drops, and the blend strength increases until the crease is resolved.

With default settings of 15 passes, the crease diffuses smoothly rather than being flattened in one harsh step. This preserves normal surface detail while eliminating only the tight pinches.

**Why use the median instead of the mean?**

The mean is easily skewed by outliers - one very sharp spike would raise the mean and cause the threshold to be too high, preventing smoothing where it is needed. The median is the middle value after sorting, which is much more stable. Even if 10% of vertices are at a crease, the median reflects the "typical" gradient in the rest of the mesh.

---

## Step 9 - Applying the smoothed displacement

```python
for vi in fitted_indices:
    cloth.data.vertices[vi].co = all_originals[vi] + smoothed[vi] * fit
```

`fit` is the **Fit Amount** slider (0.0 to 1.0). At 1.0 the full displacement is applied; at 0.5 the clothing moves halfway to the body. `all_originals[vi]` is the rest-pose position saved in Step 2, so the formula always starts fresh from the original position regardless of how many times the slider is adjusted.

After applying positions, UVs are restored if UV preservation is enabled.

---

## Step 10 - Offset fine-tuning

```python
for og in source_groups:
    og_weights = offset_group_weights.get(og.group_name)
    mult_delta = og.influence / 100.0 - 1.0   # 100% = 0 delta (neutral)
    for vi, w in og_weights.items():
        cloth.data.vertices[vi].co += cloth_body_normals[vi] * (base_offset * mult_delta * w)
```

`source_groups` is `p.exclusive_groups` in EVGF mode or `p.offset_groups` in Full Mesh Fit mode. Each group has an **Influence** value (0–1000%):
- 100% = neutral (no change to offset)
- 0% = pull flush to body (subtract the full offset)
- 200% = push twice as far from body

The formula `influence / 100.0 - 1.0` converts: 100 → 0.0 (no change), 0 → -1.0 (remove offset), 200 → 1.0 (double offset).

The vertex group weight `w` (0.0–1.0) controls how strongly the adjustment affects each vertex, allowing smooth blending at group boundaries.

**Worked example - offset fine-tuning math:**

Say `base_offset = 0.01` (1 cm gap) and a vertex group is set to `influence = 50` (half the usual gap). The body normal at that vertex points in the +Z direction: `(0, 0, 1)`.

```
mult_delta = 50 / 100.0 - 1.0 = 0.5 - 1.0 = -0.5
```

For a vertex with full weight in the group (`w = 1.0`):
```
adjustment = (0, 0, 1) * (0.01 * -0.5 * 1.0)
           = (0, 0, 1) * -0.005
           = (0, 0, -0.005)
```

The vertex moves 0.005 units closer to the body - half the original gap is removed, leaving 0.005 instead of 0.01.

For a vertex at the edge of the group with partial weight (`w = 0.4`):
```
adjustment = (0, 0, 1) * (0.01 * -0.5 * 0.4)
           = (0, 0, 1) * -0.002
           = (0, 0, -0.002)
```

Only 20% of the full adjustment is applied. This is what makes the transition smooth at group boundaries - vertices with low weight in the group get a proportionally small nudge.

**A few more influence values to build intuition:**

| Influence | `mult_delta` | Effect |
|-----------|-------------|--------|
| 0% | -1.0 | Vertex is pulled completely flush to the body (gap removed) |
| 50% | -0.5 | Gap is halved |
| 100% | 0.0 | No change (neutral) |
| 150% | +0.5 | Gap is 1.5x |
| 200% | +1.0 | Gap is doubled |
| 500% | +4.0 | Gap is 5x the base offset |

---

## Step 11 - Preserve group follow

After all fitted vertices have been placed, the preserved vertices are moved to gently follow nearby fitted areas. This prevents a hard seam at the preserve boundary.

```python
kd_follow = KDTree(len(fitted_indices))
for i, vi in enumerate(fitted_indices):
    kd_follow.insert(all_originals[vi], i)   # insert at REST POSE position
kd_follow.balance()

for vi in preserved_indices:
    rest_pos  = all_originals[vi]
    neighbors = kd_follow.find_n(rest_pos, K_follow)  # find K nearest fitted verts

    total_disp   = Vector((0, 0, 0))
    total_weight = 0.0
    for co, idx, dist in neighbors:
        ni   = fitted_indices[idx]
        disp = current_positions[ni] - all_originals[ni]   # how far did this fitted vert move?
        w    = 1.0 / max(dist, 0.0001)                     # closer = more influence
        total_disp   += disp * w
        total_weight += w

    avg_disp = total_disp / total_weight
    cloth.data.vertices[vi].co = rest_pos + avg_disp * follow_strength
```

**Why rest-pose positions for KDTree insertion?**
If we used the *deformed* positions, the KDTree would need to be rebuilt every time a slider changes (because the fitted vertices move). Using rest-pose positions means the KDTree can be built once and cached - the spatial relationship between vertices doesn't change even as they deform.

`current_positions` here is the snapshot of fitted vertex positions *before* offset fine-tuning was applied. This prevents offset fine-tuning on a nearby fitted area from indirectly pushing the preserved vertices.

**What is a KDTree?**

A KDTree (K-Dimensional Tree) is a data structure for fast nearest-neighbor lookups in 3D space. Searching through all fitted vertices one-by-one to find the 8 closest ones would be O(N) - for a mesh with 10,000 fitted vertices you would do 10,000 distance comparisons for every single preserved vertex. A KDTree organizes the points into a binary tree structure so that nearest-neighbor searches are O(log N) instead - roughly 14 comparisons instead of 10,000.

`kd_follow.insert(pos, i)` adds a point at position `pos` with index `i`. `kd_follow.balance()` must be called after all inserts to build the tree structure. `kd_follow.find_n(pos, K)` returns the K nearest points to `pos` as a list of `(position, index, distance)` tuples.

**Worked example - preserve group follow calculation:**

Say a preserved vertex sits at rest-pose position `(1.0, 0.0, 0.0)`. With `follow_neighbors = 3`, the KDTree finds the 3 nearest fitted vertices in rest-pose space:

```
Fitted v10: rest_pos=(0.9, 0.0, 0.0), dist=0.10, current_displacement=(0.05, 0.02, 0.0)
Fitted v11: rest_pos=(1.0, 0.1, 0.0), dist=0.10, current_displacement=(0.05, 0.01, 0.0)
Fitted v12: rest_pos=(1.2, 0.0, 0.0), dist=0.20, current_displacement=(0.04, 0.02, 0.0)
```

Step 1: compute inverse-distance weights:
```
w10 = 1/0.10 = 10.0
w11 = 1/0.10 = 10.0
w12 = 1/0.20 = 5.0
total_weight = 25.0
```

Step 2: compute weighted average displacement (x-component):
```
avg_x = (10.0*0.05 + 10.0*0.05 + 5.0*0.04) / 25.0
      = (0.50 + 0.50 + 0.20) / 25.0
      = 1.20 / 25.0
      = 0.048
```

Step 3: apply with `follow_strength = 1.0`:
```
new_pos = rest_pos + avg_displacement * follow_strength
        = (1.0, 0.0, 0.0) + (0.048, ..., ...) * 1.0
```

The preserved vertex moves about 0.048 units in the x direction, closely following the average of how its nearest fitted neighbors moved. If `follow_strength = 0.5`, it would only move half that far, creating a softer transition.

---

## Step 12 - Populating the cache

After the fit is complete, all the computed data is stored in `state._efit_cache` so the preview engine can reuse it without re-running steps 1–11:

```python
state._efit_cache = {
    'cloth_name':           cloth.name,
    'all_originals':        all_originals,
    'cloth_displacements':  cloth_displacements,
    'cloth_adj':            cloth_adj,
    'fitted_indices':       fitted_indices,
    'preserved_indices':    preserved_indices,
    'has_preserve':         has_preserve,
    'preserve_name':        preserve_name,
    'saved_uvs':            saved_uvs,
    'cloth_body_normals':   cloth_body_normals,
    'original_offset':      p.offset,
    'offset_group_weights': offset_group_weights,
}
```

The proxy mesh is deleted before this point. Everything needed to re-run the displacement math is stored in Python, not in Blender scene data.

---

## Cleanup path (Replace Previous)

If `p.cleanup` is `True` (the **Replace Previous** checkbox), before the fit runs the operator removes any existing `EFit_` modifiers and clears the stored originals *without restoring vertex positions*:

```python
if p.cleanup:
    for m in [m for m in cloth.modifiers if m.name.startswith(EFIT_PREFIX)]:
        cloth.modifiers.remove(m)
    if "_efit_originals" in cloth:
        del cloth["_efit_originals"]
    state._efit_originals.pop(cloth.name, None)
```

The key detail: this does NOT restore vertex positions. If you had previously fitted the clothing and are re-fitting it, the second fit starts from the current (already-fitted) positions. This is intentional - re-fitting from the already-fitted state can give a tighter result in difficult areas.
