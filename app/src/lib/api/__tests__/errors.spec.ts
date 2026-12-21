import { describe, it, expect } from "vitest";
import { errorFromResponse } from "../errors";

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });

describe("errorFromResponse", () => {
  it("uses the server's message for a 404", async () => {
    const res = json({ message: "Racer with 12 does not exist.", error: "Not Found", statusCode: 404 }, 404);
    expect((await errorFromResponse(res, "Failed to fetch racer")).message).toBe("Racer with 12 does not exist.");
  });

  it("joins request-validation messages and drops repeats", async () => {
    const res = json({ message: ["name must be a string", "name must be a string", "rank is required"] }, 400);
    expect((await errorFromResponse(res, "Failed")).message).toBe("name must be a string rank is required");
  });

  it("uses the fallback for a server error", async () => {
    const res = json({ message: "Internal server error", statusCode: 500 }, 500);
    expect((await errorFromResponse(res, "Failed to update car")).message).toBe("Failed to update car");
  });

  it("uses the fallback when the body isn't JSON", async () => {
    const res = new Response("<html>Bad request</html>", { status: 400 });
    expect((await errorFromResponse(res, "Failed to fetch cars")).message).toBe("Failed to fetch cars");
  });

  it("uses the fallback when the message is missing or blank", async () => {
    expect((await errorFromResponse(json({}, 400), "Fallback")).message).toBe("Fallback");
    expect((await errorFromResponse(json({ message: "  " }, 400), "Fallback")).message).toBe("Fallback");
    expect((await errorFromResponse(new Response(null, { status: 404 }), "Fallback")).message).toBe("Fallback");
  });
});
