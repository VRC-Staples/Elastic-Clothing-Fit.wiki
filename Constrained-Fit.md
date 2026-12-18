# Fix clipping without flattening the garment

The jacket fits at the shoulders, but a sleeve clips after smoothing. In the [nightly build](https://github.com/VRC-Staples/Elastic-Clothing-Fit/releases/tag/nightly), choose **Constrained** to correct the gap after smoothing. Keep **Classic**, the default, as a baseline. This is a fit for one pose, not a cloth simulation.

## Start with a copy

1. Save a separate working file. Use two visible meshes in the same fitting pose. The garment must have its own mesh data. The body needs a closed surface, outward normals and no intersecting shells. An open body can still be a Classic target, but it cannot tell the clearance check what is inside.
2. In Object Mode, open **N → .Staples. ECF → Fit**. Choose **Body** and **Clothing**. If the solver choice is missing, [check the installed build](First-Fit#install-and-find-the-panel).
3. Select **Constrained** and run **Check Pose** for a baseline. If the garment has shape keys, stop before **Fit Clothing**. Do not delete keys to make Fit available. For a pose-specific problem, see [Correct a pose on a duplicate](Constrained-Fit#correct-a-pose-on-a-duplicate).
4. Choose the smallest gap the design requires. Start without optional groups. Click **Fit Clothing**. Inspect the sleeve, shoulders and openings from the same angles as before. Keep the body still.
5. **Cancel** if the cut changed. Otherwise **Apply**, run **Check Pose** again and save a new file. Apply rechecks the actual evaluated meshes, including armature deformation. If it refuses, the Preview can still be live. [Recover before retrying](Constrained-Fit#when-the-last-good-shape-stays-on-screen).

See [`_full_tab`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/panels.py#L426-L460) for the controls, [`Surface`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/clearance.py#L88-L114) for the body requirements and [`apply`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_session.py#L350-L384) for the final validation.

## Choose a control

**Offset** changes the wrap target. **Minimum Gap** sets a lower bound for the repair, in world units. Even at **Fit Amount = 0**, an embedded panel can move. Use **Cancel**, not a zero slider, to restore the starting coordinates.

| What needs to change? | Control and timing | Source |
|---|---|---|
| The whole garment needs more space | Adjust **Minimum Gap** during Preview. Check the scene scale before reading a distance as millimeters. | [`EFitProperties`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/properties.py#L308-L338) |
| Only the collar needs a different gap | Choose **Gap Group** before Fit. Tune **Region Gap** live. It replaces the global value inside the region. A triangle across the boundary uses the larger gap. | [`Constraints._margins`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/constraints.py#L109-L117) |
| A split seam opens | Before Fit, put both vertices at each identical position in **Seam Pairs**. Each position needs exactly two members. Match the weights if the pose pulls them apart. | [`_links`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/constraints.py#L14-L26) and [pose validation](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/constraints.py#L99-L107) |
| A badge bends | Select one **Rigid Group** before Fit. It moves without rotation. Keep it separate from seam vertices. For multiple pieces that can turn independently, [use Classic details](Avatar-Tools#keep-a-bow-from-flattening). | [`Constraints._repair`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/constraints.py#L117-L129) |
| The repair stretches a patch | Adjust **Max Edge Change** during Preview. This percentage limits edge length changes from the smoothed pose, including seam and rigid adjustments. | [`refine`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/constraints.py#L129-L141) and [`check_deformation`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/clearance.py#L222-L229) |

Any positive group weight counts as membership. To change the solver or group selection, cancel and start again. See [`group_indices`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_groups.py#L18-L29) and [`_full_tab`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/panels.py#L426-L460).

## Where the two paths diverge

Both paths start from [the same prepared measurements](Pipeline-Module). Only unrestricted Classic uses live smoothing modifiers. Constrained smooths before repair because another smoothing pass could push the sleeve back through the arm. See [`strategy_for`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_strategy.py#L8-L51) and [`Constraints.refine`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/constraints.py#L128-L141).

```mermaid
flowchart TD
    A[Evaluate from the starting coordinates] --> B{Solver}
    B -->|Classic| C[Write positions and show smoothing modifiers]
    B -->|Full Classic without rigid details| C[Write positions and show smoothing modifiers]
    B -->|Constrained| E[Smooth a temporary mesh]
    E --> F[Respect fixed vertices and linked groups]
    F --> G[Repair against the starting body surface]
    G --> H[Write the corrected positions]
    H --> I[Check evaluated surfaces on Apply]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/fit_strategy.py:8-51, elastic_fit/constraints.py:117-151, elastic_fit/fit_session.py:350-384 -->

Constrained also changes [Preserve-follow](Pipeline-Module). [`_EdgeFollow._neighbors`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/constraints.py#L29-L88) measures paths along garment edges and explicit seam pairs. A disconnected lining does not follow a badge just because the meshes are close together. See the [neighbor example](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/blender_suites/check_regions.py#L111-L124).

## When the last good shape stays on screen

If a slider requests an impossible gap, the mesh can still show the **previous** successful result. The failed repair records an error before the mesh write. Apply checks that error. Return to a feasible value or cancel. If the body moved, restore the fitting pose. If a fixed panel already intersects the body, resolve the placement or group choice before another fit.

```mermaid
stateDiagram-v2
    [*] --> Preview : First fit succeeds
    Preview --> Blocked : Repair fails
    Blocked --> Preview : Valid slider change
    Blocked --> Blocked : Apply refused
    Preview --> Preview : Evaluated gap fails on Apply
    Preview --> Kept : Apply succeeds
    Blocked --> Restored : Cancel
    Preview --> Restored : Cancel
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
```
<!-- Sources: elastic_fit/fit_session.py:66-115, elastic_fit/fit_session.py:350-384, tests/blender_suites/check_regions.py:226-265 -->

**Try predicting the failure.** In [`check_locked`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/blender_suites/check_regions.py#L226-L265), one panel is fixed at 4 mm. A 6 mm minimum cannot work. The test checks that the last good coordinates survive, Apply refuses, and restoring 1 mm allows Apply. Those distances belong to this fixture, not your outfit.

## Read Check Pose

Outside Preview, select **Constrained** to reveal **Check Pose** in Object or Pose Mode. It examines the current evaluated body and clothing, not every animation frame. Both pose tools use **Minimum Gap** alone. They do not replay the regional, seam, rigid or edge rules. A lower global gap can miss a stricter collar requirement. A higher one can flag a deliberately closer collar.

| Readout | What to investigate | Source |
|---|---|---|
| Clipping or touching (`contact`) | Clothing triangles flagged at zero margin. This count does not measure depth. | [`Surface.check`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/clearance.py#L146-L154) |
| Below clearance only (`near`) | Additional triangles flagged at the requested margin. Do not count contact twice. | [`_diagnose`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/pose_check.py#L49-L72) |
| Vertices without deform weights (`missing`) | Look for positive weights on matching deform bones. Armature masks can exclude a vertex. An absent count does not mean zero. | [`_missing_weights`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/pose_check.py#L21-L47) |
| Rig warnings (`symptoms`) | Inspect the active Armature modifiers, their targets and envelope settings before reshaping the garment. | [`_diagnose`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/pose_check.py#L49-L72) |

## Correct a pose on a duplicate

If the rest fit works but a bent elbow clips, check binding and weights first. For a remaining local shape problem, choose **Create Corrective Copy** at that pose. Only Armature modifiers may be active on the garment. Existing shape keys must be relative, with **Show Only Shape Key** off. An already clear garment needs no corrective.

1. Find the new object and key named in Blender's message. Compare the **duplicate** at key value `1` and `0`, with the original out of the way.
2. Select the duplicate as **Clothing** before checking it. The original remains the selected fit target after creation.
3. Test another pose. The operation sets a key value. It does not decide when an animation should activate that key.

[`_corrective`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/pose_check.py#L75-L114) compares the evaluated copy with the target before keeping it. See the [Blender corrective cases](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/blender_suites/check_pose.py#L305-L333) for checks on the copy and original.

## What the checks establish

A triangle can span a bump even if all its corners clear the body. [`triangle_lower_bound`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/lean/Clearance.lean#L20-L46) covers one fixed plane in exact arithmetic. It does not prove that a curved mesh is clear. [The Blender fixture](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/blender_suites/check_clearance.py#L27-L63) builds a bump. [`Surface.check`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/clearance.py#L146-L154) tests triangles and inside points. It can flag close pairs conservatively. It does not test self-contact, another garment, motion between frames or a Unity import.

## Related pages

[Prepare an avatar](Avatar-Tools) · [Classic Preview and recovery](Live-Preview) · [Run the regional and pose checks](Dev-CLI#run-a-generated-fit)
