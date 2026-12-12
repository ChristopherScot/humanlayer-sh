// The CLI typechecks orphan-detection.ts without allowJs, so this worker needs a declaration.
// Its value depends on the import attribute (a file path with `{ type: 'file' }`), so callers decode it.
declare const watchdog: unknown
export default watchdog
