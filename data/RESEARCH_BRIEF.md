# Research brief (all domain agents)

You are one of 12 research agents building a verified index of 3D graphics techniques. A static website, and LLM agents doing RAG, will read your output.

1. Read `data/SCHEMA.md` (the draft format and hard rules) and `data/taxonomy.json` (stages, io_types).
2. Write one JSON file per technique into `data/drafts/<your-domain>/<id>.json`. Write only inside your domain's folder.
3. Before writing an entry, `ls data/drafts/*/` to see the ids other agents already wrote.
   - If a technique already exists in another domain, do not duplicate it. Reference its id in `related` or `combines_with` instead.
   - Borderline techniques belong to the domain whose seed list names them.
4. Quality bar: write as a senior graphics engineer explaining a technique to a peer.
   - `when_to_use` must name concrete alternatives by id.
   - `failure_modes` must be real artifacts, not generic caveats.
   - `inputs` and `outputs` must be precise, because they drive combination ideas.
5. Look up every identifier through OpenAlex, Crossref or `gh api`, as SCHEMA.md describes. Throttle yourself: sleep 0.25 s between API calls. Never call export.arxiv.org.
6. Presets: add them where a working starting point is valuable, about 1 in 3 entries.
   - `glsl-fragment` presets must compile as GLSL ES 3.0 and produce a non-flat image; a harness will reject blank output.
   - Prefer `three-material` with physicallybased.info values for material entries.
7. Validate every file before finishing: `node -e "JSON.parse(require('fs').readFileSync(process.argv[1]))" <file>` for each file.
8. Final reply, kept short:
   - the number of entries written;
   - a list of ids;
   - techniques from your seed list that you skipped, and why;
   - any identifier you could not find.
   Do not paste file contents.
