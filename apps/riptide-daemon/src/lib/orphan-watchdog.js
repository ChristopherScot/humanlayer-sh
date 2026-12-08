// Kept self-contained so Bun can run it as a file embedded in the executable.
// A native stdio write can stall the daemon's main event loop after its parent exits.
addEventListener(
	'message',
	({ data }) => {
		const check = setInterval(() => {
			if (process.ppid !== 1) return

			clearInterval(check)
			setTimeout(() => process.kill(process.pid, 'SIGKILL'), data.killDelayMs)
			postMessage('orphaned')
		}, data.checkIntervalMs)
	},
	{ once: true },
)
