import { type ChildProcessWithoutNullStreams, execFile, spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { promisify } from 'node:util'

import { describe, expect, test } from 'vitest'

import { ORPHAN_CHECK_INTERVAL_MS } from '../../src/lib/orphan-detection'

const CI = !!process.env.CI
const ORPHAN_TIMEOUT_MS = ORPHAN_CHECK_INTERVAL_MS + 3000

async function readFirstLine(stream: NodeJS.ReadableStream): Promise<string> {
	return new Promise((resolve) => {
		let output = ''
		stream.setEncoding('utf-8')
		stream.on('data', (chunk) => {
			output += chunk
			if (output.includes('\n')) resolve(output.split('\n')[0] ?? '')
		})
		stream.on('end', () => resolve(output.split('\n')[0] ?? ''))
	})
}

async function waitForFileContent(filePath: string, expected: string, timeoutMs: number) {
	const startedAt = Date.now()

	while (Date.now() - startedAt < timeoutMs) {
		const contents = await readFile(filePath, 'utf8').catch(() => '')
		if (contents === expected) {
			return
		}

		await setTimeout(100)
	}

	const contents = await readFile(filePath, 'utf8').catch(() => '')
	expect(contents).toBe(expected)
}

async function waitForProcessExit(pid: number, timeoutMs: number): Promise<boolean> {
	const startedAt = Date.now()

	while (Date.now() - startedAt < timeoutMs) {
		try {
			process.kill(pid, 0)
		} catch {
			return true
		}

		await setTimeout(100)
	}

	return false
}

async function killIfRunning(pid: number) {
	try {
		process.kill(pid, 'SIGKILL')
	} catch {
		return
	}

	await waitForProcessExit(pid, 1000)
}

async function spawnChildThroughParent(options: { orphanDetectionEnabled: boolean; blockMainThread?: boolean }) {
	const dir = await mkdtemp(join(tmpdir(), 'riptide-orphan-'))
	const readyMarker = join(dir, 'ready.txt')
	const orphanedMarker = join(dir, 'orphaned.txt')
	const escapedReadyMarker = JSON.stringify(readyMarker)
	const escapedOrphanedMarker = JSON.stringify(orphanedMarker)
	const childScript = `
		import { writeFileSync } from 'node:fs'
		import { startOrphanDetection } from ${JSON.stringify(resolve('src/lib/orphan-detection.ts'))}

		if (process.env.RIPTIDE_DAEMON_USE_ORPHAN_DETECTION === '1') {
			startOrphanDetection(() => {
				writeFileSync(${escapedOrphanedMarker}, 'orphaned')
				process.exit(0)
			})
		}

		if (${Boolean(options.blockMainThread)}) await Bun.sleep(500)
		writeFileSync(${escapedReadyMarker}, 'ready')
		if (${Boolean(options.blockMainThread)}) {
			Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0)
		}
		setInterval(() => {}, 1000)
	`
	let command = 'bun'
	let args = ['--eval', childScript]
	if (options.blockMainThread) {
		const entry = join(dir, 'child.ts')
		const executable = join(dir, 'child')
		await writeFile(entry, childScript)
		await promisify(execFile)('bun', ['build', '--compile', entry, '--outfile', executable])
		await unlink(entry)
		command = executable
		args = []
	}
	const parentScript = `
		const { spawn } = await import('node:child_process')
		const child = spawn(${JSON.stringify(command)}, ${JSON.stringify(args)}, {
			cwd: ${JSON.stringify(dir)},
			stdio: ['ignore', 'ignore', 'ignore'],
			env: {
				...process.env,
				LOG_BASE: ${JSON.stringify(dir)},
				RIPTIDE_DAEMON_USE_ORPHAN_DETECTION: ${JSON.stringify(options.orphanDetectionEnabled ? '1' : undefined)},
			},
		})

		console.log(child.pid)
		setInterval(() => {}, 1000)
	`

	const parent = spawn('bun', ['--eval', parentScript])
	const childPidText = await readFirstLine(parent.stdout)
	const childPid = Number(childPidText.trim())
	expect(childPidText.trim()).toMatch(/^\d+$/)
	await waitForFileContent(readyMarker, 'ready', 3000)

	return { childPid, orphanedMarker, parent, cleanup: () => rm(dir, { recursive: true, force: true }) }
}

async function waitForChildProcessExit(child: ChildProcessWithoutNullStreams): Promise<void> {
	if (child.exitCode !== null || child.signalCode !== null) return
	await new Promise<void>((resolve) => child.once('close', () => resolve()))
}

describe('orphan detection integration', () => {
	test.skipIf(CI || process.platform !== 'darwin')(
		'force-stops a compiled orphan even when its main thread cannot handle shutdown',
		async () => {
			const { childPid, orphanedMarker, parent, cleanup } = await spawnChildThroughParent({
				orphanDetectionEnabled: true,
				blockMainThread: true,
			})
			try {
				parent.kill('SIGKILL')
				await waitForChildProcessExit(parent)

				expect(await waitForProcessExit(childPid, ORPHAN_TIMEOUT_MS + 6000)).toBe(true)
				expect(await readFile(orphanedMarker, 'utf8').catch(() => '')).toBe('')
			} finally {
				await killIfRunning(childPid)
				await cleanup()
			}
		},
		ORPHAN_TIMEOUT_MS + 10_000,
	)

	test.skipIf(CI)(
		'opted-in child exits when parent process dies',
		async () => {
			const { childPid, orphanedMarker, parent, cleanup } = await spawnChildThroughParent({
				orphanDetectionEnabled: true,
			})
			try {
				parent.kill('SIGKILL')
				await waitForChildProcessExit(parent)

				await waitForFileContent(orphanedMarker, 'orphaned', ORPHAN_TIMEOUT_MS)
			} finally {
				await waitForProcessExit(childPid, 1000)
				await cleanup()
			}
		},
		ORPHAN_CHECK_INTERVAL_MS + 5000,
	)

	test(
		'non-opted-in child stays alive when parent process dies',
		async () => {
			const { childPid, orphanedMarker, parent, cleanup } = await spawnChildThroughParent({
				orphanDetectionEnabled: false,
			})

			try {
				parent.kill('SIGKILL')
				await waitForChildProcessExit(parent)

				await setTimeout(ORPHAN_TIMEOUT_MS)
				expect(await readFile(orphanedMarker, 'utf8').catch(() => '')).toBe('')
				expect(await waitForProcessExit(childPid, 100)).toBe(false)
			} finally {
				await killIfRunning(childPid)
				await cleanup()
			}
		},
		ORPHAN_CHECK_INTERVAL_MS + 5000,
	)
})
