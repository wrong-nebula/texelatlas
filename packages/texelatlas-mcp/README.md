# `texelatlas-mcp`

Zero-dependency [Model Context Protocol (MCP)](https://modelcontextprotocol.io) server for **[Texel Atlas](https://texelatlas.vercel.app)** — a verified index of 450 3D graphics techniques with authority-verified papers, 100% 8-engine support matrices (3,600 cells), execution-fidelity classification, measured GPU weights (T4 / L4 / A100), TexelBench agent benchmarks, and visual artifact diagnostics.

## Quick start (`npx`)

Add to Claude Code, OpenCode, Cursor, or Windsurf:

```json
{
  "mcpServers": {
    "texelatlas": {
      "command": "npx",
      "args": ["-y", "texelatlas-mcp"]
    }
  }
}
```

When invoked outside a local Texel Atlas checkout, `texelatlas-mcp` fetches the static JSON API from `https://texelatlas.vercel.app` and caches it locally in `~/.cache/texelatlas-mcp/` (24h TTL) for fast offline reuse. Inside a local checkout (or with `--repo=/path/to/texelatlas`), it runs 100% offline directly against `data/` and unlocks local submission & CI Referee tools.

## 14 MCP Tools

| Tool | Purpose |
| --- | --- |
| `texel_scene_recipe` | Complete 6-stage 3D look-dev recipe (Sky/IBL, Shadows, AO/GI, Materials, Water/Atmosphere, Post/AA), starter scaffold, upgrade traps, and 8-point screenshot audit |
| `texel_search` | Hybrid retrieval (BM25 + facet rerank + `bge-small-en-v1.5` semantic neighbors + lineage graph RRF + symptom signals) |
| `texel_choose` | Constraint solver (`engine`, `stage`, `realtime`, `style`, `dynamic`, `max_cost`, `max_weight_x`, `weight_tier`) |
| `texel_get` | Full verified technique dossier with citations, presets, `execution_fidelity`, and T4/L4/A100 `gpu_weight` |
| `texel_diagnose` | Visual artifact matcher (16 curated archetypes + 1,866 documented field marks) |
| `texel_compare` | Head-to-head comparison of 2–4 techniques with fidelity guardrails, GPU timing ratios, and 8-engine support |
| `texel_engine_matrix` | Query verified `builtin`/`official`/`plugin`/`none` API switches & docs links for any of 8 engines |
| `texel_pipeline_scaffold` | Generate a dataflow-ordered starter pipeline (`threejs`, `webgpu`, `godot`, `unity`, `unreal`, `glsl`) |
| `texel_lineage` | Trace verified paper citations (`cites`/`cited_by`), `builds_on`, `combines_with`, and semantic neighbors |
| `texel_cross_check` | Dataflow compatibility (`outputs ∩ inputs`) and optimal pass ordering across 2–4 techniques |
| `texel_budget_plan` | Multi-stage frame-budget planner (`t4`/`l4`/`a100`) excluding conceptual diagrams by default |
| `texel_arena_list` | Open Cross bounties, missing WebGL2/WebGPU presets, and unknown support cells |
| `texel_scaffold_submission` | Create a schema-valid submission JSON (local checkout mode) |
| `texel_validate_submission` | Run the local CI Referee + headless WebGL2 render proof (local checkout mode) |

## MCP Resources & Prompts

- **Resources**: `texel://overview`, `texel://symptoms`, `texel://compare-curated`, `texel://technique/{id}`
- **Prompts**: `upgrade-3d-scene`, `diagnose-artifact`, `design-render-pipeline`, `compare-techniques`

## CLI Options

```bash
npx texelatlas-mcp --self-test
npx texelatlas-mcp --list-tools
npx texelatlas-mcp --base-url=https://texelatlas.vercel.app --refresh
npx texelatlas-mcp --repo=/path/to/texelatlas
```
