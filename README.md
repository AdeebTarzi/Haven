# HAVEN: Hazard-Aware Voice Evacuation Navigator

SFU Engineering Competition 2026, programming category. HAVEN shows a person in Victoria / Oak Bay
where to go during a tsunami: the nearest safe point by route distance, how long it takes on foot or
by car, step-by-step directions, a backup route, and live road and hazard updates.

## How to run

Requires Node.js 20.19 or newer (current LTS).

```bash
cd Tsunami-Evacuation-Map
npm install
npm run dev          # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm test` | 783 unit tests (vitest) |
| `npx tsc --noEmit` | strict type check |
| `npm run lint` | eslint |
| `npm run build && npm run preview` | production build on http://localhost:5173 |

The tests check every start point against answers worked out independently before coding (`src/simulation/reference.test.ts`).

**Offline mode needs the production build.** The service worker is registered only in
`npm run build && npm run preview`, because a cache-first worker would break hot reload in
`npm run dev`. Load the page once, then disconnect: the map, routing and directions keep working.

**Deployment.** For GitHub Pages the app is built with `BASE_PATH=/ec-2026/` (the Pages sub-path).
Local builds keep `/`.

## Using it

1. Click your location on the map (points A–P), or pick it from the list.
2. Choose Walking or Driving. The route, distance, time and directions update at once.
3. "Next update" or "Play" runs the simulated emergency feed (road closure, new flooding).
4. Click a road, or use "Close a road" in the panel, to report a blocked road.
5. Voice (VoiceOS): in agent mode say "I'm at point F and I'm walking, where should I go?" (setup:
   `Tsunami-Evacuation-Map/voiceos-mcp/README.md`, MCP URL `http://localhost:5173/mcp`). Fallback: press `/`,
   then dictate or type "Start at F, walking", "Close road F to H" or "Point L is full".

The whole page works with the keyboard alone, and stacks into one column on tablets and phones.

## Data sources

| Data | Source |
|---|---|
| Map image, road network and distances | Provided by the organizers (`src/data/GraphData.tsx`). Distances are the unitless numbers printed on the map, never pixel lengths. |
| Elevations | Organizers' data (`src/data/ElevationData.tsx`). The handout PDF lists A–I; J–P come from the organizers' repository. |
| Tsunami hazard zones | Organizers' scenarios (`src/data/Scenarios.tsx`): western (I, J), southern (N, O, P), eastern (B, F, M). |
| Safe locations | Derived, not listed: a point is safe when it is at least 20 m above sea level AND not inside the active hazard zone (`src/simulation/safety.ts`). With no hazard: A, C, D, E, G, H, K, L. |
| Speeds | Handout: walking 0.3 units/h, driving 1 unit/h (`src/data/Assumptions.tsx`). |
| Congestion | **Our own sample data** (`src/data/congestion.ts`). None was provided. |
| Demo scenarios and live feed | **Our own**, labelled "Demo (illustrative)" and "SIMULATED feed" in the UI (`src/data/demoScenarios.ts`, `src/data/liveEvents.ts`). The provided scenarios barely change any route, so these make rerouting visible. |

All data is illustrative. This is not a real emergency tool.

### Background facts used in the presentation

| Claim | Source |
|---|---|
| The last Cascadia megathrust earthquake: ~M9, 26 January 1700, dated from Japanese tsunami records | [PNSN blog](https://pnsn.org/blog/the-last-cascadia-great-earthquake-and-tsunami-313-years-and-ticking). [NRCan GeoFact, SW B.C. earthquakes](https://origin2.earthquakescanada.nrcan.gc.ca/pprs-pprp/pubs/GF-GI/GEOFACT_earthquakes-SW-BC_e.pdf) (M9, every 200–800 years) |
| First waves reach Vancouver Island's outer coast in ~20 minutes | Organizers' brief. [B.C. research report](https://bowinnmamla.ca/news/a-tsunami-from-9-0-earthquake-would-reach-b-c-coast-in-about-20-minutes-research-finds/) |
| Victoria's harbour: ~76 min arrival, 2.5 m max (M9 Cascadia model) | City of Victoria via [CHEK News](https://www.cheknews.ca/tsunami-preparedness-week-city-of-victoria-reminding-residents-to-know-what-to-do-during-a-tsunami-549692/). [CRD 2013 modelling report](https://www.crd.bc.ca/docs/default-source/news-pdf/2013/modelling-of-potential-tsunami-inundation-limits-and-run-up-report-.pdf?sfvrsn=0) |
| "Don't wait for an official warning" | City of Victoria, [Stay Safe During Tsunamis](https://www.victoria.ca/node/3237) |
| Oak Bay is in B.C. tsunami notification **Zone D** (Juan de Fuca Strait) | [EmergencyInfoBC, Zone D](https://www.emergencyinfobc.gov.bc.ca/app/uploads/sites/5/2021/07/Tsunami_Zone_D.pdf) |
| Move to 20 m+ above sea level (outer west coast guidance) | [Greater Victoria tsunami brochure](https://www.esquimalt.ca/sites/default/files/docs/public-safety/greater_victoria_tsunami_brochure.pdf) |

The "20 minutes" figure is for the outer coast; Greater Victoria and Oak Bay get roughly an hour or more.

## Congestion assumptions

- Each point has a sample capacity and occupancy. Congestion = occupancy / capacity: low under 50%, medium under 80%, high at 80% or more.
- Roads into a busy refuge are slower: driving ×1.2 (medium) or ×1.5 (high), walking ×1.05 or ×1.1.
- A refuge at 80% or more costs 2 extra distance units in the recommendation. A full refuge is never recommended.
- The nearest safe point by route distance is always shown. If the congestion-aware recommendation differs, both are shown with the reason.

## Design decisions

- **Routing:** Dijkstra with a binary-heap priority queue, searching all safe points at once and stopping at the first one reached. Ties go to the higher point, then the less crowded one, then alphabetical order (B is 1.5 from both C and A, and goes to C at 60 m).
- **Hazard zones:** a route that avoids every flooded point is preferred, even if it is longer. If none exists (for example from P in the southern scenario) the shortest route through the zone is given with a clear warning. "Nearest" therefore means nearest without entering the flood zone whenever such a route exists.
- **Low ground is not flooded.** Points below 20 m cannot be destinations, but routes may pass them. The UI names them as low ground and never as flooded.
- **Alternative route:** each road of the recommended route is closed in turn and the search is rerun; the best result is the backup. It is chosen by distance alone, so its occupancy is stated beside it whenever it is crowded, and always under Details.
- **Junctions J1–J4** are never start points or destinations; routes may pass through them. They have no
  letter on the map, so the app never shows the ids: a junction is named by its neighbours ("the crossing
  between E and F") and a road by its ends ("the middle road (G-H crossing to K-L crossing)").
- **Road ids** match in either direction ("C-E" and "E-C") through one helper, `normalizeRoadId`.
- **Closures have three sources** (scenario, live feed, user) that are kept separate. A feed "reopened" event only cancels a feed closure; a road the scenario or the user closed stays closed.
- **Pure logic:** everything in `src/simulation/` is pure TypeScript with no React, DOM or clock access. `computeEvacuationPlan` in `plan.ts` is the single entry point the UI calls.

## Performance & complexity

V = 20 nodes (16 points + 4 junctions), E = 30 roads, T = 8 safe points, L = roads on a route (at most V - 1).

| Step | Cost | Why this design |
|---|---|---|
| Build graph, apply closures | O(V + E) | Adjacency list built once at module load; a closure only filters it. |
| Safe-point evaluation | O(V) | One pass: refuge, elevation ≥ 20 m, not flooded. |
| Nearest safe point | O((V + E) log V) | ONE Dijkstra with a binary heap that stops at the first safe point settled (super-sink), instead of one search per safe point. At most two passes (avoid hazard, then fallback). |
| Congestion-aware recommendation | O(T (V + E) log V) | One search per safe point, so every candidate is scored on its exact distance. |
| Backup (alternative) route | O(L (V + E) log V) | Close each road of the recommended route in turn and search again: exact, and it answers "what if this road closes?" directly. |
| Whole plan | O((L + T)(V + E) log V) | Pure function; React memoises it on the input state, so the 1 s clock tick never re-plans. |

Measured on the production build (`npm run build && npm run preview`), 15 Nov 2026:

| Metric | Before | After |
|---|---|---|
| First load, transferred (Lighthouse, cold) | 627 kB, 8 requests | **294 kB**, 8 requests |
| Map image | 477 kB JPEG | **145 kB** WebP (same 2031 × 3140 pixels) |
| Font files in the build | 30 (5 subsets, woff + woff2) | **3** (Latin, woff2) |
| `dist/` on disk | 1,212 kB, 36 files | **515 kB**, 9 files |
| JS / CSS (gzip) | 90.5 kB / 5.7 kB | 90.5 kB / 5.0 kB |
| Lighthouse desktop: performance / accessibility | 100 / 100 | 100 / 100 |
| Lighthouse mobile: performance / accessibility | 99 / 100 | 99 / 100 |
| `computeEvacuationPlan`, 16 starts × 10 scenarios × 2 modes | median 0.03 ms, p95 0.05 ms | unchanged (same code) |
| Click to updated screen (plan + render + commit, 240 changes) | not measured | median 1.1 ms, p95 2.5 ms, no long tasks |
| Offline reload after one online visit | works | works (server stopped, reload, click F: H, 2 units) |

- **Only assets changed.** The map is the organizers' image re-encoded (WebP quality 90, no resize), so every overlay coordinate is untouched; before/after screenshots show the image lines moving by less than 0.01 px. The original JPEG stays in `src/assets/` as the source.
- **Fonts:** every character in the UI is in Overpass's Latin subset, and the three weights shipped (400, 600, 800) are the same files as before (`src/fonts.css`).
- **No code hot spot was found**, so the algorithms are unchanged: a plan costs about 0.03 ms and a full re-render about 1 ms, far below one 16 ms frame. At this size clarity matters more than micro-optimisation; the design still scales, because nothing is quadratic in the number of roads.

## Layout

```
Tsunami-Evacuation-Map/src/
  data/         provided data, plus our sample congestion, demo scenarios and feed
  simulation/   routing, safety, travel time, directions, congestion, updates, voice parsing (all tested)
  hooks/        state and the live feed timer
  components/   map (SVG over the provided image), route card, alerts, controls
  offline/      service worker registration and last-session persistence
presentation/   final deck (HAVEN-presentation.pptx) and screenshots
```
## Team
Built together in 7 hours for our first programming competition.
- Adeeb Tarzi ([@AdeebTarzi](https://github.com/AdeebTarzi))
- Victor Duong ([@bodoiduong](https://github.com/bodoiduong))
