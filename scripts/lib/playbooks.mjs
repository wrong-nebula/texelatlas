// playbooks.mjs: TexelAtlas Agent Director — compact, zero-truncation Engine Playbooks,
// 6-Stage Scene Archetype Recipes, Prototype-to-Game-Quality Upgrade Tables, and
// 8-Point Visual Screenshot Critique Checklists. Zero external dependencies.

export const PLAYBOOK_ENGINES = [
  { id: 'threejs', label: 'Three.js', versionHint: 'r170–r187 (WebGL2 & WebGPU/TSL)' },
  { id: 'babylonjs', label: 'Babylon.js', versionHint: '8.x / 9.x (WebGL2 & WebGPU)' },
  { id: 'godot', label: 'Godot 4', versionHint: 'Godot 4.4–4.7 Forward+ / Mobile' },
  { id: 'unity', label: 'Unity 6', versionHint: 'URP / HDRP 17.x' },
  { id: 'unreal', label: 'Unreal Engine 5', versionHint: 'UE 5.4–5.7 (Lumen / Nanite / Substrate)' },
  { id: 'blender', label: 'Blender', versionHint: 'Blender 4.x / 5.x (Cycles & EEVEE Next)' },
  { id: 'webgpu', label: 'WebGPU / WGSL', versionHint: 'Native WebGPU + WGSL render/compute pipelines' },
];

export const SCENE_ARCHETYPES = [
  {
    id: 'outdoor-architecture',
    title: 'Outdoor Architecture & Historical Courtyard',
    summary: 'Sunlit or twilight monuments, courtyards, plazas, and walkable masonry with crisp close-up ornament and deep distance cues.',
    keywords: ['architecture', 'courtyard', 'alhambra', 'plaza', 'monument', 'castle', 'temple', 'street', 'historical', 'outdoor', 'building', 'city'],
    stages: {
      sky_ibl: ['hillaire-sky-atmosphere', 'rayleigh-mie-single-scattering', 'split-sum-ibl'],
      shadows: ['cascaded-shadow-maps', 'percentage-closer-soft-shadows'],
      ao_gi: ['n8ao', 'ground-truth-ambient-occlusion', 'multi-bounce-ambient-occlusion'],
      materials_micro: ['clearcoat-layer', 'parallax-occlusion-mapping', 'hex-tiling', 'weathering-simulation', 'toksvig-mipmapping'],
      water_volumes: ['exponential-height-fog', 'planar-reflections-oblique-clipping'],
      post_aa: ['agx-tonemapping', 'dual-filter-bloom', 'smaa'],
    },
  },
  {
    id: 'interior-product',
    title: 'Interior Lighting & Hero Product Look-Dev',
    summary: 'Walkable rooms, galleries, automotive/product turntables with accurate area lights, local reflections, and layered PBR materials.',
    keywords: ['interior', 'room', 'gallery', 'museum', 'product', 'car', 'automotive', 'studio', 'furniture', 'indoor', 'showroom', 'jewelry'],
    stages: {
      sky_ibl: ['split-sum-ibl', 'ltc-area-lights', 'reflection-probes-parallax-corrected-cubemaps'],
      shadows: ['percentage-closer-soft-shadows', 'contact-shadows'],
      ao_gi: ['ground-truth-ambient-occlusion', 'multi-bounce-ambient-occlusion', 'lightmap-baking'],
      materials_micro: ['disney-principled-brdf', 'clearcoat-layer', 'anisotropic-ggx', 'charlie-sheen', 'thin-film-iridescence'],
      water_volumes: ['screen-space-reflections'],
      post_aa: ['khronos-pbr-neutral', 'agx-tonemapping', 'smaa'],
    },
  },
  {
    id: 'stylized-npr',
    title: 'Stylized, Painterly & NPR Worlds',
    summary: 'Cohesive cel-shaded, watercolor, ink-contour, or dithered 3D worlds with clean silhouette discipline and anti-aliased shading bands.',
    keywords: ['stylized', 'npr', 'toon', 'cel', 'anime', 'painterly', 'watercolor', 'ink', 'comic', 'dither', 'retro', 'ghibli', 'moebius'],
    stages: {
      sky_ibl: ['hosek-wilkie-sky', 'environment-mapping-cubemaps'],
      shadows: ['cascaded-shadow-maps', 'percentage-closer-filtering'],
      ao_gi: ['n8ao', 'hbao'],
      materials_micro: ['toon-shading', 'toksvig-mipmapping', 'inverted-hull-outline'],
      water_volumes: ['exponential-height-fog'],
      post_aa: ['kuwahara-filter', 'xdog-stylization', 'ordered-dithering-bayer', 'agx-tonemapping', 'smaa'],
    },
  },
  {
    id: 'water-coastal',
    title: 'Ocean, Reflecting Pools & Coastal Environments',
    summary: 'Open seas, serene reflecting pools, and shorelines combining physical Fresnel, oblique planar reflections or FFT waves, and caustics.',
    keywords: ['water', 'ocean', 'sea', 'pool', 'lake', 'river', 'coast', 'beach', 'island', 'harbor', 'ship', 'fountain'],
    stages: {
      sky_ibl: ['hillaire-sky-atmosphere', 'hosek-wilkie-sky', 'split-sum-ibl'],
      shadows: ['cascaded-shadow-maps', 'percentage-closer-filtering'],
      ao_gi: ['ground-truth-ambient-occlusion', 'n8ao'],
      materials_micro: ['fresnel-schlick-approximation', 'weathering-simulation', 'hex-tiling'],
      water_volumes: ['planar-reflections-oblique-clipping', 'fft-ocean', 'gerstner-waves', 'water-caustics-realtime', 'exponential-height-fog'],
      post_aa: ['agx-tonemapping', 'dual-filter-bloom', 'smaa'],
    },
  },
  {
    id: 'terrain-foliage',
    title: 'Large Terrain, Forests & Open Landscapes',
    summary: 'Wide outdoor vistas with anti-aliased grass and foliage, distance LOD, non-repeating rock/ground textures, and atmospheric aerial perspective.',
    keywords: ['terrain', 'forest', 'mountain', 'landscape', 'nature', 'meadow', 'grass', 'trees', 'jungle', 'park', 'garden', 'valley'],
    stages: {
      sky_ibl: ['hillaire-sky-atmosphere', 'split-sum-ibl'],
      shadows: ['cascaded-shadow-maps', 'contact-shadows'],
      ao_gi: ['ground-truth-ambient-occlusion', 'multi-bounce-ambient-occlusion'],
      materials_micro: ['triplanar-mapping', 'hex-tiling', 'hashed-alpha-testing', 'grass-blade-rendering', 'octahedral-impostors'],
      water_volumes: ['exponential-height-fog', 'nubis-volumetric-clouds'],
      post_aa: ['agx-tonemapping', 'smaa', 'temporal-anti-aliasing'],
    },
  },
  {
    id: 'webgpu-showcase',
    title: 'Modern WebGPU / Compute-Driven 3D Pipeline',
    summary: 'GPU-driven rendering, reverse-Z depth precision, modern sky/GI, and WGSL compute/fragment passes targeting 60–120 fps.',
    keywords: ['webgpu', 'wgsl', 'compute', 'modern', 'next-gen', 'benchmark', 'high-fps', 'tsl', 'gpu-driven'],
    stages: {
      sky_ibl: ['hillaire-sky-atmosphere', 'radiance-cascades', 'split-sum-ibl'],
      shadows: ['cascaded-shadow-maps', 'reverse-z-depth-buffer'],
      ao_gi: ['ground-truth-ambient-occlusion', 'multi-bounce-ambient-occlusion'],
      materials_micro: ['openpbr-surface', 'normal-distribution-filtering', 'hex-tiling'],
      water_volumes: ['froxel-volumetric-fog', 'exponential-height-fog'],
      post_aa: ['agx-tonemapping', 'dual-filter-bloom', 'smaa'],
    },
  },
];

export const FEATURE_ADDONS = {
  water: ['planar-reflections-oblique-clipping', 'water-caustics-realtime', 'fresnel-schlick-approximation'],
  ocean: ['fft-ocean', 'gerstner-waves', 'water-caustics-realtime', 'fresnel-schlick-approximation'],
  foliage: ['hashed-alpha-testing', 'grass-blade-rendering', 'octahedral-impostors'],
  'carved-stone': ['parallax-occlusion-mapping', 'reoriented-normal-mapping', 'weathering-simulation', 'toksvig-mipmapping'],
  stone: ['parallax-occlusion-mapping', 'hex-tiling', 'weathering-simulation'],
  twilight: ['hillaire-sky-atmosphere', 'rayleigh-mie-single-scattering', 'exponential-height-fog', 'agx-tonemapping', 'dual-filter-bloom'],
  glass: ['clearcoat-layer', 'thin-film-iridescence', 'fresnel-schlick-approximation'],
  tiles: ['clearcoat-layer', 'toksvig-mipmapping', 'hex-tiling'],
  stylized: ['toon-shading', 'xdog-stylization', 'kuwahara-filter', 'ordered-dithering-bayer'],
  terrain: ['cdlod-terrain', 'triplanar-mapping', 'hex-tiling'],
  fog: ['exponential-height-fog', 'froxel-volumetric-fog'],
  interior: ['ltc-area-lights', 'reflection-probes-parallax-corrected-cubemaps', 'lightmap-baking'],
};

export const UPGRADE_TRAPS = [
  {
    shortcut: 'Single DirectionalLight shadow frustum covering >25m courtyard/world',
    symptom: 'Blurry, blocky shadows up close and floating column bases',
    upgrade_ids: ['cascaded-shadow-maps', 'percentage-closer-soft-shadows'],
    fix: 'Switch to Cascaded Shadow Maps (three.js `CSM` addon / built-in CSM in Godot/Unity/Unreal) or PCSS with tight near cascades (0.1–12m) and tuned normalBias.',
  },
  {
    shortcut: 'Plain MeshStandardMaterial everywhere with uniform roughness and basic canvas normal maps',
    symptom: 'Flat, plastic-looking floors, tiles, marble, and plaster with no material separation',
    upgrade_ids: ['clearcoat-layer', 'parallax-occlusion-mapping', 'toksvig-mipmapping'],
    fix: 'Use `MeshPhysicalMaterial` with `clearcoat` for glazed ceramics/wet stone, authored roughness/AO maps, POM or detail normals (`reoriented-normal-mapping`) on close-up carved surfaces, and `toksvig-mipmapping` to curb specular shimmer.',
  },
  {
    shortcut: 'Skipping screen-space AO or leaving default dark monochrome SSAO',
    symptom: 'Columns, furniture, and curbs look pasted onto floors, or white stucco turns muddy gray in corners',
    upgrade_ids: ['n8ao', 'ground-truth-ambient-occlusion', 'multi-bounce-ambient-occlusion'],
    fix: 'Enable `N8AO` or `GTAOPass` (with half-res depth-aware denoise) and apply a multi-bounce albedo tint so light stone crevices stay warm and natural.',
  },
  {
    shortcut: 'Simple repeating UV tiles on long walkways, walls, or terrain',
    symptom: 'Obvious grid/checkerboard repetition across 20m+ surfaces',
    upgrade_ids: ['hex-tiling', 'histogram-preserving-blending', 'weathering-simulation'],
    fix: 'Break periodicity with `hex-tiling` or stochastic blending, and layer world-space low-frequency weathering patina (rain streaks, darkened wet waterline, corner dirt).',
  },
  {
    shortcut: 'Hard alphaTest cutouts or alpha-blended foliage cards',
    symptom: 'Sparkling distant foliage aliasing or broken leaf sorting order',
    upgrade_ids: ['hashed-alpha-testing', 'octahedral-impostors'],
    fix: 'Use `alphaToCoverage: true` with hashed alpha testing (Wyman & McGuire, 2017) plus MSAA for order-independent anti-aliased foliage.',
  },
  {
    shortcut: 'Flat `FogExp2` + hand-coded 2-color sky gradient with uncalibrated exposure',
    symptom: 'Monochrome dusk/daylight wash with no aerial perspective or depth separation',
    upgrade_ids: ['hillaire-sky-atmosphere', 'exponential-height-fog', 'agx-tonemapping'],
    fix: 'Bake your physical sky dome into a `PMREMGenerator` IBL environment map so sky light matches architecture & water, add height-attenuated fog (`exponential-height-fog`), and finish with `AgXToneMapping` + selective HDR bloom (`threshold >= 0.9`).',
  },
  {
    shortcut: 'Hand-rolled `sin(x)*cos(y)` water ripples & caustics with linear reflection mix',
    symptom: 'Concentric stripe banding across foreground water and lifeless mirror tint',
    upgrade_ids: ['planar-reflections-oblique-clipping', 'fresnel-schlick-approximation', 'water-caustics-realtime'],
    fix: 'Use Lengyel oblique near-plane clipping for planar pools, physical Schlick Fresnel (`F0 = 0.02`), multi-directional / domain-warped damped ripples (avoid single-frequency rings), and Voronoi/refractive caustics.',
  },
];

export const SCENE_AUDIT_CHECKLIST = [
  {
    id: 'lighting-ibl',
    title: 'Lighting, IBL & Warm/Cool Contrast',
    check: 'Does the sky/environment actually illuminate shaded surfaces via prefiltered IBL (PMREM), with clear key-vs-fill color temperature contrast?',
    techniques: ['split-sum-ibl', 'hillaire-sky-atmosphere', 'ltc-area-lights'],
    symptom_archetype: 'fireflies-mc-noise',
  },
  {
    id: 'shadows-contact',
    title: 'Shadow Crispness & Contact Anchoring',
    check: 'Are close-up shadows sharp around column bases, arches, and props without acne or peter-panning?',
    techniques: ['cascaded-shadow-maps', 'percentage-closer-soft-shadows', 'contact-shadows'],
    symptom_archetype: 'shadow-acne',
  },
  {
    id: 'ao-depth',
    title: 'Ambient Occlusion & Crevice Readability',
    check: 'Do recessed corners, capitals, and wall-floor joints hold soft grounded contact shadows without turning white walls muddy gray?',
    techniques: ['n8ao', 'ground-truth-ambient-occlusion', 'multi-bounce-ambient-occlusion'],
    symptom_archetype: 'ssao-halos',
  },
  {
    id: 'material-separation',
    title: 'Material Separation & Specular Discipline',
    check: 'Do glazed tiles, wet stone, matte stucco, wood, and metal clearly separate in roughness, clearcoat, and Fresnel response without pixel shimmer?',
    techniques: ['clearcoat-layer', 'disney-principled-brdf', 'toksvig-mipmapping'],
    symptom_archetype: 'specular-aliasing',
  },
  {
    id: 'closeup-relief',
    title: 'Close-Up Surface Relief & Silhouette Depth',
    check: 'When walking up to walls, arches, and floors, do carved details show real parallax/normal depth instead of flat textured boxes?',
    techniques: ['parallax-occlusion-mapping', 'reoriented-normal-mapping', 'relief-mapping'],
    symptom_archetype: 'normal-map-seams',
  },
  {
    id: 'macro-tiling',
    title: 'Macro Variation & Weathering Patina',
    check: 'Are 20m+ walkways, walls, and ground planes free of visible UV tile grids, grounded by subtle world-space weathering and damp waterlines?',
    techniques: ['hex-tiling', 'histogram-preserving-blending', 'weathering-simulation'],
    symptom_archetype: 'texture-tiling-repetition',
  },
  {
    id: 'water-foliage-atmo',
    title: 'Water Reflections, Foliage & Atmospheric Depth',
    check: 'Are planar reflections aligned without ripple banding, foliage cutouts shimmer-free, and distant towers separated by height fog?',
    techniques: ['planar-reflections-oblique-clipping', 'hashed-alpha-testing', 'exponential-height-fog'],
    symptom_archetype: 'banding-quantization',
  },
  {
    id: 'tonemap-aa',
    title: 'Highlight Roll-Off, Bloom & Anti-Aliasing',
    check: 'Do bright lights and horizon highlights roll off smoothly under AgX / Neutral without hue clipping, and are architectural edges clean?',
    techniques: ['agx-tonemapping', 'dual-filter-bloom', 'smaa'],
    symptom_archetype: 'tonemap-hue-skew',
  },
];

export const ENGINE_NOTES = {
  threejs: {
    pipeline_order: [
      '1. `WebGLRenderer({ antialias: true, powerPreference: "high-performance" })` with `toneMapping = THREE.AgXToneMapping`, `outputColorSpace = THREE.SRGBColorSpace`.',
      '2. Bake sky dome once (or on time-of-day change) via `PMREMGenerator.fromScene(skyScene)` → assign to `scene.environment` so every PBR material shares sky IBL.',
      '3. For scenes >20m, replace single `DirectionalLight` shadow camera with `CSM` (`three/addons/csm/CSM.js`) so near cascades stay razor-sharp.',
      '4. Render synchronous planar reflections (with Lengyel oblique near-plane clip) BEFORE `composer.render()` into a linear `HalfFloatType` render target (disable `renderer.toneMapping` during offscreen RT render, or keep linear HDR).',
      '5. Desktop `EffectComposer`: allocate `WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 })` → `RenderPass` → `GTAOPass` (or `n8ao` npm package for faster half-res multi-bounce AO) → subtle `UnrealBloomPass(res, 0.15, 0.4, 0.92)` → `OutputPass` (applies AgX + sRGB exactly once!).',
      '6. Close-up ornament & surfaces: use `MeshPhysicalMaterial` (`clearcoat`, `clearcoatRoughness`, `sheen`, `envMapIntensity`), `alphaToCoverage: true` for foliage, and `onBeforeCompile` / WebGPU TSL for `hex-tiling`, `parallax-occlusion-mapping`, and `exponential-height-fog`.',
    ],
    gotchas: [
      'Never apply tone mapping inside a custom water/sky `ShaderMaterial` when using `EffectComposer` + `OutputPass` — output linear HDR radiance and let `OutputPass` tone-map once.',
      'Default `EffectComposer` uses `UnsignedByteType` (clips HDR bloom & causes banding!). Always pass a `HalfFloatType` render target with `samples: 4` (WebGL2 MSAA).',
      'A single 68m orthographic shadow frustum at 2048px gives only ~3.3 cm/texel — use `CSM` (`cascades: 3–4`, `maxFar: 65`) so close-up columns get sub-centimeter shadows.',
      'On mobile (`isMobile`), drop `EffectComposer` (render directly with `AgXToneMapping`), halve planar reflection resolution (`512px`), and keep `alphaToCoverage` + `PMREM` IBL for high visual quality at 60 fps.',
    ],
  },
  babylonjs: {
    pipeline_order: [
      '1. `PBRMaterial` / `OpenPBRMaterial` with prefiltered `.env` IBL (`scene.environmentTexture`).',
      '2. `CascadedShadowGenerator` (`usePercentageCloserFiltering = true` or `useContactHardeningShadow = true`).',
      '3. `MirrorTexture` with `clipPlane` for reflecting pools; `@babylonjs/addons` `Atmosphere` for physical sky.',
      '4. `SSAO2RenderingPipeline` (expensiveBlur = true) + `DefaultRenderingPipeline` (`bloomEnabled`, `fxaaEnabled`, `imageProcessing.toneMappingType = AGX`).',
    ],
    gotchas: [
      'Enable `scene.imageProcessingConfiguration.toneMappingEnabled = true` with `TONEMAPPING_KHR_PBR_NEUTRAL` or `TONEMAPPING_ACES` and avoid double-tonemapping in custom `NodeMaterial` graphs.',
      'Use `CascadedShadowGenerator.stabilizeCascades = true` to stop shadow swimming during first-person walking.',
    ],
  },
  godot: {
    pipeline_order: [
      '1. Forward+ renderer with `WorldEnvironment`: `PhysicalSkyMaterial` + `TonemapMode = AGX` + `sdfgi_enabled` or `VoxelGI` + `ssao_enabled` (with `ssao_light_affect`).',
      '2. `DirectionalLight3D` with `PSSM 4 Splits` (`directional_shadow_blend_splits = true`) and tight `max_distance`.',
      '3. `StandardMaterial3D`: enable `clearcoat`, `heightmap_deep_parallax` (POM) for close-up stonework, and `ALPHA_HASH` / `ALPHA_ANTIALIASING_ALPHA_TO_COVERAGE` for foliage.',
      '4. `VolumetricFog` or height-attenuated `Fog` + `Glow` (`hdr_threshold = 1.0`, `blend_mode = Softlight/Additive`) + `taa` or `msaa_3d = 4x`.',
    ],
    gotchas: [
      'Enable `directional_shadow_blend_splits = true` to avoid visible cascade seam lines across large courtyards.',
      'When using `heightmap_deep_parallax`, keep `min_layers >= 8, max_layers >= 24` and pair with normal maps so grazing angles stay crisp.',
    ],
  },
  unity: {
    pipeline_order: [
      '1. URP/HDRP Linear color space + `Volume` (`Tonemapping = Neutral` or `ACES`, selective `Bloom`, `Screen Space Ambient Occlusion` with `After Opaque`).',
      '2. URP `UniversalRenderPipelineAsset` 4-cascade shadows (`Soft Shadows = High`) or HDRP `PCSS` + `Contact Shadows`.',
      '3. HDRP `Physically Based Sky` + `Volumetric Fog` + `Planar Reflection Probe` for pools/floors; URP `Lit`/`Complex Lit` with Clear Coat.',
      '4. Enable `RenderGraph` pass merging, `SMAA` / `TAA`, and `Alpha Clipping` + `Alpha-to-Coverage` for foliage.',
    ],
    gotchas: [
      'Set Reflection Probe box projection (`Box Projection = true`) for courtyards and interiors so specular reflections align with walls.',
      'Keep directional shadow distance tight (40–70m for architectural walkthroughs) to preserve close-up texel density.',
    ],
  },
  unreal: {
    pipeline_order: [
      '1. `SkyAtmosphere` + `DirectionalLight` (Atmosphere Sun Light) + `SkyLight` (`Real Time Capture = true`) + `ExponentialHeightFog` (`Volumetric Fog`).',
      '2. `Lumen` Global Illumination & Reflections + `Virtual Shadow Maps` + `Nanite` for high-detail masonry and carved ornament.',
      '3. `Substrate` (or `Clear Coat` / `Subsurface Profile`) materials with `ParallaxOcclusionMapping` material function where Nanite isn\'t used.',
      '4. `PostProcessVolume`: `TSR` anti-aliasing, calibrated manual EV100 exposure, subtle `Bloom`, and Filmic/AgX tone curve.',
    ],
    gotchas: [
      'On reflecting pools, enable `Hit Lighting for Reflections` in Lumen or add a `PlanarReflection` actor when crystal-clear mirror fidelity is required.',
      'Disable `Auto Exposure` spikes during courtyard-to-portico walks by clamping Min/Max EV100 tightly.',
    ],
  },
  blender: {
    pipeline_order: [
      '1. Color Management: `View Transform = AgX` (`Look = Punchy` or `Medium High Contrast`).',
      '2. World Shader: `Nishita Sky Texture` (driving both background and indirect IBL).',
      '3. `Principled BSDF` (OpenPBR-aligned): author Roughness, Coat Weight (for glazed tiles/wet stone), Sheen, and Adaptive Subdivision Displacement or Bump.',
      '4. EEVEE Next: enable `Raytracing` (screen-trace GI & reflections), `Jittered Shadows`, and `Volumetrics` for atmospheric depth.',
    ],
    gotchas: [
      'Always use `AgX` over legacy `Filmic` to preserve warm sunset/twilight stone hues without yellow-clipping highlights.',
      'Break procedural texture repetition on large floors with `Voronoi` / hex-tiling node groups + Ambient Occlusion node driving crevice dirt.',
    ],
  },
  webgpu: {
    pipeline_order: [
      '1. Configure `canvas.getContext("webgpu")` with `rgba16float` HDR offscreen target + `depth32float` **Reverse-Z** (`depthCompare: "greater-equal"`, clear `0.0`).',
      '2. Compute pass: precompute sky transmittance/multi-scattering LUT (`hillaire-sky-atmosphere`) and prefiltered IBL cubemap once at startup.',
      '3. Geometry pass: CSM shadow maps → main PBR pass (`openpbr-surface` / GGX + `normal-distribution-filtering` + `hex-tiling` + `alphaToCoverageEnabled` for foliage).',
      '4. Post chain: compute `GTAO` → dual-filter downsample/upsample bloom → `AgX` tonemap + `SMAA` into swapchain.',
    ],
    gotchas: [
      'Use `depth32float` Reverse-Z (`near = 1.0, far = 0.0`) from day one to eliminate Z-fighting across 0.1m–500m architectural scenes.',
      'Check `adapter.features.has("timestamp-query")` before enabling GPU pass profiling; fall back cleanly to `queue.onSubmittedWorkDone()`.',
    ],
  },
};

function normalizeText(s = '') {
  return String(s).toLowerCase().trim();
}

export function matchArchetype(query = '') {
  const q = normalizeText(query);
  if (!q) return SCENE_ARCHETYPES[0];
  const exact = SCENE_ARCHETYPES.find((a) => a.id === q);
  if (exact) return exact;
  let best = SCENE_ARCHETYPES[0];
  let bestScore = -1;
  for (const a of SCENE_ARCHETYPES) {
    let score = 0;
    for (const kw of a.keywords) {
      if (q.includes(kw)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

/**
 * Build a structured 6-stage scene recipe for an engine + archetype + feature flags.
 * Used by both `texel_scene_recipe` (MCP) and `/api/v1/playbooks.json`.
 */
export function buildSceneRecipe({
  engine = 'threejs',
  archetype = 'outdoor-architecture',
  features = [],
  lighting = '',
  targetFps = 60,
  support = {},
  techniquesMap = new Map(),
  gpuWeights = {},
} = {}) {
  const eng = PLAYBOOK_ENGINES.some((e) => e.id === engine) ? engine : 'threejs';
  const arch = matchArchetype(archetype);
  const featureList = (Array.isArray(features) ? features : String(features || '').split(','))
    .map((f) => normalizeText(f))
    .filter(Boolean);
  if (lighting) featureList.push(normalizeText(lighting));

  const engCells = support?.[eng]?.cells || {};
  const levelRank = { builtin: 0, official: 1, plugin: 2, none: 3, 'n/a': 4, unknown: 5 };

  const decorate = (id) => {
    const t = techniquesMap.get ? techniquesMap.get(id) : techniquesMap[id];
    const cell = engCells[id] || null;
    const gw = gpuWeights?.by_technique?.[id] || null;
    return {
      id,
      title: t?.title || id,
      stage: t?.stage || null,
      cost_class: t?.cost?.class || null,
      support_level: cell?.level || 'unknown',
      engine_how: cell?.how || null,
      t4_p50_ms: Number.isFinite(gw?.p50_ms) ? gw.p50_ms : null,
      url: `https://texelatlas.vercel.app/t/${id}.md`,
    };
  };

  // Merge archetype stage candidates + feature addons, prioritizing engine built-in/official picks
  const stageLabels = [
    ['sky_ibl', '1. Sky & Image-Based Lighting'],
    ['shadows', '2. Shadows'],
    ['ao_gi', '3. Ambient Occlusion & Indirect Light'],
    ['materials_micro', '4. Surface BRDF, Micro-Relief & Tiling'],
    ['water_volumes', '5. Water, Reflections & Atmosphere'],
    ['post_aa', '6. Tonemapping, Bloom & Anti-Aliasing'],
  ];

  const extraIds = new Set();
  for (const feat of featureList) {
    for (const [k, ids] of Object.entries(FEATURE_ADDONS)) {
      if (feat.includes(k) || k.includes(feat)) {
        for (const id of ids) extraIds.add(id);
      }
    }
  }

  const stageBuckets = Object.fromEntries(stageLabels.map(([k]) => [k, [...(arch.stages[k] || [])]]));
  for (const id of extraIds) {
    const t = techniquesMap.get ? techniquesMap.get(id) : techniquesMap[id];
    if (!t) continue;
    let bucket = 'materials_micro';
    if (t.domain === 'gi' || /sky|atmosphere/.test(id)) bucket = 'sky_ibl';
    else if (t.domain === 'visibility' && /shadow/.test(id)) bucket = 'shadows';
    else if (t.domain === 'visibility' || /ao|gi/.test(id)) bucket = 'ao_gi';
    else if (t.domain === 'volumes' || /water|ocean|fog|reflect/.test(id)) bucket = 'water_volumes';
    else if (t.domain === 'post') bucket = 'post_aa';
    if (!stageBuckets[bucket].includes(id)) stageBuckets[bucket].unshift(id);
  }

  const budgetMs = Number((1000 / Math.max(15, Number(targetFps) || 60)).toFixed(2));
  const stages = stageLabels.map(([key, label]) => {
    const items = stageBuckets[key]
      .filter((id) => (techniquesMap.get ? techniquesMap.has(id) : Boolean(techniquesMap[id])))
      .map(decorate)
      .sort((a, b) => (levelRank[a.support_level] ?? 9) - (levelRank[b.support_level] ?? 9));
    return { key, label, recommended: items.slice(0, 4) };
  });

  const primaryIds = [...new Set(stages.flatMap((s) => s.recommended.slice(0, 2).map((x) => x.id)))];
  const estimatedMs = Number(
    stages
      .flatMap((s) => s.recommended.slice(0, 1))
      .reduce((acc, x) => acc + (Number.isFinite(x.t4_p50_ms) ? x.t4_p50_ms : 0), 0)
      .toFixed(3)
  );

  return {
    engine: eng,
    archetype: arch.id,
    archetype_title: arch.title,
    summary: arch.summary,
    target_fps: Number(targetFps) || 60,
    frame_budget_ms: budgetMs,
    estimated_timed_ms_t4: estimatedMs,
    features_applied: [...new Set(featureList)],
    stages,
    primary_technique_ids: primaryIds,
    pipeline_order: ENGINE_NOTES[eng]?.pipeline_order || [],
    engine_gotchas: ENGINE_NOTES[eng]?.gotchas || [],
    avoid_shortcuts: UPGRADE_TRAPS,
    visual_audit_checklist: SCENE_AUDIT_CHECKLIST,
  };
}

/**
 * Render a compact, zero-truncation (< 9 KB) Markdown Engine Playbook for `/guides/<engine>.md`.
 */
export function renderEnginePlaybookMd(ctx, engineId) {
  const engMeta = PLAYBOOK_ENGINES.find((e) => e.id === engineId);
  if (!engMeta) return '';
  const SITE = ctx.SITE;
  const engDoc = ctx.support?.[engineId] || { cells: {} };
  const cells = engDoc.cells || {};
  const notes = ENGINE_NOTES[engineId] || { pipeline_order: [], gotchas: [] };

  // Collect high-impact built-in / official / plugin techniques grouped by practical stage
  const stageGroups = [
    ['Sky, IBL & GI', (t) => t.domain === 'gi' || (t.domain === 'volumes' && /sky|atmosphere/.test(t.id))],
    ['Shadows & Ambient Occlusion', (t) => t.domain === 'visibility'],
    ['Materials, BRDF & Micro-Detail', (t) => t.domain === 'materials'],
    ['Water, Fog & Volumes', (t) => t.domain === 'volumes' && !/sky|atmosphere/.test(t.id)],
    ['Post-Processing, Tonemapping & AA', (t) => t.domain === 'post'],
    ['Stylized, Foliage & Performance', (t) => ['npr', 'procgen', 'performance', 'geometry'].includes(t.domain)],
  ];

  const levelOrd = { builtin: 0, official: 1, plugin: 2 };
  const featuredIds = new Set([
    ...SCENE_ARCHETYPES.flatMap((a) => Object.values(a.stages).flat()),
    ...UPGRADE_TRAPS.flatMap((tr) => tr.upgrade_ids),
    ...Object.values(FEATURE_ADDONS).flat(),
  ]);
  const activeEntries = Object.entries(cells)
    .filter(([, c]) => c && ['builtin', 'official', 'plugin'].includes(c.level))
    .map(([id, c]) => {
      const t = ctx.techniques.get(id);
      if (!t) return null;
      const gw = ctx.gpuWeightOf?.(id);
      return { id, t, c, gw, featured: featuredIds.has(id) ? 0 : 1 };
    })
    .filter(Boolean);

  const L = [
    `# TexelAtlas ${engMeta.label} 3D Look-Dev Playbook`,
    '',
    `> Compact, zero-truncation agent guide for building game-quality 3D scenes in **${engMeta.label}** (${engMeta.versionHint}; verified against \`${engDoc.engine_version || engMeta.versionHint}\`).`,
    `> Read this BEFORE writing scene code. Every technique \`slug\` resolves to \`${SITE}/t/<slug>.md\` with verified equations, parameters, and failure modes.`,
    '',
    `## 1. Recommended ${engMeta.label} Pipeline Architecture`,
    '',
    ...notes.pipeline_order.map((x) => `- ${x}`),
    '',
    `## 2. Scene Archetype Recipes (Pick 1 Technique Per Stage)`,
    '',
  ];

  for (const arch of SCENE_ARCHETYPES.slice(0, 5)) {
    const picks = Object.entries(arch.stages).map(([stKey, ids]) => {
      const best = ids
        .slice()
        .sort((a, b) => (levelOrd[cells[a]?.level] ?? 9) - (levelOrd[cells[b]?.level] ?? 9))
        .slice(0, 2)
        .map((id) => {
          const lv = cells[id]?.level;
          const tag = lv && lv !== 'none' && lv !== 'n/a' ? ` (${lv})` : '';
          return `\`${id}\`${tag}`;
        })
        .join(' + ');
      return `**${stKey.replace('_', '/')}**: ${best}`;
    });
    L.push(`### ${arch.title} (\`${arch.id}\`)`);
    L.push(`${arch.summary}`);
    L.push(`- ${picks.join(' · ')}`, '');
  }

  L.push(
    `## 3. Prototype Shortcuts to Avoid (Upgrade Table)`,
    '',
    '| Common Agent Shortcut | Visual Symptom | TexelAtlas Upgrade |',
    '|---|---|---|',
    ...UPGRADE_TRAPS.map((tr) => `| ${tr.shortcut} | ${tr.symptom} | ${tr.upgrade_ids.map((id) => `\`${id}\``).join(', ')} — ${tr.fix} |`),
    '',
    `## 4. ${engMeta.label} Pitfalls & Pass Ordering`,
    '',
    ...notes.gotchas.map((g) => `- ${g}`),
    '',
    `## 5. Top Verified ${engMeta.label} Built-In & Official Switches (${activeEntries.length} total; fetch \`${SITE}/t/<slug>.md\`)`,
    ''
  );

  for (const [grpName, pred] of stageGroups) {
    const items = activeEntries
      .filter((x) => pred(x.t))
      .sort((a, b) => (a.featured - b.featured) || (levelOrd[a.c.level] - levelOrd[b.c.level]) || (a.gw?.p50_ms ?? 99) - (b.gw?.p50_ms ?? 99) || a.t.title.localeCompare(b.t.title))
      .slice(0, 6);
    if (!items.length) continue;
    L.push(`### ${grpName}`);
    for (const { id, t, c, gw } of items) {
      const cost = Number.isFinite(gw?.p50_ms) ? ` · ${gw.p50_ms}ms T4` : '';
      const how = c.how ? ` — \`${String(c.how).slice(0, 95)}\`` : '';
      L.push(`- **${t.title}** (\`${id}\`) [${c.level}${cost}]${how}`);
    }
    L.push('');
  }

  L.push(
    '## 6. Mandatory Post-Render Visual Audit',
    '',
    `After capturing screenshots of your running ${engMeta.label} scene, run the 8-point audit at ${SITE}/guides/scene-audit.md and match any visual defect against ${SITE}/api/v1/symptoms.json (or MCP \`texel_diagnose\`).`,
    ''
  );

  return L.join('\n');
}

export function renderSceneAuditMd(ctx) {
  const SITE = ctx.SITE;
  const L = [
    '# TexelAtlas 8-Point 3D Scene Visual Audit & Upgrade Protocol',
    '',
    '> Run this checklist on real captured screenshots after your first working build, BEFORE declaring a 3D scene done.',
    `> For any artifact you spot, query \`${SITE}/api/v1/symptoms.json\` (or MCP \`texel_diagnose\`) for exact remedies.`,
    '',
    '## The 8-Point Field-Mark Audit',
    '',
  ];
  SCENE_AUDIT_CHECKLIST.forEach((item, idx) => {
    L.push(`### ${idx + 1}. ${item.title}`);
    L.push(`- **Inspect:** ${item.check}`);
    L.push(`- **Prescribed TexelAtlas methods:** ${item.techniques.map((id) => `[${ctx.techniques.get(id)?.title || id}](${SITE}/t/${id}.md)`).join(' · ')}`);
    L.push(`- **Related symptom key:** \`${item.symptom_archetype}\` (${SITE}/diagnose/#${item.symptom_archetype})`, '');
  });
  L.push(
    '## Upgrade Loop Rule',
    '',
    '1. Capture at least 3 views (hero establishing shot, close-up architectural/material surface, and grazing-angle reflection/shadow view).',
    '2. Score all 8 checkpoints honestly against the actual pixels — not what your code *intended* to draw.',
    '3. Pick the top 2–3 weakest checkpoints, fetch their `/t/<id>.md` entries (for equations, presets, and failure modes), upgrade the scene, and re-capture screenshots to verify the visual delta.',
    ''
  );
  return L.join('\n');
}
