import { sizeOf } from "../src/lib/privacy";

describe("sizeOf", () => {
  it("measures request bodies and never reports an unknown body as zero", () => {
    expect(sizeOf(null)).toBe(0);
    expect(sizeOf(undefined)).toBe(0);
    expect(sizeOf("héllo")).toBe(6);
    expect(sizeOf(new Uint8Array(10))).toBe(10);
    expect(sizeOf(new ArrayBuffer(4))).toBe(4);
    expect(sizeOf(new Blob(["abc"]))).toBe(3);
    expect(sizeOf(new URLSearchParams({ a: "1" }))).toBe(3);
    expect(sizeOf(new ReadableStream())).toBe(1);
  });
});
