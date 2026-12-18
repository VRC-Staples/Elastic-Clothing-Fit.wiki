# Calculate one fit by hand

> The code examples linked to [`8703a75`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/8703a75f6d1c2428a0319d0dfc844d065dfcd23d) describe that Classic snapshot. See [the nightly guide](Home#curious-about-the-code) for current code paths.

A cuff still moves at Fit Amount `0`. A preserved zipper ignores that same movement. Both results can be correct. The cuff gets an extra group offset. Preserve-follow uses the movement **before** that offset <sup>[deformation.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L303)</sup>.

Work along one axis first. A position tells you where a vertex is. A displacement tells you how far to move it, with a sign for direction. The code does the same arithmetic on `x`, `y` and `z` in clothing coordinates <sup>[pipeline.py:228](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L228-L245) · [deformation.py:1](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L1-L8)</sup>.

These calculations end at the Classic candidate. In the dev build, [Minimum Gap](Constrained-Fit#choose-a-control) can also move a vertex at zero Fit Amount. See [what Lean proves for a plane](Constrained-Fit#what-the-checks-establish) before applying that reasoning to a curved body.

## What happens in what order?

`PreparedFit.evaluate` takes the proposed movement from [surface transfer](Fitting-Pipeline#how-surface-transfer-works). It starts from the original jacket every time. The two branches below explain why changing group Influence cannot pull the zipper along <sup>[deformation.py:258](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L258-L303)</sup>.

```mermaid
flowchart TD
    A[Transferred displacement] --> B[Add the change in global Offset]
    B --> C[Smooth across fitted edges]
    C --> D[Scale by Fit Amount and falloff]
    D --> E[Add to original fitted positions]
    E --> F[Add group offsets to fitted vertices]
    E --> G[Compute movement from the original fitted positions]
    G --> H[Move eligible preserved vertices]
    F --> I[Result before Blender modifiers]
    H --> I
    J[Original frozen positions] --> I
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/deformation.py:107-115, elastic_fit/deformation.py:258-303 -->

### A four-vertex example

`check_deformation` builds a small numerical case with two fitted vertices, one follow target and one untouched vertex. This tests the calculator directly. The UI does not combine Preserve Group and exclusive mode. All four vertices start at `z = 0` <sup>[check_fit_contracts.py:25](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_fit_contracts.py#L25-L74) · [pipeline.py:135](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L135-L171)</sup>.

Choose one pass with a half blend, Fit Amount `0.5`, falloff weights `[1, 0.25]` and two neighbors. Keep global Offset at its initial `0.25`. Give the left fitted point a group weight of `1` and Influence `200%`. Follow Strength is `1`.

| Step | Left fitted point | Right fitted point | Why |
|---|---:|---:|---|
| Raw movement along `z` | 2 | 4 | The test supplies these two rows. |
| Smooth once | 3 | 3 | Each takes half its own movement and half its neighbor’s. |
| Multiply by Fit Amount | 1.5 | 1.5 | `3 × 0.5` |
| Multiply by falloff | 1.5 | 0.375 | The right point keeps one quarter. |
| Add group offset | 1.75 | 0.375 | Only the left fitted point gains `0.25`. |

The preserved point is one unit from the left and three from the right. It takes three shares from the left and one from the right. Its final height is `(3 × 1.5 + 0.375) / 4 = 1.21875`. The untouched vertex stays at zero, even though the test connects it to a fitted neighbor <sup>[check_fit_contracts.py:34](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_fit_contracts.py#L34-L74)</sup>.

Here is how the test computes the expected numbers independently of `evaluate`. `order` lets the test change the vertex numbers without changing their roles <sup>[check_fit_contracts.py:58](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_fit_contracts.py#L58-L74)</sup>.

```python
left, right = (3.0, 3.0) if smooth else (2.0, 4.0)
left *= amount
right *= amount * (0.25 if proximity else 1.0)
# The preserved vertex is 1 unit from the left and 3 from the right.
follow = left if neighbors == 1 else (3 * left + right) / 4
expected = before.copy()
expected[list(order), 2] = [left + (0.25 if influence == 200 else 0.0), right, follow, 0]
```

**Predict:** Change only Fit Amount to `0`. **Answer:** The four heights in role order are `[0.25, 0, 0, 0]`. If you see `0.0625` or another nonzero value on the preserved point, inspect which positions enter `_apply_follow`. It receives `fitted_positions`, not the final fitted rows from `coordinates` <sup>[deformation.py:282](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L282-L303)</sup>.

## Proximity falloff curves

Falloff is a weight that reduces movement with distance. `PreparedFit.proximity_for` chooses one of two arrays. `_efit_transfer_displacements` measures both against the actual body, even with Hull Fit. Neither mode measures the current slider result <sup>[pipeline.py:63](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L63-L74) · [L319](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L319-L332) · [deformation.py:198](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L198-L203)</sup>.

Suppose a cuff starts `0.060` above a flat surface. The full wrap moves it `0.040` inward. Set Start Distance to `0.010` and End Distance to `0.030`. Ignore smoothing and offset changes.

| Mode | Stored gap | Consequence | Source |
|---|---:|---|---|
| Pre-Fit | `0.060` | Beyond End, so the direct movement is zero. | `body_distances` [pipeline.py:322](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L322-L332) |
| Post Shrinkwrap | `0.060 − 0.040 = 0.020` | Halfway between Start and End, before smoothing or Fit Amount. | `post_wrap_distances` [pipeline.py:322](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L322-L332) |

`compute_proximity_weights` gives full weight at or below Start and zero at or above End. Between the endpoints, `t` is the fraction of the interval that the gap covers. Set `s = 1 − t`. For this cuff, `t = s = 0.5` <sup>[deformation.py:118](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L118-L131)</sup>.

| Curve | Weight formula | Weight at `t = 0.25` | Weight at `t = 0.5` | Inward movement at midpoint and Fit Amount `0.75` |
|---|---|---:|---:|---:|
| Linear | `s` | 0.75 | 0.5 | 0.015 |
| Smooth | `s² × (3 − 2s)` | 0.84375 | 0.5 | 0.015 |
| Sharp | `s²` | 0.5625 | 0.25 | 0.0075 |
| Root | `√s` | ≈ 0.8660 | ≈ 0.7071 | ≈ 0.0212 |

For Linear, `0.040 × 0.75 × 0.5 = 0.015`. The new gap is `0.060 − 0.015 = 0.045`. This exceeds End, but the next calculation still uses `0.020` for Post Shrinkwrap. The weight scales the movement, not the starting position <sup>[deformation.py:198](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L198-L203) · [L271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L278) · [test_deformation.py:191](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L191-L211)</sup>.

### When groups overlap

```mermaid
flowchart TD
    A{Falloff enabled with distances?} -->|No| B[No falloff multiplier]
    A -->|Yes| C{Tune Per Group and a nonempty list?}
    C -->|No| D[Use the global rule]
    C -->|Yes| E[Start every fitted row at weight 1]
    E --> F[Replace positive members in list order]
    F --> G[Last matching entry wins]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/state.py:62-112, tests/test_deformation.py:257-282 -->

`_compute_proximity_group_weights` uses positive membership as a yes-or-no test. A weight of `0.01` still selects the whole rule. Unlisted fitted points keep weight `1`. A list with only blank or missing names also leaves all weights at `1`. An empty list uses the global rule instead <sup>[state.py:62](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L62-L112)</sup>.

In the sparse group test, vertex 2 belongs to A and B. At the midpoint, A uses Sharp and B uses Linear. Its direct movement before falloff is `8 × 0.5 = 4`. With B last it moves `2`. With A last it moves `1` <sup>[test_deformation.py:213](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L213-L266)</sup>.

Tune Per Group alone has no update callback. Change Fit Amount and return it to its previous value to evaluate the new choice. For edits to the actual vertex memberships, start a fresh fit. The [cache key](Pipeline-Module#search-selection-and-reuse) does not track individual weight edits <sup>[properties.py:493](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L493-L553) · [state.py:90](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L90-L112)</sup>.

## Offset fine-tuning

A normal points perpendicular to a surface. The calculator uses the outward body normal at the original position. Treat outward as positive. Start with a flat surface, no smoothing, full Fit Amount and no falloff <sup>[pipeline.py:246](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L246-L259) · [L319](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L319-L332)</sup>.

| Adjustment | Formula along the normal | Example | Source |
|---|---|---|---|
| Global Offset | `current − initial` | `0.006 − 0.004 = +0.002` | `evaluate` before smoothing [deformation.py:262](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L262-L267) |
| Extra group offset | `initial × (Influence / 100 − 1) × member weight` | `0.004 × (1.50 − 1) × 0.5 = +0.001` | `evaluate` after direct movement [deformation.py:282](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L282-L293) |

Together they add `0.003` outward relative to the original wrap. If Fit Amount drops to `0.5`, the global change contributes `0.001` instead. The group still contributes `0.001`. Compare each result with the same Fit Amount before you changed the offsets <sup>[deformation.py:258](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L258-L293)</sup>.

Group adjustments add together. At `100%` Influence the extra is zero. At `0%`, the group subtracts its weighted share of the initial Offset. If the initial Offset was zero, no group adjustment can change the result. In exclusive mode, edit Influence in Groups to Fit, not Offset Fine Tuning <sup>[deformation.py:282](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L282-L293) · [panels.py:295](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L295-L315) · [test_deformation.py:130](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L130-L149)</sup>.

## Preserve group follow

Preserve-follow moves a preserved vertex with nearby fitted vertices. It uses their **original** positions to choose neighbors. The search returns [fitted rows](Pipeline-Module#how-the-rows-stay-aligned). An edge between the points is not required <sup>[deformation.py:93](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L93-L115) · [test_deformation.py:39](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L39-L70)</sup>.

```mermaid
%%{init: {"theme":"base","themeVariables":{"actorBkg":"#2d333b","actorBorder":"#6d5dfc","actorTextColor":"#e6edf3","actorLineColor":"#8b949e","signalColor":"#8b949e","signalTextColor":"#e6edf3","background":"#161b22"}}}%%
sequenceDiagram
    autonumber
    participant Z as Preserved zipper point
    participant N as Neighbor search
    participant M as Fitted movement before group offsets
    Z->>N: Find two neighbors at original positions
    N-->>Z: Distances 0.010 and 0.030
    Z->>M: Read the two fitted rows
    M-->>Z: Inward movements 0.004 and 0.008
    Z->>Z: Average to 0.005 and apply strength 0.5
```
<!-- Sources: elastic_fit/deformation.py:38-90, elastic_fit/deformation.py:107-115, tests/test_deformation.py:39-70 -->

The closer neighbor has three times the weight. The average is `(3 × 0.004 + 0.008) / 4 = 0.005` inward. At Follow Strength `0.5`, the zipper moves `0.0025`. A group offset on the cloth does not enter the average. A global Offset change can enter it <sup>[deformation.py:258](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L258-L303) · [suite_fit_pipeline.py:432](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_fit_pipeline.py#L432-L462)</sup>.

## How the suggested movement is calculated

The preceding examples start with a known displacement. If that number is already wrong, inspect the proxy first. If the number changes unexpectedly between `adjusted` and `smoothed`, inspect the fitted edges <sup>[pipeline.py:319](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L319-L332) · [deformation.py:258](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L258-L267)</sup>.

### Subdivision level calculation

`_prepare_clothing_proxy` counts `max(0, corners − 2)` triangles per face. `_calc_subdivisions` estimates fourfold growth per level for a mesh of four-sided faces. With 20,000 triangles and a target of 100,000, the ratio is 5. Rounding `log₄(5)` selects one level, about 80,000 triangles. Two levels would give about 320,000. Proxy Resolution is a target, not a minimum <sup>[pipeline.py:85](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L85-L110) · [state.py:21](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L21-L33)</sup>.

### Exact matches and weighted averages

When the original positions match the first proxy positions in order and every fitted vertex belongs to a face, each takes its own `after − before`. A corner at height `0.02` that lands at zero gets `−0.02`, even if a nearby corner moves farther <sup>[pipeline.py:262](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L262-L282) · [suite_proxy_hull.py:309](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proxy_hull.py#L309-L339)</sup>.

Otherwise `_proxy_displacements` finds the nearest face before the wrap. An exact corner supplies its own movement. For other positions the code weights each corner by inverse distance. At distances `0.01`, `0.02`, `0.02`, the weights are `100`, `50`, `50`. If only the first corner moves by `0.008`, the result is `100 × 0.008 / 200 = 0.004`. A corner closer to preserved fabric contributes zero movement but still counts in the denominator <sup>[pipeline.py:210](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L210-L225) · [L283](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L283-L316)</sup>.

### Adaptive displacement smoothing

`PreparedFit._smooth` averages **movement**, not position, across fitted edges. A point that moves `0.010` inward has neighbors that average `0.004` inward. With a blend of `0.25`, one pass gives `0.75 × 0.010 + 0.25 × 0.004 = 0.0085`. Each pass reads the preceding pass. An isolated point keeps its movement <sup>[deformation.py:217](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L217-L244)</sup>.

To choose the blend, the code finds the largest difference in movement across the edges at each fitted point. It uses the length of the difference vector. Isolated points contribute zero. Suppose the median is `0.002` and Gradient Threshold is `2`. The threshold is `0.004`. A difference of `0.006` lies halfway from that threshold to twice the threshold. The blend is halfway between Min Smooth Blend and Max Smooth Blend <sup>[deformation.py:223](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L223-L244)</sup>.

## Formulas and edge cases

| If you see… | Inspect this rule | Source |
|---|---|---|
| A reversed or zero falloff interval | `compute_proximity_weights` uses `t = clip((distance − Start) / max(End − Start, 0.0001), 0, 1)`. The Start test wins if both endpoint tests apply. | [deformation.py:118](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L118-L131) · [test_deformation.py:295](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L295-L305) |
| A very near neighbor | Transfer uses `1 / max(distance, 0.00001)` after the exact match test. Follow uses `1 / max(distance, 0.0001)` and caps the count at the fitted population. | `_proxy_displacements` [pipeline.py:299](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/pipeline.py#L299-L316) and `_PreserveFollow.apply` [deformation.py:38](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L38-L115) |
| Tiny movement disappears | Follow skips the average if `abs(dx) + abs(dy) + abs(dz) < 1e-7` before strength. Group offsets skip `abs(Influence / 100 − 1) < 0.0001`. | `_MathutilsFollow.apply`, `_BatchFollow.apply` [deformation.py:59](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L59-L90) and `evaluate` [deformation.py:282](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L282-L293) |
| Smoothing on a nearly flat patch | `_smooth` uses `max(median × Gradient Threshold, 0.0001)`. It uses Min up to that value, then interpolates linearly to Max at twice that value. | [deformation.py:223](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L223-L244) |
| A different first fit at high precision | `evaluate(initial_fit=True)` rounds fitted positions through `float32` before and after group offsets. Live calculation skips both conversions. Follow reads the positions before group offsets. | [deformation.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/deformation.py#L271-L303) · [test_deformation.py:151](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L151-L169) |
| No new proxy triangles | `_calc_subdivisions` returns zero at or above target. Below target it returns at least one level. A nonpositive input count returns one. | [state.py:21](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/state.py#L21-L33) |

## Examples in the tests

From the repository root with NumPy and pytest installed, run the curve cases:

```sh
python -m pytest tests/test_deformation.py::test_proximity_endpoints_and_midpoint_have_independent_curve_expectations
```

**Exercise:** Suppose a change accidentally makes Smooth use Linear. Would a midpoint test catch it? **Answer:** No. Both return `0.5`. The quarter-point case expects `0.84375`, not `0.75`. Keep that independent expected number when you change a curve <sup>[test_deformation.py:191](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L191-L202)</sup>.

For overlapping groups, compare `test_overlapping_offsets_accumulate_and_neutral_influence_changes_nothing` with `test_proximity_groups_follow_sparse_rows_and_last_group_wins`. For a mismatch between the first fit and Preview, compare `test_initial_fit_preserves_float32_mesh_boundaries` with Blender’s `check_falloff_modes` <sup>[test_deformation.py:130](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L130-L169) · [L257](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/test_deformation.py#L257-L266) · [suite_proximity.py:392](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_proximity.py#L392-L450)</sup>.

## Related pages

- [Fitting Pipeline](Fitting-Pipeline): identify the surface that supplies the movement.
- [Pipeline Module](Pipeline-Module): match each weight and normal to a vertex.
- [Properties](Properties): look up slider ranges and defaults.
- [Live Preview](Live-Preview): distinguish calculated coordinates from visible Blender effects.
