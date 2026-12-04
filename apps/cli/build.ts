import { createHash } from 'node:crypto'
import { parseArgs } from 'node:util'

import { embedPhotonWasmPlugin } from '../../scripts/bun-build-plugins/embed-photon-wasm'

const TARGETS = {
	'darwin-arm64': { target: 'bun-darwin-arm64' as Bun.Build.CompileTarget, outfile: 'dist/humanlayer-darwin-arm64' },
	'darwin-x64': {
		target: 'bun-darwin-x64-baseline' as Bun.Build.CompileTarget,
		outfile: 'dist/humanlayer-darwin-x64',
	},
	'linux-arm64': { target: 'bun-linux-arm64' as Bun.Build.CompileTarget, outfile: 'dist/humanlayer-linux-arm64' },
	'linux-x64': { target: 'bun-linux-x64-baseline' as Bun.Build.CompileTarget, outfile: 'dist/humanlayer-linux-x64' },
	'win32-x64': {
		target: 'bun-windows-x64-baseline' as Bun.Build.CompileTarget,
		outfile: 'dist/humanlayer-win32-x64.exe',
	},
} as const

type TargetKey = keyof typeof TARGETS

const { values } = parseArgs({
	options: {
		target: { type: 'string' },
		'schoolhouse-outfile': { type: 'string' },
		all: { type: 'boolean', default: false },
	},
})

// Environment config is now handled by Bun macros (src/lib/macros/).
// The macros read BETA_* and PROD_* env vars at build time.
// The Schoolhouse distribution uses its own fixed configuration and session namespace.
const define: Record<string, string> = {}

// This binary embeds the daemon, so it bakes the daemon's origin macros too — and it does so
// without running apps/riptide-daemon/build.ts, which is where those are otherwise enforced.
// A release (BUILD_TYPE set) must carry all of them; a bare local build stays unguarded.
if (process.env.BUILD_TYPE) {
	for (const key of [
		'RIPTIDE_DAEMON_API_ORIGIN',
		'RIPTIDE_DAEMON_SYNC_ORIGIN',
		'RIPTIDE_DAEMON_CLOUD_ORIGIN',
		'RIPTIDE_DAEMON_APP_ORIGIN',
	]) {
		if (!process.env[key]) throw new Error(`Missing ${key} passed to build`)
	}
}

const schoolhouseOutfile = values['schoolhouse-outfile']
if (schoolhouseOutfile !== undefined) {
	if (!schoolhouseOutfile || values.all) throw new Error('--schoolhouse-outfile requires a path and a single target')
	function required(key: string) {
		const value = process.env[key]
		if (!value) throw new Error(`Missing ${key} for Schoolhouse build`)
		return value
	}
	const config = {
		workosClientId: required('VITE_PUBLIC_WORKOS_CLIENT_ID'),
		apiOrigin: required('RIPTIDE_DAEMON_API_ORIGIN'),
		syncOrigin: required('RIPTIDE_DAEMON_SYNC_ORIGIN'),
		cloudOrigin: required('RIPTIDE_DAEMON_CLOUD_ORIGIN'),
		appOrigin: required('RIPTIDE_DAEMON_APP_ORIGIN'),
	}
	const scope = createHash('sha256')
		.update(JSON.stringify([config.apiOrigin, config.workosClientId]))
		.digest('hex')
	define.__SCHOOLHOUSE_BUILD__ = JSON.stringify({ config, sessionScope: `schoolhouse-${scope}` })
}

if (process.env.BUILD_VERSION) {
	define.__VERSION__ = JSON.stringify(process.env.BUILD_VERSION)
}

async function buildTarget(key: string, config: { target: Bun.Build.CompileTarget; outfile: string }) {
	console.error(`Building ${key}...`)
	const outfile = schoolhouseOutfile ?? config.outfile
	const result = await Bun.build({
		entrypoints: ['./src/index.ts'],
		compile: { target: config.target, outfile, autoloadDotenv: !schoolhouseOutfile },
		define,
		plugins: [embedPhotonWasmPlugin],
	})
	if (!result.success) {
		console.error(`Build failed for ${key}:`, result.logs)
		process.exit(1)
	}
	console.error(`Built ${key} -> ${outfile}`)
}

if (values.all) {
	await Promise.all(Object.entries(TARGETS).map(([key, config]) => buildTarget(key, config)))
} else if (values.target) {
	const key = values.target as TargetKey
	if (!(key in TARGETS)) {
		console.error(`Unknown target: ${key}`)
		console.error(`Available targets: ${Object.keys(TARGETS).join(', ')}`)
		process.exit(1)
	}
	await buildTarget(key, TARGETS[key])
} else {
	// Default: build for current platform
	const platform = process.platform
	const arch = process.arch
	const key = `${platform}-${arch === 'arm64' ? 'arm64' : 'x64'}` as TargetKey
	if (key in TARGETS) {
		await buildTarget(key, TARGETS[key])
	} else {
		console.error(`No target configured for ${platform}-${arch}`)
		process.exit(1)
	}
}
