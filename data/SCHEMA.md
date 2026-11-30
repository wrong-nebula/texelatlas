# Draft entry schema (research agents read this)

Each technique draft is one JSON file: `data/drafts/<domain>/<id>.json`. `scripts/verify.mjs` later resolves every identifier against an authority. It **overwrites** titles, authors, years, venues and licenses with what the authority returned, and rejects anything it cannot resolve. So never guess an identifier. Look it up, and leave it out if you can't find it.

## Technique draft

```json
{
  "id": "radiance-cascades",
  "title": "Radiance Cascades",
  "aliases": ["RC"],
  "domain": "gi",
  "subdomain": "probe-based GI",
  "stage": "lighting",
  "realtime": "realtime",
  "platforms": ["webgl2", "webgpu", "desktop-gpu"],
  "year_introduced": 2023,
  "inputs": ["gbuffer", "sdf"],
  "outputs": ["radiance"],
  "style": "both",
  "dynamic": "dynamic",
  "summary": "One or two original sentences, at most 280 characters.",
  "how_it_works": "80–200 words of ORIGINAL markdown explaining the mechanism.",
  "when_to_use": "Markdown. 'Choose it when …' plus 'Prefer <other technique id> when …'. Name concrete neighbours.",
  "cost": { "class": "medium", "notes": "Qualitative unless a cited source gives numbers; if numbers, say which source and hardware." },
  "failure_modes": ["Short, concrete artifact or limitation", "…"],
  "sources": [
    { "role": "primary", "arxiv": "2505.02041", "title_hint": "exact title you found" },
    { "role": "primary", "doi": "10.1145/3550340.3564224", "title_hint": "…" },
    { "role": "implementation", "repo": "owner/name", "title_hint": "what it is" },
    { "role": "tutorial", "url": "https://…", "title_hint": "…", "author_hint": "…" },
    { "role": "talk", "url": "https://…", "title_hint": "…", "author_hint": "…", "venue_hint": "GDC 2023" }
  ],
  "presets": [],
  "related": ["ddgi", "voxel-cone-tracing"],
  "extends": [],
  "supersedes": [],
  "combines_with": [{ "id": "kuwahara-filter", "why": "One line of dataflow: what one produces that the other consumes or improves." }]
}
```

### Field rules
- `id`: kebab-case, canonical name, no domain prefix. Reuse ids exactly when you reference other techniques; check `data/drafts/*/` for ids other agents already wrote.
- `stage`: one of `geometry, material, lighting, visibility, volume, post, simulation, procedural, capture, generation, performance` (see `data/taxonomy.json`).
- `realtime`: `realtime` (inside a frame budget), `interactive` (seconds, progressive), or `offline`.
- `platforms`: any of `webgl2, webgpu, desktop-gpu, mobile-gpu, cuda, cpu, blender, houdini, unity, unreal, godot, python`. Only list platforms that have a real implementation or are an obvious native fit.
- `inputs` / `outputs`: use `io_types` from `data/taxonomy.json`. These drive combination compatibility, so be precise.
- `style`: `photoreal`, `stylized` or `both`. `dynamic`: `dynamic`, `static` or `both` (does it handle moving geometry and lights?).
- `cost.class`: `cheap` (well under 1 ms at 1080p on a mid desktop GPU), `medium` (1–4 ms), `heavy` (over 4 ms), `offline`. Use qualitative judgement and **do not invent benchmark numbers**.
- Prose (`summary`, `how_it_works`, `when_to_use`, `failure_modes`) must be **your own words**. Never paste an abstract or a paragraph from a paper, blog or README. Short technical terms are fine.

### Sources: hard rules
1. Every technique needs **at least one `primary` source**: the paper, talk or document that introduced or best defines it. Each source needs at least one identifier: `arxiv`, `doi`, `repo` or `url`.
2. **Look identifiers up; do not recall them.** Use, at most 5 requests a second:
   - OpenAlex: `curl -s "https://api.openalex.org/works?search=<url-encoded title>&per-page=3&select=id,doi,title,publication_year,ids"`. The `ids` field gives the DOI and sometimes the arXiv ID. An arXiv DOI looks like `10.48550/arxiv.2308.04079`.
   - Crossref: `curl -s "https://api.crossref.org/works?query.bibliographic=<title>&rows=3"`.
   - GitHub: `gh api repos/<owner>/<name> --jq '.full_name,.license.spdx_id,.archived'`.
   - **Do not call export.arxiv.org.** Its rate limit is shared, and the verify step checks arXiv centrally.
   - If you cannot find an identifier, leave the source out. A missing source is better than a wrong one.
3. `title_hint` is the exact title as the authority shows it, so the verifier can match it.
4. Prefer canonical locations:
   - the DOI (ACM, Wiley, Elsevier) or the arXiv ID for papers;
   - the official repo for code;
   - the author's own page for blogs and talks (GDC Vault, SIGGRAPH course pages, Advances in Real-Time Rendering pages);
   - JCGT papers through their jcgt.org URL.
5. **Not allowed:** pirated PDF mirrors, Scribd, random reuploads, link shorteners, AI-generated summary sites, or Medium reposts of someone else's work.
6. Implementations: 1–3 good ones per technique, preferring maintained repos with a license. Note three.js/WebGPU/TSL implementations when they exist.
7. Tutorials: 0–2 high-quality ones (e.g. Inigo Quilez articles, Maxime Heckel, The Book of Shaders, Catlike Coding, Ben Golus, Alan Wolfe, Matt Pharr's blog). Use the URL and the author's name.

### Privacy rule
Never mention the owner's private projects, folder names, or anything from `~/conductor`. The only exceptions are these public resource repos, which may appear as `implementation` sources when relevant:
- `wrong-nebula/Fast-SDF-AO`
- `wrong-nebula/afntc`
- `wrong-nebula/procgen-kit`
- `wrong-nebula/potemkin3D`
- `wrong-nebula/sillage3D`

## Presets (optional, 0–2 per technique; aim for about 1 in 3 techniques)

A preset is a named, attributed parameter set that gives someone a working starting point.

```json
{
  "id": "radiance-cascades-2d-default",
  "title": "2D radiance cascades, 4 cascades",
  "runtime": "glsl-fragment",
  "params": { "cascades": 4, "base_interval": 4.0 },
  "code": "// GLSL ES 3.0, Shadertoy-style\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) { … }",
  "basis": "Which source the parameters or algorithm come from: a sources[] index, or 'original'",
  "license_note": "For code adapted from a repo, that repo's license and copyright line. For code you wrote: 'written for this index'."
}
```

`runtime` values, and how each is proven:
- `glsl-fragment`
  - A self-contained GLSL ES 3.0 `mainImage(out vec4 fragColor, in vec2 fragCoord)`.
  - Uniforms available: `iResolution` (vec3) and `iTime` (float). No textures or buffers.
  - The harness renders it at 512×512 with `iTime = 1.5` in headless Chromium and **rejects it if it fails to compile or the frame is blank or flat**.
  - Put the params as `const`s at the top, mirroring `params`. Keep it under 120 lines. Good fits: noise, SDF raymarch scenes, dithering, tonemapping curves, sky models, toon ramps, Kuwahara on a procedural image, hatching.
- `three-material`
  - `params` are `MeshPhysicalMaterial` properties: `color` (hex string), `roughness`, `metalness`, `ior`, `transmission`, `thickness`, `clearcoat`, `clearcoatRoughness`, `sheen`, `sheenColor`, `iridescence`, `iridescenceIOR`, `anisotropy`, `specularIntensity`, `attenuationColor`, `attenuationDistance`.
  - Rendered on a sphere under a neutral studio environment.
  - Use measured values from physicallybased.info (CC0) when you can, and cite it.
- `three-tonemap`
  - `params`: `{ "toneMapping": "AgX" | "Neutral" | "ACESFilmic" | "Reinhard" | "Cineon", "exposure": 1.0 }`.
- `json-params`
  - Parameters for a technique that can't run in a browser harness (Blender, CUDA, Python, engine-specific). It is labelled "parameter preset" and verified only through its cited source.

Never invent "tuned" numbers and attribute them to a paper. If the values are your own sensible defaults, set `basis: "original"`.
