/**
 * Typed access to environment variables.
 *
 * Astro exposes vars in two scopes:
 *   - PUBLIC_*  available in client and server bundles
 *   - everything else  server-only (build-time + serverless functions)
 *
 * Server-only vars are read at runtime (via `import.meta.env` for build-time
 * access and `process.env` for serverless functions). This module centralises
 * the access so consumers don't reach into env directly.
 */

/**
 * Public env — safe to use in browser code.
 */
export const PUBLIC_ENV = {
  SUPABASE_URL: import.meta.env.PUBLIC_SUPABASE_URL,
  SUPABASE_ANON_KEY: import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
} as const;

/**
 * Validate at module load. Throws clearly if a required var is missing,
 * so the server-side render fails loudly rather than silently producing
 * a broken auth client.
 */
function requirePublic(name: keyof typeof PUBLIC_ENV): string {
  const value = PUBLIC_ENV[name];
  if (!value || typeof value !== 'string') {
    throw new Error(
      `Missing PUBLIC_${name}. Set it in .env.local for development and ` +
        `in Vercel project env vars for deployment. See content/setup/supabase_auth.md.`,
    );
  }
  return value;
}

export const SUPABASE_URL = (): string => requirePublic('SUPABASE_URL');
export const SUPABASE_ANON_KEY = (): string => requirePublic('SUPABASE_ANON_KEY');

/**
 * Server-only env. Throws if accessed from a context where `process.env`
 * is not available (i.e. client bundles).
 *
 * The service-role key bypasses RLS — handle with extreme care, never
 * expose to the browser, never log it.
 */
export const SERVER_ENV = {
  /** Read SUPABASE_SERVICE_ROLE_KEY at use site, not at module load. */
  SUPABASE_SERVICE_ROLE_KEY: (): string => {
    const value = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!value) {
      throw new Error(
        'SUPABASE_SERVICE_ROLE_KEY not set on the server. Required for ' +
          'admin operations that bypass RLS. Never expose to browser.',
      );
    }
    return value;
  },
  /** Read OPENAI_API_KEY at use site. Used by the dialogue proxy. */
  OPENAI_API_KEY: (): string => {
    const value = process.env.OPENAI_API_KEY;
    if (!value) {
      throw new Error(
        'OPENAI_API_KEY not set on the server. Required for Prometheus dialogue.',
      );
    }
    return value;
  },
} as const;
