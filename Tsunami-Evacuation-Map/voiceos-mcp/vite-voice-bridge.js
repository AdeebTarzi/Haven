/**
 * Vite dev-server plugin: the link between the VoiceOS agent and the map in the browser.
 *
 *   POST /mcp                MCP Streamable HTTP endpoint: the URL pasted into VoiceOS
 *   GET  /api/voice/state    the shared state as JSON (null until a browser or tool sets it)
 *   POST /api/voice/state    replace the shared state and broadcast it
 *   GET  /api/voice/events   Server-Sent Events: "hello" on connect, then every new state
 *
 * Design decisions:
 * - The MCP endpoint runs in the same process as the bridge, so a tool call updates the shared
 *   state directly and every open browser tab hears about it over SSE within milliseconds.
 * - MCP is served STATELESS (a fresh server and transport per request, no session id). There is
 *   nothing to keep between calls because the state lives here, and a Vite restart or a tunnel
 *   reconnect can never leave the agent holding a dead session.
 * - The tools are TypeScript shared with the app. They are loaded through Vite's own module
 *   pipeline (`ssrLoadModule`), so the agent always runs the same routing code the page runs.
 * - Vite answers CORS preflights and checks the Host header BEFORE plugin middlewares, and only
 *   for localhost. So the preflight for /mcp is answered by a handler placed at the front of the
 *   stack (any origin may call the tools: they only move a demo map), and `*.devtunnels.ms` is
 *   added to the allowed hosts so the endpoint also works through VS Code port forwarding.
 * - A page never receives its own post back (it names itself with a client id). An echo arriving
 *   after a newer click would otherwise undo that click.
 * - Dev server only (`apply: "serve"`): the production build has no bridge and the app falls back
 *   to dictation on its own.
 * The store holds plain JSON and validates nothing: both readers sanitize what they receive.
 */
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'

/** The path of the MCP endpoint: the URL given to VoiceOS ends with it. */
const MCP_PATH = '/mcp'
/** The tools module, as a path from the project root, loaded on demand through Vite. */
const TOOLS_MODULE = '/voiceos-mcp/tools.ts'
/** Comment line sent on idle SSE connections so proxies and tunnels keep them open. */
const PING_INTERVAL_MS = 15_000
/** Largest request body accepted. The shared state is a few hundred bytes. */
const MAX_BODY_CHARS = 64_000
/** Header the stdio entry point sets on its writes, so the page can show "agent connected". */
const AGENT_HEADER = 'x-voice-agent'
/** Header (on posts) and query parameter (on the event stream) by which a page names itself. */
const CLIENT_HEADER = 'x-voice-client'
const CLIENT_PARAM = 'client'
/** Hosts allowed besides localhost: VS Code port forwarding serves the app from this domain. */
const TUNNEL_HOSTS = ['.devtunnels.ms']

/** JSON-RPC error codes used for requests that never reach the MCP server. */
const RPC_INVALID_REQUEST = -32_600
const RPC_INTERNAL_ERROR = -32_603

/** The path of a request without its query string. */
function pathOf(req) {
  return (req.url ?? '').split('?')[0]
}

/**
 * CORS for the MCP endpoint: a desktop or cloud MCP client calls from another origin and must be
 * able to send and read the MCP headers. The tools only move a demo map, so any origin is allowed.
 */
function allowCrossOrigin(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID')
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, Mcp-Protocol-Version')
  res.setHeader('Access-Control-Max-Age', '86400')
}

/** Reads a JSON request body. Rejects on invalid JSON or a body over the size limit. */
function readJson(req) {
  return new Promise((resolve, reject) => {
    let text = ''
    req.on('data', (chunk) => {
      text += chunk
      if (text.length > MAX_BODY_CHARS) reject(new Error('Request body too large'))
    })
    req.on('end', () => {
      try {
        resolve(text === '' ? null : JSON.parse(text))
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
  })
}

/** Sends a JSON response with a status code. */
function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

/** A JSON-RPC error for requests the MCP transport never sees (wrong method, bad JSON, crash). */
function sendRpcError(res, status, code, message) {
  sendJson(res, status, { jsonrpc: '2.0', error: { code, message }, id: null })
}

/** Answers the CORS preflight for /mcp; every other request continues down the stack. */
function answerPreflight(req, res, next) {
  if (req.method !== 'OPTIONS' || pathOf(req) !== MCP_PATH) return next()
  allowCrossOrigin(res)
  res.statusCode = 204
  res.end()
}

/** Creates the plugin. One shared state and one set of SSE clients per dev server. */
export default function voiceBridge() {
  let state = null
  let agentConnected = false
  const clients = new Map() // open SSE response -> the client id of its page

  const send = (res, event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)

  /** Sends an event to every open page, except the page named `exceptClient` (the one that caused it). */
  const broadcast = (event, data, exceptClient) => {
    for (const [res, clientId] of clients) {
      if (exceptClient === undefined || clientId !== exceptClient) send(res, event, data)
    }
  }

  /** Remembers that an agent has called, and tells the open pages the first time. */
  const markAgentConnected = () => {
    if (agentConnected) return
    agentConnected = true
    broadcast('agent', { connected: true })
  }

  /** The store the MCP tools use: same memory as the HTTP state endpoints. */
  const store = {
    read: async () => state,
    write: async (next) => {
      state = next
      broadcast('state', state)
      return clients.size > 0
    },
  }

  /** GET /api/voice/events: keeps the response open and registers it as a client. */
  const openEventStream = (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' })
    const clientId = new URL(req.url ?? '', 'http://localhost').searchParams.get(CLIENT_PARAM) ?? ''
    // A page joining while another page is open adopts the shared state instead of replacing it.
    const otherPages = [...clients.values()].filter((id) => id !== clientId).length
    send(res, 'hello', { state, agentConnected, otherPages })
    clients.set(res, clientId)
    const ping = setInterval(() => res.write(': ping\n\n'), PING_INTERVAL_MS)
    req.on('close', () => {
      clearInterval(ping)
      clients.delete(res)
    })
  }

  /** POST /api/voice/state: the body is the whole new state (never a patch, so no merge rules). */
  const replaceState = async (req, res) => {
    try {
      const body = await readJson(req)
      if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new Error('State must be a JSON object')
      if (req.headers[AGENT_HEADER]) markAgentConnected()
      state = body
      broadcast('state', state, req.headers[CLIENT_HEADER])
      sendJson(res, 200, { shown: clients.size > 0 })
    } catch (error) {
      sendJson(res, 400, { error: String(error instanceof Error ? error.message : error) })
    }
  }

  /** /mcp: one stateless MCP exchange per POST. */
  const handleMcp = async (server, req, res) => {
    allowCrossOrigin(res)
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST, OPTIONS')
      sendRpcError(res, 405, RPC_INVALID_REQUEST, 'Method not allowed: this MCP endpoint is stateless, use POST.')
      return
    }
    try {
      const body = await readJson(req)
      const { createEvacuationMcpServer } = await server.ssrLoadModule(TOOLS_MODULE)
      const mcp = createEvacuationMcpServer(store)
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
      res.on('close', () => {
        transport.close()
        mcp.close()
      })
      await mcp.connect(transport)
      await transport.handleRequest(req, res, body)
      markAgentConnected()
    } catch (error) {
      server.config.logger.error(`[voiceos-bridge] ${error instanceof Error ? error.stack : error}`)
      if (!res.headersSent) sendRpcError(res, 500, RPC_INTERNAL_ERROR, 'Internal error in the evacuation MCP endpoint.')
    }
  }

  return {
    name: 'voiceos-bridge',
    apply: 'serve',
    config: () => ({ server: { allowedHosts: TUNNEL_HOSTS } }),
    configureServer(server) {
      // The one place this plugin relies on connect's stack order: see the header comment.
      server.middlewares.stack.unshift({ route: '', handle: answerPreflight })
      server.middlewares.use((req, res, next) => {
        const path = pathOf(req)
        if (path === MCP_PATH) return void handleMcp(server, req, res)
        if (path === '/api/voice/events' && req.method === 'GET') return openEventStream(req, res)
        if (path === '/api/voice/state' && req.method === 'GET') return sendJson(res, 200, state)
        if (path === '/api/voice/state' && req.method === 'POST') return void replaceState(req, res)
        return next()
      })
    },
  }
}
