# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Plain static HTML/CSS + JSON. Everything is emitted by a zero-dependency Node build script (`scripts/build.mjs`). There is no framework and no serverless functions. It deploys as a static site to Vercel (`https://texelatlas.vercel.app`). Dev-only tools (embeddings, headless render proofs) run locally or in GitHub Actions, and their outputs are committed.

## Users

- **Primary: the owner and their coding agents.** The owner runs dozens of real-time and offline 3D projects (GI, SDF AO, NPR, voxels, procgen, splats, neural textures, ML 3D generation). They need the right method, its canonical source and a working starting point without re-researching for every project. Agents (Claude Code and others) read the machine endpoints: `llms.txt`, markdown mirrors, JSON and the RAG pack.
- **Secondary: public graphics developers and technical artists.** They look up a technique and want to know what it is, when to choose it, where it comes from, and which code to start from.

## Product Purpose

An index of 3D graphics methods. Each method links its papers, code, presets and tutorials, and every source is verified against an authority (arXiv, Crossref, OpenAlex, GitHub or a live URL). Next to the index sits a gallery of ideas built from combinations of techniques. Success means a project starts with one fetch: the method, the source to trust, the parameters that work, and the ideas it combines well with.

## Positioning

Every author, year, venue, license and link on the site was returned by an authority on a recorded date, and nothing is taken from memory. The corpus is shaped for machines as much as for people: chunked, pre-embedded and fetchable in a single request. Combinations are derived from a stage × technique matrix with dataflow compatibility, and each one carries a logged prior-art search.

## Operating Context

- Readers arrive from a coding session, a search, or an agent tool call, usually mid-project with a concrete constraint (WebGPU, a frame budget, a stylized look).
- Agents fetch `/llms.txt`, `/t/<slug>.md`, `/api/v1/*.json` and `/rag/*`.
- The owner grows the corpus through `scripts/sweep.mjs`, and `scripts/verify.mjs` gates every entry.

## Capabilities and Constraints

- About 400 technique hubs across 12 domains (401 as of 2026-11-30), 40 combination ideas, and presets proven by headless rendering wherever they can run in a browser.
- The "choose" layer recommends techniques from constraints. Lineage edges come from the citation graph.
- Constraints:
  - static hosting only;
  - no runtime model;
  - no copied abstracts or paper figures;
  - no invented citations, metrics or claims;
  - the owner's private projects never appear. A project is shown only when it is a public, reusable resource; defaults are Fast-SDF-AO, AF-NTC, procgen-kit, potemkin3D and sillage3D.
- Undecided:
  - the site name (shortlist after the direction round);
  - the license for the site's own text and data (CC BY 4.0 proposed, not yet confirmed);
  - the production deploy.

## Evidence on Hand

- About 300 citation leads in the owner's project notes. They are leads only, and many are unverified 2026 arXiv IDs.
- The owner's public resource repos (listed above).
- CC0 measured material data from physicallybased.info.
- No testimonials, usage numbers or endorsements exist. Do not fabricate any.

## Product Principles

1. **Proven, not curated.** If an authority did not return it, it is not on the page.
2. **One fetch to start.** Every page and endpoint answers "what, when, from where, with what parameters" without a second hop.
3. **Credit travels with the work.** Full citation, license and a "verified on" date sit next to every source and snippet.
4. **Combinations are earned.** An idea states its dataflow and its prior art, or the logged searches that found none.

## Accessibility & Inclusion

WCAG 2.2 AA. Technique pages are fully readable with JavaScript off. Motion has reduced-motion variants, and search and filters can be driven entirely from the keyboard.
