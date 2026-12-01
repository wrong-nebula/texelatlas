// scaffolds.mjs: Zero-dependency pipeline ordering, blueprint presets, and multi-engine
// starter code generator shared by `/choose/` (browser), `texelatlas-mcp` (Node), and build scripts.

export const SCAFFOLD_ENGINES = [
  { id: 'threejs', label: 'Three.js', subtitle: 'WebGL2 / EffectComposer', ext: 'js' },
  { id: 'webgpu', label: 'WebGPU', subtitle: 'WGSL + Pass Encoder', ext: 'ts' },
  { id: 'godot', label: 'Godot 4', subtitle: 'CompositorEffect (.gd)', ext: 'gd' },
  { id: 'unity', label: 'Unity URP', subtitle: 'RenderGraph Pass (.cs)', ext: 'cs' },
  { id: 'unreal', label: 'Unreal 5', subtitle: 'RDG + CVars (.cpp)', ext: 'cpp' },
  { id: 'glsl', label: 'GLSL', subtitle: 'WebGL2 Fragment Chain', ext: 'glsl' },
];

export const PIPELINE_BLUEPRINTS = [
  {
    id: 'webgl2-pbr-60',
    title: '60 fps WebGL2 PBR',
    tagline: 'Specular anti-aliasing → Disney Principled BRDF → AgX → SMAA',
    engine: 'threejs',
    budget: '16.6',
    style: 'photoreal',
    techniques: ['toksvig-mipmapping', 'disney-principled-brdf', 'agx-tonemapping', 'smaa'],
  },
  {
    id: 'stylized-npr-ink',
    title: 'Stylized NPR Ink & Cel',
    tagline: 'Anti-aliased normals → Toon shading → Jump-Flood outlines → FXAA',
    engine: 'godot',
    budget: '16.6',
    style: 'stylized',
    techniques: ['toksvig-mipmapping', 'toon-shading', 'jump-flood-outline', 'fxaa'],
  },
  {
    id: 'realtime-gi-webgpu',
    title: 'Real-Time GI + AO',
    tagline: 'SDF Ambient Occlusion → Radiance Cascades → ACES → SMAA',
    engine: 'webgpu',
    budget: '16.6',
    style: 'photoreal',
    techniques: ['sdf-ambient-occlusion', 'radiance-cascades', 'aces-tonemapping', 'smaa'],
  },
  {
    id: 'painterly-post',
    title: 'Painterly Kuwahara + Dither',
    tagline: 'Gooch warm/cool shading → Anisotropic Kuwahara → Blue-noise dither',
    engine: 'threejs',
    budget: '16.6',
    style: 'stylized',
    techniques: ['gooch-shading', 'anisotropic-kuwahara', 'blue-noise-dithering'],
  },
  {
    id: 'automotive-clearcoat',
    title: 'Automotive Look-Dev (120 fps)',
    tagline: 'Parallax occlusion → Clearcoat → Thin-film iridescence → AgX → SMAA',
    engine: 'unity',
    budget: '8.3',
    style: 'photoreal',
    techniques: ['parallax-occlusion-mapping', 'clearcoat-layer', 'thin-film-iridescence', 'agx-tonemapping', 'smaa'],
  },
  {
    id: 'web-gaussian-splats',
    title: 'Web Gaussian Splatting',
    tagline: 'COLMAP SfM → 3DGS → SOG compression → Web splat viewer',
    engine: 'babylonjs',
    budget: '',
    style: 'photoreal',
    techniques: ['structure-from-motion-colmap', 'gaussian-splatting-3dgs', 'self-organizing-gaussians-compression', 'web-gaussian-splat-viewers'],
  },
];

const STAGE_ORDER = {
  capture: 0,
  procedural: 1,
  geometry: 2,
  simulation: 3,
  visibility: 4,
  material: 5,
  lighting: 6,
  volume: 7,
  post: 8,
  performance: 9,
  generation: 10,
};

function sharedIO(a, b) {
  const outs = a?.outputs || [];
  const ins = b?.inputs || [];
  return outs.filter((o) => ins.includes(o));
}

function stageRank(t) {
  return STAGE_ORDER[t?.stage] ?? 5;
}

export function orderPipeline(techniques) {
  const ts = Array.isArray(techniques) ? techniques.filter(Boolean) : [];
  if (ts.length <= 1) {
    const t = ts[0];
    return {
      order: ts,
      edges: [],
      connected: 0,
      connects_end_to_end: true,
      required_scene_inputs: [...(t?.inputs || [])],
      final_outputs: [...(t?.outputs || [])],
    };
  }

  // Exact permutation search for <= 6 passes; greedy stage-ordered fallback for larger stacks
  let bestOrder = null;
  let bestEdges = null;
  let bestScore = -Infinity;

  const evaluate = (order) => {
    let connected = 0;
    let stageFlow = 0;
    const edges = [];
    for (let i = 1; i < order.length; i++) {
      const shared = sharedIO(order[i - 1], order[i]);
      if (shared.length > 0) connected++;
      if (stageRank(order[i - 1]) <= stageRank(order[i])) stageFlow++;
      edges.push({ from: order[i - 1].id, to: order[i].id, shared_io: shared });
    }
    const score = connected * 100 + stageFlow * 4;
    if (score > bestScore) {
      bestScore = score;
      bestOrder = order;
      bestEdges = edges;
    }
  };

  if (ts.length <= 6) {
    const used = new Array(ts.length).fill(false);
    const cur = [];
    const perm = () => {
      if (cur.length === ts.length) {
        evaluate(cur.slice());
        return;
      }
      for (let i = 0; i < ts.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        cur.push(ts[i]);
        perm();
        cur.pop();
        used[i] = false;
      }
    };
    perm();
  } else {
    const sorted = [...ts].sort((a, b) => stageRank(a) - stageRank(b));
    evaluate(sorted);
  }

  const required = new Set();
  const produced = new Set();
  for (const t of bestOrder) {
    for (const inp of t.inputs || []) {
      if (!produced.has(inp)) required.add(inp);
    }
    for (const out of t.outputs || []) {
      produced.add(out);
    }
  }

  const connected = bestEdges.filter((e) => e.shared_io.length > 0).length;
  return {
    order: bestOrder,
    edges: bestEdges,
    connected,
    connects_end_to_end: connected === bestOrder.length - 1,
    required_scene_inputs: [...required],
    final_outputs: [...produced],
  };
}

function toCamel(id) {
  return String(id || 'pass')
    .replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase())
    .replace(/^[^a-zA-Z]+/, '');
}

function toPascal(id) {
  const c = toCamel(id);
  return c ? c[0].toUpperCase() + c.slice(1) : 'Pass';
}

function fmtMs(v) {
  if (!Number.isFinite(v)) return 'unmeasured';
  return `${v < 0.1 ? v.toFixed(3) : v < 10 ? v.toFixed(2) : v.toFixed(1)} ms`;
}

export function generatePipelineScaffold(techniques, opts = {}) {
  const rawEng = String(opts.engine || 'threejs').toLowerCase();
  const engine = SCAFFOLD_ENGINES.some((e) => e.id === rawEng) ? rawEng : 'threejs';
  const gpu = ['t4', 'l4', 'a100'].includes(String(opts.gpu || 't4').toLowerCase()) ? String(opts.gpu || 't4').toLowerCase() : 't4';
  const siteUrl = String(opts.siteUrl || 'https://texelatlas.vercel.app').replace(/\/+$/, '');
  const getSupport = opts.getSupport || (() => null);
  const getMs = opts.getMs || (() => null);

  const pipe = orderPipeline(techniques);
  const ordered = pipe.order;
  const reqInputs = pipe.required_scene_inputs;
  const needsDepth = reqInputs.some((x) => /depth|gbuffer|sdf/.test(x));
  const needsNormals = reqInputs.some((x) => /normal|gbuffer/.test(x));

  let totalMs = 0;
  let timedCount = 0;
  const passMeta = ordered.map((t, i) => {
    const sup = getSupport(t, engine);
    const ms = getMs(t, gpu);
    if (Number.isFinite(ms)) { totalMs += ms; timedCount++; }
    return {
      idx: i + 1,
      id: t.id,
      title: t.title,
      stage: t.stage || 'post',
      camel: toCamel(t.id),
      pascal: toPascal(t.id),
      inputs: t.inputs || [],
      outputs: t.outputs || [],
      ms,
      level: sup?.level || 'unknown',
      how: sup?.how || '',
      url: `${siteUrl}/t/${t.id}/`,
    };
  });

  const budgetLine = timedCount > 0
    ? `${fmtMs(totalMs)} verified total across ${timedCount}/${ordered.length} timed passes (${gpu.toUpperCase()} @ 1080p)`
    : `unmeasured (${gpu.toUpperCase()} @ 1080p)`;
  const chainNames = passMeta.map((p) => p.title).join(' -> ');
  const ext = SCAFFOLD_ENGINES.find((e) => e.id === engine)?.ext || 'txt';
  let code = '';

  if (engine === 'threejs') {
    const passBlocks = passMeta.map((p) => {
      const note = p.how ? `// three.js (${p.level}): ${p.how}` : `// three.js (${p.level}): implement as custom ShaderPass — see ${p.url}`;
      const isBuiltin = p.level === 'builtin' || p.level === 'official';
      return [
        `  // Pass ${p.idx}: ${p.title} [${p.stage}] — ${fmtMs(p.ms)}`,
        `  ${note}`,
        isBuiltin
          ? `  // Prefer built-in/official API above; fallback custom ShaderPass slot:`
          : `  const ${p.camel}Pass = new ShaderPass({`,
        isBuiltin ? `  /*` : null,
        isBuiltin ? `  const ${p.camel}Pass = new ShaderPass({` : null,
        `    uniforms: {`,
        `      tDiffuse: { value: null },`,
        needsDepth ? `      tDepth: { value: sceneTarget.depthTexture },` : null,
        `      uResolution: { value: new THREE.Vector2(width, height) },`,
        `    },`,
        `    vertexShader: FULLSCREEN_VERT,`,
        `    fragmentShader: /* glsl */ \`// Load preset from ${p.url}#live\n      precision highp float;\n      uniform sampler2D tDiffuse;\n      in vec2 vUv; out vec4 fragColor;\n      void main() { fragColor = texture(tDiffuse, vUv); }\`,`,
        `  });`,
        `  composer.addPass(${p.camel}Pass);`,
        isBuiltin ? `  */` : null,
      ].filter(Boolean).join('\n');
    }).join('\n\n');

    code = [
      `// Texel Atlas Pipeline Scaffold — Three.js (WebGL2 / EffectComposer)`,
      `// Chain: ${chainNames}`,
      `// Verified GPU budget: ${budgetLine}`,
      `// External scene buffers required: ${reqInputs.join(', ') || 'color'}`,
      `import * as THREE from 'three';`,
      `import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';`,
      `import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';`,
      `import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';`,
      `import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';`,
      ``,
      `const FULLSCREEN_VERT = /* glsl */ \``,
      `  out vec2 vUv;`,
      `  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      `\`;`,
      ``,
      `export function buildTexelPipeline(renderer, scene, camera, width = window.innerWidth, height = window.innerHeight) {`,
      `  const sceneTarget = new THREE.WebGLRenderTarget(width, height, {`,
      `    type: THREE.HalfFloatType,`,
      needsDepth ? `    depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType),` : null,
      `  });`,
      `  const composer = new EffectComposer(renderer, sceneTarget);`,
      `  composer.addPass(new RenderPass(scene, camera));`,
      ``,
      passBlocks,
      ``,
      `  composer.addPass(new OutputPass());`,
      `  return composer;`,
      `}`,
    ].filter((l) => l !== null).join('\n');
  } else if (engine === 'webgpu') {
    const passEncodes = passMeta.map((p, idx) => [
      `  // Pass ${p.idx}: ${p.title} [${p.stage}] — ${fmtMs(p.ms)}`,
      `  // WebGPU (${p.level}): ${p.how || p.url}`,
      `  {`,
      `    const pass = encoder.beginRenderPass({`,
      `      label: '${p.id}',`,
      `      colorAttachments: [{`,
      `        view: ${idx === passMeta.length - 1 ? 'targets.swapchain' : `targets.${p.camel}Out`},`,
      `        loadOp: 'clear', storeOp: 'store',`,
      `      }],`,
      `    });`,
      `    pass.setPipeline(pipelines.${p.camel});`,
      `    pass.setBindGroup(0, bindGroups.${p.camel}); // inputs: ${p.inputs.join(', ') || 'color'}`,
      `    pass.draw(3); // fullscreen triangle`,
      `    pass.end();`,
      `  }`,
    ].join('\n')).join('\n\n');

    code = [
      `// Texel Atlas Pipeline Scaffold — WebGPU (TypeScript + WGSL)`,
      `// Chain: ${chainNames}`,
      `// Verified GPU budget: ${budgetLine}`,
      `// External scene buffers required: ${reqInputs.join(', ') || 'color'}`,
      ``,
      `export const FULLSCREEN_WGSL = /* wgsl */ \``,
      `struct Uniforms { resolution: vec2f, time: f32, _pad: f32 };`,
      `@group(0) @binding(0) var<uniform> u: Uniforms;`,
      `@group(0) @binding(1) var linearSampler: sampler;`,
      `@group(0) @binding(2) var sceneColor: texture_2d<f32>;`,
      needsDepth ? `@group(0) @binding(3) var sceneDepth: texture_depth_2d;` : null,
      needsNormals ? `@group(0) @binding(4) var sceneNormals: texture_2d<f32>;` : null,
      ``,
      `@vertex fn vs_main(@builtin(vertex_index) vid: u32) -> @builtin(position) vec4f {`,
      `  let pos = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));`,
      `  return vec4f(pos[vid], 0.0, 1.0);`,
      `}`,
      `\`;`,
      ``,
      `export function encodeTexelPipeline(encoder: GPUCommandEncoder, targets: Record<string, GPUTextureView>, pipelines: Record<string, GPURenderPipeline>, bindGroups: Record<string, GPUBindGroup>) {`,
      passEncodes,
      `}`,
    ].filter((l) => l !== null).join('\n');
  } else if (engine === 'godot') {
    const passSteps = passMeta.map((p) => [
      `\t# Pass ${p.idx}: ${p.title} [${p.stage}] — ${fmtMs(p.ms)}`,
      `\t# Godot (${p.level}): ${p.how || p.url}`,
      `\t# Inputs: ${p.inputs.join(', ') || 'color'} -> Outputs: ${p.outputs.join(', ') || 'color'}`,
    ].join('\n')).join('\n');

    code = [
      `# Texel Atlas Pipeline Scaffold — Godot 4 CompositorEffect`,
      `# Chain: ${chainNames}`,
      `# Verified GPU budget: ${budgetLine}`,
      `# External scene buffers required: ${reqInputs.join(', ') || 'color'}`,
      `@tool`,
      `class_name TexelPipelineEffect`,
      `extends CompositorEffect`,
      ``,
      `var rd: RenderingDevice`,
      ``,
      `func _init() -> void:`,
      `\teffect_callback_type = EFFECT_CALLBACK_TYPE_POST_TRANSPARENT`,
      needsDepth ? `\tneeds_depth = true` : null,
      needsNormals ? `\tneeds_normal_roughness = true` : null,
      `\trd = RenderingServer.get_rendering_device()`,
      ``,
      `func _render_callback(_callback_type: int, render_data: RenderData) -> void:`,
      `\tif not rd:`,
      `\t\treturn`,
      `\tvar buffers := render_data.get_render_scene_buffers() as RenderSceneBuffersRD`,
      `\tif not buffers:`,
      `\t\treturn`,
      `\tvar size := buffers.get_internal_size()`,
      `\tif size.x == 0 or size.y == 0:`,
      `\t\treturn`,
      `\tfor view in range(buffers.get_view_count()):`,
      `\t\tvar color_tex := buffers.get_color_layer(view)`,
      needsDepth ? `\t\tvar depth_tex := buffers.get_depth_layer(view)` : null,
      `\t\t# Dispatch ordered compute / fullscreen passes below:`,
      passSteps,
      `\t\tpass`,
    ].filter((l) => l !== null).join('\n');
  } else if (engine === 'unity') {
    const passSteps = passMeta.map((p) => [
      `        // Pass ${p.idx}: ${p.title} [${p.stage}] — ${fmtMs(p.ms)}`,
      `        // Unity (${p.level}): ${p.how || p.url}`,
      `        // Inputs: ${p.inputs.join(', ') || 'color'} -> Outputs: ${p.outputs.join(', ') || 'color'}`,
    ].join('\n')).join('\n');

    code = [
      `// Texel Atlas Pipeline Scaffold — Unity URP RenderGraph (ScriptableRenderPass)`,
      `// Chain: ${chainNames}`,
      `// Verified GPU budget: ${budgetLine}`,
      `// External scene buffers required: ${reqInputs.join(', ') || 'color'}`,
      `using UnityEngine;`,
      `using UnityEngine.Rendering;`,
      `using UnityEngine.Rendering.RenderGraphModule;`,
      `using UnityEngine.Rendering.Universal;`,
      ``,
      `public sealed class TexelPipelinePass : ScriptableRenderPass`,
      `{`,
      `    public override void RecordRenderGraph(RenderGraph renderGraph, ContextContainer frameData)`,
      `    {`,
      `        var resourceData = frameData.Get<UniversalResourceData>();`,
      `        var srcColor = resourceData.activeColorTexture;`,
      needsDepth ? `        var srcDepth = resourceData.cameraDepthTexture;` : null,
      needsNormals ? `        var srcNormals = resourceData.cameraNormalsTexture;` : null,
      ``,
      passSteps,
      `    }`,
      `}`,
    ].filter((l) => l !== null).join('\n');
  } else if (engine === 'unreal') {
    const cvarLines = passMeta
      .map((p) => (p.how && /r\.[A-Za-z0-9_.]+/.test(p.how) ? `//   ${p.how}  (${p.title})` : null))
      .filter(Boolean);
    const passSteps = passMeta.map((p) => [
      `    // Pass ${p.idx}: ${p.title} [${p.stage}] — ${fmtMs(p.ms)}`,
      `    // Unreal (${p.level}): ${p.how || p.url}`,
      `    // GraphBuilder.AddPass(RDG_EVENT_NAME("Texel_${p.pascal}"), ...);`,
    ].join('\n')).join('\n');

    code = [
      `// Texel Atlas Pipeline Scaffold — Unreal Engine 5 (RDG Pass Graph)`,
      `// Chain: ${chainNames}`,
      `// Verified GPU budget: ${budgetLine}`,
      `// External scene buffers required: ${reqInputs.join(', ') || 'SceneColor'}`,
      ...(cvarLines.length ? [`// Suggested Console Variables (DefaultEngine.ini):`, ...cvarLines, ``] : []),
      `#include "RenderGraphBuilder.h"`,
      `#include "ScreenPass.h"`,
      ``,
      `FScreenPassTexture AddTexelPipelinePasses(FRDGBuilder& GraphBuilder, const FViewInfo& View, FScreenPassTexture SceneColor)`,
      `{`,
      `    RDG_EVENT_SCOPE(GraphBuilder, "TexelAtlasPipeline");`,
      passSteps,
      `    return SceneColor;`,
      `}`,
    ].join('\n');
  } else {
    // Raw GLSL ES 3.00 fragment chain
    const passComments = passMeta.map((p) => [
      `// Pass ${p.idx}: ${p.title} [${p.stage}] — ${fmtMs(p.ms)}`,
      `//   Ref & live preset: ${p.url}#live`,
      `//   Dataflow: [${p.inputs.join(', ') || 'color'}] -> [${p.outputs.join(', ') || 'color'}]`,
    ].join('\n')).join('\n');

    code = [
      `#version 300 es`,
      `// Texel Atlas Pipeline Scaffold — WebGL2 GLSL ES 3.00 Fragment Chain`,
      `// Chain: ${chainNames}`,
      `// Verified GPU budget: ${budgetLine}`,
      `precision highp float;`,
      ``,
      `uniform vec2 iResolution;`,
      `uniform float iTime;`,
      `uniform sampler2D uSceneColor;`,
      needsDepth ? `uniform sampler2D uSceneDepth;` : null,
      needsNormals ? `uniform sampler2D uSceneNormals;` : null,
      ``,
      `in vec2 vUv;`,
      `out vec4 fragColor;`,
      ``,
      passComments,
      ``,
      `void main() {`,
      `  vec4 color = texture(uSceneColor, vUv);`,
      `  // Chain ordered passes above using ping-pong FBOs (RGBA16F -> RGBA8).`,
      `  fragColor = color;`,
      `}`,
    ].filter((l) => l !== null).join('\n');
  }

  return {
    engine,
    ext,
    gpu,
    order: ordered,
    edges: pipe.edges,
    connects_end_to_end: pipe.connects_end_to_end,
    required_scene_inputs: reqInputs,
    final_outputs: pipe.final_outputs,
    estimated_verified_ms: Number(totalMs.toFixed(4)),
    timed_passes: timedCount,
    code,
  };
}
