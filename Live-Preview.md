# Live Preview

After a fit runs, the add-on enters *preview mode*. In preview mode, every slider change in the panel instantly updates the mesh in the 3D view without re-running the full fit. This page explains how that works.

---

## What triggers a preview update?

Blender properties can have an `update=` argument. When the property value changes - whether the user drags a slider or types a value - Blender calls the function immediately.

In `properties.py`, the main fit sliders all point to the same callback:

```python
fit_amount: FloatProperty(
    ...
    update=_on_preview_prop_update,
)
offset: FloatProperty(
    ...
    update=_on_preview_prop_update,
)
disp_smooth_passes: IntProperty(
    ...
    update=_on_preview_prop_update,
)
# ... and so on for all fit sliders
```

The callback in `preview.py`:

```python
def _on_preview_prop_update(self, context):
    if state._efit_cache:               # only act if a preview is active
        _efit_preview_update(context)   # re-run the preview calculation
```

`state._efit_cache` being non-empty is the signal that a preview is active. If you move a slider before fitting anything, the callback fires but does nothing.

The smooth modifiers have a different callback (`_on_smooth_mod_update`) because they control live modifiers on the object, not vertex positions. Offset group influence changes have their own callback (`_on_offset_group_influence_update`). But all of them ultimately call `_efit_preview_update(context)`.

---

## The re-entrant guard

When `_efit_preview_update` writes new vertex positions to the mesh (`cloth.data.vertices[vi].co = ...`), this can trigger property update callbacks again - Blender monitors mesh changes broadly. Without a guard, this would cause infinite recursion.

```python
def _efit_preview_update(context):
    if state._efit_updating:
        return              # already running - bail out
    state._efit_updating = True
    try:
        # ... do the work ...
    except Exception:
        pass                # never let an exception crash Blender's update system
    finally:
        state._efit_updating = False    # always reset
```

The `finally` block ensures the flag is always cleared, even if an exception occurs. Without it, a single error would permanently lock the preview.

---

## What `_efit_preview_update` does

The function performs a fast version of the fitting pipeline using only the cached data, skipping the expensive parts (proxy creation, subdivision, shrinkwrap, BVH).

### Step 1 - Apply offset delta

When you move the Offset slider, the add-on does not re-run shrinkwrap. Instead it adjusts each vertex along the cached body surface normal:

```python
offset_delta = p.offset - c.get('original_offset', p.offset)

for vi in fitted_indices:
    d = cloth_displacements[vi].copy()      # base displacement from the fit
    if offset_delta != 0.0 and vi in cloth_body_normals:
        d += cloth_body_normals[vi] * offset_delta   # push along body normal
    adjusted_displacements[vi] = d
```

`original_offset` is the offset value that was active when the fit was first run (stored in the cache). `offset_delta` is the difference between the *current* slider value and that original. If the original fit used offset 0.005 and you drag to 0.010, `offset_delta = 0.005`, and every vertex gets pushed 0.005 further along its cached body normal.

This trick makes the offset slider feel instantaneous because it avoids any BVH or shrinkwrap computation.

### Step 2 - Re-run adaptive displacement smoothing

The smoothing passes are re-run every time any relevant slider changes:

```python
smoothed = {vi: adjusted_displacements[vi].copy() for vi in fitted_indices}

for _pass in range(ds_passes):
    # compute gradient, find median, blend toward neighbor average
    ...
```

This is identical to the smoothing in the full fitting pipeline (see [Fitting Pipeline](Fitting-Pipeline.txt)). It uses `cloth_adj` from the cache, which was pre-built and never needs to change.

### Step 3 - Apply fit amount and write to mesh

```python
for vi in fitted_indices:
    cloth.data.vertices[vi].co = all_originals[vi] + smoothed[vi] * fit
```

`all_originals[vi]` is always the rest-pose position (from before the fit was ever run). The calculation always starts from the original position - it doesn't accumulate on top of whatever position the vertex currently has. This means you can drag the Fit Amount slider back and forth as many times as you like and the result is always clean.

### Step 4 - Save pre-offset positions

```python
pre_offset_positions = {vi: cloth.data.vertices[vi].co.copy() for vi in fitted_indices}
```

A snapshot is saved before applying offset fine-tuning. The preserve follow step (Step 6) reads from this snapshot. This ensures that adjusting an offset group only affects the fitted vertices in that group - it does not indirectly push nearby preserved vertices.

### Step 5 - Apply offset fine-tuning

Each offset group nudges its vertices along the body normal:

```python
for og in source_groups:
    weights = offset_group_weights.get(og.group_name)
    mult_delta = og.influence / 100.0 - 1.0
    for vi, w in weights.items():
        cloth.data.vertices[vi].co += cloth_body_normals[vi] * (original_offset * mult_delta * w)
```

### Step 6 - Preserve group follow

```python
kd_follow = c.get('kd_follow')
if kd_follow is None:
    kd_follow = KDTree(len(fitted_indices))
    for i, vi in enumerate(fitted_indices):
        kd_follow.insert(all_originals[vi], i)
    kd_follow.balance()
    c['kd_follow'] = kd_follow   # cache it for next time
```

The KDTree for the follow step is built the *first* time the preview updates and then stored in the cache. Subsequent slider changes reuse the same tree. Because it is built from rest-pose positions, the spatial layout never changes as the mesh deforms, so it never needs rebuilding.

---

## Live smooth modifiers

The corrective smooth and Laplacian smooth are applied as actual Blender modifiers during preview. This means the user sees their effect in the viewport in real time. The `_sync_preview_modifiers` function in `preview.py` adds, updates, or removes these modifiers:

```python
def _sync_preview_modifiers(cloth, p, has_preserve, preserve_name):
    m_cs = cloth.modifiers.get(f"{EFIT_PREFIX}Smooth")
    if p.smooth_iterations > 0:
        if m_cs is None:
            m_cs = cloth.modifiers.new(f"{EFIT_PREFIX}Smooth", 'CORRECTIVE_SMOOTH')
            m_cs.smooth_type = 'SIMPLE'
            if has_preserve and preserve_name:
                m_cs.vertex_group        = preserve_name
                m_cs.invert_vertex_group = True   # apply everywhere EXCEPT the preserve group
        m_cs.factor     = p.smooth_factor
        m_cs.iterations = p.smooth_iterations
    else:
        if m_cs is not None:
            cloth.modifiers.remove(m_cs)
    # same pattern for Laplacian...
```

`_on_smooth_mod_update` fires when the smooth or Laplacian sliders change. It calls `_sync_preview_modifiers` to update the modifier settings live, then tags the viewport for redraw.

---

## When preview mode ends

### Apply

`EFIT_OT_preview_apply.execute()` applies the modifiers to bake the smoothing into the mesh geometry, runs symmetrize if enabled, restores UVs, then clears the cache:

```python
state._efit_cache.clear()
```

`state._efit_originals` is **not** cleared on Apply. The saved original positions remain so that `Remove Fit` can still restore the mesh after the fit has been applied.

### Cancel

`EFIT_OT_preview_cancel.execute()` restores the clothing to its pre-fit positions from `all_originals` (in the cache), removes the EFit_ modifiers, then clears both the cache and the originals store:

```python
for vi, co in all_originals.items():
    cloth.data.vertices[vi].co = co
cloth.data.update()

state._efit_cache.clear()
state._efit_originals.pop(cloth.name, None)
if "_efit_originals" in cloth:
    del cloth["_efit_originals"]
```

Both stores are cleared on Cancel because the originals are no longer needed - the mesh is back to its original state.

---

## Viewport redraw

When the preview engine modifies vertex positions, Blender does not automatically redraw the 3D view. After writing to the mesh, the function tags all VIEW_3D areas for redraw:

```python
cloth.data.update()
if context.screen:
    for area in context.screen.areas:
        if area.type == 'VIEW_3D':
            area.tag_redraw()
```

`cloth.data.update()` tells Blender that the mesh data has changed and its GPU buffers need refreshing. `area.tag_redraw()` queues a redraw of the viewport.

The updater module uses a different approach for redraws from background threads (because `context.screen` is only accessible on the main thread):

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
