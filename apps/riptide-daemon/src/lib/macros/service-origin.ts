/** A service address the environment set in place of the one the daemon was built with. */
export type ServiceOriginOverride = {
	readonly variable: string
	readonly origin: string
	readonly builtIn: string
}

/**
 * Picks a service origin: the environment variable when it is set, otherwise the built-in one. An
 * empty variable counts as unset, so `RIPTIDE_API_ORIGIN=` in a shell rc can't blank out the baked
 * value. A value that replaces a different built-in one is returned as an override, for the daemon
 * to report; with no built-in origin, as in some development builds, the variable is the configuration.
 */
export function resolveServiceOrigin(
	variable: string,
	value: string | undefined,
	builtIn: string | undefined,
): { origin: string | undefined; override: ServiceOriginOverride | null } {
	if (!value) return { origin: builtIn, override: null }
	const overridden = builtIn !== undefined && builtIn !== '' && value !== builtIn
	return { origin: value, override: overridden ? { variable, origin: value, builtIn } : null }
}
