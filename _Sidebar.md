## Elastic Clothing Fit

**[Home](Home)**

---

### Core

**[Architecture](Architecture)**
- [Module diagram](Architecture#module-dependency-diagram)
- [Data flow](Architecture#data-flow-through-a-fit)
- [Key data structures](Architecture#key-data-structures)
- [Registration order](Architecture#registration-order)

**[Fitting Pipeline](Fitting-Pipeline)**
- [Why a proxy?](Fitting-Pipeline#why-not-just-shrinkwrap-the-clothing-directly)
- [Step 1: Validation](Fitting-Pipeline#step-1---validation)
- [Step 2: Save originals](Fitting-Pipeline#step-2---saving-original-vertex-positions)
- [Step 3: Create proxy](Fitting-Pipeline#step-3---creating-and-subdividing-the-proxy)
- [Step 4: Classify vertices](Fitting-Pipeline#step-4---classifying-preserved-vs-fitted-vertices)
- [Step 5: Shrinkwrap](Fitting-Pipeline#step-5---shrinkwrapping-the-proxy)
- [Step 6: BVH transfer](Fitting-Pipeline#step-6---bvh-displacement-transfer)
- [Step 7: Body normals](Fitting-Pipeline#step-7---caching-body-surface-normals)
- [Step 8: Smoothing](Fitting-Pipeline#step-8---adaptive-displacement-smoothing)
- [Step 9: Apply displacement](Fitting-Pipeline#step-9---applying-the-smoothed-displacement)
- [Step 10: Offset tuning](Fitting-Pipeline#step-10---offset-fine-tuning)
- [Step 11: Preserve follow](Fitting-Pipeline#step-11---preserve-group-follow)
- [Step 12: Populate cache](Fitting-Pipeline#step-12---populating-the-cache)
- [Replace Previous path](Fitting-Pipeline#cleanup-path-replace-previous)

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
- [Update operators](Operators#update-operators)

**[Properties](Properties)**
- [PropertyGroup overview](Properties#propertygroup-overview)
- [Mesh selection](Properties#mesh-selection)
- [Fit mode](Properties#fit-mode)
- [Fit settings](Properties#fit-settings)
- [Shape preservation](Properties#shape-preservation)
- [Post-fit options](Properties#post-fit-options)
- [Preserve group](Properties#preserve-group)
- [Advanced adjustments](Properties#advanced-adjustments)
- [Update / dev properties](Properties#update--dev-properties)

**[Panel UI](Panel-UI)**
- [Panel registration](Panel-UI#panel-registration)
- [Panel state](Panel-UI#panel-state)
- [Mesh selection](Panel-UI#section-1---mesh-selection)
- [Blocker warnings](Panel-UI#section-2---blocker-warnings)
- [Fit mode toggle](Panel-UI#section-3---fit-mode-toggle)
- [Action buttons](Panel-UI#section-4---action-buttons)
- [Advanced settings](Panel-UI#section-5---advanced-settings-collapsible)
- [Updates section](Panel-UI#section-6---updates)
- [Layout reference](Panel-UI#layout-building-reference)

**[Updater](Updater)**
- [Update flow overview](Updater#overview-of-the-update-flow)
- [State dict](Updater#module-level-state-dict)
- [Version detection](Updater#version-detection)
- [Checking for updates](Updater#checking-for-updates)
- [Downloading](Updater#downloading)
- [Scheduling redraws](Updater#scheduling-redraws-from-background-threads)
- [Installing and restarting](Updater#installing-and-restarting)
- [Developer testing mode](Updater#developer-testing-mode)
