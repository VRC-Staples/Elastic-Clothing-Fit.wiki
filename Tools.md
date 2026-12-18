# Tools: split a cuff and change its skeleton

> The code examples linked to [`8703a75`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/tree/8703a75f6d1c2428a0319d0dfc844d065dfcd23d) describe that Classic snapshot. See [the nightly guide](Home#curious-about-the-code) for current code paths.

A jacket can look right after a join but still have an open seam. It can also stay in place after a skeleton change but stop bending at the wrist. Test those results separately. You do not need these tools for a [first fit](First-Fit). <sup>[mesh_ops.py:120](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L120-L135) · [armature_ops.py:143](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L143-L165)</sup>

Work on a separate `.blend` copy. Finish [Preview](Live-Preview) with Apply or Cancel to unlock the tabs. If you want the original coordinates, use Remove Fit before a split or join. A Saved fit belongs to a specific mesh. Even if the vertex count matches, `restore_coordinates` can reject changed connections or vertex order. <sup>[panels.py:455](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L455-L493) · [saved_fit.py:149](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/saved_fit.py#L149-L189)</sup>

Start in Object Mode. Keep a 3D Viewport open in the first Blender window. `_get_view3d_context` looks there for Split and Join. The active object is the main object in your selection. These tools do not read the Clothing field. <sup>[mesh_ops.py:5](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L5-L12) · [L39](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L39-L56) · [L101](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L101-L121)</sup>

For [avatar import, saving a fit as a slider, triangle reduction and export](Avatar-Tools), use the nightly build. Those controls share the [Tools tab](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/panels.py#L301-L308) with the mesh operations below.

## Mesh Split

A mesh consists of points called vertices, edges and faces. A vertex group names a set of vertices. Select only the jacket. Open Tools → Mesh Split and choose Split By. <sup>[panels.py:271](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L271-L292)</sup>

| Method | What to expect | Source |
|---|---|---|
| Loose Parts | One object per disconnected piece. Each loose zipper tooth can become an object. | [properties.py:270](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L270-L280) · [suite_mesh_tools.py:60](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_mesh_tools.py#L60-L84) |
| By Material | Faces with the same material slot stay together, even if other faces separate them. | [mesh_ops.py:75](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L75-L79) · [check_geometry_tools.py:38](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_geometry_tools.py#L38-L64) |
| By Vertex Group | Enter `Cuff` in Group. Split Mesh separates the selection that Blender makes from that group. | [mesh_ops.py:60](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L60-L73) |

An [operator](Operators) is a command Blender can run. `poll` decides whether Blender can offer the command. `execute` does the work. In `EFIT_OT_mesh_split`, an empty name fails `poll`. A misspelled name passes `poll` but fails the lookup in `execute`. <sup>[mesh_ops.py:38](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L38-L65)</sup>

```mermaid
flowchart LR
    A[Active mesh and group mode] --> B{Nonblank name?}
    B -->|No| C[Disable button]
    B -->|Yes| D{Viewport and group found?}
    D -->|No| E[Report error and cancel]
    D -->|Yes| F[Select group in Edit Mode]
    F --> G[Separate and return to Object Mode]
    G --> H{Blender reports success?}
    H -->|No| I[Warn and return FINISHED]
    H -->|Yes| J[Return FINISHED]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/mesh_ops.py:38-73, elastic_fit/mesh_ops.py:87-91 -->

After Split Mesh, inspect both objects in the Outliner, Blender’s object list. `{"FINISHED"}` alone does not prove that Blender made a new object. If you see `Split produced no result`, inspect the group membership before you retry. <sup>[mesh_ops.py:67](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L67-L91)</sup>

### Which side keeps the shared edge?

Step 4 of the mesh suite builds two adjacent four-sided faces. These are the face indices and group assignment from the test. Each number identifies a vertex in the original mesh. <sup>[suite_mesh_tools.py:149](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_mesh_tools.py#L149-L171)</sup>

```python
# The faces passed to mesh_data.from_pydata:
[(0, 1, 2, 3), (1, 4, 5, 2)]
# The group used for the split:
vg.add([0, 1, 2, 3], 1.0, "ADD")
```

Predict the result. Vertices `1` and `2` belong to the group. Does the original lose its second face?

No. The new object gets the first face. The original keeps the second face, including the edge at `x = 1`. The test compares corner positions on both sides. Local vertex numbers can differ between objects. A test that counts objects alone would miss a swapped face. <sup>[suite_mesh_tools.py:172](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_mesh_tools.py#L172-L195)</sup>

## Mesh Join

Inspect the cuff’s modifiers first. A modifier is a rule Blender applies to an object. `EFIT_OT_mesh_join` delegates to Blender’s Join command. It has no step to copy cuff modifiers to the jacket. <sup>[mesh_ops.py:94](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L94-L135)</sup>

1. Select the cuff, then the jacket last. Make sure that the jacket is active.
2. Leave the body unselected. Join needs at least two selected meshes and an active mesh.
3. Open Tools → Mesh Join. Leave Merge by Distance off for the first join.
4. Press Join Meshes. Inspect the wrist seam and the jacket’s modifiers. <sup>[panels.py:279](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/panels.py#L279-L292) · [mesh_ops.py:101](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L101-L135)</sup>

Joining makes one object. Welding combines nearby vertices. If `object.join()` fails, the operator cancels before welding. Otherwise, the optional `_merge_by_distance` step passes **all** vertices to Blender, not just those at the wrist: <sup>[mesh_ops.py:15](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L15-L24) · [L120](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/mesh_ops.py#L120-L135)</sup>

```python
bm = _bmesh.from_edit_mesh(obj.data)
_bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=threshold)
_bmesh.update_edit_mesh(obj.data)
```

Merge Distance defaults to `0.001` and accepts `0` to `0.1`. If you need a weld, try it on a fresh copy. Inspect both layers of the cuff and the zipper teeth for unintended connections. <sup>[properties.py:285](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L285-L298)</sup>

### Test what survives the join

| Question | Test and expected result | Source |
|---|---|---|
| Did a face move or change material? | `check_split_join` splits a three-face strip, then rejoins it without welding when it produces multiple objects. `face_signature` counts each combination of material name and world-space corners. The counts must match the input. | [check_geometry_tools.py:30](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_geometry_tools.py#L30-L72) |
| Did the seam weld? | In step 6 of the mesh suite, two triangles share two positions. With merging on at `0.001`, six vertices become four. Step 5 separately expects six vertices for two disjoint triangles without merging. | [suite_mesh_tools.py:210](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_mesh_tools.py#L210-L241) · [L253](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_mesh_tools.py#L253-L279) |

Try labels `(0, 1, 0)` on paper. How many objects should the material split produce? Two, not three. If the count matches but `split_faces != expected`, compare `expected - split_faces` and `split_faces - expected` in the test. Python’s `Counter` shows missing and extra faces separately. The signature does not test whether neighboring faces share vertices. <sup>[check_geometry_tools.py:30](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_geometry_tools.py#L30-L69) · [L189](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_geometry_tools.py#L189-L195)</sup>

## Armature Display

An armature is a skeleton made of bones. To see the wrist through the jacket, make the armature active. In Tools → Armature Display, set Display As to Stick. Turn on In Front and press Apply Display Settings. `EFIT_OT_armature_display` changes `obj.data.display_type` and `obj.show_in_front`. It does not move bones or attach clothing. <sup>[properties.py:227](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L227-L244) · [armature_ops.py:34](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L34-L51)</sup>

If the wrong skeleton changes, inspect `context.active_object` first. Step 3 of the armature suite uses two independent armatures. It sets the second to Octahedral with In Front off. The first must stay Wire with In Front on. <sup>[suite_armature_tools.py:204](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_armature_tools.py#L204-L245)</sup>

## Merge Armatures

A parent controls how a child follows an object. An Armature modifier tells Blender which skeleton bends a mesh. These are separate links. A jacket can have either, both or neither. <sup>[armature_ops.py:143](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L143-L165)</sup>

In Object Mode, set Base to the skeleton to keep. Set To Merge to the other skeleton, called the donor. The fields must name different armatures. If both fields are empty, `_on_show_merge_armatures` fills up to two in name order. Read the names before you continue. Selection does not decide which one survives. <sup>[properties.py:37](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L37-L49) · [L245](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L245-L268) · [armature_ops.py:54](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L54-L69)</sup>

| Merge Bones | Effect after a successful merge | Source |
|---|---|---|
| Off | Keep the donor and both sets of bones. Move direct mesh children to Base. | [armature_ops.py:154](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L154-L165) |
| On, the default | Add missing bones to Base, move direct mesh children, then delete the donor object. | [armature_ops.py:120](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L120-L153) · [properties.py:257](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L257-L267) |

Before a full merge, inspect every object that uses the donor. Both branches scan `bpy.data.objects`, including unselected objects. Only direct mesh children get new links. Other children and meshes that only use a donor modifier can lose their donor links on deletion. <sup>[armature_ops.py:143](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L143-L165)</sup>

### Try reparenting first

1. On the copy, find the jacket directly under the donor in the Outliner.
2. Make sure that its Armature modifier points to the donor.
3. In Tools → Merge Armatures, select the body skeleton as Base and the jacket skeleton as To Merge.
4. Turn off Merge Bones and Align Before Merge. Press Merge Armatures.
5. Inspect the jacket’s parent and modifier target. Both should now point to Base.
6. Pose the wrist on Base. If the cuff stays behind, inspect the modifier and vertex group names. <sup>[armature_ops.py:154](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L154-L165)</sup>

Return to the saved copy before a full merge. The jacket is no longer a child of the donor. Here is the loop in the reparent-only branch of `EFIT_OT_merge_armatures.execute`: <sup>[armature_ops.py:154](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L154-L163)</sup>

```python
for obj in list(bpy.data.objects):
    if obj.parent == donor and obj.type == "MESH":
        mat = obj.matrix_world.copy()
        obj.parent = base
        obj.matrix_world = mat
        for mod in obj.modifiers:
            if mod.type == "ARMATURE" and mod.object == donor:
                mod.object = base
```

`matrix_world` describes position, rotation and scale in scene coordinates. The copy captures the jacket’s placement just before the parent changes. Restoring it keeps that placement. The inner loop changes existing modifiers only. A child without a modifier still has none. <sup>[armature_ops.py:143](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L143-L163)</sup>

```mermaid
%%{init: {'theme':'base','themeVariables':{'actorBkg':'#2d333b','actorBorder':'#6d5dfc','actorTextColor':'#e6edf3','actorLineColor':'#8b949e','signalColor':'#8b949e','signalTextColor':'#e6edf3','labelBoxBkgColor':'#161b22','labelBoxBorderColor':'#30363d','labelTextColor':'#e6edf3','loopTextColor':'#e6edf3','background':'#161b22'}}}%%
sequenceDiagram
    autonumber
    participant T as check_merge
    participant M as Merge operator
    participant J as Jacket
    T->>J: Record world matrix and modifier
    T->>M: Merge with alignment off
    M->>J: Change parent and restore world matrix
    opt Existing modifier targets donor
        M->>J: Point modifier at Base
    end
    M-->>T: FINISHED
    T->>J: Compare parent, placement and modifier target
```
<!-- Sources: elastic_fit/armature_ops.py:143-165, tests/blender_suites/check_geometry_tools.py:102-136 -->

If the jacket jumps, compare `before` with `world_matrix(child)` in `check_merge` after `view_layer.update()`. The test uses exact equality except for a reflected donor. For negative scale, it allows an absolute difference of `5e-7` for rounding. `_check_children` separately tests that the original mesh object and modifier survive. <sup>[check_geometry_tools.py:98](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_geometry_tools.py#L98-L136) · [suite_armature_tools.py:260](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_armature_tools.py#L260-L280)</sup>

### What happens to the bones?

With Merge Bones on, `execute` reads the donor’s editable bones. It reuses `Wrist` for `wrist` because it compares lowercase names. For a new bone, it converts the endpoints to Base coordinates and copies the roll, the twist around the bone. A second pass sets parent links where the bone has no parent. This can affect a reused bone. <sup>[armature_ops.py:91](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L91-L141)</sup>

The tool does not transfer donor animation or constraints. It leaves vertex groups and weights alone. In particular, it does not rename a `wrist` group to `Wrist`. Inspect the names and pose the wrist before you replace the original. <sup>[armature_ops.py:99](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L99-L153)</sup>

In `check_merge`, follow the case with `merge_bones=True` and `collision=True`. The donor’s `root` must not duplicate `Root`. The new `Donor Bone` must have `Root` as its parent and retain its head position in scene coordinates. <sup>[check_geometry_tools.py:102](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_geometry_tools.py#L102-L110) · [L136](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_geometry_tools.py#L136-L144)</sup>

### Align Before Merge

Leave this off if the jacket already sits in place. A root is a bone without a parent. The operator needs two distinct shared bone names, ignoring case, and a root on each armature. Otherwise it warns and continues without alignment. <sup>[armature_ops.py:5](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L5-L18) · [L71](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L71-L80)</sup>

```mermaid
flowchart TB
    A{Align Before Merge?} -->|No| C{Merge Bones?}
    A -->|Yes| B{Two shared names and roots on both?}
    B -->|No| D[Warn and skip alignment] --> C
    B -->|Yes| E[Shift donor and affected meshes] --> C
    C -->|No| F[Reparent direct mesh children and keep donor]
    C -->|Yes| G{Viewport in first window?}
    G -->|No| H[Cancel without reversing any shift]
    G -->|Yes| I[Merge bones and reparent direct mesh children]
    I --> J[Delete donor]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/armature_ops.py:5-31, elastic_fit/armature_ops.py:71-89, elastic_fit/armature_ops.py:120-165 -->

The shared names only decide whether to try. `_align_armature` subtracts the donor’s first root start from the Base’s first root start in scene coordinates. The roots can have different names. Despite the tooltip, the code adds this difference to locations. It does not rotate or scale the donor. <sup>[properties.py:263](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/properties.py#L263-L268) · [armature_ops.py:5](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L5-L31)</sup>

Predict step 8 of the armature suite. Base starts at `x = 0` and the donor at `x = 5`. Both first roots start at their local origin. Does a mesh with a donor modifier but no parent move?

Yes. The shift is `0 - 5 = -5`. Direct children follow their parent. The helper moves the unparented mesh explicitly. With Merge Bones off, that mesh still points to the donor. The suite measures root positions and mesh movement. The direct-child condition explains the unchanged link. <sup>[suite_armature_tools.py:593](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_armature_tools.py#L593-L644) · [L647](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/suite_armature_tools.py#L647-L690) · [armature_ops.py:20](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L20-L31) · [L154](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L154-L163)</sup>

If you see `Merge requires an open 3D Viewport`, inspect positions before retrying. The full merge looks for the viewport **after** alignment. `CANCELLED` does not undo that shift. Reopen the saved copy if anything moved. <sup>[armature_ops.py:71](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/elastic_fit/armature_ops.py#L71-L89)</sup>

## Run the geometry tests without a jacket

From a trusted project root, use Python 3.11 and a Blender executable on `PATH` that supports `--offline-mode`. The runner also accepts `--blender` with an executable path. Do not use `tests/run_all.py` in your everyday profile. Its setup uninstalls and installs the add-on even with `--programmatic`. <sup>[check_project_contracts.py:66](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L66-L93) · [L302](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L302-L322) · [run_all.py:101](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/run_all.py#L101-L131)</sup>

```sh
python tools/check_project_contracts.py --check geometry
```

Look for `Passed geometry`. The group includes eight material split/join cases and 32 armature cases with alignment off. If a merge fails, read the case tuple as `(merge_bones, collision, translation, has_modifier, reflected)`. Change one input at a time in a scratch checkout. Keep the placement and binding assertions separate. <sup>[check_project_contracts.py:25](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L25-L29) · [L151](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L151-L156) · [check_geometry_tools.py:119](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_geometry_tools.py#L119-L145) · [L189](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/check_geometry_tools.py#L189-L206)</sup>

For group splits, welding, display or alignment, use `python tools/check_project_contracts.py --check blender-suites` instead. This runs all offline source suites, not just geometry. Both commands use temporary profiles and generated data. `_offline_entry.main` blocks network access and disables update searches and dependency setup. <sup>[check_project_contracts.py:66](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L66-L93) · [L181](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tools/check_project_contracts.py#L181-L200) · [_offline_entry.py:15](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/8703a75f6d1c2428a0319d0dfc844d065dfcd23d/tests/blender_suites/_offline_entry.py#L15-L43)</sup>

## Related pages

[Operators](Operators) · [Panel UI](Panel-UI) · [Troubleshooting](Troubleshooting) · [Testing](Testing)
