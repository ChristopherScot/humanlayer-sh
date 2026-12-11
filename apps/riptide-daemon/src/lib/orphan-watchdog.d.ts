// orphan-detection.ts imports this worker with `{ type: 'file' }`, so the default export is the file's path.
declare const watchdogPath: string
export default watchdogPath
