## Elastic Clothing Fit

**[Home](Home)**

---

### Core

**[Architecture](Architecture)**
- [Module diagram](Architecture#module-dependency-diagram)
- [Data flow](Architecture#data-flow-through-a-fit)
- [Key data structures](Architecture#key-data-structures)
- [Registration order](Architecture#registration-order)
- [Callback registry](Architecture#callback-registry)

**[Fitting Pipeline](Fitting-Pipeline)**
- [Why a proxy?](Fitting-Pipeline#why-not-just-shrinkwrap-the-clothing-directly)
- [Step 1: Validation](Fitting-Pipeline#step-1---validation)
- [Step 2: Save originals](Fitting-Pipeline#step-2---saving-original-vertex-positions)
- [Step 3: Create proxy](Fitting-Pipeline#step-3---creating-and-subdividing-the-proxy)
- [Step 4: Hull proxy](Fitting-Pipeline#step-4---optional-hull-proxy)
- [Step 5: Classify vertices](Fitting-Pipeline#step-5---classifying-preserved-vs-fitted-vertices)
- [Step 6: Shrinkwrap](Fitting-Pipeline#step-6---shrinkwrapping-the-proxy)
- [Step 7: BVH transfer](Fitting-Pipeline#step-7---bvh-displacement-transfer)
- [Step 8: Proximity weights](Fitting-Pipeline#step-8---proximity-falloff-weights)
- [Step 9: Smoothing](Fitting-Pipeline#step-9---adaptive-displacement-smoothing)
- [Step 10: Apply displacement](Fitting-Pipeline#step-10---applying-the-smoothed-displacement)
- [Step 11: Offset tuning](Fitting-Pipeline#step-11---offset-fine-tuning)
- [Step 12: Preserve follow](Fitting-Pipeline#step-12---preserve-group-follow)
- [Step 13: Populate cache](Fitting-Pipeline#step-13---populating-the-cache)
- [Replace Previous path](Fitting-Pipeline#cleanup-path-replace-previous)

**[Pipeline Module](Pipeline-Module)**
- [_efit_save_originals](Pipeline-Module#_efit_save_originals)
- [_efit_create_proxy](Pipeline-Module#_efit_create_proxy)
- [_efit_create_hull_proxy](Pipeline-Module#_efit_create_hull_proxy)
- [_efit_classify_vertices](Pipeline-Module#_efit_classify_vertices)
- [_efit_shrinkwrap_proxy](Pipeline-Module#_efit_shrinkwrap_proxy)
- [_efit_transfer_displacements](Pipeline-Module#_efit_transfer_displacements)
- [_efit_apply_smoothing](Pipeline-Module#_efit_apply_smoothing)
- [_efit_apply_offset_tuning](Pipeline-Module#_efit_apply_offset_tuning)
- [_efit_apply_preserve_follow](Pipeline-Module#_efit_apply_preserve_follow)

**[Live Preview](Live-Preview)**
- [What triggers an update](Live-Preview#what-triggers-a-preview-update)
- [Re-entrant guard](Live-Preview#the-re-entrant-guard)
- [Preview update steps](Live-Preview#what-_efit_preview_update-does)
- [Live smooth modifiers](Live-Preview#live-smooth-modifiers)
- [Apply vs Cancel](Live-Preview#when-preview-mode-ends)
- [Viewport redraw](Live-Preview#viewport-redraw)

---

### Reference

**[Operators](Operators)**
- [What is an operator?](Operators#what-is-an-operator)
- [Fitting operators](Operators#fitting-operators)
- [Utility operators](Operators#utility-operators)
- [Vertex group lists](Operators#vertex-group-list-operators)
- [Armature operators](Operators#armature-operators)
- [Mesh operators](Operators#mesh-operators)
- [Update operators](Operators#update-operators)

**[Properties](Properties)**
- [PropertyGroup overview](Properties#propertygroup-overview)
- [Mesh selection](Properties#mesh-selection)
- [Fit mode and exclusive toggle](Properties#fit-mode-and-exclusive-toggle)
- [Fit settings](Properties#fit-settings)
- [Shape preservation](Properties#shape-preservation)
- [Proximity falloff](Properties#proximity-falloff)
- [Post-fit options](Properties#post-fit-options)
- [Preserve group](Properties#preserve-group)
- [Advanced adjustments](Properties#advanced-adjustments)
- [Tools tab properties](Properties#tools-tab-properties)
- [Update properties](Properties#update-properties)

**[Panel UI](Panel-UI)**
- [Panel registration](Panel-UI#panel-registration)
- [Panel state](Panel-UI#panel-state)
- [Tab row](Panel-UI#tab-row)
- [Fit tab](Panel-UI#fit-tab)
- [Tools tab](Panel-UI#tools-tab)
- [Update tab](Panel-UI#update-tab)
- [Shared drawing helpers](Panel-UI#shared-drawing-helpers)
- [Layout reference](Panel-UI#layout-building-reference)

**[Updater](Updater)**
- [Update flow overview](Updater#overview-of-the-update-flow)
- [State dict](Updater#module-level-state-dict)
- [Version detection](Updater#version-detection)
- [Checking for updates](Updater#checking-for-updates)
- [Nightly channel](Updater#nightly-channel)
- [Downloading](Updater#downloading)
- [Security](Updater#security)
- [Installing and restarting](Updater#installing-and-restarting)
- [Developer testing mode](Updater#developer-testing-mode)

**[Math Reference](Math-Reference)**
- [Subdivision level calculation](Math-Reference#subdivision-level-calculation)
- [Inverse-distance weighted average](Math-Reference#inverse-distance-weighted-average)
- [Proximity falloff curves](Math-Reference#proximity-falloff-curves)
- [Adaptive displacement smoothing](Math-Reference#adaptive-displacement-smoothing)
- [Offset fine-tuning](Math-Reference#offset-fine-tuning)
- [Preserve group follow](Math-Reference#preserve-group-follow)

**[Testing](Testing)**
- [Test infrastructure overview](Testing#test-infrastructure-overview)
- [Pytest unit tests](Testing#pytest-unit-tests)
- [Blender headless suites](Testing#blender-headless-suites)
- [Adding new tests](Testing#adding-new-tests)
