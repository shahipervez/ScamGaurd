import { expect, test } from "vitest";
import { crc16, read } from "../src/lib/qr";

const tag = (id: string, v: string) => id + String(v.length).padStart(2, "0") + v;
const code = (name: string) => { const body = tag("00", "01") + tag("01", "11") + tag("53", "050") + tag("58", "BD") + tag("59", name) + tag("60", "DHAKA") + "6304"; return body + crc16(body); };

test("the checksum is the one EMV codes use", () => expect(crc16("123456789")).toBe("29B1"));
test("a payment code shows who it says it pays", () => {
  expect(read(code("DEMO TEA SHOP"))).toEqual({ kind: "payment", name: "DEMO TEA SHOP", city: "DHAKA", valid: true });
});
test("a changed payment code is caught", () => {
  expect(read(code("DEMO TEA SHOP").replace("DEMO", "FAKE"))).toMatchObject({ kind: "payment", name: "FAKE TEA SHOP", valid: false });
});
test("anything else is only text, and is never opened", () => {
  expect(read(" https://bkash-kyc.example.top ")).toEqual({ kind: "text", text: "https://bkash-kyc.example.top" });
  expect(read("0002")).toEqual({ kind: "text", text: "0002" });
  expect(read("000201" + "99".repeat(4))).toMatchObject({ kind: "text" });
});
