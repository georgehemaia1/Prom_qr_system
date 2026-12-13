// Normalize Egyptian mobile numbers to the canonical 20XXXXXXXXXX form.
function normalizeEgyptianPhone(value) {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return null;

  if (digits.startsWith("0020")) digits = digits.slice(2);
  // Some spreadsheets store the leading zero-less 10-digit mobile as a number.
  if (/^(10|11|12|15)\d{8}$/.test(digits)) digits = `20${digits}`;
  if (digits.startsWith("200") && digits.length === 13) digits = `20${digits.slice(3)}`;
  if (digits.startsWith("0")) digits = `20${digits.slice(1)}`;
  if (!digits.startsWith("20")) return null;

  return /^20(10|11|12|15)\d{8}$/.test(digits) ? digits : null;
}

module.exports = { normalizeEgyptianPhone };
