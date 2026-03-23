# Math Reference

This page collects all the mathematical formulas and algorithms used in the add-on, with worked examples you can follow by hand. Each section is self-contained — you can read them in any order.

---

## Subdivision level calculation

**Where:** `state._calc_subdivisions()`

Each subdivision level multiplies the triangle count by approximately 4. Given a clothing mesh with `c` triangles and a target of `t` triangles:

```
c × 4^levels = t
4^levels     = t / c
levels       = log(t / c) / log(4)
```

`log` is the natural logarithm. Dividing by `log(4)` converts from base-e to base-4 (the change-of-base rule).

**Worked example:**

A clothing mesh has 2,000 triangles. The target (Proxy Resolution) is 300,000.

```
ratio  = 300,000 / 2,000 = 150
levels = ln(150) / ln(4)
       = 5.011 / 1.386
       ≈ 3.61
       → rounds to 4 subdivision levels
```

After 4 levels: `2,000 × 4⁴ = 2,000 × 256 = 512,000 triangles`.

The result exceeds 300,000 because we rounded up from 3.61. The function enforces `max(1, round(levels))` — at least 1 level is always applied if the mesh is below the target.

**Edge case:** If the mesh already meets the target (`ratio ≤ 1`), the function returns 0 and no subdivision modifier is added.

---

## Inverse-distance weighted average

**Where:** `pipeline._efit_transfer_displacements()`, `pipeline._efit_apply_preserve_follow()`

Given a query point and several reference points with known values, the inverse-distance weighted average assigns higher influence to closer points.

**Formula:**

For reference points `P₁, P₂, ..., Pₙ` with values `V₁, V₂, ..., Vₙ` and distances `d₁, d₂, ..., dₙ` from the query point:

```
wᵢ = 1 / max(dᵢ, 0.00001)
result = Σ(wᵢ × Vᵢ) / Σ(wᵢ)
```

The `0.00001` floor prevents division by zero when a query point coincides exactly with a reference point.

**Worked example — BVH displacement transfer:**

A clothing vertex is at position `(1.0, 0.0, 0.0)`. The nearest proxy face is a triangle with three vertices:

```
A: position=(0.8, 0.0, 0.0)  displacement=(0.01, 0.02, 0.0)  distance=0.20
B: position=(1.1, 0.1, 0.0)  displacement=(0.02, 0.01, 0.0)  distance≈0.141
C: position=(1.0, -0.1, 0.0) displacement=(0.015, 0.015, 0.0) distance=0.10
```

**Step 1 — Compute weights:**
```
wA = 1 / 0.20  = 5.0
wB = 1 / 0.141 ≈ 7.09
wC = 1 / 0.10  = 10.0
Σw = 22.09
```

**Step 2 — Weighted average (x-component):**
```
avg_x = (5.0 × 0.01 + 7.09 × 0.02 + 10.0 × 0.015) / 22.09
      = (0.050 + 0.142 + 0.150) / 22.09
      = 0.342 / 22.09
      ≈ 0.0155
```

Vertex C is closest (distance 0.1, weight 10.0) and contributes the most. Vertex A is farthest (distance 0.2, weight 5.0) and contributes the least.

---

## Proximity falloff curves

**Where:** `state._compute_proximity_weights()`, `state.PROXIMITY_CURVES`

Proximity falloff reduces the fit displacement for vertices farther from the body. Given a vertex at distance `d` from the body surface, with `start` and `end` thresholds:

- `d ≤ start` → weight = 1.0 (full fit pull)
- `d ≥ end` → weight = 0.0 (no fit pull)
- `start < d < end` → weight is determined by the curve function applied to `t`:

```
t = (d - start) / (end - start)     t ∈ [0, 1]
```

The four curve functions:

| Curve | Formula | Behavior |
|-------|---------|----------|
| LINEAR | `w = 1 - t` | Straight diagonal ramp |
| SMOOTH | `s = 1 - t; w = s² × (3 - 2s)` | Ease-in/ease-out S-curve (Hermite smoothstep) |
| SHARP | `w = (1 - t)²` | Fast falloff near the start, slow near the end |
| ROOT | `w = √(1 - t)` | Slow falloff, stays near full effect for most of the range |

**Worked example:**

Settings: `start = 0.01m`, `end = 0.05m`, curve = `SMOOTH`.

For a vertex at distance `d = 0.03m`:

```
t = (0.03 - 0.01) / (0.05 - 0.01) = 0.02 / 0.04 = 0.5
s = 1 - 0.5 = 0.5
w = 0.5² × (3 - 2 × 0.5)
  = 0.25 × 2.0
  = 0.50
```

The vertex receives 50% of the full displacement. At `d = 0.02m`:

```
t = (0.02 - 0.01) / 0.04 = 0.25
s = 0.75
w = 0.75² × (3 - 2 × 0.75)
  = 0.5625 × 1.5
  = 0.84375
```

Nearly full effect — the SMOOTH curve eases in gently.

**Curve comparison at t = 0.5:**

| Curve | Weight at t=0.5 | Character |
|-------|----------------|-----------|
| LINEAR | 0.50 | Even transition |
| SMOOTH | 0.50 | S-curve, same at midpoint but gentler at edges |
| SHARP | 0.25 | Drops quickly |
| ROOT | 0.71 | Stays high longer |

**Per-group proximity:** When per-group tuning is enabled, each vertex group can have its own Start/End/Curve settings. Vertices not covered by any proximity group receive weight 1.0 (no falloff). When a vertex belongs to multiple groups, the last group in the list wins.

---

## Adaptive displacement smoothing

**Where:** `state._apply_disp_smoothing()`

The smoother detects sharp creases (e.g. crotch, armpits) and blends displacement toward the local average, leaving smooth areas untouched.

**Algorithm (per pass):**

1. **Gradient computation:** For each fitted vertex, compute the maximum Euclidean distance between its displacement and the displacement of each edge neighbor.
2. **Threshold:** `threshold = max(median_gradient × thresh_mult, 0.0001)`. The median is robust against outliers.
3. **Blend factor:** If `gradient ≤ threshold`: `blend = ds_min`. Otherwise: `blend = ds_min + (ds_max - ds_min) × clamp((gradient - threshold) / threshold, 0, 1)`.
4. **Blend:** `new_disp = old_disp × (1 - blend) + neighbor_avg × blend`.

**Implementation details:**

The numpy implementation pre-builds COO (Coordinate) edge index arrays, computes norms in batch, and scatters to both endpoints using `np.maximum.at` (required because a vertex with degree > 1 appears multiple times, and vectorized assignment would only keep the last write). A double-buffer ping-pong avoids per-pass array allocation.

**Worked example — one pass on a row of 5 vertices:**

Vertices v0–v4 in a line, displacements (x-axis only):

```
d0=0.10  d1=0.11  d2=2.50  d3=0.12  d4=0.10
```

Vertex v2 is at a crease — much larger displacement than neighbors.

**Step 1 — Gradient (max diff to neighbors):**
```
g0 = |0.10 - 0.11| = 0.01
g1 = max(0.01, |0.11 - 2.50|) = max(0.01, 2.39) = 2.39
g2 = max(|2.50 - 0.11|, |2.50 - 0.12|) = max(2.39, 2.38) = 2.39
g3 = max(|0.12 - 2.50|, |0.12 - 0.10|) = max(2.38, 0.02) = 2.38
g4 = |0.10 - 0.12| = 0.02
```

**Step 2 — Median and threshold:**
```
Sorted: [0.01, 0.02, 2.38, 2.39, 2.39]
Median = 2.38
Threshold = 2.38 × 2.0 = 4.76   (using default thresh_mult=2.0)
```

**Step 3 — Blend factors:**

All gradients are below 4.76, so every vertex blends at `ds_min = 0.05` (barely).

This seems counterintuitive — v2 has a giant displacement but only 5% blend? That is the point. The first pass uses the full field including the spike. The median is dominated by the crease vertices. After several passes, the spike gradually diffuses: each pass re-computes the gradient on the smoothed values from the previous pass. As the spike shrinks, the median drops, the threshold drops, and blend strength increases. With 15 passes (default), the crease resolves gradually rather than being flattened in one harsh step.

**Why median instead of mean?** The mean is easily skewed by outliers. One sharp spike raises the mean and sets the threshold too high, preventing smoothing where it is needed. The median is stable even when 10% of vertices are at a crease.

---

## Offset fine-tuning

**Where:** `pipeline._efit_apply_offset_tuning()`, `preview._efit_preview_update()`

Each offset group has an **Influence** value (0–1000%). The formula:

```
mult_delta = influence / 100 - 1.0
adjustment = body_normal × base_offset × mult_delta × vg_weight
```

| Influence | `mult_delta` | Effect |
|-----------|-------------|--------|
| 0% | -1.0 | Vertex pulled flush to body (gap removed) |
| 50% | -0.5 | Gap halved |
| 100% | 0.0 | No change (neutral) |
| 150% | +0.5 | Gap is 1.5× |
| 200% | +1.0 | Gap doubled |
| 500% | +4.0 | Gap is 5× the base offset |

**Worked example:**

`base_offset = 0.01` (1 cm gap), `influence = 50`, body normal at the vertex = `(0, 0, 1)`.

```
mult_delta = 50 / 100 - 1.0 = -0.5
```

For a vertex with full weight in the group (`w = 1.0`):
```
adjustment = (0, 0, 1) × 0.01 × (-0.5) × 1.0 = (0, 0, -0.005)
```

The vertex moves 0.005 units closer to the body — half the gap is removed.

For a vertex at the edge of the group (`w = 0.4`):
```
adjustment = (0, 0, 1) × 0.01 × (-0.5) × 0.4 = (0, 0, -0.002)
```

Only 40% of the adjustment is applied, creating a smooth transition at group boundaries.

---

## Preserve group follow

**Where:** `pipeline._efit_apply_preserve_follow()`, `preview._efit_preview_update()`

After all fitted vertices are placed, preserved vertices are moved to gently follow nearby fitted areas, preventing a hard seam at the preserve boundary.

**Algorithm:**

1. Build a KDTree of fitted vertices in rest-pose space (not deformed space — this keeps the tree stable across slider changes).
2. For each preserved vertex, find the K nearest fitted vertices.
3. Compute an inverse-distance weighted average of their displacements.
4. Apply scaled by `follow_strength`.

**Formula:**

```
for each preserved vertex vi:
    for each of K nearest fitted neighbors ni:
        disp_ni = current_pos[ni] - rest_pos[ni]     # how far the neighbor moved
        w_ni    = 1 / max(distance_to_ni, 0.0001)    # inverse distance weight
    avg_disp = Σ(w × disp) / Σ(w)
    new_pos  = rest_pos[vi] + avg_disp × follow_strength
```

**Worked example:**

A preserved vertex at rest-pose `(1.0, 0.0, 0.0)`, `follow_neighbors = 3`, `follow_strength = 1.0`.

The 3 nearest fitted vertices in rest-pose space:

```
v10: rest=(0.9, 0.0, 0.0)  dist=0.10  displacement=(0.05, 0.02, 0.0)
v11: rest=(1.0, 0.1, 0.0)  dist=0.10  displacement=(0.05, 0.01, 0.0)
v12: rest=(1.2, 0.0, 0.0)  dist=0.20  displacement=(0.04, 0.02, 0.0)
```

**Step 1 — Weights:**
```
w10 = 1/0.10 = 10.0
w11 = 1/0.10 = 10.0
w12 = 1/0.20 = 5.0
Σw = 25.0
```

**Step 2 — Weighted average displacement (x-component):**
```
avg_x = (10.0 × 0.05 + 10.0 × 0.05 + 5.0 × 0.04) / 25.0
      = (0.50 + 0.50 + 0.20) / 25.0
      = 0.048
```

**Step 3 — Apply:**
```
new_pos_x = 1.0 + 0.048 × 1.0 = 1.048
```

With `follow_strength = 0.5`, the preserved vertex would only move half as far (1.024).

**Why rest-pose positions for KDTree insertion?** If deformed positions were used, the KDTree would need to be rebuilt every slider change (because fitted vertices move). Using rest-pose positions means the tree is built once and cached — the spatial relationship between vertices stays constant.
