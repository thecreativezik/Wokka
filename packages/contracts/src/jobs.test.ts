import { describe, expect, it } from "vitest";
import { CreateJobBody, ListJobsQuery } from "./jobs";

describe("CreateJobBody", () => {
  it("rejects a client-supplied price", () => {
    const parsed = CreateJobBody.strict().safeParse({
      siteId: "8f4b6a43-6f2a-4b8e-9d55-6f1d1f6c2a10",
      categoryCode: "cleaning_regular",
      scheduledStart: "2026-12-10T09:00:00+00:00",
      items: [{ rateItemId: "0e3c6f8a-2b0d-4a1e-9b8a-5d8a3c3f1b22", quantity: 2 }],
      price: 1,
    });
    expect(parsed.success).toBe(false);
  });
});

describe("ListJobsQuery", () => {
  it("accepts one status or several and defaults the page size", () => {
    expect(ListJobsQuery.parse({ status: "paid" })).toMatchObject({ status: ["paid"], limit: 25 });
    expect(ListJobsQuery.parse({ status: ["paid", "assigned"], limit: "10" })).toMatchObject({
      status: ["paid", "assigned"],
      limit: 10,
    });
  });
});
