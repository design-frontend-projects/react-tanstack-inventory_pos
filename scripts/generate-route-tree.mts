/*
 * Regenerates src/routeTree.gen.ts without booting Vite.
 *
 *   pnpm tsx scripts/generate-route-tree.mts
 *
 * The route tree is normally produced by @tanstack/router-plugin during
 * `vite dev`. Driving the generator directly keeps route additions verifiable
 * in a headless run (CI, or a session that never starts the dev server).
 *
 * `@tanstack/router-generator` is a transitive dependency of the plugin and is
 * not hoisted by pnpm, so it is resolved through the plugin rather than
 * imported by bare specifier.
 */
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const pluginEntry = require.resolve('@tanstack/router-plugin')
const generatorEntry = createRequire(pluginEntry).resolve('@tanstack/router-generator')

const { Generator, getConfig } = await import(pathToFileURL(generatorEntry).href)

const root = process.cwd()
const config = await getConfig({}, root)
await new Generator({ config, root }).run()
process.stdout.write(`routeTree.gen.ts regenerated from ${config.routesDirectory}\n`)
