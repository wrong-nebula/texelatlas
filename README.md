# Texel: a field guide to 3D techniques

Texel is a static site that indexes 3D graphics techniques. Each technique lists its papers, code, presets, engine support and combination ideas. It is built to be read by people and by LLM agents.

**Proven, not curated.**
- Every author, year, venue, license and link was returned by an authority (arXiv, Crossref, doi.org, GitHub, or the live page plus Wayback) on a recorded date.
- Every web-runnable preset was rendered in headless Chromium.
- Every "built in" engine claim links to a docs page that names the feature.

- Site: https://texelatlas.vercel.app
- Repository: https://github.com/wrong-nebula/texelatlas
- License: Texel's own text and data are CC BY 4.0. Linked sources keep their own licenses.

## Layout

```
data/
  taxonomy.json            12 families, stages, io-types, search synonyms
  drafts/<family>/*.json   research drafts (input to verify)
  techniques/*.json        verified technique hubs (output of verify)
  sources/*.json           authority-resolved sources with per-field provenance
  support/<engine>.json    engine support claims (input to verify-support)
  enrich/solves-*.json     "reach for it when" symptom phrases
  ideas/*.json             crosses (combination ideas) with logged prior-art searches
  _provenance/             verify / support / preset-proof / lineage reports
scripts/                   the pipeline (below); lib/ holds the HTML, markdown, BM25 and helpers
site/                      static assets: css, js, fonts, specimens (preset renders), rag/ (embedding pack)
eval/                      held-out retrieval queries (the test set is sealed by hash) and results
```

## Pipeline

| Step | Command | Network | What it does |
|---|---|---|---|
| Verify sources | `node scripts/verify.mjs` | yes | Resolves every identifier and promotes drafts with a verified primary source |
| Verify engine support | `node scripts/verify-support.mjs` | yes | Fetches each docs URL and requires the claimed name to appear on the page |
| Prove presets | `node scripts/prove-presets.mjs` | no | Renders GLSL, three.js material and tonemap presets in headless Chromium and rejects blank or flat frames |
| Lineage | `node scripts/lineage.mjs` | yes | Citation edges between techniques from Crossref and Semantic Scholar reference lists |
| Cross matrix | `node scripts/cross-matrix.mjs` | no | Dataflow-compatible technique pairs (output io-type → input io-type) |
| Prior art | `node scripts/prior-art.mjs` | yes | Logged arXiv and GitHub searches for each cross |
| Build | `node scripts/build.mjs` | no | Writes data to `dist/` as HTML, `.md` mirrors, JSON API, llms.txt, BM25 index and sitemap. Zero dependencies; this is Vercel's build command |
| Embed | `node scripts/embed.mjs` | first run only | `bge-small-en-v1.5` int8 RAG pack plus the semantic "similar species" graph |
| Evaluate | `node scripts/eval-retrieval.mjs dev\|test` | first run only | Recall@5 on queries written before indexing; the test set is hash-sealed |
| Sweep | `node scripts/sweep.mjs` | yes | New arXiv cs.GR papers and changed cited repos, queued for drafting |

Typical refresh: `sweep` → draft → `verify` → `verify-support` → `prove` → `lineage` → `build` → `embed` → `build` → `eval`.

Dev-only dependencies (`playwright`, `@huggingface/transformers`, `three`) are never needed by the Vercel build.

## Standardized GPU Weight Benchmark (Google Colab)

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/wrong-nebula/texelatlas/blob/main/notebooks/texel_gpu_bench.ipynb)

Measure every live WebGL2 specimen in the corpus on a standardized cloud NVIDIA T4 GPU (`1920×1080`, hardware `GL_TIME_ELAPSED` timer queries via headless EGL) normalized against a fixed `1.0×` reference shader with periodic thermal-drift checks:

1. Open `notebooks/texel_gpu_bench.ipynb` in Google Colab and select **Runtime → Change runtime type → T4 GPU**.
2. Run all cells (~2 minutes for all 180 live specimens) and download `gpu-weights.json`.
3. Import and rebuild locally:
   ```bash
   node scripts/import-gpu-weights.mjs ~/Downloads/gpu-weights.json
   node scripts/build.mjs
   ```

## Privacy rules enforced by the build
- The build fails if a shipped file contains a local path, a non-allow-listed owner repository, or the owner's name.
- Owner projects appear only when they are public, reusable resources: Fast-SDF-AO, AF-NTC, procgen-kit, potemkin3D, sillage3D.

## Design
The visual world is a natural-history field guide:
- **Families:** colour thumb tabs on the page edge.
- **Accounts:** each technique is a species account with an authority line ("Jimenez et al., 2016").
- **Range:** an engine support map.
- **Plates:** specimen images rendered from presets.
- **Crosses:** combinations in botanical hybrid notation.

Design records live in `PRODUCT.md`, `DESIGN.md` and `.impeccable/`.
