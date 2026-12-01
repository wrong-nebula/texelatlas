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
    title: 'Outdoor Architecture',
    summary: 'Daylight or dusk exteriors, streets, plazas, buildings, and walkable outdoor spaces with crisp near-to-far shadows and atmospheric depth.',
    keywords: ['architecture', 'exterior', 'city', 'street', 'plaza', 'monument', 'castle', 'temple', 'courtyard', 'outdoor', 'building', 'urban', 'ruins'],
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
    title: 'Interiors, Characters & Product Look-Dev',
    summary: 'Rooms, galleries, character portraits, and automotive/product turntables with accurate area lights, local reflections, and layered PBR materials.',
    keywords: ['interior', 'room', 'gallery', 'museum', 'product', 'car', 'automotive', 'studio', 'furniture', 'indoor', 'showroom', 'jewelry', 'character', 'portrait', 'turntable'],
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
    id: 'scifi-night-neon',
    title: 'Sci-Fi, Cyberpunk, Space & Night Scenes',
    summary: 'Dark moody interiors, rain-slicked neon streets, cockpits, and space environments with area lights, wet reflections, volumetric beams, and controlled HDR bloom.',
    keywords: ['scifi', 'sci-fi', 'cyberpunk', 'neon', 'space', 'station', 'ship', 'night', 'dark', 'rain', 'futuristic', 'corridor', 'mech', 'horror', 'dungeon'],
    stages: {
      sky_ibl: ['split-sum-ibl', 'ltc-area-lights', 'environment-mapping-cubemaps'],
      shadows: ['percentage-closer-soft-shadows', 'contact-shadows'],
      ao_gi: ['ground-truth-ambient-occlusion', 'n8ao', 'screen-space-gi'],
      materials_micro: ['anisotropic-ggx', 'clearcoat-layer', 'thin-film-iridescence', 'toksvig-mipmapping'],
      water_volumes: ['screen-space-reflections', 'froxel-volumetric-fog', 'volumetric-light-scattering-god-rays', 'exponential-height-fog'],
      post_aa: ['agx-tonemapping', 'dual-filter-bloom', 'smaa'],
    },
  },
  {
    id: 'stylized-npr',
    title: 'Stylized, Painterly & NPR Worlds',
    summary: 'Cohesive cel-shaded, anime, watercolor, ink-contour, or dithered 3D worlds with clean silhouette discipline and anti-aliased shading bands.',
    keywords: ['stylized', 'npr', 'toon', 'cel', 'anime', 'painterly', 'watercolor', 'ink', 'comic', 'dither', 'retro', 'low-poly', 'cartoon'],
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
    title: 'Oceans, Lakes & Coastal Environments',
    summary: 'Open seas, rivers, pools, and shorelines combining physical Fresnel, oblique planar reflections or FFT/Gerstner waves, and caustics.',
    keywords: ['water', 'ocean', 'sea', 'pool', 'lake', 'river', 'coast', 'beach', 'island', 'harbor', 'boat', 'fountain'],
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
    summary: 'Wide natural vistas with anti-aliased grass and foliage, distance LOD, non-repeating rock/ground textures, clouds, and aerial perspective.',
    keywords: ['terrain', 'forest', 'mountain', 'landscape', 'nature', 'meadow', 'grass', 'trees', 'jungle', 'park', 'garden', 'valley', 'open-world'],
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
  relief: ['parallax-occlusion-mapping', 'reoriented-normal-mapping', 'weathering-simulation', 'toksvig-mipmapping'],
  stone: ['parallax-occlusion-mapping', 'hex-tiling', 'weathering-simulation'],
  twilight: ['hillaire-sky-atmosphere', 'rayleigh-mie-single-scattering', 'exponential-height-fog', 'agx-tonemapping', 'dual-filter-bloom'],
  night: ['ltc-area-lights', 'screen-space-reflections', 'froxel-volumetric-fog', 'dual-filter-bloom'],
  neon: ['ltc-area-lights', 'screen-space-reflections', 'dual-filter-bloom', 'agx-tonemapping'],
  rain: ['clearcoat-layer', 'screen-space-reflections', 'fresnel-schlick-approximation'],
  character: ['separable-sss', 'pre-integrated-skin-shading', 'marschner-hair-scattering', 'charlie-sheen'],
  skin: ['separable-sss', 'pre-integrated-skin-shading'],
  hair: ['marschner-hair-scattering', 'hashed-alpha-testing'],
  fabric: ['charlie-sheen', 'anisotropic-ggx'],
  metal: ['anisotropic-ggx', 'clearcoat-layer', 'toksvig-mipmapping'],
  glass: ['clearcoat-layer', 'thin-film-iridescence', 'fresnel-schlick-approximation'],
  stylized: ['toon-shading', 'xdog-stylization', 'kuwahara-filter', 'ordered-dithering-bayer'],
  terrain: ['cdlod-terrain', 'triplanar-mapping', 'hex-tiling'],
  fog: ['exponential-height-fog', 'froxel-volumetric-fog'],
  clouds: ['nubis-volumetric-clouds', 'hillaire-sky-atmosphere'],
  interior: ['ltc-area-lights', 'reflection-probes-parallax-corrected-cubemaps', 'lightmap-baking'],
};

export const UPGRADE_TRAPS = [
  {
    shortcut: 'Single DirectionalLight shadow frustum stretched across a large (>20m) scene',
    symptom: 'Blurry, blocky shadows up close and objects looking detached from the ground',
    upgrade_ids: ['cascaded-shadow-maps', 'percentage-closer-soft-shadows'],
    fix: 'Use Cascaded Shadow Maps (`CSM` in Three.js or built-in CSM in Godot/Unity/Unreal) for large worlds, or tightly fitted `PCSS` + `contact-shadows` for compact scenes, with tuned `normalBias`.',
  },
  {
    shortcut: 'Uniform roughness/metalness PBR materials with default flat normal maps',
    symptom: 'Flat, plastic-looking surfaces where painted metal, glass, cloth, skin, wood, and stone read identically',
    upgrade_ids: ['clearcoat-layer', 'parallax-occlusion-mapping', 'toksvig-mipmapping'],
    fix: 'Separate materials physically (`MeshPhysicalMaterial` / OpenPBR `clearcoat`, `sheen`, `anisotropy`, `iridescence`, or subsurface scattering), author varied roughness/AO maps, use POM/detail normals on close-up surfaces, and add `toksvig-mipmapping` to curb specular shimmer.',
  },
  {
    shortcut: 'Skipping ambient occlusion or applying heavy monochrome SSAO',
    symptom: 'Props, characters, and geometry look pasted onto floors, or bright surfaces turn muddy gray in crevices',
    upgrade_ids: ['n8ao', 'ground-truth-ambient-occlusion', 'multi-bounce-ambient-occlusion'],
    fix: 'Enable `N8AO` or `GTAO` (half-res depth-aware denoise) and pair with multi-bounce albedo tinting so bright crevices stay clean and natural.',
  },
  {
    shortcut: 'Repeating UV textures on large floors, walls, roads, or terrain',
    symptom: 'Obvious grid/checkerboard repetition across wide surfaces',
    upgrade_ids: ['hex-tiling', 'triplanar-mapping', 'weathering-simulation'],
    fix: 'Break periodicity with `hex-tiling` or `triplanar-mapping` (for steep slopes/cliffs) and layer low-frequency world-space roughness/color variation.',
  },
  {
    shortcut: 'Hard alphaTest cutouts or unsorted alpha-blended cards (foliage, hair, fences, decals)',
    symptom: 'Sparkling distant edges, popping silhouettes, or broken transparency sorting',
    upgrade_ids: ['hashed-alpha-testing', 'octahedral-impostors'],
    fix: 'Use `alphaToCoverage` + hashed alpha testing (`hashed-alpha-testing`) with MSAA for order-independent anti-aliased cutouts.',
  },
  {
    shortcut: 'Flat ambient fill + uncalibrated exposure / linear sRGB clipping (no IBL)',
    symptom: 'Washed-out shadows, flat ungrounded reflections, and neon/sun highlights clipping to harsh yellow or white',
    upgrade_ids: ['split-sum-ibl', 'agx-tonemapping', 'exponential-height-fog'],
    fix: 'Bake your environment (HDRI, studio rig, or procedural sky) into a prefiltered IBL cubemap (`PMREM`), add subtle atmospheric depth where appropriate, and finish with `AgX` or `Khronos PBR Neutral` + selective HDR bloom (`threshold >= 0.9`).',
  },
  {
    shortcut: 'Hand-rolled `sin(x)*cos(y)` surface ripples or mirror blends without Fresnel/oblique clip',
    symptom: 'Artificial repeating stripes on liquids or broken reflection clipping on glossy/mirror planes',
    upgrade_ids: ['planar-reflections-oblique-clipping', 'screen-space-reflections', 'fresnel-schlick-approximation'],
    fix: 'Use physical Schlick Fresnel (`F0`), Lengyel oblique near-plane clipping for flat mirrors/water, `screen-space-reflections` for wet streets/glossy floors, and multi-directional or FFT/Gerstner waves for open water.',
  },
];

export const SCENE_AUDIT_CHECKLIST = [
  {
    id: 'lighting-ibl',
    title: 'Lighting Hierarchy, IBL & Contrast',
    check: 'Does a prefiltered environment map (IBL/PMREM) drive coherent ambient light and reflections across all materials, with intentional key-vs-fill contrast and readable focal points?',
    techniques: ['split-sum-ibl', 'hillaire-sky-atmosphere', 'ltc-area-lights'],
    symptom_archetype: 'fireflies-mc-noise',
  },
  {
    id: 'shadows-contact',
    title: 'Shadow Crispness & Grounding',
    check: 'Are near-camera shadows sharp around object/character contacts without shadow acne, peter-panning, or oversized-frustum blur?',
    techniques: ['cascaded-shadow-maps', 'percentage-closer-soft-shadows', 'contact-shadows'],
    symptom_archetype: 'shadow-acne',
  },
  {
    id: 'ao-depth',
    title: 'Ambient Occlusion & Crevice Readability',
    check: 'Do recessed joints, corners, and contact edges hold soft grounded shading without dark halos or muddy gray over-darkening on light surfaces?',
    techniques: ['n8ao', 'ground-truth-ambient-occlusion', 'multi-bounce-ambient-occlusion'],
    symptom_archetype: 'ssao-halos',
  },
  {
    id: 'material-separation',
    title: 'Material Separation & Specular Stability',
    check: 'Do distinct material classes (matte vs glossy, metal vs dielectric, cloth, skin, glass, emissive) clearly separate in roughness and Fresnel response without pixel shimmer?',
    techniques: ['clearcoat-layer', 'disney-principled-brdf', 'toksvig-mipmapping'],
    symptom_archetype: 'specular-aliasing',
  },
  {
    id: 'closeup-relief',
    title: 'Close-Up Surface Detail & Silhouettes',
    check: 'When inspected up close, do hero meshes and surfaces show crisp normal/parallax relief, beveled silhouettes, and clean tangent-space shading instead of flat textured boxes?',
    techniques: ['parallax-occlusion-mapping', 'reoriented-normal-mapping', 'relief-mapping'],
    symptom_archetype: 'normal-map-seams',
  },
  {
    id: 'macro-tiling',
    title: 'Macro Variation & Anti-Tiling',
    check: 'Are large surfaces (floors, walls, roads, hulls, terrain) free of obvious UV tile repetition and broken up with macro roughness/wear variation?',
    techniques: ['hex-tiling', 'triplanar-mapping', 'weathering-simulation'],
    symptom_archetype: 'texture-tiling-repetition',
  },
  {
    id: 'media-cutouts-atmo',
    title: 'Reflections, Cutouts & Atmospheric Depth (Where Applicable)',
    check: 'Are reflective planes/water free of clipping or stripe artifacts, alpha-cutouts (foliage/hair/fences) shimmer-free, and background layers separated by depth/fog cues?',
    techniques: ['screen-space-reflections', 'hashed-alpha-testing', 'exponential-height-fog'],
    symptom_archetype: 'banding-quantization',
  },
  {
    id: 'tonemap-aa',
    title: 'Highlight Roll-Off, Bloom & Anti-Aliasing',
    check: 'Do bright lights, emissives, and specular glints roll off smoothly under AgX / PBR Neutral without hue clipping, and are high-contrast edges clean and alias-free?',
    techniques: ['agx-tonemapping', 'dual-filter-bloom', 'smaa'],
    symptom_archetype: 'tonemap-hue-skew',
  },
];

export const ENGINE_NOTES = {
  threejs: {
    pipeline_order: [
      '1. `WebGLRenderer({ antialias: true, powerPreference: "high-performance" })` (or `WebGPURenderer` for TSL/compute) with `toneMapping = THREE.AgXToneMapping` (or `NeutralToneMapping` for color-exact products), `outputColorSpace = THREE.SRGBColorSpace`, and `shadowMap.type = THREE.PCFShadowMap`.',
      '2. Build coherent IBL once via `PMREMGenerator.fromScene(envScene, 0.04)` (from an HDRI, `RoomEnvironment`, or a custom lighting-dome + emissive-card scene) → assign to `scene.environment` so every PBR material shares consistent indirect light and reflections.',
      '3. Match shadows to scene scale: tight orthographic shadow bounds (`2048×2048`, `bias = -0.0004`, `normalBias = 0.025`) or `PCSS` for small scenes/interiors (`< 20m`), or `CSM` (`three/addons/csm/CSM.js`) for large worlds (`> 20m`). Pair with `RectAreaLight` (`RectAreaLightUniformsLib.init()`) on glowing windows, signage, or softboxes.',
      '4. Author differentiated materials: `MeshPhysicalMaterial` (`clearcoat`, `sheen`, `anisotropy`, `iridescence`, `transmission`, `envMapIntensity`) backed by **paired procedural `<canvas>` PBR maps** (`map` + `roughnessMap` + Sobel `normalMap` + `clearcoatRoughnessMap`, `anisotropy = max`) and `alphaToCoverage: true` for alpha cutouts. Prefer paired PBR maps, standalone `ShaderMaterial`/`Reflector`, or WebGPU `three/tsl` over brittle `onBeforeCompile` chunk patching.',
      '5. Optional scene-specific passes (before post): planar `Reflector` (or oblique near-plane clip) for flat mirrors/water with physical Schlick Fresnel (`F0 = 0.02`), `SSRPass` for wet/glossy floors, and `FogExp2` / soft radial atmospheric particles (`depthWrite: false`).',
      '6. Desktop `EffectComposer`: allocate `WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 })` → `RenderPass` → **transparent-safe `GTAOPass`** (or `n8ao`) → selective `UnrealBloomPass(res, 0.30, 0.45, 0.94)` → `OutputPass` (applies AgX + sRGB once).',
    ],
    starter_snippet: [
      '```js',
      '// Drop-in Three.js r187 HDR + 4x MSAA + transparent-safe GTAO + selective Bloom + AgX',
      'const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });',
      'renderer.outputColorSpace = THREE.SRGBColorSpace;',
      'renderer.toneMapping = THREE.AgXToneMapping;',
      'renderer.shadowMap.enabled = true;',
      'renderer.shadowMap.type = THREE.PCFShadowMap; // r187 removed PCFSoftShadowMap; use shadow.radius',
      'const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });',
      'const composer = new EffectComposer(renderer, rt);',
      'composer.addPass(new RenderPass(scene, camera));',
      'const gtao = new GTAOPass(scene, camera, w, h);',
      'gtao.updateGtaoMaterial({ radius: 0.45, samples: 12 });',
      '// CRITICAL: hide transparent/particle/glass/Reflector meshes during GTAOPass or they turn solid black!',
      'const _gtaoRender = gtao.render.bind(gtao);',
      'gtao.render = (r, wb, rb, dt, ma) => {',
      '  const hidden = [];',
      '  scene.traverse((o) => { if (o.visible && (o.userData.skipGTAO || o.material?.transparent)) { o.visible = false; hidden.push(o); } });',
      '  try { _gtaoRender(r, wb, rb, dt, ma); } finally { hidden.forEach((o) => { o.visible = true; }); }',
      '};',
      'composer.addPass(gtao);',
      'composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.32, 0.45, 0.94)); // threshold >= 0.92!',
      'composer.addPass(new OutputPass()); // single AgX + sRGB pass at the very end',
      '```',
    ],
    gotchas: [
      '**GTAOPass black-box trap:** `GTAOPass` renders depth/normals with an override material that ignores `transparent: true`. Always hide steam/fog quads, particles, glass, and `Reflector` planes during `gtao.render(...)` (mark `userData.skipGTAO = true` as shown above), or use `n8ao`.',
      '**Avoid brittle `onBeforeCompile` on `MeshPhysicalMaterial` in r187:** Internal GLSL chunks (`vNormal`, `perturbNormal2Arb`) changed signatures across Three.js releases and easily fail compilation. Use paired procedural `<canvas>` PBR maps (with Sobel height-to-normal), standalone `ShaderMaterial`/`Reflector`, or WebGPU `three/tsl` instead.',
      '**Three.js r187 API removals:** `THREE.PCFSoftShadowMap` was **removed** (use `THREE.PCFShadowMap` + `light.shadow.radius`), and `THREE.Clock` is **deprecated** (use `THREE.Timer`).',
      'Never apply tone mapping inside a custom `ShaderMaterial` when using `EffectComposer` + `OutputPass` — output linear HDR radiance and let `OutputPass` tone-map once.',
      'Default `EffectComposer` uses `UnsignedByteType` (clips HDR bloom and causes banding). Always allocate a `HalfFloatType` render target with `samples: 4` (WebGL2 MSAA).',
      'Shadow texel density drops quadratically with shadow-camera width: keep frustums tight to active hero bounds, or switch to `CSM` for scenes wider than ~20m.',
    ],
  },
  babylonjs: {
    pipeline_order: [
      '1. `PBRMaterial` / `OpenPBRMaterial` with prefiltered `.env` IBL (`scene.environmentTexture`).',
      '2. `CascadedShadowGenerator` (`usePercentageCloserFiltering = true` or `useContactHardeningShadow = true`) for large worlds, or tight `ShadowGenerator` for compact scenes.',
      '3. Optional scene-specific layers: `MirrorTexture` with `clipPlane` for flat mirrors/water, `SSRRenderingPipeline` for glossy floors, and `@babylonjs/addons` `Atmosphere` for outdoor skies.',
      '4. `SSAO2RenderingPipeline` (`expensiveBlur = true`) + `DefaultRenderingPipeline` (`bloomEnabled`, `fxaaEnabled` / `samples = 4`, `imageProcessing.toneMappingType = AGX` or `KHR_PBR_NEUTRAL`).',
    ],
    gotchas: [
      'Enable `scene.imageProcessingConfiguration.toneMappingEnabled = true` and avoid double-tonemapping in custom `NodeMaterial` graphs.',
      'Use `CascadedShadowGenerator.stabilizeCascades = true` to eliminate shadow edge swimming during camera movement.',
    ],
  },
  godot: {
    pipeline_order: [
      '1. Forward+ renderer with `WorldEnvironment`: sky/HDRI `Environment` + `TonemapMode = AGX` + `sdfgi_enabled` or `VoxelGI` + `ssao_enabled` (with `ssao_light_affect`).',
      '2. `DirectionalLight3D` with `PSSM 4 Splits` (`directional_shadow_blend_splits = true`) for exteriors, or tight shadow distances for interiors/turntables.',
      '3. `StandardMaterial3D`: enable `clearcoat`, `anisotropy`, `subsurface_scattering`, `heightmap_deep_parallax` (POM) for close-up relief, and `ALPHA_HASH` / `ALPHA_ANTIALIASING_ALPHA_TO_COVERAGE` for alpha cutouts.',
      '4. Optional `VolumetricFog` / height `Fog` + selective `Glow` (`hdr_threshold = 1.0`, `blend_mode = Softlight/Additive`) + `taa` or `msaa_3d = 4x`.',
    ],
    gotchas: [
      'Enable `directional_shadow_blend_splits = true` to avoid visible cascade seam lines across large scenes.',
      'When using `heightmap_deep_parallax`, keep `min_layers >= 8, max_layers >= 24` and pair with normal maps so grazing angles stay crisp.',
    ],
  },
  unity: {
    pipeline_order: [
      '1. URP/HDRP Linear color space + `Volume` (`Tonemapping = Neutral` or `ACES`, selective `Bloom`, `Screen Space Ambient Occlusion` with `After Opaque`).',
      '2. URP `UniversalRenderPipelineAsset` 4-cascade shadows (`Soft Shadows = High`) or HDRP `PCSS` + `Contact Shadows`.',
      '3. Environment & reflections: Sky/HDRI Volume + `Reflection Probe` (with box projection for enclosed spaces), plus `Volumetric Fog` or `Planar Reflection Probe` where needed.',
      '4. Enable `RenderGraph` pass merging, `SMAA` / `TAA`, and `Alpha Clipping` + `Alpha-to-Coverage` for alpha-cutout assets.',
    ],
    gotchas: [
      'Enable `Box Projection = true` on Reflection Probes in enclosed interiors so local specular reflections parallax accurately.',
      'Keep directional shadow distance tight to the visible camera zone to preserve crisp close-up shadow texel density.',
    ],
  },
  unreal: {
    pipeline_order: [
      '1. Lighting & environment: `SkyAtmosphere` + `DirectionalLight` (or interior `RectLight`s) + `SkyLight` (`Real Time Capture = true`) + optional `ExponentialHeightFog` (`Volumetric Fog`).',
      '2. `Lumen` Global Illumination & Reflections + `Virtual Shadow Maps` + `Nanite` for dense geometric detail.',
      '3. `Substrate` (or `Clear Coat` / `Subsurface Profile`) materials with `ParallaxOcclusionMapping` where Nanite displacement is not used.',
      '4. `PostProcessVolume`: `TSR` anti-aliasing, calibrated manual EV100 exposure, selective `Bloom`, and Filmic/AgX tone curve.',
    ],
    gotchas: [
      'On mirrors or calm water, enable `Hit Lighting for Reflections` in Lumen or add a `PlanarReflection` actor when sharp mirror fidelity is required.',
      'Clamp `Auto Exposure` Min/Max EV100 tightly so camera transitions between bright and dark zones do not blow out or crush midtones.',
    ],
  },
  blender: {
    pipeline_order: [
      '1. Color Management: `View Transform = AgX` (`Look = Punchy` or `Medium High Contrast`), or `Khronos PBR Neutral` for color-exact product renders.',
      '2. World Shader: HDRI Environment Texture or `Nishita Sky Texture` driving both background and indirect IBL.',
      '3. `Principled BSDF` (OpenPBR-aligned): author Roughness, Metallic, Coat Weight, Sheen, Subsurface, Anisotropic, and Displacement/Bump.',
      '4. EEVEE Next: enable `Raytracing` (screen-trace GI & reflections), `Jittered Shadows`, and optional `Volumetrics` for atmospheric depth.',
    ],
    gotchas: [
      'Prefer `AgX` over legacy `Filmic` to preserve saturated highlights (neon, sunsets, fire) without harsh yellow-clipping.',
      'Break procedural texture repetition on wide surfaces with `Voronoi` / hex-tiling node groups + Ambient Occlusion node driving subtle crevice wear.',
    ],
  },
  webgpu: {
    pipeline_order: [
      '1. Configure `canvas.getContext("webgpu")` with an `rgba16float` HDR offscreen target + `depth32float` **Reverse-Z** (`depthCompare: "greater-equal"`, clear `0.0`).',
      '2. Startup compute pass: generate prefiltered IBL cubemap (from HDRI or procedural sky LUT) once at load or on environment change.',
      '3. Geometry pass: CSM / tight shadow maps → main PBR pass (`openpbr-surface` / GGX + `normal-distribution-filtering` + `hex-tiling` / `triplanar-mapping` + `alphaToCoverageEnabled` for cutouts).',
      '4. Post chain: compute `GTAO` → dual-filter downsample/upsample bloom → `AgX` / `Neutral` tonemap + `SMAA` into swapchain.',
    ],
    gotchas: [
      'Use `depth32float` Reverse-Z (`near = 1.0, far = 0.0`) from day one to eliminate Z-fighting across wide near-to-far depth ranges (e.g. 0.1m–1000m).',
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
    ...(notes.starter_snippet ? ['', ...notes.starter_snippet] : []),
    '',
    `## 2. Scene Archetype Recipes (Pick 1 Technique Per Stage)`,
    '',
  ];

  for (const arch of SCENE_ARCHETYPES.slice(0, 6)) {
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
    '## 6. Quantitative Look-Dev Gates & Mandatory Phase-2 Polish Pass',
    '',
    '- **Roughness Contrast Gate:** Span `<= 0.06` (wet puddles, clearcoat, glass, polished metal) to `>= 0.88` (matte asphalt, plaster, fabric, dry bark) using paired PBR maps — never let a scene collapse into uniform `0.4–0.6` plastic.',
    '- **Lighting & HDR Discipline:** Establish a clear warm-vs-cool focal hierarchy backed by prefiltered IBL + area lights; drive emissives at HDR `1.5–4.5` with bloom `threshold >= 0.92` so glow kisses sources without milky wash.',
    '- **Silhouette & Framing Rule:** Never leave bare box primitives or unframed glowing rectangles; frame walls, eaves, signs, and openings with trim, bevels, conduits/cables, and grounded street/floor props, and verify curved UV orientation (`LatheGeometry` labels).',
    `- **Mandatory Phase-2 Polish Pass:** After building v1, capture screenshots across Hero, Close-Up, and Grazing views, score all 8 checkpoints at ${SITE}/guides/scene-audit.md (matching defects against ${SITE}/api/v1/symptoms.json or MCP \`texel_diagnose\`), and execute a dedicated upgrade pass fixing your **3 weakest visual areas** before finishing.`,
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
