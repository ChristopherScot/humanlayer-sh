import type { EnvironmentConfig } from './macros'

declare const __SELF_HOSTED_BUILD__: { config: EnvironmentConfig; sessionScope: string } | undefined

export const selfHostedBuild = typeof __SELF_HOSTED_BUILD__ === 'undefined' ? undefined : __SELF_HOSTED_BUILD__
