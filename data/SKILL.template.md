---
name: 3d-technique-guide
description: 3D Look-Dev Director & verified graphics technique guide powered by {{NAME}}. Use whenever building, debugging, or visually upgrading a 3D scene, game, shader, or rendering pipeline in Three.js, Babylon.js, Godot, Unity, Unreal, Blender, or WebGPU/WGSL.
---

# {{NAME}} — 3D Look-Dev Director Skill

A verified index of 434 3D graphics techniques at {{SITE}} with 100% 8-engine support coverage (3,472 cells), measured GPU weights, visual artifact diagnostics, and executable WebGL2/WebGPU presets. Every citation is authority-verified (arXiv, Crossref, GitHub, official engine docs).

> **Rule #1: Do NOT guess a prototype render stack from memory.** Before writing scene or shader code, fetch the compact playbook for your target engine (`< 10 KB`, never truncates) and lock in a complete 6-stage rendering pipeline.

---

## Phase 1 — Architect the 6-Stage Render Pipeline (Before Writing Code)

1. **Fetch the compact Engine Playbook first** (one fast request, never truncated):
   - Three.js: `{{SITE}}/guides/threejs.md`
   - WebGPU / WGSL: `{{SITE}}/guides/webgpu.md`
   - Babylon.js: `{{SITE}}/guides/babylonjs.md`
   - Godot 4: `{{SITE}}/guides/godot.md`
   - Unity 6: `{{SITE}}/guides/unity.md`
   - Unreal Engine 5: `{{SITE}}/guides/unreal.md`
   - Blender: `{{SITE}}/guides/blender.md`
   - *(Or call MCP tool `texel_scene_recipe({ engine, archetype, features, target_fps })` via `npx -y texelatlas-mcp` for a tailored JSON recipe in one call.)*
2. **Pick at least 1 verified technique per stage** (never leave Shadows, AO, Surface Micro-Detail, or Tonemapping on flat defaults):
   - **Sky & IBL:** Physical sky dome baked into prefiltered IBL (`PMREMGenerator` / `split-sum-ibl`) so sky light illuminates shaded surfaces and reflections identically.
   - **Shadows:** Avoid a single wide orthographic shadow frustum on scenes >20m — prefer `cascaded-shadow-maps` (`CSM`) or `percentage-closer-soft-shadows`.
   - **AO & Crevice Depth:** Ground architecture and props with `n8ao` or `ground-truth-ambient-occlusion` + `multi-bounce-ambient-occlusion` (so white plaster/marble crevices don't turn muddy gray).
   - **Surface BRDF & Micro-Detail:** Separate materials physically (`clearcoat-layer` on glazed ceramics/wet stone, authored roughness maps, `parallax-occlusion-mapping` / `reoriented-normal-mapping` on close-up relief, `toksvig-mipmapping` against specular shimmer, `hex-tiling` + `weathering-simulation` to break repetition on 20m+ walls/floors).
   - **Water, Foliage & Atmosphere:** Use `planar-reflections-oblique-clipping` + `fresnel-schlick-approximation` for reflecting pools (avoid single-frequency sine ripple banding!), `hashed-alpha-testing` (`alphaToCoverage`) for foliage, and `exponential-height-fog` for aerial depth.
   - **Post & Display:** Always finish in a linear HDR render target (`HalfFloatType` + MSAA) with `agx-tonemapping` (or `khronos-pbr-neutral`), selective HDR `dual-filter-bloom`, and `smaa`/`fxaa` — never double-tonemap.

---

## Phase 2 — Grounded Implementation

1. **Read the entry before coding shaders:** Fetch `{{SITE}}/t/<id>.md` for every chosen technique. Extract:
   - **"Engine support"** — use the engine's exact built-in/official API switch before writing custom GLSL/WGSL.
   - **"Presets"** — reuse verified physical constants, equations, and shader math.
   - **"Failure modes"** — actively prevent known artifacts (e.g. horizon darkening in Nishita single scattering, cascade seams in CSM, shadow acne/peter-panning).
2. **Check compatibility & frame budget:** Use `{{SITE}}/api/v1/choose.json`, `{{SITE}}/api/v1/playbooks.json`, or MCP `texel_budget_plan` + `texel_pipeline_scaffold`.
3. **Cite accurately:** Record the technique name, authors, year, and `{{SITE}}/t/<id>/` link in `CREDITS.md` using the verified authority from the entry. Never invent citations.

---

## Phase 3 — Mandatory Visual Screenshot Audit & Upgrade Loop

Never declare a 3D scene finished after the first build. Capture **at least 3 real rendered screenshots** (hero establishing shot, close-up surface/material shot, grazing-angle shadow/reflection shot) and run the **8-Point Visual Audit** (`{{SITE}}/guides/scene-audit.md`):

1. **Lighting & IBL contrast** — Are shaded regions illuminated by sky IBL with warm-vs-cool separation, or flat ambient gray?
2. **Shadow crispness & contact** — Are close-up column/prop bases anchored with crisp shadows, or blurred by an oversized shadow frustum?
3. **AO & crevice depth** — Are recessed arches, corners, and wall-floor joints grounded without dark halos?
4. **Material separation** — Do glazed tiles, wet marble, rough plaster, wood, and metal visibly differ in roughness/clearcoat/Fresnel?
5. **Close-up relief** — Do carved walls and masonry show real parallax/normal depth up close instead of flat textured boxes?
6. **Macro tiling & weathering** — Are 20m+ floors and walls free of repeating UV grids and anchored by subtle patina/dampness?
7. **Water, foliage & aerial depth** — Are reflections aligned without concentric ripple banding, foliage free of alpha-test sparkle, and distant silhouettes separated by height fog?
8. **Highlights & AA** — Do bright lights/horizon highlights roll off smoothly under AgX without clipping or jagged edges?

**Diagnose any visual defect directly:** Fetch `{{SITE}}/api/v1/symptoms.json` (or call MCP `texel_diagnose({ symptom, engine })`), pick the top 2–3 weakest checkpoints, upgrade the scene with the prescribed TexelAtlas techniques, and re-capture screenshots to verify the improvement.

---

## Fast Machine & MCP Endpoints

- **MCP Server (`texelatlas-mcp` 2.0):** Run `npx -y texelatlas-mcp` (works anywhere with automatic offline API caching) or `node mcp/texel-mcp.mjs` locally for **14 zero-dependency stdio tools** (`texel_scene_recipe`, `texel_search`, `texel_choose`, `texel_get`, `texel_diagnose`, `texel_compare`, `texel_engine_matrix`, `texel_pipeline_scaffold`, `texel_lineage`, `texel_cross_check`, `texel_budget_plan`, `texel_arena_list`, `texel_scaffold_submission`, `texel_validate_submission`) + **4 workflow prompts** (`upgrade-3d-scene`, `diagnose-artifact`, `architect-pipeline`, `compare-tradeoffs`).
- **Playbooks JSON:** `{{SITE}}/api/v1/playbooks.json`
- **Visual Symptom Diagnostics:** `{{SITE}}/api/v1/symptoms.json` (16 curated archetypes + 1,866+ corpus field marks)
- **Head-to-Head Compare:** `{{SITE}}/api/v1/compare-index.json`
- **Full Corpus RAG Pack:** `{{SITE}}/rag/manifest.json` (`Xenova/bge-small-en-v1.5`, 384d int8)
- **Tools & Hosted Runners:** `{{SITE}}/api/v1/tools.json` (DCCs, profilers, hosted inference APIs, 22 production pipelines)
- **Benchmarks & Contributing:** `{{SITE}}/api/v1/benchmarks.json` & `{{SITE}}/api/v1/arena.json` (PRs to `https://github.com/wrong-nebula/texelatlas` are validated automatically by the CI Referee).

## Don'ts
- Don't read only 3–4 techniques from a `grep` of `llms.txt` and skip Shadows/AO/Materials/Post — always check `/guides/<engine>.md` first.
- Don't treat `"none"` in engine support as "impossible" — it means no built-in switch was found; check `t/<id>.md` for shader presets.
- Don't skip the Phase 3 screenshot audit.
