// diagnostics.mjs: Deterministic visual symptom taxonomy & head-to-head comparison index.
// Shared by scripts/build.mjs (/diagnose/, /compare/, api/v1/symptoms.json, api/v1/compare-index.json)
// and mcp/texel-mcp.mjs (Step 3 texel_diagnose / texel_compare).

export const SYMPTOM_CATEGORIES = [
  { id: 'shadows', label: 'Shadows' },
  { id: 'temporal', label: 'Temporal & Motion' },
  { id: 'lighting', label: 'Lighting & GI' },
  { id: 'shading', label: 'Materials & Specular' },
  { id: 'geometry', label: 'Geometry & Depth' },
  { id: 'post', label: 'Post & Color' },
];

// Compact Field Guide monochrome visual plates (180x96) depicting each visual artifact
const PLATES = {
  'shadow-acne': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Diagonal stair-stepped self-shadowing stripes across a lit surface"><rect width="180" height="96" fill="#f2f3ef"/><polygon points="22,78 90,22 158,78" fill="#ffffff" stroke="#15171a" stroke-width="1.2"/><g stroke="#15171a" stroke-width="2" opacity="0.72"><line x1="48" y1="68" x2="72" y2="48"/><line x1="60" y1="72" x2="96" y2="42"/><line x1="76" y1="74" x2="112" y2="44"/><line x1="94" y1="74" x2="124" y2="49"/><line x1="112" y1="74" x2="134" y2="56"/></g><line x1="12" y1="78" x2="168" y2="78" stroke="#15171a" stroke-width="1"/></svg>`,
  'peter-panning': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Object appearing detached from its shadow with a bright gap at the base"><rect width="180" height="96" fill="#f2f3ef"/><line x1="12" y1="72" x2="168" y2="72" stroke="#15171a" stroke-width="1"/><rect x="40" y="24" width="34" height="48" fill="#ffffff" stroke="#15171a" stroke-width="1.3"/><polygon points="94,72 152,72 142,84 84,84" fill="#15171a" opacity="0.65"/><path d="M74,77 L91,77" stroke="#b93822" stroke-width="1.8" stroke-dasharray="2.5 2"/><text x="82" y="67" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="8.5" fill="#15171a">gap</text></svg>`,
  'light-leaking': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Bright illumination bleeding through a thin occluding wall into a dark interior"><rect width="180" height="96" fill="#f2f3ef"/><rect x="92" y="14" width="76" height="68" fill="#1d2024"/><rect x="86" y="14" width="8" height="68" fill="#565c63" stroke="#15171a" stroke-width="1"/><circle cx="44" cy="48" r="14" fill="#ffffff" stroke="#15171a" stroke-width="1.3"/><radialGradient id="dg-leak" cx="0%" cy="50%" r="90%"><stop offset="0%" stop-color="#ffffff" stop-opacity="0.88"/><stop offset="100%" stop-color="#ffffff" stop-opacity="0"/></radialGradient><rect x="94" y="22" width="44" height="52" fill="url(#dg-leak)"/></svg>`,
  'temporal-ghosting': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Moving object leaving translucent trailing copies behind its motion path"><rect width="180" height="96" fill="#f2f3ef"/><circle cx="48" cy="48" r="18" fill="#15171a" opacity="0.10"/><circle cx="68" cy="48" r="18" fill="#15171a" opacity="0.18"/><circle cx="88" cy="48" r="18" fill="#15171a" opacity="0.30"/><circle cx="110" cy="48" r="18" fill="#15171a" opacity="0.48"/><circle cx="132" cy="48" r="18" fill="#ffffff" stroke="#15171a" stroke-width="1.5"/><path d="M24,80 L146,80" stroke="#15171a" stroke-width="1" stroke-dasharray="3 2"/><polygon points="146,77 154,80 146,83" fill="#15171a"/></svg>`,
  'disocclusion-halos': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Noisy halo ring around foreground silhouette edge where background was just revealed"><rect width="180" height="96" fill="#f2f3ef"/><rect x="18" y="16" width="144" height="64" fill="#e5e7e1" stroke="#b9bdc2" stroke-width="1"/><circle cx="94" cy="48" r="24" fill="none" stroke="#15171a" stroke-width="5" stroke-dasharray="2 2.5" opacity="0.55"/><circle cx="90" cy="48" r="20" fill="#ffffff" stroke="#15171a" stroke-width="1.4"/></svg>`,
  'specular-shimmer': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="High-frequency bright pixel sparkles flickering along grazing specular edge"><rect width="180" height="96" fill="#1d2024"/><path d="M18,74 Q90,14 162,74" fill="none" stroke="#858c94" stroke-width="1.5"/><g fill="#ffffff"><rect x="44" y="49" width="4" height="4"/><rect x="59" y="38" width="5" height="5"/><rect x="74" y="34" width="3" height="3"/><rect x="86" y="30" width="6" height="6"/><rect x="102" y="35" width="4" height="4"/><rect x="118" y="42" width="5" height="5"/><rect x="132" y="53" width="3" height="3"/></g><g stroke="#ffffff" stroke-width="1" opacity="0.7"><line x1="89" y1="22" x2="89" y2="44"/><line x1="78" y1="33" x2="100" y2="33"/></g></svg>`,
  'fireflies-noise': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Sparse high-variance bright hot pixels scattered across a shaded interior"><rect width="180" height="96" fill="#23272c"/><rect x="18" y="14" width="144" height="68" fill="#32373e" stroke="#15171a" stroke-width="1"/><g fill="#ffffff"><circle cx="38" cy="31" r="2.2"/><circle cx="71" cy="56" r="1.8"/><circle cx="95" cy="28" r="2.6"/><circle cx="118" cy="64" r="2.1"/><circle cx="141" cy="39" r="1.9"/><circle cx="52" cy="69" r="1.6"/><circle cx="107" cy="46" r="1.5"/><circle cx="130" cy="24" r="2.3"/><circle cx="64" cy="36" r="1.4"/><circle cx="84" cy="70" r="1.7"/></g></svg>`,
  'color-banding': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Discrete stepped luminance bands instead of a smooth gradient"><rect x="0" y="0" width="26" height="96" fill="#1a1d21"/><rect x="26" y="0" width="26" height="96" fill="#32373e"/><rect x="52" y="0" width="26" height="96" fill="#525860"/><rect x="78" y="0" width="26" height="96" fill="#777e86"/><rect x="104" y="0" width="26" height="96" fill="#9ea4ab"/><rect x="130" y="0" width="25" height="96" fill="#c7cbc8"/><rect x="155" y="0" width="25" height="96" fill="#eceee9"/></svg>`,
  'subpixel-aliasing': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Jagged stair-stepped diagonal edge across a pixel grid"><rect width="180" height="96" fill="#f2f3ef"/><g fill="#15171a"><rect x="28" y="66" width="16" height="14"/><rect x="44" y="54" width="16" height="26"/><rect x="60" y="44" width="16" height="36"/><rect x="76" y="34" width="16" height="46"/><rect x="92" y="24" width="16" height="56"/><rect x="108" y="16" width="44" height="64"/></g><line x1="28" y1="68" x2="112" y2="14" stroke="#b93822" stroke-width="1.2" stroke-dasharray="3 2"/></svg>`,
  'energy-loss': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Rough dielectric and metal spheres darkening artificially compared to multi-scattering reference"><rect width="180" height="96" fill="#f2f3ef"/><circle cx="56" cy="48" r="24" fill="#3a3f46" stroke="#15171a" stroke-width="1.2"/><circle cx="124" cy="48" r="24" fill="#adb2b8" stroke="#15171a" stroke-width="1.2"/><text x="56" y="86" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="8.5" fill="#15171a">single-scatter</text><text x="124" y="86" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="8.5" fill="#15171a">energy-conserved</text></svg>`,
  'ringing-halos': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Bright and dark overshoot rings flanking a sharp contrast edge"><rect width="180" height="96" fill="#f2f3ef"/><rect x="20" y="20" width="70" height="56" fill="#23272c"/><rect x="86" y="20" width="4" height="56" fill="#0d0e10"/><rect x="90" y="20" width="5" height="56" fill="#ffffff"/><rect x="95" y="20" width="65" height="56" fill="#d8dbd5"/><path d="M24,62 L82,62 Q87,74 90,26 Q93,14 99,36 L156,36" fill="none" stroke="#b93822" stroke-width="1.4"/></svg>`,
  'uv-seams': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Visible discontinuity line where two texture UV charts meet"><rect width="180" height="96" fill="#f2f3ef"/><g stroke="#565c63" stroke-width="1" opacity="0.6"><line x1="20" y1="24" x2="88" y2="24"/><line x1="20" y1="40" x2="88" y2="40"/><line x1="20" y1="56" x2="88" y2="56"/><line x1="20" y1="72" x2="88" y2="72"/><line x1="92" y1="18" x2="160" y2="34"/><line x1="92" y1="34" x2="160" y2="50"/><line x1="92" y1="50" x2="160" y2="66"/><line x1="92" y1="66" x2="160" y2="82"/></g><line x1="90" y1="12" x2="90" y2="84" stroke="#15171a" stroke-width="2" stroke-dasharray="4 2"/></svg>`,
  'lod-popping': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Abrupt silhouette jump from coarse polygon mesh to fine curved mesh across distance"><rect width="180" height="96" fill="#f2f3ef"/><polygon points="28,68 42,26 68,26 82,68" fill="#ffffff" stroke="#15171a" stroke-width="1.3"/><path d="M104,68 C106,28 118,22 132,22 C146,22 158,28 160,68 Z" fill="#ffffff" stroke="#15171a" stroke-width="1.3"/><path d="M84,48 L98,48" stroke="#15171a" stroke-width="1.3"/><polygon points="97,45 103,48 97,51" fill="#15171a"/></svg>`,
  'z-fighting': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Coplanar triangles tearing through each other in jagged precision strips"><rect width="180" height="96" fill="#f2f3ef"/><rect x="28" y="18" width="124" height="60" fill="#ffffff" stroke="#15171a" stroke-width="1.2"/><polygon points="28,18 68,18 46,78 28,78" fill="#15171a" opacity="0.78"/><polygon points="78,18 96,18 120,78 90,78" fill="#15171a" opacity="0.78"/><polygon points="114,18 152,18 152,44 128,44" fill="#15171a" opacity="0.78"/></svg>`,
  'alpha-overdraw': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Stacked translucent quads accumulating heavy pixel overdraw and sorting pops"><rect width="180" height="96" fill="#f2f3ef"/><rect x="24" y="20" width="66" height="46" fill="#15171a" fill-opacity="0.16" stroke="#15171a" stroke-width="1"/><rect x="46" y="26" width="66" height="46" fill="#15171a" fill-opacity="0.22" stroke="#15171a" stroke-width="1"/><rect x="68" y="32" width="66" height="46" fill="#15171a" fill-opacity="0.28" stroke="#15171a" stroke-width="1"/><rect x="90" y="38" width="66" height="42" fill="#15171a" fill-opacity="0.34" stroke="#15171a" stroke-width="1"/></svg>`,
  'blur-smearing': `<svg viewBox="0 0 180 96" class="diag-svg" role="img" aria-label="Crisp texture detail smeared and over-softened across surfaces"><rect width="180" height="96" fill="#f2f3ef"/><g><rect x="22" y="22" width="14" height="14" fill="#15171a"/><rect x="50" y="22" width="14" height="14" fill="#15171a"/><rect x="36" y="36" width="14" height="14" fill="#15171a"/><rect x="64" y="36" width="14" height="14" fill="#15171a"/><rect x="22" y="50" width="14" height="14" fill="#15171a"/><rect x="50" y="50" width="14" height="14" fill="#15171a"/></g><line x1="90" y1="14" x2="90" y2="82" stroke="#15171a" stroke-width="1" stroke-dasharray="2 2"/><rect x="98" y="22" width="60" height="42" fill="#777e86" opacity="0.55" rx="6"/></svg>`,
};

export const SYMPTOM_ARCHETYPES = [
  {
    id: 'shadow-acne',
    title: 'Shadow acne & self-shadowing',
    category: 'shadows',
    summary: 'Diagonal dark stripes or speckled moiré patterns across lit surfaces at grazing angles to the light.',
    quick_check: 'Increase shadow depth bias slightly; if stripes shrink or vanish (before shadows detach), the texel depth quantization is self-occluding.',
    patterns: [/shadow acne|self-shadow|self-intersection|depth bias|surface acne/i],
    remedies: [
      { id: 'shadow-map-bias-slope-scale-normal-offset', why: 'Applies slope-scaled depth bias + normal-offset bias to eliminate grazing-angle self-shadowing.' },
      { id: 'moment-shadow-maps', why: 'Filters shadow depth moments smoothly without hard binary depth-comparison acne.' },
      { id: 'virtual-shadow-maps', why: 'Allocates high-resolution clipped shadow pages so texels stay close to screen-pixel size.' },
    ],
    compare_ids: ['shadow-map-bias-slope-scale-normal-offset', 'cascaded-shadow-maps', 'moment-shadow-maps', 'virtual-shadow-maps'],
  },
  {
    id: 'peter-panning',
    title: 'Peter-panning (detached shadows)',
    category: 'shadows',
    summary: 'Objects look like they float above the floor because their shadow begins a visible gap away from the contact base.',
    quick_check: 'Check normal-offset/depth bias magnitude or back-face shadow rendering on thin geometry; gaps vanish when contact shadows are enabled.',
    patterns: [/peter-pan|detach(?:ed)? shadow|gap.*shadow|missing contact shadow|floating.*shadow/i],
    remedies: [
      { id: 'contact-shadows', why: 'Short screen-space ray march fills fine contact grounding right at object bases.' },
      { id: 'shadow-map-bias-slope-scale-normal-offset', why: 'Uses normal-offset scaling instead of oversized constant Z bias.' },
      { id: 'sdf-soft-shadows', why: 'Continuous signed distance fields avoid discrete texel-bias gaps altogether.' },
    ],
    compare_ids: ['contact-shadows', 'shadow-map-bias-slope-scale-normal-offset', 'percentage-closer-soft-shadows', 'sdf-soft-shadows'],
  },
  {
    id: 'light-leaking',
    title: 'Light leaking & bleed through walls',
    category: 'lighting',
    summary: 'Bright outdoor sun, GI bounce, or bright shadows bleed through thin walls, floors, or overlapping occluders.',
    quick_check: 'Inspect probe placement, voxel cell size, or VSM variance clamp; light leaks track probe grid cells or overlapping shadow receivers.',
    patterns: [/light leak|light bleed|bleed(?:ing)? through|bleed(?:ing)? across|shadow leak|probe.*leak|thin wall/i],
    remedies: [
      { id: 'ddgi', why: 'Adds per-probe Chebyshev visibility moments and backface offsets to block probe light leaks.' },
      { id: 'exponential-variance-shadow-maps', why: 'Exponential warp suppresses classic VSM light bleeding on overlapping casters.' },
      { id: 'moment-shadow-maps', why: 'Four-moment reconstruction tightens bounds and cuts light bleeding versus 2-moment VSM.' },
    ],
    compare_ids: ['variance-shadow-maps', 'exponential-variance-shadow-maps', 'moment-shadow-maps', 'ddgi'],
  },
  {
    id: 'temporal-ghosting',
    title: 'Temporal ghosting & motion trails',
    category: 'temporal',
    summary: 'Moving objects, foliage, or animated shaders leave faded trailing copies or sluggishly lag behind rapid lighting changes.',
    quick_check: 'Freeze camera motion or reset temporal history; if the trail disappears immediately, history clamping or motion vectors are stale.',
    patterns: [/ghosting|trailing|temporal lag|lag behind|history.*stale|smear(?:ing)? on motion|reprojection.*fail/i],
    remedies: [
      { id: 'temporal-anti-aliasing', why: 'Pair with per-object motion vectors and YCoCg variance clipping to reject stale history.' },
      { id: 'smaa', why: 'Pure spatial morphological anti-aliasing with zero temporal ghosting.' },
      { id: 'svgf', why: 'Uses normal/depth/mesh-ID edge-stopping weights to reset history on disocclusion.' },
    ],
    compare_ids: ['temporal-anti-aliasing', 'smaa', 'fxaa', 'dlss'],
  },
  {
    id: 'disocclusion-halos',
    title: 'Disocclusion halos & edge outlines',
    category: 'temporal',
    summary: 'Bright, dark, or noisy silhouettes appear around foreground objects whenever camera or object motion reveals background pixels.',
    quick_check: 'Strafe the camera horizontally past a near pillar; artifacts appear strictly on the newly uncovered trailing edge.',
    patterns: [/disocclusion|halo(?:s)? around|foreground.*bleed|depth discontinuit|edge.*halo/i],
    remedies: [
      { id: 'svgf', why: 'Tracks accumulated history length and falls back to wider spatial variance filtering on fresh disocclusions.' },
      { id: 'ground-truth-ambient-occlusion', why: 'Horizon-based screen-space integration with thickness heuristics minimizes foreground AO halos.' },
      { id: 'visibility-bitmask-ssao', why: 'Bitmask horizon occlusion handles thin foreground geometry without dark halos.' },
    ],
    compare_ids: ['ssao', 'hbao', 'ground-truth-ambient-occlusion', 'visibility-bitmask-ssao'],
  },
  {
    id: 'specular-shimmer',
    title: 'Specular shimmering & crawling highlights',
    category: 'shading',
    summary: 'Tiny bright sparkles crawl and flicker across metallic edges, bump maps, or distant normal-mapped surfaces during camera motion.',
    quick_check: 'Raise surface roughness to 0.8 temporarily; if the crawling stops, subpixel normal variance is aliasing the microfacet lobe.',
    patterns: [/shimmer|sparkl|crawling|specular alias|normal.*flicker|flicker(?:s|ing)? (?:on|in|under|at)/i],
    remedies: [
      { id: 'toksvig-mipmapping', why: 'Converts averaged normal-map length into extra roughness across mip levels.' },
      { id: 'normal-distribution-filtering', why: 'Pre-filters normal distributions (LEAN/CLEAN/vMF) to preserve highlight shape without sparkle.' },
      { id: 'mipmapping-anisotropic-filtering', why: 'Eliminates grazing-angle texture and normal-map aliasing.' },
    ],
    compare_ids: ['toksvig-mipmapping', 'normal-distribution-filtering', 'mipmapping-anisotropic-filtering', 'ggx-trowbridge-reitz'],
  },
  {
    id: 'fireflies-noise',
    title: 'Fireflies & Monte Carlo variance noise',
    category: 'lighting',
    summary: 'Isolated blindingly bright pixels ("fireflies") or grainy salt-and-pepper speckle across glossy reflections and indirect lighting.',
    quick_check: 'Inspect raw un-tonemapped luminance values; a few samples with near-zero PDF are spiking to >100× surrounding radiance.',
    patterns: [/firefl|monte carlo.*noise|high variance|speckl|noisy at low|low sample count|grainy/i],
    remedies: [
      { id: 'restir-di', why: 'Spatiotemporal reservoir resampling focuses samples on bright many-light emitters.' },
      { id: 'svgf', why: 'Real-time spatiotemporal variance-guided à-trous denoiser for 1 spp ray tracing.' },
      { id: 'open-image-denoise', why: 'Neural albedo/normal-guided denoiser that cleans high-variance path-traced frames.' },
      { id: 'blue-noise-screen-space-sampler', why: 'Distributes low-spp error into high-frequency blue noise that denoisers erase cleanly.' },
    ],
    compare_ids: ['restir-di', 'restir-gi', 'svgf', 'open-image-denoise'],
  },
  {
    id: 'color-banding',
    title: 'Color banding & Mach staircase gradients',
    category: 'post',
    summary: 'Visible contour rings or flat stripes across smooth skies, fog gradients, or dark shadows in 8-bit output.',
    quick_check: 'Toggle 10-bit/HDR output or add ±0.5 LSB blue-noise dither before final sRGB quantization; if contours vanish, it is bit-depth quantization.',
    patterns: [/banding|contour|quantiz|staircas|posteriz|mach band/i],
    remedies: [
      { id: 'blue-noise-dithering', why: 'Breaks 8-bit quantization contours with imperceptible high-frequency dither.' },
      { id: 'ordered-dithering-bayer', why: 'Zero-texture deterministic matrix dithering for tight GPU budgets.' },
      { id: 'agx-tonemapping', why: 'Smoothly compresses high-chroma highlights without harsh hue-shift steps.' },
    ],
    compare_ids: ['blue-noise-dithering', 'ordered-dithering-bayer', 'aces-tonemapping', 'agx-tonemapping'],
  },
  {
    id: 'subpixel-aliasing',
    title: 'Jagged edges & geometric aliasing',
    category: 'post',
    summary: 'Stair-stepped polygon silhouettes, broken thin wires, and crawling pixel edges along high-contrast boundaries.',
    quick_check: 'Render at 2× supersampling; if jaggies disappear proportionally, edge coverage sampling is insufficient.',
    patterns: [/jagg|stair-step|edge alias|geometric alias|aliasing on thin|silhouette alias|sub-?pixel.*drop/i],
    remedies: [
      { id: 'smaa', why: 'Crisp subpixel morphological edge reconstruction without temporal blur.' },
      { id: 'fxaa', why: 'Ultra-lightweight single-pass luminance edge smoother for tight frame budgets.' },
      { id: 'temporal-anti-aliasing', why: 'Jittered subpixel accumulation resolves thin geometry and shader aliasing together.' },
      { id: 'dlss', why: 'AI temporal reconstruction delivering above-native edge clarity at lower internal resolution.' },
    ],
    compare_ids: ['smaa', 'fxaa', 'temporal-anti-aliasing', 'dlss'],
  },
  {
    id: 'energy-loss',
    title: 'Rough-surface darkening & energy loss',
    category: 'shading',
    summary: 'High-roughness metals and frosted surfaces look muddy, dull, or artificially dark around the silhouette compared to physical references.',
    quick_check: 'Place a roughness=1.0 white-albedo metallic sphere in a uniform white furnace; if it looks gray instead of pure white, single-scattering is losing energy.',
    patterns: [/energy loss|darken(?:s|ing)? at high roughness|single-?scatter.*dark|furnace test|albedo.*dark/i],
    remedies: [
      { id: 'kulla-conty-multiscatter', why: 'Adds energy-conserving multi-scattering compensation LUT for rough microfacet BRDFs.' },
      { id: 'disney-principled-brdf', why: 'Combines retro-reflective diffuse and microfacet specular lobes with artist-calibrated response.' },
      { id: 'ggx-trowbridge-reitz', why: 'Standard long-tailed NDF pairing cleanly with Smith masking-shadowing + Kulla-Conty.' },
    ],
    compare_ids: ['kulla-conty-multiscatter', 'ggx-trowbridge-reitz', 'cook-torrance-brdf', 'disney-principled-brdf'],
  },
  {
    id: 'ringing-halos',
    title: 'Ringing, overshoot & glowing halos',
    category: 'post',
    summary: 'Dark or bright fringe rings hugging sharp high-contrast transitions after sharpening, bloom, spherical harmonics, or cubic filters.',
    quick_check: 'Inspect a sharp black-to-white step edge; negative filter lobes or unclamped HDR bloom produce opposing bright/dark overshoot bands.',
    patterns: [/\bringing\b|gibbs|halo.*(?:bloom|blur)|negative lobe|negative irradiance/i],
    remedies: [
      { id: 'dual-filter-bloom', why: 'Kawase-style tent pyramid avoids harsh threshold ringing and flickering.' },
      { id: 'agx-tonemapping', why: 'Desaturates intense HDR peaks gracefully instead of clipping into neon halos.' },
      { id: 'atrous-wavelet-filter', why: 'Edge-stopping bilateral weights prevent bright pixels from bleeding across depth/normal boundaries.' },
    ],
    compare_ids: ['dual-filter-bloom', 'agx-tonemapping', 'aces-tonemapping', 'atrous-wavelet-filter'],
  },
  {
    id: 'uv-seams',
    title: 'Visible UV seams & texture stretching',
    category: 'geometry',
    summary: 'Hard breaks in pattern alignment, normal-map lighting flips, or stretched texels along mesh chart boundaries.',
    quick_check: 'Display UV checkerboard + chart borders; if the lighting jump aligns strictly with a UV island boundary, chart packing or tangent seams are exposed.',
    patterns: [/uv seam|seam(?:s)? (?:appear|visible|along|at|between)|texture stretch|distortion.*uv|chart boundar/i],
    remedies: [
      { id: 'triplanar-mapping', why: 'Projects textures along world X/Y/Z axes, eliminating UV unwrap seams on terrain and rocks.' },
      { id: 'lscm-uv-unwrapping', why: 'Angle-preserving conformal unwrap minimizes local shear and texture distortion.' },
      { id: 'mipmapping-anisotropic-filtering', why: 'Prevents seam bleeding when paired with proper gutter padding.' },
    ],
    compare_ids: ['triplanar-mapping', 'lscm-uv-unwrapping', 'mipmapping-anisotropic-filtering'],
  },
  {
    id: 'lod-popping',
    title: 'LOD popping & silhouette snapping',
    category: 'geometry',
    summary: 'Distant meshes, terrain chunks, or splat hierarchies visibly jump in shape or shading when crossing camera distance thresholds.',
    quick_check: 'Dolly camera slowly back and forth; discrete mesh switches appear as sudden silhouette snaps at fixed radius shells.',
    patterns: [/popping|lod.*pop|lod.*jump|lod.*transition|crack(?:s)? between.*lod|t-junction/i],
    remedies: [
      { id: 'nanite-virtualized-geometry', why: 'Continuous sub-pixel cluster DAG eliminates visible discrete LOD switches.' },
      { id: 'cdlod-terrain', why: 'Smoothly vertex-morphs terrain grid nodes before switching quadtree depth.' },
      { id: 'hierarchical-binary-tree-3dgs-lod', why: 'Continuous hierarchical Gaussian merging prevents splat popping at scale.' },
    ],
    compare_ids: ['nanite-virtualized-geometry', 'cdlod-terrain', 'hierarchical-binary-tree-3dgs-lod'],
  },
  {
    id: 'z-fighting',
    title: 'Z-fighting & distant depth precision loss',
    category: 'geometry',
    summary: 'Coplanar or distant surfaces flicker and tear through each other in jagged strips as the camera moves.',
    quick_check: 'Check near-plane distance (e.g. <0.05) and depth format; standard [0,1] depth wastes 90% of float precision near the camera.',
    patterns: [/z-fighting|depth precision|depth buffer.*precision|reverse-z/i],
    remedies: [
      { id: 'reverse-z-depth-buffer', why: 'Maps near→1, far→0 in floating-point depth so exponent cancels hyperbolic 1/z compression.' },
      { id: 'visibility-buffer', why: 'Separates geometric visibility from shading and pairs cleanly with Reverse-Z.' },
    ],
    compare_ids: ['reverse-z-depth-buffer', 'visibility-buffer', 'hierarchical-z-occlusion-culling'],
  },
  {
    id: 'alpha-overdraw',
    title: 'Transparency sorting pops & overdraw',
    category: 'geometry',
    summary: 'Intersecting translucent layers pop in front of each other as camera rotates, or dense foliage/particles stall GPU fillrate.',
    quick_check: 'Inspect overdraw heatmap or rotate around overlapping glass/smoke quads; sudden draw-order flips indicate per-object sorting failure.',
    patterns: [/overdraw|sorting.*pop|alpha.*sort|order-?dependent|transparency.*artifact|back-to-front/i],
    remedies: [
      { id: 'weighted-blended-oit', why: 'Order-independent single-pass accumulation eliminates transparent sorting pops.' },
      { id: 'hashed-alpha-testing', why: 'Stochastic alpha coverage integrates cleanly with TAA without draw-order sorting.' },
      { id: 'hierarchical-z-occlusion-culling', why: 'Rejects occluded clusters on the GPU before heavy pixel shading runs.' },
    ],
    compare_ids: ['weighted-blended-oit', 'hashed-alpha-testing', 'hierarchical-z-occlusion-culling', 'visibility-buffer'],
  },
  {
    id: 'blur-smearing',
    title: 'Over-blurring & loss of fine detail',
    category: 'post',
    summary: 'Crisp textures, small faces, or foliage turn muddy, waxy, or watercolor-soft during motion or post-processing.',
    quick_check: 'Toggle anti-aliasing, denoiser, or post-filter passes one by one; excessive spatial filter radius or repeated temporal resampling blurs sub-texel detail.',
    patterns: [/over-?smooth|over-?blur|blurr(?:y|ing|ed)|washes out|soften(?:s|ing)? fine|loss of (?:fine )?detail|mudd(?:y|ies)/i],
    remedies: [
      { id: 'smaa', why: 'Targets only detected edge patterns, leaving interior texture detail untouched.' },
      { id: 'anisotropic-kuwahara', why: 'Aligns filter ellipses along structure-tensor edges instead of isotropic blurring.' },
      { id: 'mip-splatting', why: '3D smoothing + 2D Mip filter prevents splat dilation blur when zooming in or out.' },
    ],
    compare_ids: ['smaa', 'temporal-anti-aliasing', 'anisotropic-kuwahara', 'kuwahara-filter'],
  },
];

export const CURATED_COMPARISONS = [
  {
    id: 'shadows',
    title: 'Real-Time Soft Shadows',
    subtitle: 'PCSS vs. VSM vs. Cascaded Shadow Maps vs. SDF Soft Shadows',
    ids: ['percentage-closer-soft-shadows', 'variance-shadow-maps', 'cascaded-shadow-maps', 'sdf-soft-shadows'],
  },
  {
    id: 'anti-aliasing',
    title: 'Anti-Aliasing & Upscaling',
    subtitle: 'TAA vs. SMAA vs. FXAA vs. DLSS',
    ids: ['temporal-anti-aliasing', 'smaa', 'fxaa', 'dlss'],
  },
  {
    id: 'ambient-occlusion',
    title: 'Ambient Occlusion',
    subtitle: 'SSAO vs. HBAO vs. GTAO vs. SDF AO',
    ids: ['ssao', 'hbao', 'ground-truth-ambient-occlusion', 'sdf-ambient-occlusion'],
  },
  {
    id: 'global-illumination',
    title: 'Real-Time Global Illumination',
    subtitle: 'Lumen vs. DDGI vs. ReSTIR GI vs. Screen-Space GI',
    ids: ['lumen-gi', 'ddgi', 'restir-gi', 'screen-space-gi'],
  },
  {
    id: 'tonemapping',
    title: 'Filmic & Neutral Tonemapping',
    subtitle: 'ACES vs. AgX vs. Khronos PBR Neutral vs. Reinhard',
    ids: ['aces-tonemapping', 'agx-tonemapping', 'khronos-pbr-neutral', 'reinhard-tonemapping'],
  },
  {
    id: 'brdfs',
    title: 'PBR Microfacet BRDFs',
    subtitle: 'GGX vs. Cook-Torrance vs. Disney Principled vs. Kulla-Conty',
    ids: ['ggx-trowbridge-reitz', 'cook-torrance-brdf', 'disney-principled-brdf', 'kulla-conty-multiscatter'],
  },
  {
    id: 'npr-painterly',
    title: 'Painterly & Cel Shading',
    subtitle: 'Anisotropic Kuwahara vs. Kuwahara vs. Toon vs. Gooch',
    ids: ['anisotropic-kuwahara', 'kuwahara-filter', 'toon-shading', 'gooch-shading'],
  },
  {
    id: 'radiance-fields',
    title: 'Radiance Fields & 3DGS',
    subtitle: '3DGS vs. 2DGS vs. Instant-NGP vs. NeRF',
    ids: ['gaussian-splatting-3dgs', '2d-gaussian-splatting', 'instant-ngp', 'nerf'],
  },
  {
    id: 'specular-aa',
    title: 'Specular AA & Texture Filtering',
    subtitle: 'Toksvig vs. Normal Distribution Filtering vs. Anisotropic Mips',
    ids: ['toksvig-mipmapping', 'normal-distribution-filtering', 'mipmapping-anisotropic-filtering'],
  },
  {
    id: 'volumetrics',
    title: 'Volumetrics & Atmospheres',
    subtitle: 'Nubis Clouds vs. Froxel Fog vs. Volume Ray Marching',
    ids: ['nubis-volumetric-clouds', 'froxel-volumetric-fog', 'volume-ray-marching', 'exponential-height-fog'],
  },
  {
    id: 'outlines',
    title: 'Stylized Outlines',
    subtitle: 'Jump-Flood vs. Screen-Space Edge vs. Inverted Hull',
    ids: ['jump-flood-outline', 'screen-space-edge-outline', 'inverted-hull-outline'],
  },
  {
    id: 'denoising',
    title: 'Ray-Tracing Denoisers',
    subtitle: 'SVGF vs. Open Image Denoise vs. À-Trous Wavelet',
    ids: ['svgf', 'open-image-denoise', 'atrous-wavelet-filter', 'joint-non-local-means-denoising'],
  },
];

export function buildSymptomsIndex(ctx) {
  const allTechs = [...ctx.techniques.values()];

  const archetypes = SYMPTOM_ARCHETYPES.map((arch) => {
    const culprits = [];
    for (const t of allTechs) {
      const marks = t.failure_modes || [];
      const matched = marks.filter((m) => arch.patterns.some((re) => re.test(m)));
      if (!matched.length) continue;
      const gw = ctx.gpuWeightOf?.(t.id) || null;
      const fid = ctx.fidelityOf ? ctx.fidelityOf(t.id, gw?.preset_id || null) : null;
      culprits.push({
        id: t.id,
        title: t.title,
        domain: t.domain,
        stage: t.stage,
        realtime: t.realtime,
        matched_mark: matched[0],
        match_count: matched.length,
        execution_fidelity: fid?.execution_fidelity || 'none',
        weight_x: gw?.weight_x ?? null,
      });
    }
    culprits.sort((a, b) =>
      b.match_count - a.match_count
      || Number(a.realtime !== 'realtime') - Number(b.realtime !== 'realtime')
      || a.title.localeCompare(b.title)
    );

    const remedies = arch.remedies
      .filter((r) => ctx.techniques.has(r.id))
      .map((r) => {
        const t = ctx.techniques.get(r.id);
        const gw = ctx.gpuWeightOf?.(r.id) || null;
        return {
          id: r.id,
          title: t.title,
          domain: t.domain,
          stage: t.stage,
          why: r.why,
          weight_x: gw?.weight_x ?? null,
          tier: gw?.tier || null,
        };
      });

    const compareIds = arch.compare_ids.filter((id) => ctx.techniques.has(id));

    return {
      id: arch.id,
      title: arch.title,
      category: arch.category,
      summary: arch.summary,
      quick_check: arch.quick_check,
      svg: PLATES[arch.id] || '',
      culprit_count: culprits.length,
      culprits: culprits.slice(0, 8),
      all_culprit_ids: culprits.map((c) => c.id),
      remedies,
      compare_ids: compareIds,
    };
  });

  // Full searchable index across all 1,866 documented failure modes
  const failureIndex = allTechs
    .filter((t) => (t.failure_modes || []).length > 0)
    .map((t) => {
      const gw = ctx.gpuWeightOf?.(t.id) || null;
      const fid = ctx.fidelityOf ? ctx.fidelityOf(t.id, gw?.preset_id || null) : null;
      return {
        id: t.id,
        title: t.title,
        domain: t.domain,
        stage: t.stage,
        realtime: t.realtime,
        cost: t.cost?.class || null,
        execution_fidelity: fid?.execution_fidelity || 'none',
        weight_x: gw?.weight_x ?? null,
        marks: t.failure_modes,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  return {
    built_at: ctx.BUILT_AT,
    categories: SYMPTOM_CATEGORIES,
    archetype_count: archetypes.length,
    total_failure_modes: failureIndex.reduce((acc, t) => acc + t.marks.length, 0),
    archetypes,
    failure_index: failureIndex,
  };
}

function truncateWords(str, max) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  // Prefer complete sentence boundaries so prose never breaks mid-clause or mid-title
  const sentences = s.match(/[^.!?]+[.!?]+(?:\s|$)/g);
  if (sentences && sentences.length) {
    let out = '';
    for (const sent of sentences) {
      if ((out + sent).trim().length <= max) out += sent;
      else break;
    }
    if (out.trim().length >= 40) return out.trim();
    if (sentences[0].trim().length <= max + 80) return sentences[0].trim();
  }
  const cut = s.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  const clean = (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s-]+$/, '');
  return `${clean}…`;
}

export function buildCompareIndex(ctx) {
  const engines = Object.keys(ctx.support || {});
  const humanizeRefs = (s) => String(s || '')
    .replace(/\[\[([a-z0-9-]+)\]\]/g, (_, id) => ctx.techniques.get(id)?.title || id)
    .replace(/`([a-z0-9-]+)`/g, (m, id) => ctx.techniques.get(id)?.title || m);
  const items = [...ctx.techniques.values()]
    .map((t) => {
      const gw = ctx.gpuWeightOf?.(t.id) || null;
      const fid = ctx.fidelityOf ? ctx.fidelityOf(t.id, gw?.preset_id || null) : null;
      const proofPreset = (t.presets || []).find((pr) => ctx.presetProofs?.[pr.id]?.ok) || null;
      const illus = ctx.illustrations?.[t.id] || null;
      const livePreset = (t.presets || []).find((pr) => (pr.runtime === 'glsl-fragment' && pr.code) || pr.runtime === 'three-material' || pr.runtime === 'three-tonemap') || null;
      const sup = {};
      for (const eng of engines) {
        const c = ctx.support?.[eng]?.cells?.[t.id];
        const lvl = c?.level || 'unknown';
        sup[eng] = c?.how && !['none', 'n/a', 'unknown'].includes(lvl) ? { level: lvl, how: c.how } : { level: lvl };
      }
      return {
        id: t.id,
        title: t.title,
        authority: ctx.authority ? ctx.authority(t) : null,
        domain: t.domain,
        domain_title: ctx.domainById?.get(t.domain)?.title || t.domain,
        stage: t.stage,
        realtime: t.realtime,
        style: t.style,
        dynamic: t.dynamic,
        year: t.year_introduced || null,
        cost: t.cost?.class || null,
        cost_notes: truncateWords(t.cost?.notes || '', 180),
        summary: t.summary,
        when_to_use: truncateWords(ctx.plain ? ctx.plain(humanizeRefs(t.when_to_use)) : humanizeRefs(t.when_to_use), 260),
        inputs: t.inputs || [],
        outputs: t.outputs || [],
        failure_modes: (t.failure_modes || []).slice(0, 3),
        execution_fidelity: fid?.execution_fidelity || 'none',
        fidelity_label: fid?.label || 'No Live Specimen',
        benchmark_eligible: Boolean(fid?.benchmark_eligible),
        gpu_weight: gw ? {
          weight_x: gw.weight_x,
          tier: gw.tier,
          p50_ms: gw.p50_ms,
          p95_ms: gw.p95_ms,
          l4: gw.l4 ? { weight_x: gw.l4.weight_x, p50_ms: gw.l4.p50_ms, speedup_x: gw.l4.speedup_x } : null,
          a100: gw.a100 ? { weight_x: gw.a100.weight_x, p50_ms: gw.a100.p50_ms, speedup_x: gw.a100.speedup_x } : null,
        } : null,
        support: sup,
        specimen_image: proofPreset ? (ctx.presetProofs[proofPreset.id]?.image || null) : (illus?.image || null),
        specimen_kind: proofPreset ? 'render' : (illus ? 'illustration' : null),
        live_preset_id: livePreset ? livePreset.id : null,
        live_preset_runtime: livePreset ? livePreset.runtime : null,
        sources_count: (t.sources || []).length,
        extends: t.extends || [],
        supersedes: t.supersedes || [],
        combines_with: (t.combines_with || []).map((c) => c.id),
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  const curated = CURATED_COMPARISONS.map((c) => ({
    ...c,
    ids: c.ids.filter((id) => ctx.techniques.has(id)),
  })).filter((c) => c.ids.length >= 2);

  return {
    built_at: ctx.BUILT_AT,
    count: items.length,
    engines,
    curated,
    items,
  };
}
