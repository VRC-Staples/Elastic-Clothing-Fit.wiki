# Prepare an avatar and export a fitted garment

Use the [nightly add-on](https://github.com/VRC-Staples/Elastic-Clothing-Fit/releases/tag/nightly) for this walkthrough. If the jacket already fits, start at [Save the fit as a slider](Avatar-Tools#save-the-fit-as-a-slider). You do not need to repair a working rig or reduce a mesh to export it.

Save a copy of the `.blend` file. Apply or cancel Preview. In Object Mode, open **N → .Staples. ECF → Tools**. These tools use your active object or selection. Choosing **Clothing** in Fit does not select the export set. See [`_tools_tab`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/panels.py#L301-L308), [`avatar_tools.draw`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_tools.py#L109-L126) and [`EFIT_OT_export_avatar_fbx.run`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_fbx.py#L185-L208).

## Bring in a model

| What you have | Choose | What to look for | Source |
| --- | --- | --- | --- |
| A static FBX | **Import FBX → Avatar** | The mesh and rig import without animation. The scene keeps its frame rate. | [`_import_fbx`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_fbx.py#L45-L89) |
| An FBX with motion | **Import FBX → Animated Avatar** | Inspect playback at a middle frame as well as the end. The older importer can change the scene rate. ECF corrects fractional timing on new actions only. | [`_correct_legacy_timing`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_fbx.py#L26-L45) and [motion test](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/blender_suites/avatar_mesh_cases.py#L406-L431) |
| OBJ, glTF, GLB, VRM, PMX, PMD or reference SMD | **Import Avatar Model** | VRM uses glTF geometry, not runtime settings. Keep resources with the model. The model file limit is 256 MiB. | [`import_model`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_import.py#L137-L169) |
| A ZIP with one or more of those non-FBX models | **Import Avatar ZIP** | If there are several, enter the exact **Model path**, such as `avatar/body.obj`. ECF packs the imported textures. | [`_unpack` and `EFIT_OT_import_avatar_zip`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_archive.py#L18-L77) |

If the bone names are hard to read, choose **Translate Avatar**. For an exact replacement, enter a **Name Map** such as `{"髪飾り":"Hair Pin"}`. Use **Fix Model** only when you want to rebuild a static rig at rest. Review the options first. **Join Meshes** is on by default. The copy omits constraints and physics. Both commands open a new scene. Use the scene selector to return to the original. See [`_ModelCopy`, `EFIT_OT_fix_model` and `EFIT_OT_translate_avatar`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_repair.py#L483-L533).

## Keep a bow from flattening

If the bow consists of several pieces on the clothing mesh, ECF can move them together. Use one vertex group per bow. Do not put both bows in one group unless they must move as a single object.

1. In Edit Mode, select one bow, including its knot, loops and tails. Leave the strap out.
2. Assign those vertices to a new group. Keep it separate from other details and the Preserve Group.
3. Return to Object Mode. In **Fit**, choose **Classic** and turn off **Exclusive Vertex Group Mode**.
4. Open **Shape Preservation → Add Rigid Detail**. Choose the group. Repeat for the other bow.
5. Click **Fit Clothing**. Inspect the knot from the side. Increase **Detail Gap** if a tip clips. Reduce it if the bow floats.
6. If the strap moves with the bow, cancel and inspect the group membership. Keep some fitted fabric outside the detail.

The nearest fitted fabric vertex anchors the detail. ECF can rotate and translate it after smoothing. **Detail Gap** tests vertices, not whole faces. In contrast, [Constrained → Rigid Group](Constrained-Fit#choose-a-control) uses translation only. It does not use the Classic detail rows. See [`_draw_shape_preservation`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/panels.py#L192-L209), [`RigidDetails` and `_place`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/details.py#L19-L122) and [`strategy_for`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/fit_strategy.py#L41-L51).

```mermaid
flowchart TD
    A[What should move together?] -->|Several pieces of one bow| B[Classic: one detail row for the bow]
    A -->|One group that must not turn| C[Constrained: Rigid Group]
    A -->|A separate accessory on a bone| D[Tools: Attach Mesh to Bone]
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
    linkStyle default stroke:#8b949e
```
<!-- Sources: elastic_fit/fit_strategy.py:41-51, elastic_fit/details.py:58-122, elastic_fit/constraints.py:110-138, elastic_fit/avatar_bones.py:434-465 -->

For a separate accessory, position it in the rest pose first. Make the rig active. Under **Attach Mesh to Bone**, choose the mesh and a deforming bone. This binds the entire accessory at full weight. Use an unparented mesh without modifiers, constraints, object animation or physics. See [`EFIT_OT_attach_mesh_to_bone`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_bones.py#L434-L497).

## Save the fit as a slider

Before you convert a fit, keep a copy without keys. The slider replaces **Remove Fit**. If you plan to fit the jacket again, use that copy instead of deleting keys.

1. Finish [the fit](First-Fit#before-you-click-fit-clothing) with **Apply**. Select the fitted jacket in Object Mode.
2. Choose **Tools → Saved Fit to Shape Key**. Give the key a new name, such as `Jacket Fit`.
3. Open **Object Data Properties → Shape Keys**. Set the key to `0` for the original shape and `1` for the fitted shape.
4. Test both values in the fitting pose. If a bent joint still clips, [inspect that pose](Constrained-Fit#correct-a-pose-on-a-duplicate).

```mermaid
stateDiagram-v2
    [*] --> Preview
    Preview --> Original : Cancel
    Preview --> Applied : Apply
    Applied --> Original : Remove Fit
    Applied --> Slider : Saved Fit to Shape Key
    Slider --> Slider : Set value from 0 to 1
    classDef default fill:#2d333b,stroke:#6d5dfc,color:#e6edf3
```
<!-- Sources: elastic_fit/fit_session.py:350-424, elastic_fit/avatar_tools.py:28-98, tests/blender_suites/check_avatar_tools.py:56-99 -->

The mesh must be local, single-user and free of shape keys. [`_convert_saved_fit`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_tools.py#L28-L65) writes the original coordinates to Basis and the applied coordinates to the new key. It checks both before discarding the Saved fit. [The slider test](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/blender_suites/check_avatar_tools.py#L24-L99) covers an interrupted conversion as well as success.

## Choose optional edits

| Goal | Action | Risk or next step | Source |
| --- | --- | --- | --- |
| Save a pose without changing the rest pose | **Pose to Shape Key** | Reset the rig before raising the new key. Otherwise the pose can apply twice. **Pose to Rest Pose** changes the rig and bound meshes instead. | [`EFIT_OT_pose_to_shape_key`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_pose.py#L320-L371) |
| Clean up the skeleton | **Merge Weights to Parents** or **Reduce Bone Chains** | These remove bones. In **Remove Bone Constraints**, a blank list means all bones. | [Bone operators](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_bones.py#L353-L431) |
| Add lip sync or blinking | Select the face. Use **Create Visemes** or **Create Eye Tracking**. | Visemes need A, OH and CH shapes for 15 outputs. Eye movement transfers the eye weights to new bones. | [`EFIT_OT_create_visemes`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_face.py#L152-L175) and [eye controls](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_face.py#L341-L367) |
| Reduce triangles | Select only meshes that share one budget. Choose **Reduce Triangles → Smart** to keep expression offsets. | Inspect expressions on the reduced copies. ECF hides the originals in this view layer and in renders. Half, Full and Custom remove keys from reduced copies. | [`EFIT_OT_reduce_avatar`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_reduce.py#L305-L377) |
| Pack textures | Make the mesh active. Choose **Create Texture Atlas** and select the materials. | Use solid colors or direct Principled image textures. Inspect the first UV map. Different shader settings can still require separate materials. | [`EFIT_OT_create_atlas`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_atlas.py#L389-L433) |

## Export a copy

1. Select the final meshes and armature. Leave originals and unused corrective copies out of the selection.
2. Choose **Tools → Export FBX**. Pick a new filename in an existing folder.
3. For packed images such as an atlas, enable **Embed Textures**. Give different textures distinct filenames. For relative links, keep the files on disk.
4. Import the FBX into a separate scene. Compare the shape keys, bone weights and texture paths with the originals.

This preset exports the model, not a motion clip. It does not bake animation or mesh modifiers. See [`_require_texture_sources` and `EFIT_OT_export_avatar_fbx`](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/elastic_fit/avatar_fbx.py#L138-L219) and the [FBX round trip](https://github.com/VRC-Staples/Elastic-Clothing-Fit/blob/f389c49feca022f052732518d4eac12b12cb0281/tests/blender_suites/avatar_mesh_cases.py#L340-L405).

## Related pages

[Split, join and merge](Tools) · [Fix clipping](Constrained-Fit) · [Run the avatar checks](Dev-CLI#check-a-code-change)
