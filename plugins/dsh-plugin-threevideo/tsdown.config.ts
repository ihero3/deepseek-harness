import { defineConfig } from 'tsdown'
import { clientBundle } from '../../packages/client/tsdown.client.ts'

const PACKAGE_NAME = 'dsh-plugin-threevideo'

const upstreamClient = clientBundle(import.meta.dirname, ['lib/types/plugin.js'], {
  hostPhase: true,
})({ env: { DSH_BUILD_FACE: 'client' } })

const client = upstreamClient.find(config => config.platform === 'browser')
if (client === undefined) throw new Error(`${PACKAGE_NAME}: clientBundle emitted no browser entry`)
client.entry = { client: 'src/client/plugin.ts' }

export default defineConfig([
  // Host face: ESM for Node, consumed by the cordis host process.
  {
    name: PACKAGE_NAME,
    entry: { 'host/plugin': 'src/host/plugin.ts' },
    outDir: 'lib',
    format: 'esm',
    platform: 'node',
    target: 'es2024',
    fixedExtension: false,
    dts: false,
    clean: false,
    sourcemap: true,
  },
  // Client face: the shared bundle preset applies the loader handoff,
  // package-specific externals, source maps, and client dependency purity.
  client,
])
