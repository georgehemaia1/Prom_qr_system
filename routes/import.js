const express = require("express");
const { v4: uuidv4 } = require("uuid");
const XLSX = require("xlsx");
const db = require("../database/db");
const upload = require("../middleware/upload");
const { BASE_URL } = require("../config/settings");
const { escapeHtml } = require("../utils/helpers");
const { normalizeEgyptianPhone } = require("../utils/phone");
const { issueClaimLink } = require("../utils/claims");
const router = express.Router();
const pendingImports = new Map();

function normalizeExcelHeader(value) {
  return String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseExcelImport(buffer, category) {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("The Excel file does not contain a worksheet.");

  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
    header: 1, defval: "", raw: false
  });
  if (!rows.length) throw new Error("The Excel sheet is empty.");

  const headers = rows[0].map(normalizeExcelHeader);
  const seniorIndex = headers.findIndex(h => ["seniorname", "senior"].includes(h));
  if (seniorIndex < 0) throw new Error('Could not find the "Senior Name" column.');

  const guestColumns = [];
  for (let number = 1; number <= category; number++) {
    const guestIndex = headers.findIndex(h => h === `guest${number}` || h === `guest${number}name`);
    const phoneIndex = headers.findIndex(h => h === `phone${number}` || h === `guest${number}phone`);
    if (guestIndex >= 0) guestColumns.push({ number, guestIndex, phoneIndex });
  }

  const guests = [];
  const warnings = [];
  let skippedBlankGuests = 0;
  let skippedRowsWithoutSenior = 0;

  for (let rowIndex = 1; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    if (!row.some(value => String(value ?? "").trim())) continue;
    const seniorName = String(row[seniorIndex] ?? "").trim();
    if (!seniorName) {
      skippedRowsWithoutSenior++;
      warnings.push(`Row ${rowIndex + 1}: skipped because Senior Name is empty.`);
      continue;
    }

    for (const column of guestColumns) {
      const name = String(row[column.guestIndex] ?? "").trim();
      if (!name) { skippedBlankGuests++; continue; }
      const phone = column.phoneIndex < 0 ? "" : String(row[column.phoneIndex] ?? "").trim();
      guests.push({
        rowNumber: rowIndex + 1,
        seniorName,
        name,
        phone,
        normalizedPhone: normalizeEgyptianPhone(phone),
        groupGuestNumber: column.number
      });
    }
  }

  if (!guests.length) throw new Error("No guests with names were found in the Excel file.");
  return { category, guests, warnings, skippedBlankGuests, skippedRowsWithoutSenior, sheetName };
}

async function classifyGuests(guests) {
  const seenInFile = new Map();

  for (const guest of guests) {
    if (!guest.normalizedPhone) {
      guest.status = "manual";
      guest.statusText = "Missing / invalid phone — manual review";
      continue;
    }

    const firstInFile = seenInFile.get(guest.normalizedPhone);
    if (firstInFile) {
      guest.status = "duplicate-file";
      guest.statusText = firstInFile.seniorName === guest.seniorName
        ? "Duplicate inside this Excel file"
        : `Duplicate phone also listed under ${firstInFile.seniorName}`;
      continue;
    }
    seenInFile.set(guest.normalizedPhone, guest);

    const existing = (await db.query(`SELECT id, name, guest_of FROM tickets WHERE normalized_phone = $1`, [guest.normalizedPhone])).rows[0];
    if (existing) {
      guest.status = "registered";
      guest.statusText = existing.guest_of === guest.seniorName
        ? "Already registered"
        : `Already registered under ${existing.guest_of} (review Senior mismatch)`;
      continue;
    }

    guest.status = "new";
    guest.statusText = "New — ready to create";
  }
  return guests;
}

router.post("/admin/import/preview", (req, res) => {
  upload.any()(req, res, async error => {
    if (error) return res.status(400).send(`<h2>Excel Upload Error</h2><p>${escapeHtml(error.message)}</p><a href="/admin">Back</a>`);

    try {
      const category = Number(req.body.category);
      if (![7, 20].includes(category)) return res.status(400).send("Invalid category. <a href='/admin'>Back</a>");
      const field = category === 7 ? "excelFile7" : "excelFile20";
      const file = (req.files || []).find(item => item.fieldname === field);
      if (!file) return res.status(400).send("Excel file missing. <a href='/admin'>Back</a>");

      const parsed = parseExcelImport(file.buffer, category);
      await classifyGuests(parsed.guests);
      const token = uuidv4();
      pendingImports.set(token, { ...parsed, createdAt: Date.now() });
      for (const [oldToken, oldImport] of pendingImports) {
        if (Date.now() - oldImport.createdAt > 30 * 60 * 1000) pendingImports.delete(oldToken);
      }

      const counts = parsed.guests.reduce((a, g) => (a[g.status]++, a), {
        new: 0, "duplicate-file": 0, registered: 0, manual: 0
      });
      const rowsHtml = parsed.guests.map((g, i) => `
        <tr><td>${i + 1}</td><td>${escapeHtml(g.name)}</td><td>${escapeHtml(g.seniorName)}</td>
        <td>${escapeHtml(g.phone || "—")}</td><td>${escapeHtml(g.normalizedPhone || "—")}</td>
        <td class="${g.status}">${escapeHtml(g.statusText)}</td></tr>`).join("");
      const warnings = parsed.warnings.length
        ? `<div class="warning"><b>Warnings</b><ul>${parsed.warnings.map(w => `<li>${escapeHtml(w)}</li>`).join("")}</ul></div>` : "";

      res.send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Import Preview</title>
      <style>*{box-sizing:border-box;font-family:Arial}body{margin:0;background:#f1f5f9;padding:22px;color:#111827}.card{max-width:1200px;margin:20px auto;background:#fff;padding:25px;border-radius:16px;box-shadow:0 8px 30px #0001}.stats{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0}.stat{padding:13px 16px;background:#eff6ff;border-radius:10px}.warning{background:#fff7ed;color:#9a3412;padding:12px;border-radius:10px}.table-wrap{overflow:auto}table{border-collapse:collapse;width:100%;min-width:900px}td,th{padding:10px;border-bottom:1px solid #e5e7eb;text-align:left}th{background:#f8fafc}.new{color:#15803d}.registered,.duplicate-file{color:#b45309}.manual{color:#dc2626}button{border:0;background:#16a34a;color:#fff;padding:13px 20px;border-radius:9px;font-weight:bold;cursor:pointer}.actions{margin-top:20px}a{margin-left:12px}</style></head><body><main class="card">
      <h1>Excel Import Preview — Category ${category}</h1><p>Worksheet: <b>${escapeHtml(parsed.sheetName)}</b></p>
      <div class="stats"><div class="stat"><b>${counts.new}</b> New tickets</div><div class="stat"><b>${counts.registered}</b> Already registered</div><div class="stat"><b>${counts["duplicate-file"]}</b> Duplicates in file</div><div class="stat"><b>${counts.manual}</b> Manual review</div><div class="stat"><b>${parsed.skippedBlankGuests}</b> Blank guest cells skipped</div></div>
      ${warnings}<p>Only guests marked <b>New</b> will receive a ticket. Invalid or missing phone numbers are held for manual review.</p>
      <div class="table-wrap"><table><thead><tr><th>#</th><th>Guest</th><th>Senior</th><th>Phone</th><th>Normalized phone</th><th>Decision</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>
      <div class="actions"><form method="POST" action="/admin/import/confirm" style="display:inline"><input type="hidden" name="token" value="${token}"><button type="submit">Confirm & Create ${counts.new} New Tickets</button></form><a href="/admin">Cancel</a></div>
      <p>No tickets have been added yet.</p></main></body></html>`);
    } catch (error) {
      console.error("Excel preview error:", error);
      res.status(400).send(`<h2>Could not read this Excel file</h2><p>${escapeHtml(error.message)}</p><a href="/admin">Back</a>`);
    }
  });
});

router.post("/admin/import/confirm", async (req, res) => {
  const token = String(req.body.token || "");
  const pending = pendingImports.get(token);
  if (!pending) return res.status(400).send("Import preview expired or already confirmed. <a href='/admin'>Back</a>");
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const created = [], skippedDuringConfirm = [];
    for (const guest of pending.guests) {
      if (guest.status !== 'new' || !guest.normalizedPhone) continue;
      const ticketCode = uuidv4();
      try {
        const inserted = await client.query(`INSERT INTO tickets(name,guest_of,phone,normalized_phone,ticket_code,category,group_guest_number,max_scans)
          VALUES($1,$2,$3,$4,$5,$6,$7,1) ON CONFLICT DO NOTHING RETURNING id`,
          [guest.name,guest.seniorName,guest.phone,guest.normalizedPhone,ticketCode,pending.category,guest.groupGuestNumber]);
        if (!inserted.rowCount) { skippedDuringConfirm.push(guest); continue; }
        const claimToken = await issueClaimLink(inserted.rows[0].id, client);
        created.push({...guest,ticketCode,claimUrl:`${BASE_URL}/claim/${claimToken}`});
      } catch (e) { throw e; }
    }
    await client.query('COMMIT');
    pendingImports.delete(token);
    const rows = created.map((g,i)=>{const msg=`Hi ${g.name}! Your personal PROM invitation: ${g.claimUrl}`;return `<tr><td>${i+1}</td><td>${escapeHtml(g.name)}</td><td>${escapeHtml(g.seniorName)}</td><td>${escapeHtml(g.normalizedPhone)}</td><td><a href="${g.claimUrl}" target="_blank">Claim link</a> · <a href="https://web.whatsapp.com/send?phone=${g.normalizedPhone}&text=${encodeURIComponent(msg)}" target="_blank">WhatsApp</a></td></tr>`;}).join('');
    const duplicateRows=skippedDuringConfirm.map(g=>`<li>${escapeHtml(g.name)} (${escapeHtml(g.normalizedPhone)}): already registered.</li>`).join('');
    res.send(`<!doctype html><html><meta name="viewport" content="width=device-width"><body style="font-family:Arial;padding:24px"><h1>Import completed</h1><p><b>${created.length}</b> new tickets created. Existing numbers were not duplicated.</p><div style="overflow:auto"><table border="1" cellpadding="8"><tr><th>#</th><th>Guest</th><th>Senior</th><th>Phone</th><th>Claim / Send</th></tr>${rows}</table></div>${duplicateRows?`<h3>Skipped</h3><ul>${duplicateRows}</ul>`:''}<p><a href="/admin">Admin</a> · <a href="/attendance">Attendance</a></p></body></html>`);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Excel confirm error:',error);
    res.status(500).send(`<h2>Import failed</h2><p>${escapeHtml(error.message)}</p><a href="/admin">Back</a>`);
  } finally { client.release(); }
});

module.exports = router;
