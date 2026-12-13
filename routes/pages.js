const express = require("express");
const router = express.Router();

// الصفحة الرئيسية
router.get("/", (req, res) => {
  res.send("PROM QR System is working!");
});

// صفحة الإدارة
router.get("/admin", (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>PROM QR System</title>

      <style>
        * {
          box-sizing: border-box;
          font-family: Arial, sans-serif;
        }

        body {
          margin: 0;
          min-height: 100vh;
          display: flex;
          justify-content: center;
          align-items: center;
          background: linear-gradient(135deg, #111827, #2563eb);
        }

        .card {
          width: 90%;
          max-width: 500px;
          background: white;
          padding: 35px;
          border-radius: 20px;
          box-shadow: 0 15px 40px rgba(0,0,0,0.25);
        }

        .logo {
          text-align: center;
          font-size: 32px;
          font-weight: bold;
          color: #2563eb;
          margin-bottom: 8px;
        }

        .subtitle {
          text-align: center;
          color: #666;
          margin-bottom: 30px;
        }

        label {
          display: block;
          margin-bottom: 8px;
          font-weight: bold;
          color: #333;
        }

        input {
          width: 100%;
          padding: 13px;
          margin-bottom: 20px;
          border: 1px solid #ddd;
          border-radius: 10px;
          font-size: 16px;
        }

        input:focus {
          outline: none;
          border-color: #2563eb;
        }

        button {
          width: 100%;
          padding: 14px;
          border: none;
          border-radius: 10px;
          background: #2563eb;
          color: white;
          font-size: 17px;
          font-weight: bold;
          cursor: pointer;
        }

        button:hover {
          background: #1d4ed8;
        }

        .footer {
          text-align: center;
          margin-top: 25px;
          color: #999;
          font-size: 13px;
        }
      </style>
    </head>

    <body>
      <div class="card">

        <div class="logo">PROM QR</div>

        <div class="subtitle">
          Ticket Management System
        </div>

        <form method="POST" action="/admin/add">

          <label>Guest Name</label>
          <input
            type="text"
            name="name"
            placeholder="Enter guest name"
            required
          >

          <label>Guest Of</label>
          <input
            type="text"
            name="guest_of"
            placeholder="Enter student's name"
            required
          >

          <label>Mobile Number (Egyptian)</label>
          <input type="tel" name="phone" placeholder="01xxxxxxxxx">
          
          <button type="submit">
            Create QR Ticket
          </button>

        </form>


        <p style="text-align:center;margin-top:20px"><a href="/admin/tickets">Manage All Tickets / Reissue Claim Links</a> · <a href="/admin/send-center">WhatsApp Send Center</a></p>

        <!-- Excel Import Section -->
        <div style="
          margin-top: 30px;
          padding-top: 25px;
          border-top: 2px solid #eee;
        ">

          <h2 style="
            text-align: center;
            color: #111827;
            margin-bottom: 20px;
          ">
            Excel Import
          </h2>

          
          <!-- Category 7 -->
          <div style="
            background: #f8fafc;
            padding: 18px;
            border-radius: 12px;
            margin-bottom: 15px;
            border: 1px solid #e2e8f0;
          ">
            <h3 style="color: #2563eb; margin-top: 0;">
              Category 1 - 7 Guests
            </h3>

            <form
              method="POST"
              action="/admin/import/preview"
              enctype="multipart/form-data"
            >
              <input type="hidden" name="category" value="7">

              <label>Select Excel File</label>
              <input
                type="file"
                name="excelFile7"
                accept=".xlsx,.xls"
                required
              >

              <button type="submit">
                Upload & Preview
              </button>
            </form>
          </div>

          <!-- Category 20 -->
          <div style="
            background: #f8fafc;
            padding: 18px;
            border-radius: 12px;
            border: 1px solid #e2e8f0;
          ">
            <h3 style="color: #2563eb; margin-top: 0;">
              Category 2 - 20 Guests
            </h3>

            <form
              method="POST"
              action="/admin/import/preview"
              enctype="multipart/form-data"
            >
              <input type="hidden" name="category" value="20">

              <label>Select Excel File</label>
              <input
                type="file"
                name="excelFile20"
                accept=".xlsx,.xls"
                required
              >

              <button type="submit">
                Upload & Preview
              </button>
            </form>
            </div>
          </div>
          <!-- End Excel Import Section -->

          

      
        <div class="footer" style="
  text-align:center;
  margin-top:25px;
  line-height:1.5;
">
  <div style="
    font-size:24px;
    font-weight:bold;
    color:#111827;
  ">
    Developed By George Hemaia
  </div>

  <div style="
    font-size:13px;
    color:#64748b;
    letter-spacing:1px;
  ">
    Powered By EVENT TOGO
  </div>
</div>

      </div>
    </body>
    </html>
  `);
});

module.exports = router;
