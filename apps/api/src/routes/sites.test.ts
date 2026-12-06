import { ListSitesResponse, Site } from "@wokka/contracts";
import { describe, expect, it } from "vitest";
import { errorOf, ids, testApp } from "../test-support";

describe("sites", () => {
  it("creates and lists a business's sites", async () => {
    const { call } = testApp();
    const created = await call("POST", `/businesses/${ids.business}/sites`, {
      name: "Unit 3",
      zoneId: ids.osu,
    });
    expect(created.status).toBe(201);
    expect(Site.parse(await created.json()).zone?.code).toBe("osu");
    const list = ListSitesResponse.parse(
      await (await call("GET", `/businesses/${ids.business}/sites`)).json(),
    );
    expect(list.items.map((s) => s.name)).toEqual(["Unit 3"]);
  });

  it("refuses a zone we don't serve yet", async () => {
    const res = await testApp().call("POST", `/businesses/${ids.business}/sites`, {
      name: "Far",
      zoneId: ids.tema,
    });
    expect((await errorOf(res)).code).toBe("zone_unavailable");
  });

  it("404s for a business the user isn't in", async () => {
    const { call } = testApp();
    expect((await call("GET", `/businesses/${ids.otherBusiness}/sites`)).status).toBe(404);
    expect(
      (await call("POST", `/businesses/${ids.otherBusiness}/sites`, { name: "X" })).status,
    ).toBe(404);
  });
});
