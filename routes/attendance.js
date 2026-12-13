const express = require("express");
const db = require("../database/db");
const router = express.Router();

// ===============================
// LIVE ATTENDANCE
// ===============================

// API: إحضار الأشخاص الذين تم عمل Scan لهم
router.get("/api/attendance", async (req, res, next) => {
 try {
  const attendance = await db.query(`
    SELECT
      ts.id AS scan_id,
      t.id AS ticket_id,
      t.name,
      t.guest_of,
      t.ticket_code,
      ts.guest_number,
      t.category,
      t.group_guest_number,
      ts.scanned_at AS used_at
    FROM ticket_scans ts
    JOIN tickets t ON ts.ticket_id = t.id
    ORDER BY ts.scanned_at DESC
  `);

  res.json(attendance.rows);
 } catch(e) { next(e); }
});
// ===============================
// SENIOR ATTENDANCE
// ===============================
router.get("/api/senior-attendance", async (req, res, next) => {
 try {

  const seniors = await db.query(`
    SELECT
      t.guest_of AS senior,
      t.name,
      ts.guest_number,
      t.category,
      t.group_guest_number,
      ts.scanned_at AS used_at
    FROM ticket_scans ts
    JOIN tickets t ON ts.ticket_id = t.id
    ORDER BY t.guest_of, ts.scanned_at ASC
  `);

  const result = {};

  seniors.rows.forEach(person => {

    const seniorKey = person.category
      ? `${person.senior} (Category ${person.category})`
      : person.senior;

    if (!result[seniorKey]) {
      result[seniorKey] = [];
    }

    result[seniorKey].push({
      name: person.name,
      guest_number: person.guest_number,
      category: person.category,
      group_guest_number: person.group_guest_number,
      used_at: person.used_at
    });

  });

  res.json(result);
 } catch(e) { next(e); }
});
// API: إجمالي عدد التذاكر
router.get("/api/tickets-count", async (req, res, next) => {
 try {
  const result = await db.query(`
    SELECT
      COUNT(*) AS total_tickets,
      COALESCE(SUM(max_scans), 0) AS total_guests
    FROM tickets
  `);

  res.json(result.rows[0]);
 } catch(e) { next(e); }
});
// صفحة Attendance
// صفحة Attendance
router.get("/attendance", (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="en">

    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">

      <title>PROM Dashboard</title>

      <style>
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
          font-family: Arial, sans-serif;
        }

        body {
          background: #f1f5f9;
          color: #111827;
          min-height: 100vh;
        }

        /* ================= HEADER ================= */

        .topbar {
          background: linear-gradient(135deg, #0f172a, #1d4ed8);
          color: white;
          padding: 25px 30px;
          box-shadow: 0 5px 20px rgba(0,0,0,0.15);
        }

        .topbar-content {
          max-width: 1200px;
          margin: auto;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 20px;
        }

        .brand h1 {
          font-size: 30px;
          margin-bottom: 5px;
        }

        .brand p {
          opacity: 0.8;
          font-size: 14px;
        }

        .live {
          display: flex;
          align-items: center;
          gap: 8px;
          background: rgba(255,255,255,0.12);
          padding: 10px 15px;
          border-radius: 30px;
          font-size: 14px;
        }

        .live-dot {
          width: 10px;
          height: 10px;
          background: #22c55e;
          border-radius: 50%;
          box-shadow: 0 0 10px #22c55e;
        }

        /* ================= CONTAINER ================= */

        .container {
          max-width: 1200px;
          margin: 30px auto;
          padding: 0 20px;
        }

        /* ================= STATS ================= */

        .stats {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 20px;
          margin-bottom: 25px;
        }

        .stat-card {
          background: white;
          padding: 25px;
          border-radius: 18px;
          box-shadow: 0 5px 20px rgba(15,23,42,0.08);
          display: flex;
          align-items: center;
          gap: 18px;
        }

        .stat-icon {
          width: 55px;
          height: 55px;
          border-radius: 15px;
          display: flex;
          justify-content: center;
          align-items: center;
          font-size: 25px;
          background: #dbeafe;
        }

        .stat-info h2 {
          font-size: 30px;
          margin-bottom: 5px;
        }

        .stat-info p {
          color: #64748b;
          font-size: 14px;
        }

        /* ================= LAST SCAN ================= */

        .last-scan-card {
          background: white;
          padding: 22px;
          border-radius: 18px;
          box-shadow: 0 5px 20px rgba(15,23,42,0.08);
          margin-bottom: 25px;
        }

        .last-scan-title {
          color: #64748b;
          font-size: 13px;
          margin-bottom: 8px;
          text-transform: uppercase;
          letter-spacing: 1px;
        }

        .last-scan-name {
          font-size: 22px;
          font-weight: bold;
          color: #1d4ed8;
        }

        .last-scan-details {
          margin-top: 7px;
          color: #64748b;
          font-size: 14px;
        }

        /* ================= TABLE ================= */

        .table-card {
          background: white;
          border-radius: 18px;
          box-shadow: 0 5px 20px rgba(15,23,42,0.08);
          overflow: hidden;
        }

        .table-header {
          padding: 20px 25px;
          border-bottom: 1px solid #e5e7eb;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .table-header h2 {
          font-size: 20px;
        }

        .table-header span {
          color: #64748b;
          font-size: 13px;
        }

        .table-wrapper {
          overflow-x: auto;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          min-width: 750px;
        }

        th {
          background: #f8fafc;
          color: #64748b;
          padding: 15px 20px;
          text-align: left;
          font-size: 13px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        td {
          padding: 17px 20px;
          border-top: 1px solid #f1f5f9;
          font-size: 14px;
        }

        tbody tr:hover {
          background: #f8fafc;
        }

        .number {
          color: #64748b;
          font-weight: bold;
        }

        .guest-name {
          font-weight: bold;
          color: #111827;
        }

        .guest-of {
          color: #64748b;
        }

        .status {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 12px;
          border-radius: 20px;
          background: #dcfce7;
          color: #15803d;
          font-weight: bold;
          font-size: 12px;
        }

        .time {
          color: #475569;
        }

        /* ================= EMPTY ================= */

        .empty {
          text-align: center;
          padding: 60px 20px;
          color: #94a3b8;
        }

        .empty-icon {
          font-size: 45px;
          margin-bottom: 12px;
        }

        .empty h3 {
          color: #475569;
          margin-bottom: 5px;
        }

        /* ================= FOOTER ================= */

        .footer {
          text-align: center;
          padding: 30px;
          color: #94a3b8;
          font-size: 13px;
        }

        /* ================= MOBILE ================= */

        @media (max-width: 800px) {

          .topbar-content {
            flex-direction: column;
            text-align: center;
          }

          .stats {
            grid-template-columns: 1fr;
          }

          .brand h1 {
            font-size: 25px;
          }

          .container {
            margin-top: 20px;
          }
        }

      </style>
    </head>

    <body>

      <!-- HEADER -->

      <header class="topbar">

        <div class="topbar-content">

          <div class="brand">
            <h1>🎓 PROM Dashboard</h1>
            <p>Guest Attendance Management System</p>
          </div>

          <div class="live">
            <span class="live-dot"></span>
            LIVE ATTENDANCE
          </div>

        </div>

      </header>


      <main class="container">


        <!-- STATISTICS -->

        <div class="stats">

          <div class="stat-card">

            <div class="stat-icon">
              👥
            </div>

            <div class="stat-info">
              <h2 id="total">0</h2>
              <p>Total Present</p>
            </div>

          </div>


          <div class="stat-card">

            <div class="stat-icon">
              🎟️
            </div>

            <div class="stat-info">
              <h2 id="totalTickets">0</h2>
              <p>Total Tickets</p>
            </div>

          </div>


          <div class="stat-card">

            <div class="stat-icon">
              ⏳
            </div>

            <div class="stat-info">
              <h2 id="remaining">0</h2>
              <p>Not Arrived</p>
            </div>

          </div>

        </div>


        <!-- LAST SCAN -->

        <div class="last-scan-card">

          <div class="last-scan-title">
            Latest Guest
          </div>

          <div class="last-scan-name" id="lastName">
            Waiting for scans...
          </div>

          <div class="last-scan-details" id="lastDetails">
            No guest has been scanned yet.
          </div>

        </div>
<!-- SENIOR ATTENDANCE -->

<div class="table-card" style="margin-bottom:25px;">

  <div class="table-header">
    <h2>👨‍💼 Senior Attendance</h2>

    <span>
      Live updates
    </span>
  </div>

  <div id="seniorAttendance" style="padding:20px;">

    <div class="empty">
      <div class="empty-icon">👥</div>

      <h3>Waiting for scans...</h3>

      <p>
        Seniors and their guests will appear here automatically.
      </p>
    </div>

  </div>

</div>

        <!-- ATTENDANCE TABLE -->

        <div class="table-card">

          <div class="table-header">

            <h2>Attendance List</h2>

            <span>
              Automatically updated
            </span>

          </div>


          <div class="table-wrapper">

            <table>

              <thead>

                <tr>
                  <th>#</th>
                  <th>Guest Name</th>
                  <th>Guest Of</th>
                  <th>Status</th>
                  <th>Scan Time</th>
                  <th>Actions</th>
                </tr>

              </thead>


              <tbody id="attendanceBody">

                <tr>

                  <td colspan="5">

                    <div class="empty">

                      <div class="empty-icon">
                        📱
                      </div>

                      <h3>Waiting for scans...</h3>

                      <p>
                        Scanned guests will appear here automatically.
                      </p>

                    </div>

                  </td>

                </tr>

              </tbody>

            </table>

          </div>

        </div>


      </main>


      <div class="footer">
        PROM QR System ©️ 2026
      </div>


      <script>

        async function loadAttendance() {

          try {

            // Get attendance
            const response = await fetch("/api/attendance");

            const attendance = await response.json();


            // Elements
            const body =
              document.getElementById("attendanceBody");

            const total =
              document.getElementById("total");

            const totalTickets =
              document.getElementById("totalTickets");

            const remaining =
              document.getElementById("remaining");

            const lastName =
              document.getElementById("lastName");

            const lastDetails =
              document.getElementById("lastDetails");
const seniorContainer =
  document.getElementById("seniorAttendance");

const seniorResponse =
  await fetch("/api/senior-attendance");

const seniorData =
  await seniorResponse.json();

let seniorHTML = "";

Object.keys(seniorData).forEach(function(senior) {

  seniorHTML +=
    '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:15px;padding:18px;margin-bottom:15px;">' +

      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +

        '<h3 style="color:#1d4ed8;font-size:20px;">👨‍💼 ' +
          senior +
        '</h3>' +

        '<span style="background:#dcfce7;color:#15803d;padding:7px 12px;border-radius:20px;font-size:13px;font-weight:bold;">' +
          seniorData[senior].length +
          ' Present' +
        '</span>' +

      '</div>' +

      seniorData[senior].map(function(guest) {

        return (
          '<div style="background:white;padding:10px 12px;border-radius:8px;margin-top:7px;color:#334155;">' +
            '👤 ' +
            guest.name +
          '</div>'
        );

      }).join("") +

    '</div>';
});

if (seniorHTML === "") {

  seniorContainer.innerHTML =
    '<div class="empty">' +
      '<div class="empty-icon">👥</div>' +
      '<h3>Waiting for scans...</h3>' +
      '<p>Seniors and their guests will appear here automatically.</p>' +
    '</div>';

} else {

  seniorContainer.innerHTML = seniorHTML;

}

            // Present count
            total.textContent = attendance.length;


            // Get total tickets
            const ticketsResponse =
              await fetch("/api/tickets-count");

            const ticketData =
              await ticketsResponse.json();


            totalTickets.textContent =
  ticketData.total_tickets;

remaining.textContent =
  ticketData.total_guests - attendance.length;


            // No attendance
            if (attendance.length === 0) {

              body.innerHTML = \`
                <tr>
                  <td colspan="5">

                    <div class="empty">

                      <div class="empty-icon">
                        📱
                      </div>

                      <h3>Waiting for scans...</h3>

                      <p>
                        Scanned guests will appear here automatically.
                      </p>

                    </div>

                  </td>
                </tr>
              \`;

              lastName.textContent =
                "Waiting for scans...";

              lastDetails.textContent =
                "No guest has been scanned yet.";

              return;
            }


            // Latest guest
            const latest = attendance[0];

            lastName.textContent =
              latest.name;

            lastDetails.textContent =
              "Guest of " +
              latest.guest_of +
              (latest.category ? " • Category " + latest.category + " • Guest " + latest.group_guest_number + "/" + latest.category : "") +
              " • " +
              new Date(latest.used_at).toLocaleString();


            // Build table
            body.innerHTML =
              attendance.map((person, index) => \`

                <tr>

                  <td class="number">
                    \${index + 1}
                  </td>

                  <td class="guest-name">
                    \${person.name}
                  </td>

                  <td class="guest-of">
                    \${person.guest_of}
                    \${person.category ? " • Category " + person.category + " • Guest " + person.group_guest_number + "/" + person.category : ""}
                  </td>

                  <td>

                    <span class="status">
                      🟢 Present
                    </span>

                  </td>

                  <td class="time">
                    \${new Date(person.used_at).toLocaleString()}
                  </td>
                  <td>
  <a
href="/admin/edit/\${person.ticket_id}"
    style="
      display:inline-block;
      padding:8px 12px;
      background:#2563eb;
      color:white;
      text-decoration:none;
      border-radius:8px;
      margin-right:5px;
    "
  >
    ✏️ Edit
  </a>

  <form
    method="POST"
action="/admin/delete/\${person.ticket_id}"
    style="display:inline;"
    onsubmit="return confirm('Are you sure you want to delete this ticket?');"
  >
    <button
      type="submit"
      style="
        width:auto;
        padding:8px 12px;
        background:#dc2626;
        color:white;
        border-radius:8px;
        font-size:14px;
      "
    >
      🗑️ Delete
    </button>
  </form>
</td>

                </tr>

              \`).join("");


          } catch (error) {

            console.error(
              "Attendance Dashboard Error:",
              error
            );

          }

        }


        // Load immediately
        loadAttendance();


        // Update every 2 seconds
        setInterval(
          loadAttendance,
          2000
        );

      </script>

    </body>

    </html>
  `);
});

module.exports = router;
