# VoiceOS agent integration (bonus feature)

HAVEN can be driven by voice in two ways. Both end in the same reducer and the same
`computeEvacuationPlan`, so the map, the panel and the spoken answer always agree.

1. **Agent mode (main path).** VoiceOS calls our MCP tools, the map updates live, and VoiceOS reads
   the route back. The voice bar shows **● VoiceOS agent connected** after the first call.
2. **Dictation (fallback).** Press `/`, dictate into the voice box ("Start at F, walking"). The app
   parses the sentence itself. The voice bar shows **○ Dictation mode**. This is all that exists in
   the production / offline build.

## How it works

```
You speak ─► VoiceOS agent
                │  MCP over HTTP: tools/call evacuate_from { point: "F", mode: "walking" }
                ▼
   Vite dev server  POST /mcp            (voiceos-mcp/vite-voice-bridge.js + tools.ts)
                │  runAgentTool(state, call)   pure, src/voice/agentTools.ts
                │    ├─ same VoiceCommands and reducer as the dictation box
                │    └─ speakPlan(computeEvacuationPlan(...))  ─► sentence VoiceOS reads aloud
                │  shared state updated in memory
                ▼
   Server-Sent Events /api/voice/events
                ▼
   React app (src/voice/useVoiceBridge.ts) ─► our reducer ─► map and panel re-render
   Clicks and dictation go the other way: reducer ─► POST /api/voice/state.
```

| File | Job |
|---|---|
| `src/voice/sharedState.ts` | The shared inputs (start, mode, scenario, user closures, occupancy overrides, feed position), sanitizing, mapping to and from our app state. Pure, tested. |
| `src/voice/agentTools.ts` | Every tool as one pure function: state + call in, new state + spoken sentence out. Tested. |
| `src/voice/spokenSummary.ts` | Plan to 2–3 short spoken sentences. Tested. |
| `src/voice/explainRoute.ts` | "Why this destination?": nearest vs recommended, tie-break, crowding, flooding, backup. Tested. |
| `src/voice/useVoiceBridge.ts` | Browser side of the sync. Dev server only; silent in production. |
| `voiceos-mcp/tools.ts` | MCP tool names, descriptions and zod argument shapes. Wiring only. |
| `voiceos-mcp/vite-voice-bridge.js` | Vite plugin: `/mcp` (stateless Streamable HTTP, CORS) and `/api/voice/*`. |
| `voiceos-mcp/server.ts` | The same tools over stdio, for clients that launch a command. |
| `voiceos-mcp/try-tools.ts` | Smoke test: calls every tool without VoiceOS. |

Only inputs are shared, never the plan: each side recomputes it. Everything received is sanitized
(unknown points, roads and scenarios are dropped). A page never receives its own update back, and an
incoming update is never posted back, so there is no feedback loop.

## Tools

| Tool | Example phrase |
|---|---|
| `evacuate_from(point, mode?)` | "I'm at point F and I'm walking. Where should I go?" |
| `set_starting_point(point)` | "Set my location to N." |
| `set_transport_mode(mode)` | "Switch to driving." |
| `set_tsunami_scenario(scenario)` | "There's a southern tsunami." / "All clear." |
| `close_road(from, to)` / `reopen_road(from, to)` | "The road from F to H is blocked." / "Reopen F to H." |
| `report_refuge_full(point)` / `report_refuge_open(point)` | "Point E is full." / "E is open again." |
| `next_update()` | "Show the next live update." |
| `reset_evacuation_map()` | "Reset the map." |
| `get_evacuation_status()` | "Read me my evacuation plan." |
| `explain_route()` | "Why C and not A? They're the same distance." |

A road that is not on the map is refused with "There's no road between A and P." A junction is
refused as a start. "Full" sets the refuge to 100% of its sample capacity through
`occupancyOverrides`, the same value the Shelter capacity slider writes.

## Setup

1. `npm install`, then `npm run dev`. The app must be on http://localhost:5173 and open in a browser tab.
2. Check the endpoint without VoiceOS (watch the map while it runs):
   ```
   npx tsx voiceos-mcp/try-tools.ts
   ```
3. In the VoiceOS app: **Apps → Custom → Create**, and paste the MCP server URL:
   ```
   http://localhost:5173/mcp
   ```
4. If VoiceOS cannot reach localhost (its agent runs in the cloud), expose the port with VS Code:
   **Ports** tab (next to Terminal) → **Forward a Port** → `5173` → sign in with GitHub if asked →
   right-click the row → **Port Visibility → Public** → copy the **Forwarded Address**. Paste
   `https://<forwarded-host>/mcp` into VoiceOS instead, and check it first:
   ```
   npx tsx voiceos-mcp/try-tools.ts https://<forwarded-host>/mcp
   ```
   Set the port back to Private after the demo: while it is public, anyone with the URL can move
   the demo map.

Stdio alternative (MCP Inspector, Claude Desktop): `npx -y tsx C:\path\to\Tsunami-Evacuation-Map\voiceos-mcp\server.ts`
(set `VOICE_BRIDGE_URL` if the dev server is not on port 5173).

## Notes for judges' questions

- **Why MCP tools instead of only dictation?** Dictation needs our exact phrasing. With tools the
  agent maps free speech ("the road by F is blocked") onto typed, validated calls.
- **Why does the voice answer match the screen?** Both run `computeEvacuationPlan` on the same
  inputs; the tool result is `speakPlan(plan)`, not a second implementation.
- **What if VoiceOS or the network is down?** The command box and its example chips use the same
  commands locally. The bridge is dev-server only, so the offline build makes no requests to it.
- **Security.** The endpoint is unauthenticated because the tools only change an illustrative demo
  map. A real deployment would put the tools behind the alerting authority's sign-in.
