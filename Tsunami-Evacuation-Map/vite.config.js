import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import voiceBridge from './voiceos-mcp/vite-voice-bridge.js'

/*
 * BASE_PATH is set only by the GitHub Pages workflow ("/ec-2026/"), where the app lives under the
 * repository name. Local dev, build and preview keep "/", so the README commands are unchanged.
 */
const base = process.env.BASE_PATH ?? '/'

// https://vite.dev/config/
export default defineConfig({
  base,
  // voiceBridge is dev-server only: the VoiceOS agent endpoint (/mcp) and the page sync (/api/voice/*).
  plugins: [react(), voiceBridge()],
})
