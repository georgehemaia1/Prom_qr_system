const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeEgyptianPhone } = require("../utils/phone");

test("equivalent Egyptian mobile formats normalize to one canonical value", () => {
  const variants = [
    "01012345678",
    "+201012345678",
    "00201012345678",
    "201012345678",
    "1012345678",
    "+20 01012345678"
  ];
  for (const value of variants) assert.equal(normalizeEgyptianPhone(value), "201012345678");
});

test("invalid and missing phone numbers are not normalized", () => {
  assert.equal(normalizeEgyptianPhone(""), null);
  assert.equal(normalizeEgyptianPhone("12345"), null);
  assert.equal(normalizeEgyptianPhone("0111234567"), null);
});
