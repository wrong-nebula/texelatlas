// studio.js: Live Multiplayer Cross Studio for Texel (/studio/).
// Deterministic LWW-Register CRDT over BroadcastChannel (instant multi-tab) + optional
// serverless WebRTC DataChannel (cross-device P2P) + live WebGL2 multi-specimen preview.
// Zero external dependencies.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 8);

function parseHash() {
  const h = location.hash.replace(/^#/, '');
  const p = new URLSearchParams(h);
  return {
    room: p.get('room') || `texel-${uid()}`,
    nodes: (p.get('nodes') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4),
    idea: p.get('idea') || '',
    title: p.get('title') || '',
  };
}

function compileGL2(gl, fragBody) {
  const vs = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}';
  const cleaned = fragBody.replace(/^\s*#version[^\n]*\n/, '').replace(/^\s*precision[^\n]*\n/gm, '');
  const fs = `#version 300 es\nprecision highp float;\nprecision highp int;\nuniform vec3 iResolution;\nuniform float iTime;\nuniform vec4 iMouse;\nout vec4 fragOutColor;\n${cleaned}\nvoid main(){vec4 c=vec4(0.0);mainImage(c,gl_FragCoord.xy);fragOutColor=vec4(c.rgb,1.0);}`;
  const mk = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(log || 'Shader compile error');
    }
    return sh;
  };
  const v = mk(gl.VERTEX_SHADER, vs);
  const f = mk(gl.FRAGMENT_SHADER, fs);
  const prog = gl.createProgram();
  gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
  gl.deleteShader(v); gl.deleteShader(f);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(log || 'Program link error');
  }
  return prog;
}

// Lightweight LWW-Register Map CRDT with Lamport clocks
class StudioCRDT {
  constructor(peerId, initial = {}) {
    this.peerId = peerId;
    this.clock = 1;
    this.regs = {};
    for (const [k, v] of Object.entries(initial)) {
      this.regs[k] = { val: v, ts: 0, peer: '' };
    }
  }
  get(k) { return this.regs[k]?.val; }
  set(k, val) {
    this.clock += 1;
    this.regs[k] = { val, ts: this.clock, peer: this.peerId };
    return { key: k, reg: this.regs[k] };
  }
  snapshot() { return { clock: this.clock, regs: this.regs }; }
  mergeSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return false;
    let changed = false;
    if (typeof snap.clock === 'number' && snap.clock > this.clock) this.clock = snap.clock;
    for (const [k, incoming] of Object.entries(snap.regs || {})) {
      if (this.mergeRegister(k, incoming)) changed = true;
    }
    return changed;
  }
  mergeRegister(k, incoming) {
    if (!incoming || typeof incoming.ts !== 'number') return false;
    if (incoming.ts > this.clock) this.clock = incoming.ts;
    const cur = this.regs[k];
    const wins = !cur || incoming.ts > cur.ts || (incoming.ts === cur.ts && String(incoming.peer) > String(cur.peer));
    if (wins) {
      this.regs[k] = incoming;
      return true;
    }
    return false;
  }
}

export async function initStudio() {
  const root = document.querySelector('[data-studio]');
  if (!root) return;

  const init = parseHash();
  const peerId = `peer-${uid()}`;
  const roomId = init.room;

  const [chooseRes, ideasRes] = await Promise.all([
    fetch('/api/v1/choose.json').then((r) => r.json()),
    fetch('/api/v1/ideas.json').then((r) => r.json()),
  ]);
  const rows = chooseRes.rows || [];
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  const ideas = ideasRes || [];

  // If ?idea=... or #idea=..., seed nodes from that cross
  let seedNodes = init.nodes.filter((id) => byId[id]);
  let seedTitle = init.title || '';
  if (init.idea) {
    const found = ideas.find((i) => i.id === init.idea);
    if (found) {
      if (!seedNodes.length) seedNodes = found.techniques.filter((id) => byId[id]);
      if (!seedTitle) seedTitle = found.title;
    }
  }
  if (!seedNodes.length) seedNodes = ['toksvig-mipmapping', 'toon-shading'].filter((id) => byId[id]);

  const crdt = new StudioCRDT(peerId, {
    nodes: seedNodes,
    title: seedTitle || 'Untitled cross',
    notes: '',
    mix: 0.5,
  });

  // Multiplayer transport: BroadcastChannel + optional WebRTC DataChannel
  const peers = new Map([[peerId, Date.now()]]);
  let bc = null;
  let rtcPc = null;
  let rtcDc = null;

  const sendMsg = (msg) => {
    if (bc) try { bc.postMessage(msg); } catch {}
    if (rtcDc && rtcDc.readyState === 'open') try { rtcDc.send(JSON.stringify(msg)); } catch {}
  };

  const broadcastUpdate = (upd) => sendMsg({ type: 'op', peer: peerId, ...upd });
  const broadcastState = () => sendMsg({ type: 'sync', peer: peerId, snap: crdt.snapshot() });

  // DOM handles
  const roomEl = root.querySelector('[data-room-id]');
  const peerBadge = root.querySelector('[data-peer-status]');
  const titleInput = root.querySelector('[data-studio-title]');
  const notesInput = root.querySelector('[data-studio-notes]');
  const picker = root.querySelector('[data-studio-picker]');
  const addBtn = root.querySelector('[data-studio-add]');
  const optimizeBtn = root.querySelector('[data-studio-optimize]');
  const nodeList = root.querySelector('[data-studio-nodes]');
  const graphEl = root.querySelector('[data-studio-graph]');
  const verdictEl = root.querySelector('[data-studio-verdict]');
  const previewWrap = root.querySelector('[data-studio-preview]');
  const mixInput = root.querySelector('[data-studio-mix]');
  const mixOut = root.querySelector('[data-studio-mix-out]');
  const exportBtn = root.querySelector('[data-studio-export]');
  const shareBtn = root.querySelector('[data-studio-share]');
  const exportOut = root.querySelector('[data-studio-export-out]');

  // Populate picker with all 401 species, highlighting live-shader ones
  picker.innerHTML = `<option value="">Add a technique…</option>` + rows
    .slice()
    .sort((a, b) => (b.presets_rendered - a.presets_rendered) || a.title.localeCompare(b.title))
    .map((r) => `<option value="${esc(r.id)}">${esc(r.title)}${r.presets_rendered ? ' · live' : ''} (${esc(r.stage)})</option>`)
    .join('');

  if (roomEl) roomEl.textContent = roomId;

  const updateUrlHash = () => {
    const p = new URLSearchParams();
    p.set('room', roomId);
    const ns = crdt.get('nodes') || [];
    if (ns.length) p.set('nodes', ns.join(','));
    if (init.idea) p.set('idea', init.idea);
    history.replaceState(null, '', `#${p.toString()}`);
  };

  const updatePeerBadge = () => {
    const now = Date.now();
    for (const [k, ts] of peers) if (k !== peerId && now - ts > 8000) peers.delete(k);
    const n = peers.size;
    if (peerBadge) {
      peerBadge.innerHTML = `<span class="dot${n > 1 ? ' active' : ''}" aria-hidden="true"></span>${n === 1 ? 'Solo · syncs across tabs' : `${n} connected`}`;
      peerBadge.dataset.peerCount = String(n);
    }
  };

  // Compute optimal dataflow permutation
  function optimizeOrder(ids) {
    const ts = ids.map((id) => byId[id]).filter(Boolean);
    if (ts.length < 2) return ids;
    const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((q) => [x, ...q])));
    let best = null;
    for (const order of perms(ts)) {
      const score = order.slice(1).filter((t, i) => (order[i].outputs || []).some((o) => (t.inputs || []).includes(o))).length;
      if (!best || score > best.score) best = { ids: order.map((t) => t.id), score };
    }
    return best.ids;
  }

  // Live WebGL2 multi-specimen renderer cache
  const techCache = new Map();
  let activeCanvases = [];
  let previewRaf = 0;

  async function fetchTech(id) {
    if (techCache.has(id)) return techCache.get(id);
    const data = await fetch(`/api/v1/t/${id}.json`).then((r) => r.json());
    techCache.set(id, data);
    return data;
  }

  let lastPreviewKey = '';
  async function syncPreview() {
    const ids = crdt.get('nodes') || [];
    const key = ids.join(',');
    if (key === lastPreviewKey) return;
    lastPreviewKey = key;

    cancelAnimationFrame(previewRaf);
    activeCanvases = [];
    if (!previewWrap) return;

    const techs = await Promise.all(ids.map((id) => fetchTech(id).catch(() => null)));
    const live = [];
    for (const t of techs) {
      if (!t) continue;
      const pr = (t.presets || []).find((p) => p.runtime === 'glsl-fragment' && p.code);
      if (pr) live.push({ t, pr });
    }

    if (!live.length) {
      previewWrap.innerHTML = `<p class="studio-empty">No WebGL2 fragment preset in this selection yet. Pick a technique marked <code>· live</code> to preview side by side.</p>`;
      return;
    }

    previewWrap.innerHTML = `<div class="studio-viewports">${live.map(({ t }, idx) => `
      <div class="studio-vp">
        <canvas width="256" height="256" data-vp="${idx}" aria-label="Live WebGL2 specimen for ${esc(t.title)}"></canvas>
        <div class="studio-vp-cap"><strong title="${esc(t.title)}">${esc(t.title)}</strong></div>
      </div>`).join('')}
      ${live.length >= 2 ? `<div class="studio-vp composite"><canvas width="256" height="256" data-vp-comp aria-label="Live A/B split composite"></canvas><div class="studio-vp-cap"><strong>A/B split</strong><span class="mono" data-comp-ms>—</span></div></div>` : ''}
    </div>`;

    const compiled = [];
    for (let i = 0; i < live.length; i++) {
      const cv = previewWrap.querySelector(`[data-vp="${i}"]`);
      const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true });
      if (!gl) continue;
      try {
        const prog = compileGL2(gl, live[i].pr.code);
        compiled.push({ gl, cv, prog });
      } catch (e) {
        cv.replaceWith(Object.assign(document.createElement('p'), { className: 'lab-err', textContent: `Shader error: ${e.message}` }));
      }
    }
    const compCv = previewWrap.querySelector('[data-vp-comp]');
    const compCtx = compCv ? compCv.getContext('2d') : null;
    const compMsEl = previewWrap.querySelector('[data-comp-ms]');
    activeCanvases = compiled;

    let t0 = performance.now();
    let frameCount = 0;
    let accumMs = 0;
    const loop = (now) => {
      if (document.hidden) { previewRaf = requestAnimationFrame(loop); return; }
      const t = 1.5 + (now - t0) / 1000;
      const fStart = performance.now();
      for (const item of activeCanvases) {
        const { gl, cv, prog } = item;
        gl.useProgram(prog);
        gl.viewport(0, 0, cv.width, cv.height);
        gl.uniform3f(gl.getUniformLocation(prog, 'iResolution'), cv.width, cv.height, 1);
        gl.uniform1f(gl.getUniformLocation(prog, 'iTime'), t);
        gl.uniform4f(gl.getUniformLocation(prog, 'iMouse'), 0, 0, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (compCtx && activeCanvases.length >= 2) {
        const mix = Number(crdt.get('mix') ?? 0.5);
        const w = compCv.width, h = compCv.height;
        const cut = Math.round(w * mix);
        compCtx.clearRect(0, 0, w, h);
        compCtx.drawImage(activeCanvases[0].cv, 0, 0, w, h);
        compCtx.save();
        compCtx.beginPath();
        compCtx.rect(cut, 0, w - cut, h);
        compCtx.clip();
        compCtx.drawImage(activeCanvases[1].cv, 0, 0, w, h);
        compCtx.restore();
        compCtx.fillStyle = '#ffffff';
        compCtx.fillRect(Math.max(0, cut - 1), 0, 2, h);
      }
      accumMs += performance.now() - fStart;
      frameCount++;
      if (compMsEl && frameCount % 15 === 0) {
        compMsEl.textContent = `${(accumMs / 15).toFixed(1)} ms`;
        accumMs = 0;
      }
      previewRaf = requestAnimationFrame(loop);
    };
    previewRaf = requestAnimationFrame(loop);
  }

  function render() {
    const ids = crdt.get('nodes') || [];
    const ts = ids.map((id) => byId[id]).filter(Boolean);
    if (titleInput && document.activeElement !== titleInput) titleInput.value = crdt.get('title') || '';
    if (notesInput && document.activeElement !== notesInput) notesInput.value = crdt.get('notes') || '';
    const mixVal = Number(crdt.get('mix') ?? 0.5);
    if (mixInput) mixInput.value = String(Math.round(mixVal * 100));
    if (mixOut) mixOut.textContent = `${Math.round(mixVal * 100)}%`;

    nodeList.innerHTML = ts.map((t, i) => `
      <li class="studio-node">
        <div class="info">
          <a href="/t/${t.id}/"><strong>${esc(t.title)}</strong></a>
          <span class="meta">${esc(t.stage)} · ${esc(t.realtime)}${t.presets_rendered ? ' · live' : ''}</span>
        </div>
        <div class="acts">
          <button type="button" class="lab-btn" data-move="-1" data-idx="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
          <button type="button" class="lab-btn" data-move="1" data-idx="${i}" ${i === ts.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
          <button type="button" class="lab-btn" data-remove="${i}" aria-label="Remove">×</button>
        </div>
      </li>`).join('') || '<li class="studio-empty">Add 2–4 techniques.</li>';

    // Dataflow SVG
    const edges = ts.slice(1).map((t, i) => (ts[i].outputs || []).filter((o) => (t.inputs || []).includes(o)));
    const connected = edges.filter((e) => e.length).length;
    const W = 640, bh = 66, gap = 52, H = Math.max(86, ts.length * bh + Math.max(0, ts.length - 1) * gap + 20);
    let svg = `<svg class="flow" viewBox="0 0 ${W} ${H}" role="img" aria-label="Collaborative pipeline dataflow">`;
    ts.forEach((t, i) => {
      const y = 10 + i * (bh + gap);
      if (i > 0) {
        const e = edges[i - 1], y0 = y - gap;
        svg += `<line class="edge ${e.length ? 'ok' : 'no'}" style="--len:${gap}" x1="${W / 2}" y1="${y0}" x2="${W / 2}" y2="${y}"/><text x="${W / 2 + 12}" y="${y - gap / 2 + 5}" font-family="JetBrains Mono, monospace" font-size="13" fill="${e.length ? '#15171a' : '#6e747b'}">${e.length ? esc(e.join(', ')) : 'adapter / composite needed'}</text>`;
      }
      svg += `<rect x="1" y="${y}" width="${W - 2}" height="${bh}" fill="#fff" stroke="#15171a"/><text x="16" y="${y + 28}" font-family="Archivo, sans-serif" font-weight="700" font-size="18" fill="#15171a">${esc(t.title)}</text><text x="16" y="${y + 50}" font-family="JetBrains Mono, monospace" font-size="12" fill="#565c63">in: ${esc((t.inputs || []).join(', ') || '—')} · out: ${esc((t.outputs || []).join(', ') || '—')}</text>`;
    });
    svg += '</svg>';
    graphEl.innerHTML = svg;

    const matching = ideas.filter((i) => ids.length >= 2 && (ids.every((id) => i.techniques.includes(id)) || i.techniques.every((id) => ids.includes(id))));
    const statusText = ts.length < 2
      ? 'Add at least two techniques.'
      : connected === ts.length - 1
        ? `Connected (${connected}/${ts.length - 1} ${connected === 1 ? 'edge' : 'edges'}).`
        : connected > 0
          ? `Partial connection (${connected}/${ts.length - 1} edges). Try Auto-order.`
          : 'No direct buffer match — requires an adapter pass.';
    verdictEl.innerHTML = `<p class="studio-verdict-main">${esc(statusText)}</p>${matching.length ? `<p class="studio-verdict-match">Matches cross: ${matching.map((m) => `<a href="/ideas/${m.id}/">${esc(m.title)}</a>`).join(', ')}</p>` : ''}`;

    updateUrlHash();
    syncPreview();
  }

  // Incoming multiplayer messages
  function handleIncoming(msg) {
    if (!msg || msg.peer === peerId) return;
    peers.set(msg.peer, Date.now());
    updatePeerBadge();
    if (msg.type === 'hello') {
      broadcastState();
    } else if (msg.type === 'sync') {
      if (crdt.mergeSnapshot(msg.snap)) render();
    } else if (msg.type === 'op') {
      if (crdt.mergeRegister(msg.key, msg.reg)) render();
    }
  }

  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(`texel-studio:${roomId}`);
    bc.onmessage = (e) => handleIncoming(e.data);
    sendMsg({ type: 'hello', peer: peerId });
    setInterval(() => { sendMsg({ type: 'ping', peer: peerId }); updatePeerBadge(); }, 2500);
  }

  // UI mutations
  addBtn?.addEventListener('click', () => {
    const id = picker.value;
    if (!id || !byId[id]) return;
    const cur = [...(crdt.get('nodes') || [])];
    if (cur.includes(id) || cur.length >= 4) return;
    cur.push(id);
    broadcastUpdate(crdt.set('nodes', cur));
    picker.value = '';
    render();
  });

  optimizeBtn?.addEventListener('click', () => {
    const opt = optimizeOrder(crdt.get('nodes') || []);
    broadcastUpdate(crdt.set('nodes', opt));
    render();
  });

  nodeList?.addEventListener('click', (e) => {
    const mv = e.target.closest('[data-move]');
    if (mv) {
      const idx = Number(mv.dataset.idx), d = Number(mv.dataset.move);
      const cur = [...(crdt.get('nodes') || [])];
      const target = idx + d;
      if (target >= 0 && target < cur.length) {
        [cur[idx], cur[target]] = [cur[target], cur[idx]];
        broadcastUpdate(crdt.set('nodes', cur));
        render();
      }
      return;
    }
    const rm = e.target.closest('[data-remove]');
    if (rm) {
      const idx = Number(rm.dataset.remove);
      const cur = [...(crdt.get('nodes') || [])];
      cur.splice(idx, 1);
      broadcastUpdate(crdt.set('nodes', cur));
      render();
    }
  });

  titleInput?.addEventListener('input', () => {
    broadcastUpdate(crdt.set('title', titleInput.value));
  });
  notesInput?.addEventListener('input', () => {
    broadcastUpdate(crdt.set('notes', notesInput.value));
  });
  mixInput?.addEventListener('input', () => {
    const val = Number(mixInput.value) / 100;
    broadcastUpdate(crdt.set('mix', val));
    if (mixOut) mixOut.textContent = `${mixInput.value}%`;
  });

  shareBtn?.addEventListener('click', async () => {
    updateUrlHash();
    try { await navigator.clipboard.writeText(location.href); shareBtn.textContent = 'Copied'; setTimeout(() => (shareBtn.textContent = 'Copy link'), 1400); }
    catch { shareBtn.textContent = 'URL updated'; }
  });

  exportBtn?.addEventListener('click', () => {
    const ids = crdt.get('nodes') || [];
    const match = ideas.find((i) => ids.length >= 2 && ids.every((id) => i.techniques.includes(id)));
    const slug = (crdt.get('title') || ids.join('-')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'custom-cross';
    const sub = {
      id: `cross-${slug}`,
      kind: 'cross-proof',
      contributor: { handle: 'your-github-handle', type: 'human' },
      submitted_at: new Date().toISOString().slice(0, 10),
      idea_id: match?.id || init.idea || '<matching-idea-id>',
      status: 'claimed',
      summary: (crdt.get('notes') || `Live Studio experiment combining ${ids.join(' × ')}.`).slice(0, 280),
      demo_url: location.href,
      license: 'MIT',
      pipeline: ids,
    };
    exportOut.hidden = false;
    exportOut.innerHTML = `<p class="studio-export-cap">Save as <code>data/submissions/${esc(sub.id)}.json</code> and run <code>node scripts/verify-submission.mjs --prove</code>:</p><div class="codewrap"><button class="copy" type="button" data-copy>Copy</button><pre><code>${esc(JSON.stringify(sub, null, 2))}</code></pre></div>`;
  });

  // Serverless WebRTC DataChannel handshake (for cross-machine P2P without a relay server)
  const rtcOfferBtn = root.querySelector('[data-rtc-offer]');
  const rtcAcceptBtn = root.querySelector('[data-rtc-accept]');
  const rtcOut = root.querySelector('[data-rtc-out]');
  const rtcIn = root.querySelector('[data-rtc-in]');

  const wireDc = (dc) => {
    rtcDc = dc;
    dc.onopen = () => { sendMsg({ type: 'hello', peer: peerId }); updatePeerBadge(); };
    dc.onmessage = (e) => { try { handleIncoming(JSON.parse(e.data)); } catch {} };
  };

  rtcOfferBtn?.addEventListener('click', async () => {
    rtcPc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    wireDc(rtcPc.createDataChannel('texel-crdt'));
    const offer = await rtcPc.createOffer();
    await rtcPc.setLocalDescription(offer);
    await new Promise((r) => {
      if (rtcPc.iceGatheringState === 'complete') return r();
      rtcPc.onicegatheringstatechange = () => { if (rtcPc.iceGatheringState === 'complete') r(); };
      setTimeout(r, 1200);
    });
    if (rtcOut) rtcOut.value = btoa(JSON.stringify(rtcPc.localDescription));
  });

  rtcAcceptBtn?.addEventListener('click', async () => {
    if (!rtcIn?.value.trim()) return;
    const desc = JSON.parse(atob(rtcIn.value.trim()));
    if (desc.type === 'offer') {
      rtcPc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      rtcPc.ondatachannel = (e) => wireDc(e.channel);
      await rtcPc.setRemoteDescription(desc);
      const ans = await rtcPc.createAnswer();
      await rtcPc.setLocalDescription(ans);
      await new Promise((r) => {
        if (rtcPc.iceGatheringState === 'complete') return r();
        rtcPc.onicegatheringstatechange = () => { if (rtcPc.iceGatheringState === 'complete') r(); };
        setTimeout(r, 1200);
      });
      if (rtcOut) rtcOut.value = btoa(JSON.stringify(rtcPc.localDescription));
    } else if (desc.type === 'answer' && rtcPc) {
      await rtcPc.setRemoteDescription(desc);
    }
  });

  updatePeerBadge();
  render();
}
