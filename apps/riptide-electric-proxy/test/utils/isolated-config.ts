import { ConfigProvider } from 'effect'

/**
 * Config for a test layer, from `env` only. Layers such as the JWT validator read settings like
 * WORKOS_REQUIRED_EMAIL_DOMAIN from the ConfigProvider when built; without this they would read
 * the developer's environment, and the test would pass or fail by machine.
 */
export function isolatedConfig(env: Record<string, string> = {}) {
	return ConfigProvider.layer(ConfigProvider.fromUnknown(env))
}
