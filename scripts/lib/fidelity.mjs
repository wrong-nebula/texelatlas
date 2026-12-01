// fidelity.mjs: Deterministic GLSL static analyzer & Execution-Fidelity Contract classifier.
// Distinguishes faithful single-pass shaders, reduced analytic sandboxes, and conceptual visual
// diagrams so GPU weights, cross-GPU bottleneck labels, and frame budgets stay physically honest.

const IMPOSSIBLE_DOMAINS = new Set(['genai', 'capture']);
const IMPOSSIBLE_STAGES = new Set(['generation', 'capture']);

const IMPOSSIBLE_KEYWORDS = new RegExp(
  [
    'gaussian-splatting', 'gaussian-ray', 'nerf', 'instant-ngp', 'plenoxels', 'neural',
    'diffusion', 'transformer', 'world-model', 'gamengen', 'genie', 'dreamgaussian',
    'instantmesh', 'zero123', 'triposr', 'wonder3d', 'trellis', 'clay', '3d-aigc',
    'photogrammetry', 'structure-from-motion', 'multi-view-stereo', 'lidar', 'slam',
    'kinectfusion', 'tsdf-fusion', 'meshlet', 'nanite', 'virtual-geometry', 'mesh-shader',
    'bvh', 'blas', 'tlas', 'k-d-tree', 'octree-construction', 'decimation', 'quadric-error',
    'remeshing', 'uv-unwrap', 'lscm', 'abf', 'xatlas', 'mesh-simplification', 'marching-cubes',
    'dual-contouring', 'poisson-surface', 'ball-pivoting', 'delaunay', 'convex-hull',
    'boolean-csg-mesh', 'subdivision-surface', 'catmull-clark', 'loop-subdivision',
    'block-texture-compression', 'bc7', 'astc', 'etc2', 'basis-universal', 'ktx2', 'draco',
    'meshoptimizer', 'dlss', 'fsr', 'fidelityfx-super-resolution', 'xess', 'taa', 'temporal-anti',
    'temporal-reprojection', 'motion-vector', 'optical-flow', 'xpbd', 'pbd', 'mpm',
    'flip-fluid', 'pic-fluid', 'sph-fluid', 'cloth-simulation', 'rigid-body', 'fem-',
    'finite-element', 'hair-simulation', 'ragdoll', 'inverse-kinematics', 'skeletal-animation',
    'skinning', 'blend-shape', 'vdb', 'nanovdb', 'hardware-ray', 'rtx', 'restir',
    'radiance-cascades-multi', 'lumen', 'vxgi', 'ddgi', 'svogi', 'lightmap-baking',
    'radiosity', 'virtual-shadow-map', 'clustered-shading', 'tiled-deferred', 'forward-plus',
    'deferred-shading', 'visibility-buffer', 'hi-z', 'hierarchical-z', 'occlusion-culling',
    'frustum-culling', 'gpu-driven', 'indirect-draw', 'bindless', 'mega-texture',
    'virtual-texturing', 'bidirectional-path', 'metropolis-light', 'photon-mapping',
    'manifold-next-event', 'path-guiding', 'vcm', 'sppm', 'wave-function-collapse',
    'l-system', 'hydraulic-erosion', 'thermal-erosion', 'dungeon', 'city-generation',
    'bilateral-normal-integration', 'shape-from-shading', 'photometric-stereo',
    'reflectance-field', 'light-stage', 'icp-registration', 'cdlod-terrain',
    'atrous-wavelet-filter', 'dual-filter-bloom', 'auto-exposure-histogram',
    'screen-space-reflections', 'depth-of-field-scatter', 'per-object-motion-blur',
  ].join('|'),
  'i'
);

const DIRECT_FRAGMENT_KEYWORDS = new RegExp(
  [
    'brdf', 'bsdf', 'ggx', 'lambert', 'oren-nayar', 'burley', 'disney', 'cook-torrance',
    'blinn', 'phong', 'ward', 'ashikhmin', 'sheen', 'clearcoat', 'iridescence', 'thin-film',
    'anisotrop', 'fresnel', 'schlick', 'subsurface', 'toon', 'cel-shading', 'gooch',
    'halftone', 'hatching', 'kuwahara', 'sobel', 'edge-detect', 'outline', 'stippl',
    'dither', 'bayer', 'blue-noise', 'ordered-dither', 'tonemap', 'aces', 'agx', 'reinhard',
    'uncharted', 'filmic', 'khronos-pbr-neutral', 'color-grading', 'vignette',
    'chromatic-aberration', 'film-grain', 'crt', 'lens-flare', 'perlin', 'simplex',
    'worley', 'voronoi', 'fbm', 'domain-warping', 'curl-noise', 'gabor-noise',
    'wavelet-noise', 'cellular', 'metaball', 'mandelbulb', 'julia', 'sdf', 'sphere-tracing',
    'signed-distance', 'csg', 'smooth-minimum', 'rayleigh', 'mie', 'atmospheric',
    'preetham', 'hosek', 'sky', 'procedural-sky', 'starfield', 'aurora', 'caustics',
    'water-ripple', 'gerstner', 'parallax-occlusion', 'relief-mapping', 'triplanar',
    'matcap', 'equirectangular', 'kajiya-kay', 'marschner', 'heitz', 'ltc',
    'linearly-transformed', 'spherical-harmonics', 'preintegrated-skin', 'dual-lobe',
    'retroreflective', 'velvet', 'fabric', 'glint', 'microflake',
  ].join('|'),
  'i'
);

const EXTERNAL_STATE_INPUTS = new Set([
  'gbuffer', 'g-buffer', 'depth', 'depth-buffer', 'motion-vectors', 'mesh', 'point-cloud',
  'gaussians', 'radiance-field', 'voxels', 'voxel-grid', 'particles', 'skeleton',
  'photos', 'images', 'camera-poses', 'video', 'text-prompt', 'bvh', 'lightmap',
  'shadow-map', 'irradiance-probes', 'visibility-mask', 'history-buffer', 'compute-buffer',
  'geometry-buffer', 'animation',
]);

export function stripGlslComments(code = '') {
  return String(code)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

export function analyzeGlsl(code = '') {
  const raw = String(code || '');
  const clean = stripGlslComments(raw);
  const lines = clean.split('\n').map((l) => l.trim()).filter(Boolean);
  const loc = lines.length;

  const consts = {};
  for (const m of clean.matchAll(/\bconst\s+(?:int|float)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([0-9]+(?:\.[0-9]+)?)/g)) {
    consts[m[1]] = Number(m[2]);
  }

  const loopBounds = [];
  for (const m of clean.matchAll(/\bfor\s*\([^;]*;[^;<>=!]*[<>]=?\s*([0-9]+(?:\.[0-9]+)?|[A-Za-z_][A-Za-z0-9_]*)\s*;/g)) {
    const b = m[1];
    const v = /^[0-9]/.test(b) ? Number(b) : consts[b];
    if (Number.isFinite(v)) loopBounds.push(Math.round(v));
  }

  let depth = 0;
  let maxLoopDepth = 0;
  const loopStack = [];
  let pendingLoop = false;
  for (const m of clean.matchAll(/\bfor\b|\bwhile\b|\{|\}/g)) {
    const tok = m[0];
    if (tok === 'for' || tok === 'while') pendingLoop = true;
    else if (tok === '{') {
      depth++;
      if (pendingLoop) {
        loopStack.push(depth);
        if (loopStack.length > maxLoopDepth) maxLoopDepth = loopStack.length;
        pendingLoop = false;
      }
    } else if (tok === '}') {
      if (loopStack.length && loopStack[loopStack.length - 1] === depth) loopStack.pop();
      depth = Math.max(0, depth - 1);
    }
  }

  const totalLoopIters = loopBounds.reduce((a, b) => a + b, 0);
  const sortedBounds = [...loopBounds].sort((a, b) => b - a);
  const nestedLoopIters = maxLoopDepth >= 2 && sortedBounds.length >= 2
    ? sortedBounds[0] * sortedBounds[1]
    : totalLoopIters;

  const textureCalls = (clean.match(/\b(?:texture|texture2D|textureLod|textureGrad|texelFetch|imageLoad|imageStore)\s*\(/g) || []).length;
  const bufferOps = (clean.match(/\b(?:ssbo|image2D|image3D|atomicAdd|atomicCompSwap|shared\s+)\b/g) || []).length;
  const branches = (clean.match(/\bif\s*\(/g) || []).length;
  const trigOps = (clean.match(/\b(?:sin|cos|tan|asin|acos|atan|sinh|cosh|tanh)\s*\(/g) || []).length;
  const expOps = (clean.match(/\b(?:pow|exp|exp2|log|log2|sqrt|inversesqrt)\s*\(/g) || []).length;
  const isRaymarch = /\b(?:march|raymarch|sdSphere|sdBox|sdTorus|sdCapsule|map\s*\(\s*vec3|sceneSDF)\b/i.test(clean);
  const usesUSplit = /\buSplit\b/.test(clean);

  return {
    loc,
    chars: raw.length,
    num_loops: loopBounds.length + (clean.match(/\bwhile\s*\(/g) || []).length,
    total_loop_iters: totalLoopIters,
    max_loop_depth: maxLoopDepth,
    nested_loop_iters: nestedLoopIters,
    texture_calls: textureCalls,
    buffer_ops: bufferOps,
    memory_ops: textureCalls + bufferOps,
    branches,
    trig_ops: trigOps,
    exp_ops: expOps,
    is_raymarch: isRaymarch,
    uses_uSplit: usesUSplit,
  };
}

export function classifyPresetFidelity(technique, preset) {
  const tid = String(technique?.id || '');
  const dom = String(technique?.domain || '');
  const stage = String(technique?.stage || '');
  const rt = String(technique?.realtime || '');
  const runtime = String(preset?.runtime || '');
  const inputs = Array.isArray(technique?.inputs) ? technique.inputs : [];
  const externalInputs = inputs.filter((x) => EXTERNAL_STATE_INPUTS.has(x));
  const requiresExternalState = externalInputs.length > 0;
  const glsl = (runtime === 'glsl-fragment' || runtime === 'webgpu-wgsl') ? analyzeGlsl(preset?.code || '') : null;

  if (runtime === 'json-params' || !runtime) {
    return {
      execution_fidelity: 'parameter-only',
      label: 'Parameter Preset',
      benchmark_eligible: false,
      budget_eligible: false,
      reason: 'Non-executable JSON parameter preset',
      glsl: null,
    };
  }

  if (runtime === 'webgpu-wgsl') {
    const hasCompute = /@compute\b/.test(preset?.code || '');
    return {
      execution_fidelity: 'faithful-pass',
      label: hasCompute ? 'WebGPU Compute Pass' : 'WebGPU WGSL Pass',
      benchmark_eligible: true,
      budget_eligible: true,
      reason: hasCompute ? 'Native WebGPU WGSL compute pass' : 'Native WebGPU WGSL fragment pass',
      glsl,
    };
  }

  if (runtime === 'three-material' || runtime === 'three-tonemap') {
    return {
      execution_fidelity: 'faithful-pass',
      label: 'Faithful Pass',
      benchmark_eligible: true,
      budget_eligible: true,
      reason: `Native ${runtime} pass`,
      glsl: null,
    };
  }

  if (IMPOSSIBLE_DOMAINS.has(dom) || IMPOSSIBLE_STAGES.has(stage)) {
    return {
      execution_fidelity: 'conceptual-diagram',
      label: 'Visual Diagram',
      benchmark_eligible: false,
      budget_eligible: false,
      reason: `${dom}/${stage} requires neural weights or multi-view capture state absent from 1-pass textureless GLSL`,
      glsl,
    };
  }

  if (IMPOSSIBLE_KEYWORDS.test(tid)) {
    return {
      execution_fidelity: 'conceptual-diagram',
      label: 'Visual Diagram',
      benchmark_eligible: false,
      budget_eligible: false,
      reason: `Algorithm (${tid}) requires multi-pass, temporal, mesh, BVH, compute, or physics state absent from 1-pass textureless GLSL`,
      glsl,
    };
  }

  if (rt === 'offline') {
    return {
      execution_fidelity: 'conceptual-diagram',
      label: 'Visual Diagram',
      benchmark_eligible: false,
      budget_eligible: false,
      reason: `Offline algorithm (${tid}) illustrated by a single-frame textureless fragment diagram`,
      glsl,
    };
  }

  if (DIRECT_FRAGMENT_KEYWORDS.test(tid) && (['materials', 'npr', 'post', 'procgen'].includes(dom) || tid.startsWith('sdf-') || !requiresExternalState)) {
    return {
      execution_fidelity: 'faithful-pass',
      label: 'Faithful Pass',
      benchmark_eligible: true,
      budget_eligible: true,
      reason: 'Native single-pass analytic or procedural fragment shader',
      glsl,
    };
  }

  if (['materials', 'npr', 'post', 'procgen'].includes(dom) && !requiresExternalState) {
    return {
      execution_fidelity: 'faithful-pass',
      label: 'Faithful Pass',
      benchmark_eligible: true,
      budget_eligible: true,
      reason: `Single-pass fragment/procedural domain (${dom}) without external buffer dependencies`,
      glsl,
    };
  }

  if ((dom === 'volumes' || dom === 'gi') && glsl?.is_raymarch) {
    return {
      execution_fidelity: 'reduced-sandbox',
      label: 'Analytic Sandbox',
      benchmark_eligible: true,
      budget_eligible: false,
      reason: `Analytic SDF/raymarched miniature sandbox for ${dom}/${stage} without full scene G-buffer`,
      glsl,
    };
  }

  if (requiresExternalState || ['simulation', 'geometry', 'visibility', 'performance'].includes(dom)) {
    return {
      execution_fidelity: 'conceptual-diagram',
      label: 'Visual Diagram',
      benchmark_eligible: false,
      budget_eligible: false,
      reason: `Requires external state/buffers (${externalInputs.slice(0, 4).join(', ') || dom}) absent from 0-texture 1-pass GLSL`,
      glsl,
    };
  }

  return {
    execution_fidelity: 'reduced-sandbox',
    label: 'Analytic Sandbox',
    benchmark_eligible: true,
    budget_eligible: false,
    reason: `Reduced-scale single-pass shader approximation (${dom}/${stage})`,
    glsl,
  };
}

export function classifyTechniqueFidelity(technique, preferredPresetId = null) {
  const presets = technique?.presets || [];
  const live = presets.filter((pr) => ['glsl-fragment', 'three-material', 'three-tonemap', 'webgpu-wgsl'].includes(pr.runtime));
  if (!live.length) {
    return {
      preset_id: presets[0]?.id || null,
      execution_fidelity: presets.length ? 'parameter-only' : 'none',
      label: presets.length ? 'Parameter Preset' : 'No Live Specimen',
      benchmark_eligible: false,
      budget_eligible: false,
      reason: presets.length ? 'Only non-executable parameter presets present' : 'No live specimen preset',
      glsl: null,
    };
  }
  const chosen = (preferredPresetId && live.find((pr) => pr.id === preferredPresetId)) || live[0];
  return {
    preset_id: chosen.id,
    ...classifyPresetFidelity(technique, chosen),
  };
}
