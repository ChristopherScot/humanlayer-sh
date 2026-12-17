import {
	ApiOriginMacro,
	AppOriginMacro,
	BuildTypeMacro,
	BuildVersionMacro,
	CloudOriginMacro,
	CommitHashMacro,
	LogBaseMacro,
	LogLevelMacro,
	NodeEnvMacro,
	SentryDsnMacro,
	SentryEnvironmentMacro,
	SyncOriginMacro,
} from './_macros-do-not-import' with { type: 'macro' }
import { resolveServiceOrigin } from './service-origin'

export const BUILD_TYPE = BuildTypeMacro()
export const BUILD_VERSION = BuildVersionMacro()
export const COMMIT_HASH = CommitHashMacro()
export const LOG_LEVEL = LogLevelMacro()
export const LOG_BASE = LogBaseMacro()

export const BUILD_NODE_ENV = NodeEnvMacro()
export const SENTRY_ENVIRONMENT = SentryEnvironmentMacro()
export const SENTRY_DSN = SentryDsnMacro() || undefined

const api = resolveServiceOrigin('RIPTIDE_API_ORIGIN', process.env.RIPTIDE_API_ORIGIN, ApiOriginMacro())
const sync = resolveServiceOrigin('RIPTIDE_SYNC_ORIGIN', process.env.RIPTIDE_SYNC_ORIGIN, SyncOriginMacro())
// The standalone daemon uses its build-time origin. The shared CLI overrides this before loading
// the embedded daemon so `humanlayer --beta daemon launch` produces beta artifact links.
const cloud = resolveServiceOrigin('RIPTIDE_CLOUD_ORIGIN', process.env.RIPTIDE_CLOUD_ORIGIN, CloudOriginMacro())
// riptide-ui's origin, where session deep links (`<app>/sessions/<id>`) resolve.
const app = resolveServiceOrigin('RIPTIDE_APP_ORIGIN', process.env.RIPTIDE_APP_ORIGIN, AppOriginMacro())

export const API_ORIGIN = api.origin
export const SYNC_ORIGIN = sync.origin
export const CLOUD_ORIGIN = cloud.origin
export const APP_ORIGIN = app.origin

/** The service origins the environment overrode, which the daemon reports when it starts. */
export const SERVICE_ORIGIN_OVERRIDES = [api, sync, cloud, app].flatMap(({ override }) => (override ? [override] : []))
