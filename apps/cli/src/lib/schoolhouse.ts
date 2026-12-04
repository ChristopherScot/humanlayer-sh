import type { EnvironmentConfig } from './macros'

declare const __SCHOOLHOUSE_BUILD__: { config: EnvironmentConfig; sessionScope: string } | undefined

export const schoolhouseBuild = typeof __SCHOOLHOUSE_BUILD__ === 'undefined' ? undefined : __SCHOOLHOUSE_BUILD__
export const cliName = schoolhouseBuild ? 'humanlayer-schoolhouse' : 'humanlayer'
