import { hydratingEventsEnabled, usesDefaultJsxFactory, useLayoutEffect, useState } from './jsx-runtime'

type StartupProps<T> =
  | { afterHydration: T }
  | { afterMount: T }

/** Forward lowercase native event props through the configured renderer.
 * Supply startup attributes when the host must report current state after React
 * hydration or must defer activation until its JSX host has committed.
 * Keep the startup mode consistent across renders. Custom renderers that
 * use immediate forwarding receive mount attributes in their first projection.
 */
export function useNativeEventProps<Events extends object, Startup extends object = Record<never, never>>(
  events: Events,
  startup?: StartupProps<Startup>,
): Partial<Events & Startup> {
  const hydrating = hydratingEventsEnabled()
  const mountProps = startup && 'afterMount' in startup ? startup.afterMount : undefined
  const deferMount = mountProps !== undefined && (usesDefaultJsxFactory() || hydrating)

  // Custom renderers start on their first projection unless they opt into HTML hydration.
  if (!deferMount && (!hydrating || typeof window === 'undefined')) {
    return mountProps ? { ...events, ...mountProps } : events as Partial<Events & Startup>
  }

  // The HTML serializer omits function props. Keep mount attributes out of the HTML.
  if (typeof window === 'undefined') return events as Partial<Events & Startup>

  const [committed, setCommitted] = useState(false)
  useLayoutEffect(() => setCommitted(true), [])
  if (hydrating && !committed) return {}
  const startupProps = startup && ('afterHydration' in startup ? startup.afterHydration : startup.afterMount)
  return committed ? { ...events, ...startupProps } : events as Partial<Events & Startup>
}
