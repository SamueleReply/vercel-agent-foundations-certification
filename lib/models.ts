/**
 * Models are routed through Vercel AI Gateway: a plain "provider/model" string
 * is resolved by the AI SDK's default global provider. Auth is OIDC on Vercel
 * and `VERCEL_OIDC_TOKEN` (from `vercel env pull`) locally.
 */
export const SHOPPING_MODEL = "anthropic/claude-sonnet-4.5";
export const ADMIN_MODEL = "anthropic/claude-sonnet-4.5";
