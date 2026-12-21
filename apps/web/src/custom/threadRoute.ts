/**
 * Splits a router pathname into decoded segments.
 *
 * Threads started from the CLI or by another agent have ids such as `mcp:1f0c…`, and the router
 * percent-encodes the colon when it navigates. Compare decoded segments, never the raw path, or
 * those threads stop matching their own keys.
 */
export function routeSegments(pathname: string): string[] {
  return pathname
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        // A hand-typed URL can hold a stray percent sign.
        return segment;
      }
    });
}
