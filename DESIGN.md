---
name: Texel
description: A field guide to 3D techniques. Each method is a species account with verified sources, a proven specimen and its range across engines.
colors:
  page: "#ffffff"
  ink: "#15171a"
  ink-2: "#565c63"
  ink-3: "#6e747b"
  hair: "#d9dbd6"
  hair-2: "#e9eae6"
  plate: "#f2f3ef"
  plate-2: "#e7e9e3"
  family-gi: "#e0a21b"
  family-visibility: "#3d4148"
  family-materials: "#a64f25"
  family-npr: "#b93163"
  family-geometry: "#257a4f"
  family-procgen: "#9aae2f"
  family-volumes: "#4aa3dc"
  family-simulation: "#0a7468"
  family-capture: "#6f47b8"
  family-genai: "#ec7a37"
  family-post: "#2058a6"
  family-performance: "#9aa0a6"
typography:
  display:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(36px, 4.6vw, 60px)"
    fontWeight: 760
    lineHeight: 1.02
    letterSpacing: "-0.022em"
    fontVariation: "'wdth' 90"
  headline:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(34px, 4.4vw, 56px)"
    fontWeight: 760
    lineHeight: 1.02
    letterSpacing: "-0.022em"
    fontVariation: "'wdth' 90"
  page-title:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(32px, 3.8vw, 50px)"
    fontWeight: 760
    lineHeight: 1.05
    letterSpacing: "-0.02em"
    fontVariation: "'wdth' 90"
  brand:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(22px, 2.3vw, 31px)"
    fontWeight: 760
    lineHeight: 1.05
    letterSpacing: "-0.015em"
    fontVariation: "'wdth' 88"
  title:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 680
    lineHeight: 1.3
  lead:
    fontFamily: "'Source Serif 4', ui-serif, Georgia, serif"
    fontSize: "clamp(19px, 1.55vw, 21px)"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "'Source Serif 4', ui-serif, Georgia, serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.6
  authority:
    fontFamily: "'Source Serif 4', ui-serif, Georgia, serif"
    fontSize: "max(14px, 0.6em)"
    fontWeight: 420
    lineHeight: 1
  label:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 680
    lineHeight: 1.2
    letterSpacing: "0.1em"
    fontVariation: "'wdth' 85"
  ui:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 450
    lineHeight: 1.45
  mono:
    fontFamily: "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace"
    fontSize: "0.8em"
    fontWeight: 500
    fontFeature: "'liga' 0, 'calt' 0"
rounded:
  hairline: "2px"
  kbd: "3px"
  dot: "50%"
spacing:
  s1: "4px"
  s2: "8px"
  s3: "12px"
  s4: "16px"
  s5: "24px"
  s6: "32px"
  s7: "48px"
  s8: "72px"
  s9: "104px"
components:
  button-solid:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.page}"
    typography: "{typography.ui}"
    rounded: "{rounded.hairline}"
    padding: "0 16px"
    height: "40px"
  button-outline:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    rounded: "{rounded.hairline}"
    padding: "0 16px"
    height: "40px"
  button-outline-hover:
    backgroundColor: "{colors.plate}"
  input-identify:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    typography: "{typography.ui}"
    rounded: "{rounded.hairline}"
    padding: "0 44px 0 12px"
    height: "40px"
  select:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    rounded: "{rounded.hairline}"
    padding: "0 10px"
    height: "40px"
  thumb-tab:
    typography: "{typography.label}"
    padding: "0 10px 0 14px"
    width: "104px"
  specimen-plate:
    backgroundColor: "{colors.plate}"
    padding: "16px"
  similar-box:
    backgroundColor: "{colors.page}"
    padding: "16px 24px"
  cite-box:
    backgroundColor: "{colors.plate}"
    padding: "16px"
  io-chip:
    textColor: "{colors.ink}"
    rounded: "{rounded.hairline}"
    padding: "1px 6px"
  lineage-node-self:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.page}"
    rounded: "{rounded.hairline}"
    padding: "5px 10px"
---

# Design System: Texel

## Overview

**Creative North Star: "The Field Guide"**

Every technique is a species account in a printed natural-history guide. A species is identified by its field marks and named with an italic, taxonomic-style authority ("Jimenez et al., 2016"). It is compared with similar species, mapped to its range (the engines it runs in) and illustrated by one specimen plate. The page is white paper with near-black ink. Colour belongs to the book's binding, not its text: twelve family spot colours sit on the thumb tabs at the page edge and on the thin family bands, and the reading column stays achromatic.

Density is reference-book density: hairline rules instead of cards, small uppercase Archivo section heads over a 1px ink rule, a 68ch serif reading column, and a right-hand "at a glance" aside. Nothing floats, glows or tilts. State is drawn with small authored SVG marks, so the guide still works printed in black and white. The build does not use a docs sidebar with a card grid or a dark neon 3D hero.

**Key Characteristics:**
- White page, near-black ink, two warm grey hairlines, one pale specimen-plate grey.
- Twelve family spot colours, used only in the frame.
- Archivo (variable width) for names, labels and navigation; Source Serif 4 for reading and italic authorities; JetBrains Mono for parameters, counts and identifiers.
- Section heads are 1px ink rules carrying a small uppercase label; content sits between hairlines.
- Corners are square or 2px. The only rounded forms are the dots and numbered circles.
- Motion is short (≤300 ms) and sparse. The authored moment is the dataflow edge drawing between two species.

## Colors

The palette is achromatic paper and ink, with twelve saturated spot colours held at the page edge.

### Primary
- **Field Ink** (ink): text, 1px section rules, input and button strokes, solid buttons, the current lineage node, focus outline and every support mark. Ink is the accent, and the system has no brand hue.

### Secondary: the twelve family spot colours
Each family has one spot colour and a paired tab text colour, chosen for contrast on that colour:

| Family | Spot | Tab text |
|---|---|---|
| Light & GI | family-gi | ink |
| Shadows & AO | family-visibility | white |
| Materials | family-materials | white |
| Stylized (NPR) | family-npr | white |
| Geometry & SDF | family-geometry | white |
| Procedural | family-procgen | ink |
| Volumes & sky | family-volumes | ink |
| Simulation | family-simulation | white |
| Capture & splats | family-capture | white |
| Generative 3D | family-genai | ink |
| Post & color | family-post | white |
| Performance | family-performance | ink |

The page sets the current family through `--fam` / `--fam-ink`. Spot colours appear in only a few places: the thumb tab fills, the 6px family band at the top of a family page, the 3px top rule of each family in the home key, the small family dot beside "In the family…", the 8px swatch in search results, the 10px stub on dataflow blocks, and the text-selection tint (28% of the family colour mixed into white).

### Neutral
- **Paper** (page): the page and the inside of every bordered box.
- **Field Ink Grey** (ink-2): secondary text, captions, metadata, the `kbd` hint, legend text.
- **Faded Grey** (ink-3): tertiary text, placeholders, rows marked "None found" or "Not researched", and the dashed "no dataflow" edge.
- **Hairline** (hair): borders on boxes, chips and lineage nodes, link underlines at rest, the scrollbar thumb, the tab stack's left edge.
- **Faint Hairline** (hair-2): row separators in tables, lists, refs and the A–Z index.
- **Plate Grey** (plate): specimen plates, code and citation boxes, inline code, the selected search result, hover on outline buttons.
- **Plate Shadow** (plate-2): field-mark separators inside a plate, and the image background before it loads.

### Named Rules
**The Colour In The Frame Rule.** Spot colours live only in frame devices: tabs, bands, family rules, dots, swatches and the selection tint. They never colour body text, headings, links, backgrounds of reading content, or state.

**The Marks Not Hue Rule.** Support level, verification and proof status are carried by shape: SVG marks drawn in ink. A filled disc means built in, a half disc an official add-on, a ring a plugin, a dash none found, a slash not applicable, a small dot not researched. A circled tick means verified, a circled clock an archived copy, a framed dot render-proofed, and sliders a parameter preset. Greying a row (ink-3) only reinforces a mark and never replaces it.

## Typography

**Display Font:** Archivo variable (weight 100–900, width 62–125%), with system-ui fallback
**Body Font:** Source Serif 4 (roman and italic, optical sizing on), with Georgia fallback
**Label/Mono Font:** JetBrains Mono, with SF Mono / Menlo fallback

**Character:** Archivo narrows (width 80–92%) and goes heavy for names and labels, like a guide's species headings. Source Serif carries the reading and, in italic, the authority after every name. Mono marks anything a reader would copy.

### Hierarchy
- **Display** (760, width 90%, clamp(36px, 4.6vw, 60px), 1.02): the featured species name on the home page.
- **Headline** (760, width 90%, clamp(34px, 4.4vw, 56px), 1.02, balanced): the species name on a technique page.
- **Page title** (760, width 90%, clamp(32px, 3.8vw, 50px), 1.05): family, Crosses, Choose and prose pages.
- **Brand** (760, width 88%, clamp(22px, 2.3vw, 31px)): "Texel" in the masthead, followed by an italic serif subtitle.
- **Title** (680–720, 17–23px): species rows (18px), cross titles (18px), the family key head (22px), Make a cross (23px).
- **Lead** (Source Serif 400, clamp(19px, 1.55vw, 21px), 1.5, max 62ch): the two-sentence summary under a name.
- **Body** (Source Serif 400, 17px / 1.6; 16.5px at ≤760px): the reading column, max 68ch.
- **Authority** (Source Serif italic 420, max(14px, 0.6em)): set inline after a name with a hairline-grey em dash, never wrapping.
- **Label** (Archivo 680, width 85%, 12.5px, 0.1em, uppercase): section heads ("Range: where it runs", "Field marks", "Sources"), nav (620, 0.07em), table heads (620, 11.5px, 0.08em) and source roles (11px).
- **UI** (Archivo 450–650, 12.5–15px): metadata, facts, legends, search results, form labels.
- **Mono** (JetBrains Mono 500, 0.8em, ligatures off): code, engine versions, counts on tabs and in the family key, I/O chips, reference numbers "[1]".

### Named Rules
**The Italic Authority Rule.** Every species name is followed by its authority in italic serif, as in "Name — Author, Year". The same treatment appears in headings, search results, rows and parent lists.

**The Tabular Rule.** Tables and large counts use tabular numerals (`font-variant-numeric: tabular-nums`).

## Layout

- **Frame:** the body reserves a 104px right gutter for the fixed thumb-tab stack. The masthead is a two-column grid (brand and counts on the left; search and nav on the right, 280–460px) closed by a 1px ink rule. Page gutter is clamp(20px, 3.2vw, 44px).
- **Species account:** the range table runs full width (max 1240px). Below it the account is a two-column grid: the reading column (68ch) and a sticky aside (min 280px). Grid areas are `"a s" "b s"`, so How it works and When to choose sit beside the aside, and Field marks, Presets, Lineage, Crosses and Sources follow underneath. Column gap is clamp(32px, 4vw, 72px).
- **Home:** the featured account (1.45fr) sits beside its specimen plate (1fr), max 1320px. The family key follows in auto-fill columns of at least 260px, then a colophon.
- **Lists:** species rows use a 76px thumb, then text, then the range strip. The A–Z index uses 3 CSS columns (min 260px). Crosses use auto-fill columns of at least 330px. Choose puts a 300px sticky form beside the results.
- **Spacing scale:** 4, 8, 12, 16, 24, 32, 48, 72, 104px (s1–s9). Section heads take 48px above and 12px below; rows take 16px of vertical padding.
- **≤1100px:** the account becomes one column, and the split areas reflow to `"a" "s" "b"`, so the aside follows the first reading block. The aside becomes a static auto-fit grid. The home feature and Make a cross stack.
- **≤760px:** the tab width drops to 0, and the tabs become a 52px bottom strip of 92px columns that scrolls sideways (the current tab lifts 6px). The body gets 52px of bottom padding. The masthead stacks. The range table becomes grid rows with the evidence below each, and its header is hidden. The big range strip uses 2 columns, and species thumbs shrink to 56px.
- **Print:** tabs, search, nav and copy buttons are hidden.

## Elevation & Depth

The system is flat. Depth comes from tone (plate grey on white) and from rules (1px ink for structure, hairlines for separation). Exactly two soft shadows exist, and both mark something lifted off the page.

### Shadow Vocabulary
- **Popover** (`box-shadow: 0 12px 32px -12px rgb(21 23 26 / 0.28), 0 2px 6px rgb(21 23 26 / 0.08)`): only the search results panel.
- **Pulled tab** (`box-shadow: -6px 0 14px -8px rgb(21 23 26 / 0.45)`): only the current family's thumb tab, which slides 10px out of the stack.

### Named Rules
**The Paper Rule.** Content never sits on raised cards. Boxes are drawn with 1px hairlines or a plate-grey fill, never a shadow.

## Shapes

Corners are square or 2px. The 2px radius is used on inputs, buttons, selects, chips, code and lineage nodes; the `kbd` hint uses 3px. Circles appear only as semantic forms: the family dot, the numbered field-mark circles (22px, 1px ink ring) and the SVG support marks. Borders are 1px throughout. The exceptions are the 2px nav underline, the 3px family rule in the key and the 6px family band.

## Components

### Masthead
Brand "Texel" with an italic subtitle "A field guide to 3D techniques", plus a live count line in ink-2 (UI 13px). On the right sit the Identify search and the uppercase nav (Families · Crosses · Choose · For agents). The current nav item gets a 2px ink underline; on hover the underline is hairline. A 1px ink rule closes the masthead.

### Identify (search)
A 40px input with a 1px ink stroke and 2px corners. A `/` key hint in mono sits on plate grey. Results drop into a popover: an 8px family swatch, the name in Archivo 650 with its italic authority, and a one-line description. The selected row gets a plate-grey fill. A footer reads "↑↓ to move · Enter to open". Results update on each keystroke without animation.

### Thumb tabs
Twelve equal-height tabs fill the viewport's right edge. Each is filled with its family spot colour and set in Archivo 680 at width 82%, with the count in mono underneath. White hairlines at 55% separate the tabs. At rest each tab is tucked 10px into the edge; on hover it nudges out 2px, when pressed it scales to 0.98, and the current tab is pulled 10px out and carries the Pulled tab shadow. All of these transitions run 200ms on ease-out. At ≤760px the stack becomes the bottom strip.

### Species account
Headline name with italic authority, a serif lead, an "Also known as" line, and the "In the family" line with a family dot. Then the full-width range table, and below it the split account. A **similar box** (1px hairline, 16px × 24px padding) holds the "when to choose it over…" prose.

### Range table and strips
Columns are Engine (Archivo 650, version in mono ink-3), Support (mark plus label) and Evidence (inline code on plate grey, docs link, checked date). The table head is a label row over a 1px ink rule; rows are separated by hair-2. Rows marked none or unknown fade to ink-3. A legend of all marks precedes the table. The **compact strip** (index rows) shows 46px cells, each with a mark over a short engine name. The **big strip** (home) is a 4-column grid of mark, engine and level.

### Specimen plate
A figure on plate grey with 16px padding, holding a square render on a 1:1 crop. The caption is serif 13px: bold italic "Plate N." in ink, then the preset name, then the render-proofed mark with its date. On the home page the plate adds up to four numbered field marks. It is the only image in a view.

### Field marks
An ordered list numbered with 22px circled numerals in Archivo 650 and a 1px ink ring. Items are serif, separated by hair-2 rules (plate-2 inside a plate). Field marks carry "how to recognise it, and what goes wrong".

### Reach list
A "Reach for it when" label (Archivo 600, 13.5px) heads a list of symptoms. Each symptom is bulleted by an 8px × 1px ink dash instead of a dot.

### References
A counter-numbered list with mono "[n]" markers. Each entry gives the source role as an uppercase label, the authors, an italic title link and the venue. A verification line follows: a circled tick (resolved at its authority) or a circled clock (archived copy), the authority, license, and the checked date in UI 12.5px ink-2. The compact home variant uses a 16px mark column.

### Lineage
Nodes are boxes with a hairline stroke, 2px corners and Archivo 550. The current species is a solid ink node with white text. Nodes are joined by a drawn ink-3 arrow.

### Crosses plates
A gallery of 4:3 plates on plate grey, each with a body underneath. The title is written in hybrid notation, "A × B", with the × in serif ink-2. A **hybrid plate** places the parents' specimen renders side by side, divided by a 2px white seam, each labelled at bottom left on a 94% white tag. When fewer than two parents have a render, a **pipeline plate** draws the dataflow instead: white blocks with an ink stroke, a 10px family stub, an Archivo name and mono in/out. On idea pages the full pipeline sits in a plate-grey band. With JS enabled, gallery items rise 8px over 260ms on ease-out, staggered 40ms per item and capped at 11.

### Make a cross
A box with a 1px ink stroke and 24px padding, with copy and pickers on the left and output on the right. Labels are uppercase Archivo 600 at 0.04em, and the selects are 40px with an ink stroke. The output gives a verdict line, then an SVG pipeline. Connected edges draw on over 260ms on ease-out (stroke-dashoffset), with the shared outputs labelled in mono. Unconnected edges are dashed ink-3 (3/5) and labelled "no direct dataflow".

### Choose
A sticky 300px constraint form (Engine, Stage, Speed, Look…). Results are species rows ranked live; when an engine is chosen, each row shows the support mark and label. A count line explains the ranking.

### A–Z index
Three serif columns under bold Archivo letter heads (20px). Each row holds the name with its family in small Archivo ink-2, and rows are filtered by `?q=` and the search box.

### Buttons and copy
Buttons are 40px tall with an ink stroke and 2px corners. The solid variant is an ink fill with white text; the outline variant is filled plate grey on hover. Copy buttons are 12px. Every button scales to 0.97 when pressed (140ms ease-out). Presets use a details/summary with a drawn chevron that rotates over 160ms.

### Motion
- Easings: ease-out `cubic-bezier(0.23, 1, 0.32, 1)`; ease-in-out `cubic-bezier(0.77, 0, 0.175, 1)`.
- Durations run 140–260ms, none over 300ms. Link underline colour and nav underline change over 160ms.
- Reduced motion: transitions collapse to 1ms, crosses fade over 200ms with no rise or stagger, and dataflow edges appear fully drawn.

### Browser surfaces
- **Selection:** the family colour at 28% in white, with ink text.
- **Focus:** a 2px ink outline at a 2px offset, on every focusable element.
- **Scrollbar:** thin, a hairline thumb on transparent, with a 3px paper border on WebKit.
- **Links:** a 1px underline at a 0.18em offset, hairline at rest and currentColor on hover. The caret is ink, and the theme colour is white.

## Do's and Don'ts

### Do:
- **Do** open every section with an uppercase Archivo label set on a 1px ink rule, and separate rows with hair-2.
- **Do** follow every species name with its italic serif authority.
- **Do** carry support, verification and proof with the authored SVG marks in ink, and keep the legend on the page.
- **Do** keep spot colour to the frame: tabs, family band, family rule, family dot, swatch and selection tint.
- **Do** write combinations as "A × B" with a serif ×.
- **Do** keep motion at or under 300ms on the two custom easings, and provide a reduced-motion variant for each animation.
- **Do** use tabular numerals for counts and tables, and mono for anything copyable.

### Don't:
- **Don't** use hue alone to signal state, support level or verification.
- **Don't** put more than one image in a view. The specimen plate (or a cross's parent specimens) is the only imagery.
- **Don't** place a kicker or eyebrow label above a heading. The species name leads, and context ("In the family…", "Today's specimen…") follows below it.
- **Don't** raise content on shadowed cards. The two existing shadows belong only to the search popover and the pulled tab.
- **Don't** round corners beyond 2–3px, or colour body text, links or headings with a family spot colour.
- **Don't** animate search results. Identification is instant.
