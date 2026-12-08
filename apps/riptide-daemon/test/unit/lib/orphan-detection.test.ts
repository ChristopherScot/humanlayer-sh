import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { startOrphanDetection } from '../../../src/lib/orphan-detection'

const originalPpidDescriptor = Object.getOwnPropertyDescriptor(process, 'ppid')
const workerOptions = vi.fn()
let watchdog: EventTarget & { terminate: ReturnType<typeof vi.fn>; postMessage: ReturnType<typeof vi.fn> }

function setPpid(ppid: number) {
	Object.defineProperty(process, 'ppid', { configurable: true, get: () => ppid })
}

describe('startOrphanDetection', () => {
	beforeEach(() => {
		watchdog = Object.assign(new EventTarget(), { terminate: vi.fn(), postMessage: vi.fn() })
		workerOptions.mockClear()
		vi.stubGlobal(
			'Worker',
			class {
				constructor(path: string, options: WorkerOptions) {
					workerOptions(path, options)
					return watchdog
				}
			},
		)
		setPpid(123)
	})

	afterEach(() => {
		vi.unstubAllGlobals()
		if (originalPpidDescriptor) {
			Object.defineProperty(process, 'ppid', originalPpidDescriptor)
		}
	})

	test('runs the watchdog without keeping the daemon alive and stops it at cleanup', () => {
		const onOrphaned = vi.fn()
		const stop = startOrphanDetection(onOrphaned)

		expect(workerOptions).toHaveBeenCalledWith(
			expect.stringContaining('orphan-watchdog'),
			expect.objectContaining({ ref: false }),
		)
		expect(onOrphaned).not.toHaveBeenCalled()
		stop()
		expect(watchdog.terminate).toHaveBeenCalledOnce()
	})

	test('preserves the existing behavior if the daemon starts parented by pid 1', () => {
		setPpid(1)
		startOrphanDetection(vi.fn())()
		expect(workerOptions).not.toHaveBeenCalled()
	})

	test('starts graceful shutdown when the watchdog detects parent exit', () => {
		const onOrphaned = vi.fn()
		const stop = startOrphanDetection(onOrphaned)

		setPpid(1)
		watchdog.dispatchEvent(new Event('message'))

		expect(onOrphaned).toHaveBeenCalledOnce()
		stop()
	})
})
