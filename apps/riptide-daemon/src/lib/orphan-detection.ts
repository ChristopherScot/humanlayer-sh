import logger from '@/logger'

import { GRACEFUL_SHUTDOWN_TIMEOUT_MS } from '../lifecycle/shutdown-deadline'
import watchdogPath from './orphan-watchdog.js' with { type: 'file' }

export const ORPHAN_CHECK_INTERVAL_MS = 5_000

export function startOrphanDetection(onOrphaned: () => void): () => void {
	const originalPpid = process.ppid
	if (originalPpid === 1) {
		logger.info({ originalPpid }, 'Daemon started with ppid=1, orphan detection disabled')
		return () => {}
	}

	// Bun's file import returns an embedded path. TypeScript sees the imported module.
	const watchdog = new Worker(watchdogPath as unknown as string, { ref: false, smol: true })
	watchdog.addEventListener('message', () => {
		logger.warn({ originalPpid, currentPpid: process.ppid }, 'Parent process died, daemon is orphaned')
		onOrphaned()
	})
	watchdog.addEventListener('error', (event) => {
		logger.error({ err: event.error, message: event.message }, 'Orphan watchdog failed')
	})
	watchdog.postMessage({
		checkIntervalMs: ORPHAN_CHECK_INTERVAL_MS,
		killDelayMs: GRACEFUL_SHUTDOWN_TIMEOUT_MS + 1_000,
	})

	logger.info({ originalPpid, intervalMs: ORPHAN_CHECK_INTERVAL_MS }, 'Orphan detection started')

	return () => watchdog.terminate()
}
