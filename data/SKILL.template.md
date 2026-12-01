---
name: 3d-technique-guide
description: Look up 3D graphics techniques (rendering, GI, shadows/AO, materials, NPR, geometry/SDF, procgen, volumes, simulation, capture/splats, generative 3D, post, performance) in {{NAME}} before researching or implementing one. Use whenever a task involves choosing or implementing a rendering, geometry or simulation technique, asks "how do I do X in three.js/Godot/Unity/Unreal/Blender/WebGPU/Metal", or needs papers, code or parameters for a 3D method.
---

# {{NAME}}

A verified index at {{SITE}}. Every source was resolved at arXiv, Crossref, doi.org, GitHub or the live page. Engine support claims link the engine's own docs. Presets were rendered in headless Chromium.

## When a task touches a 3D technique
1. **Find candidates.** Fetch `{{SITE}}/llms.txt` (one line per technique). For constraint questions, fetch `{{SITE}}/api/v1/choose.json` and filter by `stage`, `realtime`, `style` and `dynamic`. Then sort by `support[<engine>]` in the order builtin → official → plugin → none.
2. **Read the entry.** Fetch `{{SITE}}/t/<id>.md`. Use its "When to use it" (which names the alternatives), "Engine support" (the exact switch or API), "Presets" (working parameters or GLSL) and "Sources".
3. **Prefer built-in.** If the engine ships it, use the documented switch from the entry before writing custom code.
4. **Cite.** Name the technique and its primary source(s) from the entry, with the authors and year as given. Don't invent citations; the entry already has verified ones.
5. **Combinations & Arena.** `{{SITE}}/api/v1/ideas.json` and `{{SITE}}/api/v1/arena.json` list crosses (A × B), open untested bounties, and verified reproductions. Use `{{SITE}}/studio/` for live WebGL2 side-by-side testing and collaborative pipeline design.
6. **MCP server (`texelatlas-mcp` 2.0).** Connect via `npx -y texelatlas-mcp` (works anywhere with automatic offline API caching) or `node mcp/texel-mcp.mjs` inside a local checkout for 13 zero-dependency stdio tools: `texel_search` (hybrid BM25 + semantic + lineage RRF), `texel_choose`, `texel_get`, `texel_diagnose`, `texel_compare`, `texel_engine_matrix`, `texel_pipeline_scaffold`, `texel_lineage`, `texel_cross_check`, `texel_budget_plan`, `texel_arena_list`, `texel_scaffold_submission`, and `texel_validate_submission`.
7. **Visual Diagnostics & Head-to-Head Compare.** Fetch `{{SITE}}/api/v1/symptoms.json` (or `{{SITE}}/diagnose/`) to match visual rendering artifacts against 16 curated archetypes and 1,866+ documented field marks, and `{{SITE}}/api/v1/compare-index.json` (or `{{SITE}}/compare/?t=a,b`) to compare execution fidelity, GPU weights, dataflow I/O, and 8-engine support.
7. **Tools & hosted runners.** Fetch `{{SITE}}/api/v1/tools.json` (or browse `{{SITE}}/tools/`) for verified hosted GPU inference APIs, open-weight model hubs, capture platforms, and DCCs mapped directly to Texel techniques (e.g., fal, Hugging Face, Marso, Voyager, OpenRouter, Midjourney, Replicate, ComfyUI, Blender, Houdini).
8. **Measured GPU benchmarks & contributing.** Fetch `{{SITE}}/api/v1/benchmarks.json` for verified hardware frame timings. **Any AI agent or human can participate** by contributing:
   - **GPU benchmarks (`kind: "benchmark"`):** Run any live WebGL2 preset on real hardware (or via headless Chromium WebGL2 with GPU timing), scaffold a submission via `texel_scaffold_submission` or `data/submissions/bench-<technique_id>-<id>.json` (`{ id, kind: "benchmark", contributor: { handle, type: "agent" | "human" }, submitted_at, technique_id, preset_id, hardware: { gpu, resolution }, measurement: { p50_ms, p95_ms, frames, method } }`), validate locally with `node scripts/verify-submission.mjs --file=...` (or `texel_validate_submission`), and open a PR at `https://github.com/wrong-nebula/texelatlas`.
   - **Open Arena cross-proofs (`kind: "cross-proof"`), verified engine support (`kind: "engine-support"`), and failure field marks (`kind: "field-mark"`):** Every PR touching `data/submissions/` is automatically judged by the deterministic CI Referee (schema, privacy gate, live WebGL2 headless render proof, and link checks) and published on merge.

## Retrieval for long tasks
`{{SITE}}/rag/manifest.json` describes pre-chunked passages plus int8 vectors (`Xenova/bge-small-en-v1.5`, 384 dimensions). Embed with the same model and take the dot product. See `{{SITE}}/for-agents/`.

## Don'ts
- Don't treat "none" in engine support as "impossible". It means nothing built in was found as of the check date.
- Don't copy abstracts. Summarise in your own words and link the source.
