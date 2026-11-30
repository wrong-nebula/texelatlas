# Engine support matrix (engine agents read this)

For each technique id in `data/techniques/*.json`, record whether the engine ships it **out of the box**, and how to switch it on. Write one file per engine: `data/support/<engine>.json`.

```json
{
  "engine": "threejs",
  "engine_version": "r187",
  "checked": "2026-11-30",
  "cells": {
    "percentage-closer-filtering": {
      "level": "builtin",
      "how": "renderer.shadowMap.type = THREE.PCFSoftShadowMap",
      "evidence": [{ "url": "https://threejs.org/docs/#api/en/constants/Renderer", "match": "PCFSoftShadowMap" }],
      "since": "r71",
      "note": "Optional, at most 140 characters, e.g. 'WebGLRenderer only; WebGPURenderer uses ShadowNode'."
    },
    "ground-truth-ambient-occlusion": {
      "level": "official",
      "how": "import { ao } from 'three/addons/tsl/display/GTAONode.js'",
      "evidence": [{ "url": "https://github.com/mrdoob/three.js/blob/r187/examples/jsm/tsl/display/GTAONode.js", "match": "GTAONode" }]
    },
    "screen-space-ambient-occlusion": {
      "level": "plugin",
      "how": "npm i n8ao",
      "evidence": [{ "url": "https://github.com/N8python/n8ao", "match": "N8AO" }]
    },
    "radiance-cascades": { "level": "none" }
  }
}
```

## Levels
- `builtin`: ships in the engine or core renderer and is enabled by a setting, component, node or checkbox, with no extra code.
- `official`: an official add-on, example module, first-party package or plugin from the engine's maintainers (three.js `examples/jsm`, a Unity package, an Unreal plugin shipped with the engine, a Godot official demo or addon).
- `plugin`: a maintained third-party library or asset for this engine, with a public repo or store page.
- `none`: nothing built in or official was found. You would have to implement it. Omit `evidence`.
- `n/a`: the concept does not apply to this engine or API (e.g. "mesh shaders" in WebGPU, which the API does not expose). Give a one-line `note`.

Skip a technique entirely (leave it out of `cells`) if you are unsure. A missing cell renders as "not researched", which is honest. A wrong `builtin` is not.

## Evidence rules (`scripts/verify-support.mjs` checks every row)
1. `builtin`, `official` and `plugin` need at least one `evidence` URL on the **engine's own docs, manual, API reference, official repo or official examples**. For `plugin`, the third-party repo itself counts.
2. `match` is a short string (a class, function, setting or option name) that **literally appears on that page's HTML or raw source**. The verifier fetches the URL and searches for it.
   - For GitHub files, use `https://github.com/<owner>/<repo>/blob/<tag>/<path>`. The verifier also fetches the raw file.
   - For pages rendered by JavaScript (some docs sites), point at the raw source or a static page.
3. `how` is the exact API, setting path or menu path (e.g. Unity: "URP Renderer > Add Renderer Feature > Screen Space Ambient Occlusion"; Unreal: "Project Settings > Rendering > Global Illumination > Dynamic Global Illumination Method = Lumen").
4. Never invent class names, menu paths or settings. If you can't confirm it on a page, use `none` or leave the technique out.
5. Use the current stable version: three.js r187, Godot 4.5/4.6, Unity 6, Unreal 5.6/5.7, Blender 4.5/5.x, the Babylon.js 8 line. WebGPU means the W3C spec plus WGSL. Metal means Metal 3/4 plus MetalFX.
6. Throttle to at most 4 requests a second. Use `curl -sL` for pages and `gh api` for GitHub.

## Engines
`threejs`, `babylonjs`, `godot`, `unity`, `unreal`, `blender`, `webgpu`, `metal`.

For the two API columns, `webgpu` and `metal`:
- `builtin` means the API exposes it as a primitive or framework feature. Examples: MetalFX temporal upscaling; hardware ray tracing in Metal; `texture-compression-bc` and `-astc` features in WebGPU.
- `none` means you build it yourself in shaders or compute. That is the usual case for algorithmic techniques.
- Algorithmic techniques usually mark `none` for API columns. That's correct, not a failure.
