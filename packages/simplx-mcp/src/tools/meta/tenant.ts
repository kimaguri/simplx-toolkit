import { z } from "zod";

/**
 * The `tenant` parameter of every meta tool (LAB-536 FR-003): a tenant UUID,
 * the `tenants.id` the platform routes meta by, never the tenant slug.
 *
 * `z.string().uuid()` accepts any case and does not check the version or
 * variant nibbles, so it accepts every value the platform's UUID check accepts
 * (`/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`). A slug
 * is refused here, before any platform call is made. The published JSON Schema
 * carries `format: "uuid"`. Promotion tools keep `tenantSlug` and do not use this.
 */
export const tenantUuid = z
  .string()
  .uuid()
  .describe(
    "Tenant UUID (tenants.id), not the tenant slug. Get it from the admin tenant page URL (/tenants/<uuid>) or ask the operator.",
  );
