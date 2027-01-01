import { describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { PlatformClient } from "../src/client/platform-client.js";
import { createTestProfile } from "../src/profiles/index.js";
import { buildToolRegistry, createSimplxMcpServer } from "../src/server.js";
import type { ToolContext, ToolDefinition } from "../src/tools/registry.js";

/**
 * LAB-536 T007 (FR-003, FR-004, FR-005; contracts/mcp-meta-list-apps.md) —
 * RED for the shared `tenantUuid` schema. Every meta tool that takes a
 * `tenant` parameter must take a tenant UUID, not a slug: a slug is refused
 * by the MCP input schema before any platform call is made. Promotion tools
 * address the tenant by `tenantSlug` and keep accepting a slug.
 *
 * The tool list is NOT hand-written per tool: it is enumerated from the real
 * registration (`buildToolRegistry`, the function `createSimplxMcpServer`
 * uses), so a new meta tool with a `tenant` parameter is covered without
 * editing this file. `tenantUuid` itself is imported dynamically in its own
 * test so that, until `src/tools/meta/tenant.ts` exists (T008), the other
 * tests fail on their real assertions rather than on a module-resolution
 * error.
 *
 * Neighbours this file follows: `test/read-input-schema.test.ts` (real
 * `tools/list` over InMemoryTransport) and `test/read.test.ts` (hand-rolled
 * PlatformClient double whose calls are asserted).
 */

const CONNECTION = { baseUrl: "https://platform.example.test", tenantSlug: "acme", bearerToken: "token" };
const PROFILE = createTestProfile(CONNECTION);

const SLUG = "intellhouse";
const VALID_TENANT_UUIDS = ["8f14e45f-ceea-467a-9f3c-2b1d6e7a9c10", "8F14E45F-CEEA-467A-9F3C-2B1D6E7A9C10"] as const;

/** Meta tools known to take `tenant` today. A floor, not the whole list:
 * the enumeration below is what actually decides coverage. */
const KNOWN_TENANT_TOOLS = [
  "meta.list_apps",
  "meta.get_entity",
  "meta.get_app",
  "meta.write_app",
  "meta.versions",
  "meta.rollback",
  "meta.diff",
  "meta.write_entity",
  "meta.delete_entity",
] as const;

const registeredTools = (): readonly ToolDefinition[] => buildToolRegistry(PROFILE).list();

const tenantTools = (): readonly ToolDefinition[] => registeredTools().filter((tool) => "tenant" in tool.inputSchema);

const slugTools = (): readonly ToolDefinition[] => registeredTools().filter((tool) => "tenantSlug" in tool.inputSchema);

interface JsonSchemaProperty {
  readonly type?: string;
  readonly format?: string;
  readonly description?: string;
}

interface JsonSchemaObject {
  readonly properties?: Record<string, JsonSchemaProperty>;
}

const connectRealServer = async (): Promise<Client> => {
  const server = createSimplxMcpServer({ profile: PROFILE });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t007-test-client", version: "0.0.0" });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return client;
};

const makeFakePlatformClient = () => {
  const get = vi.fn(async (): Promise<unknown> => ({}));
  const write = vi.fn(async (): Promise<unknown> => ({}));
  const request = vi.fn(async (): Promise<unknown> => ({}));
  const client = { get, write, request } as unknown as PlatformClient;
  return { client, get, write, request };
};

/** Every registered tool on a server that routes its calls into `client`,
 * mirroring `server.ts`'s registerWithServer so the SDK's own argument
 * validation runs exactly as it does in production. */
const connectFakeServer = async (client: PlatformClient): Promise<Client> => {
  const server = new McpServer({ name: "t007-fake-server", version: "0.0.0" });
  const context: ToolContext = { profile: PROFILE, client };
  for (const tool of registeredTools()) {
    server.registerTool(tool.name, { description: tool.description, inputSchema: tool.inputSchema }, async (args: unknown) => {
      const result = await tool.handler(context, args);
      return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
    });
  }
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const mcpClient = new Client({ name: "t007-fake-client", version: "0.0.0" });
  await Promise.all([mcpClient.connect(clientTransport), server.connect(serverTransport)]);
  return mcpClient;
};

/** Arguments that are valid for every field except `tenant`, which is the
 * slug. A refusal then comes from the tenant field alone, so the error text
 * naming `tenant` is real evidence of the rule under test. */
const argsWithSlugTenant = (tool: ToolDefinition): Record<string, unknown> => {
  const args: Record<string, unknown> = { tenant: SLUG };
  for (const [key, field] of Object.entries(tool.inputSchema)) {
    if (key === "tenant" || field.safeParse(undefined).success) continue;
    if (field.safeParse("x").success) args[key] = "x";
    else if (field.safeParse(1).success) args[key] = 1;
  }
  return args;
};

describe("tenantUuid — LAB-536 T007", () => {
  it("is exported from src/tools/meta/tenant.ts: rejects a slug, accepts a UUID in any case", async () => {
    const { tenantUuid } = await import("../src/tools/meta/tenant.js");

    expect(tenantUuid.safeParse(SLUG).success, "a slug must be rejected").toBe(false);
    for (const uuid of VALID_TENANT_UUIDS) {
      expect(tenantUuid.safeParse(uuid).success, `${uuid} must be accepted`).toBe(true);
    }
  });
});

describe("every meta tool with a tenant parameter takes a tenant UUID — LAB-536 T007", () => {
  it("the enumeration of registered tools covers the known tenant tools", () => {
    const names = tenantTools().map((tool) => tool.name);
    expect(names).toEqual(expect.arrayContaining([...KNOWN_TENANT_TOOLS]));
  });

  it("the tenant parameter's schema rejects a slug and accepts a UUID, for every such tool", () => {
    for (const tool of tenantTools()) {
      const schema = tool.inputSchema["tenant"];
      expect(schema, `${tool.name}.tenant must be defined`).toBeDefined();
      expect(schema?.safeParse(SLUG).success, `${tool.name}.tenant must reject the slug`).toBe(false);
      for (const uuid of VALID_TENANT_UUIDS) {
        expect(schema?.safeParse(uuid).success, `${tool.name}.tenant must accept ${uuid}`).toBe(true);
      }
    }
  });

  it("tools/list publishes tenant as format uuid, with a description naming UUID and slug, for every such tool", async () => {
    const client = await connectRealServer();
    try {
      const { tools } = await client.listTools();
      for (const tool of tenantTools()) {
        const listed = tools.find((t) => t.name === tool.name);
        expect(listed, `${tool.name} must appear in tools/list`).toBeDefined();
        const schema = listed?.inputSchema as JsonSchemaObject | undefined;
        const property = schema?.properties?.["tenant"];
        expect(property?.format, `${tool.name}.tenant must publish format "uuid"`).toBe("uuid");
        expect(property?.description ?? "", `${tool.name}.tenant description must name UUID`).toMatch(/UUID/);
        expect(property?.description ?? "", `${tool.name}.tenant description must name slug`).toMatch(/slug/);
        expect(property?.description ?? "", `${tool.name}.tenant description must not cite meta.list_apps`).not.toContain(
          "meta.list_apps",
        );
      }
    } finally {
      await client.close();
    }
  });

  it("a slug in tenant is refused by the input schema, and the platform client is never called", async () => {
    const fake = makeFakePlatformClient();
    const client = await connectFakeServer(fake.client);
    try {
      for (const tool of tenantTools()) {
        const refusal = await client
          .callTool({ name: tool.name, arguments: argsWithSlugTenant(tool) })
          .then(
            (result) => (result.isError === true ? JSON.stringify(result) : undefined),
            (error: unknown) => String(error),
          );
        expect(refusal, `${tool.name} must refuse a slug in tenant`).toBeDefined();
        expect(refusal ?? "", `${tool.name} refusal must name the tenant field`).toMatch(/tenant/);
      }
      const platformCalls = fake.get.mock.calls.length + fake.write.mock.calls.length + fake.request.mock.calls.length;
      expect(platformCalls, "no platform call may happen when the schema rejects").toBe(0);
    } finally {
      await client.close();
    }
  });
});

describe("promotion tools keep addressing the tenant by tenantSlug — LAB-536 T007", () => {
  it("every tool with tenantSlug still accepts a slug and carries no tenant parameter", () => {
    const names = slugTools().map((tool) => tool.name);
    expect(names).toEqual(expect.arrayContaining(["meta.promote_preview", "meta.promote"]));
    for (const tool of slugTools()) {
      const schema = tool.inputSchema["tenantSlug"];
      expect(schema?.safeParse(SLUG).success, `${tool.name}.tenantSlug must still accept a slug`).toBe(true);
      expect("tenant" in tool.inputSchema, `${tool.name} must not gain a tenant parameter`).toBe(false);
    }
  });
});
