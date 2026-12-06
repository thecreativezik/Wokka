import { describe, expect, it } from "vitest";
import { type RouteDef, routes } from "./routes";

const all = Object.entries(routes) as [string, RouteDef][];

describe("route registry", () => {
  it("has one route per method and path", () => {
    const keys = all.map(([, r]) => `${r.method} ${r.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("describes every :param in the path, and nothing else", () => {
    for (const [name, r] of all) {
      const inPath = [...r.path.matchAll(/:(\w+)/g)].map((m) => m[1]).sort();
      const declared = Object.keys(r.params?.shape ?? {}).sort();
      expect(declared, name).toEqual(inPath);
    }
  });

  it("never sends a body on GET", () => {
    for (const [name, r] of all) if (r.method === "GET") expect(r.body, name).toBeUndefined();
  });
});

describe("live routes", () => {
  it("cover everything except the endpoints still to come", () => {
    const pending = all.filter(([, r]) => !r.live).map(([name]) => name);
    expect(pending).toEqual([
      "listMembers",
      "inviteMember",
      "updateMember",
      "removeMember",
      "listSchedules",
      "createSchedule",
      "updateSchedule",
      "endSchedule",
      "listInvoices",
      "getInvoice",
      "getReceipt",
    ]);
  });
});
