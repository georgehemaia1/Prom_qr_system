const express = require('express');
const { v4: uuidv4 } = require('uuid');
const QRCode = require('qrcode');
const db = require('../database/db');
const { BASE_URL } = require('../config/settings');
const { escapeHtml } = require('../utils/helpers');
const { hashClaimToken, issueClaimLink } = require('../utils/claims');
const { normalizeEgyptianPhone } = require('../utils/phone');
const router = express.Router();

// WhatsApp Send Center: WhatsApp is opened with a prepared message; the admin
// confirms Sent/Failed after the actual action in WhatsApp.
router.get('/admin/send-center', async (req, res, next) => {
  try {
    // Additive migrations keep existing Neon databases compatible.
    await db.query(`ALTER TABLE ticket_claims ADD COLUMN IF NOT EXISTS token_value text`);
    await db.query(`CREATE TABLE IF NOT EXISTS ticket_message_status (
      ticket_id bigint PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
      sent_at timestamptz,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    const { rows } = await db.query(`SELECT t.id,t.name,t.guest_of,t.phone,t.normalized_phone,
      tc.token_value,tc.claimed_at, COALESCE(ms.status,'pending') AS send_status
      FROM tickets t
      LEFT JOIN ticket_claims tc ON tc.ticket_id=t.id AND tc.revoked_at IS NULL
      LEFT JOIN ticket_message_status ms ON ms.ticket_id=t.id
      ORDER BY t.id DESC`);
    // Old claim tokens were only hashed and cannot be recovered. Issue a fresh
    // claim link once for rows without a recoverable token.
    for (const row of rows) {
      if (!row.claimed_at && !row.token_value) {
        const token = await issueClaimLink(row.id);
        row.token_value = token;
      }
    }
    const counts = {pending:0,sent:0,failed:0,claimed:0};
    for (const row of rows) counts[row.claimed_at ? 'claimed' : row.send_status]++;
    const tr = rows.map(t => {
      const phone = t.normalized_phone || normalizeEgyptianPhone(t.phone || '');
      const status = t.claimed_at ? 'Claimed' : ({pending:'Pending',sent:'Sent',failed:'Failed'}[t.send_status] || 'Pending');
      const statusColor = t.claimed_at ? '#7c3aed' : ({pending:'#64748b',sent:'#15803d',failed:'#dc2626'}[t.send_status] || '#64748b');
      const claimUrl = t.token_value ? `${BASE_URL}/claim/${encodeURIComponent(t.token_value)}` : '';
      const message = `Hi ${t.name}! Your personal PROM invitation: ${claimUrl}`;
      const wa = phone && claimUrl ? `https://wa.me/${encodeURIComponent(phone)}?text=${encodeURIComponent(message)}` : '';
      const sendAction = t.claimed_at ? '<span>Already claimed</span>' : wa
        ? `<a class="send" target="_blank" rel="noopener" href="${wa}">Open WhatsApp</a>`
        : '<span class="muted">Missing / invalid phone</span>';
      const statusAction = t.claimed_at ? '' : `<form method="POST" action="/admin/send-center/${t.id}/status" class="inline"><button name="status" value="sent" class="sent">Mark Sent</button><button name="status" value="failed" class="failed">Mark Failed</button><button name="status" value="pending" class="reset">Reset</button></form>`;
      return `<tr><td>${t.id}</td><td>${escapeHtml(t.name)}</td><td>${escapeHtml(t.guest_of)}</td><td>${escapeHtml(phone || t.phone || '—')}</td><td><span style="color:${statusColor};font-weight:bold">${status}</span></td><td>${sendAction}<br>${statusAction}</td></tr>`;
    }).join('');
    res.send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WhatsApp Send Center</title>
      <style>*{box-sizing:border-box;font-family:Arial}body{margin:0;background:#f1f5f9;color:#111827;padding:22px}.card{max-width:1200px;margin:auto;background:white;padding:24px;border-radius:16px;box-shadow:0 8px 30px #0001}.stats{display:flex;gap:12px;flex-wrap:wrap;margin:18px 0}.stat{padding:13px 18px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px}.wrap{overflow:auto}table{border-collapse:collapse;width:100%;min-width:850px}td,th{padding:12px;border-bottom:1px solid #e5e7eb;text-align:left}th{background:#f8fafc}.send{display:inline-block;background:#16a34a;color:white;text-decoration:none;padding:9px 12px;border-radius:8px;margin-bottom:8px}.inline{display:flex;gap:5px;flex-wrap:wrap}.inline button{border:0;padding:7px 9px;border-radius:6px;cursor:pointer;color:white}.sent{background:#15803d}.failed{background:#dc2626}.reset{background:#64748b}.muted{color:#dc2626}a.back{display:inline-block;margin-bottom:15px}</style></head><body><main class="card">
      <a class="back" href="/admin">← Back to Admin</a><h1>WhatsApp Send Center</h1>
      <p>Open WhatsApp with the guest's personal claim link. After sending the message in WhatsApp, return here and mark it Sent. Opening WhatsApp alone does not count as sent.</p>
      <div class="stats"><div class="stat"><b>${rows.length}</b> Total tickets</div><div class="stat"><b>${counts.pending}</b> Pending</div><div class="stat"><b>${counts.sent}</b> Sent</div><div class="stat"><b>${counts.failed}</b> Failed</div><div class="stat"><b>${counts.claimed}</b> Claimed</div></div>
      <div class="wrap"><table><thead><tr><th>ID</th><th>Guest</th><th>Senior</th><th>WhatsApp</th><th>Status</th><th>Actions</th></tr></thead><tbody>${tr || '<tr><td colspan="6">No tickets yet.</td></tr>'}</tbody></table></div>
      <p><a href="/admin/tickets">Manage tickets / Reissue claim links</a> · <a href="/attendance">Attendance</a></p>
      <small>WhatsApp sending is manual through WhatsApp Web/app. No message is sent automatically by this dashboard.</small>
      </main></body></html>`);
  } catch (e) { next(e); }
});

router.post('/admin/send-center/:id/status', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const status = String(req.body.status || '');
    if (!Number.isInteger(id) || id < 1 || !['pending','sent','failed'].includes(status)) return res.status(400).send('Invalid ticket or status.');
    await db.query(`INSERT INTO ticket_message_status(ticket_id,status,sent_at,updated_at)
      VALUES($1,$2,CASE WHEN $2='sent' THEN now() ELSE NULL END,now())
      ON CONFLICT(ticket_id) DO UPDATE SET status=EXCLUDED.status,
      sent_at=CASE WHEN EXCLUDED.status='sent' THEN now() ELSE NULL END,updated_at=now()`, [id,status]);
    res.redirect('/admin/send-center');
  } catch (e) { next(e); }
});


router.post('/admin/add', async (req,res,next)=>{ try {
 const name=String(req.body.name||'').trim(), guestOf=String(req.body.guest_of||'').trim(), phone=String(req.body.phone||'').trim();
 const normalizedPhone=normalizeEgyptianPhone(phone);
 if(!name||!guestOf) return res.status(400).send('Guest name and Senior name are required.');
 if(phone&&!normalizedPhone) return res.status(400).send("Invalid Egyptian mobile number. <a href='/admin'>Back</a>");
 const ticketCode=uuidv4();
 const result=await db.query(`INSERT INTO tickets(name,guest_of,phone,normalized_phone,ticket_code,max_scans) VALUES($1,$2,$3,$4,$5,1) RETURNING id`,[name,guestOf,phone||null,normalizedPhone,ticketCode]);
 const claimToken=await issueClaimLink(result.rows[0].id);
 res.send(`<h2>Ticket created</h2><p>Send this one-time claim link to the guest:</p><p><a href="${BASE_URL}/claim/${claimToken}">${BASE_URL}/claim/${claimToken}</a></p><a href="/admin">Back to Admin</a>`);
 } catch(e){ if(e.code==='23505') return res.status(409).send("This mobile number is already registered. <a href='/attendance'>Review tickets</a>"); next(e); }});

router.get('/ticket/:ticketCode/download',async(req,res,next)=>{try{const r=await db.query('SELECT id FROM tickets WHERE ticket_code=$1',[req.params.ticketCode]);if(!r.rowCount)return res.status(404).send('Ticket not found');const png=await QRCode.toBuffer(`${BASE_URL}/verify/${req.params.ticketCode}`,{type:'png',width:800,margin:2});res.setHeader('Content-Disposition',`attachment; filename="PROM-Ticket-${req.params.ticketCode}.png"`);res.type('png').send(png);}catch(e){next(e);}});

router.get('/admin/tickets',async(req,res,next)=>{try{const {rows}=await db.query(`SELECT t.id,t.name,t.guest_of,t.phone,t.ticket_code,t.created_at,tc.claimed_at,tc.revoked_at FROM tickets t LEFT JOIN ticket_claims tc ON tc.ticket_id=t.id ORDER BY t.id DESC`);const html=rows.map(t=>`<tr><td>${t.id}</td><td>${escapeHtml(t.name)}</td><td>${escapeHtml(t.guest_of)}</td><td>${escapeHtml(t.phone||'—')}</td><td>${t.claimed_at?'Claimed':'Not claimed'}</td><td><form method="POST" action="/admin/reissue/${t.id}"><button>Reissue claim link</button></form> <a href="/ticket/${encodeURIComponent(t.ticket_code)}/download">Download QR</a></td></tr>`).join('');res.send(`<!doctype html><html><meta name="viewport" content="width=device-width"><title>All Tickets</title><body style="font-family:Arial;padding:24px"><h1>All Tickets</h1><p>Reissue invalidates the previous claim link but keeps the QR.</p><table border="1" cellpadding="9"><tr><th>ID</th><th>Guest</th><th>Senior</th><th>Phone</th><th>Claim</th><th>Actions</th></tr>${html||'<tr><td colspan="6">No tickets</td></tr>'}</table><p><a href="/admin">Admin</a> · <a href="/attendance">Attendance</a></p></body></html>`);}catch(e){next(e);}});

router.get('/claim/:token',async(req,res,next)=>{try{const {rows}=await db.query(`SELECT tc.*,t.name FROM ticket_claims tc JOIN tickets t ON t.id=tc.ticket_id WHERE tc.token_hash=$1 AND tc.revoked_at IS NULL`,[hashClaimToken(req.params.token)]);const c=rows[0];if(!c)return res.status(404).send('This invitation link is invalid or has been replaced.');if(c.claimed_at)return res.status(410).send('<h1>Ticket Already Claimed</h1><p>Contact the event organizer if you lost it.</p>');res.send(`<!doctype html><html><meta name="viewport" content="width=device-width"><body style="font-family:Arial;text-align:center;padding:50px"><h1>EVENT TOGO</h1><h2>Your PROM Ticket</h2><p>Hello ${escapeHtml(c.name)}. Press below to claim your personal ticket.</p><form method="POST"><button>Claim My Ticket</button></form></body></html>`);}catch(e){next(e);}});

router.post('/claim/:token',async(req,res,next)=>{const client=await db.connect();try{await client.query('BEGIN');const q=await client.query(`UPDATE ticket_claims SET claimed_at=now() WHERE token_hash=$1 AND claimed_at IS NULL AND revoked_at IS NULL RETURNING ticket_id`,[hashClaimToken(req.params.token)]);if(!q.rowCount){await client.query('ROLLBACK');return res.status(410).send('This invitation link has already been claimed or is no longer valid.');}const t=(await client.query('SELECT * FROM tickets WHERE id=$1',[q.rows[0].ticket_id])).rows[0];await client.query('COMMIT');const qr=await QRCode.toDataURL(`${BASE_URL}/verify/${t.ticket_code}`);res.send(`<!doctype html><html><meta name="viewport" content="width=device-width"><body style="font-family:Arial;text-align:center;padding:24px"><h1>EVENT TOGO</h1><h2>Your Ticket</h2><p>Guest: ${escapeHtml(t.name)}</p><p>Guest Of: ${escapeHtml(t.guest_of)}</p><img src="${qr}" style="width:250px;max-width:90%"><p><a href="/ticket/${encodeURIComponent(t.ticket_code)}/download">Download Ticket</a></p><p>Show this QR at the event entrance.</p></body></html>`);}catch(e){await client.query('ROLLBACK');next(e);}finally{client.release();}});

router.post('/admin/reissue/:id',async(req,res,next)=>{try{const r=await db.query('SELECT id,name FROM tickets WHERE id=$1',[Number(req.params.id)]);if(!r.rowCount)return res.status(404).send('Ticket not found');const token=await issueClaimLink(r.rows[0].id);res.send(`<h2>New claim link generated for ${escapeHtml(r.rows[0].name)}</h2><p>Old link invalidated; QR unchanged.</p><a href="${BASE_URL}/claim/${token}">${BASE_URL}/claim/${token}</a><p><a href="/admin/tickets">Back</a></p>`);}catch(e){next(e);}});

router.post('/admin/edit/:id',async(req,res,next)=>{try{await db.query('UPDATE tickets SET name=$1,guest_of=$2 WHERE id=$3',[req.body.name,req.body.guest_of,Number(req.params.id)]);res.redirect('/attendance');}catch(e){next(e);}});
router.get('/admin/edit/:id',async(req,res,next)=>{try{const r=await db.query('SELECT * FROM tickets WHERE id=$1',[Number(req.params.id)]);const t=r.rows[0];if(!t)return res.status(404).send('Ticket not found');res.send(`<h1>Edit Ticket</h1><form method="POST"><label>Guest Name <input name="name" value="${escapeHtml(t.name)}" required></label><br><label>Guest Of <input name="guest_of" value="${escapeHtml(t.guest_of)}" required></label><br><button>Save</button></form>`);}catch(e){next(e);}});
router.post('/admin/delete/:id',async(req,res,next)=>{try{await db.query('DELETE FROM tickets WHERE id=$1',[Number(req.params.id)]);res.redirect('/attendance');}catch(e){next(e);}});

router.get('/verify/:ticketCode',async(req,res,next)=>{try{const r=await db.query('SELECT * FROM tickets WHERE ticket_code=$1',[req.params.ticketCode]);const t=r.rows[0];const page=(h,m,d='',color='#22c55e')=>`<!doctype html><html><meta name="viewport" content="width=device-width"><body style="font-family:Arial;text-align:center;padding:35px"><h1 style="color:${color}">${h}</h1><p>${m}</p>${d}<p>Developed By George Hemaia · EVENT TOGO</p></body></html>`;if(!t)return res.status(404).send(page('Invalid Ticket','This ticket does not exist.','','#ef4444'));const client=await db.connect();let scan;try{await client.query('BEGIN');await client.query('SELECT id FROM tickets WHERE id=$1 FOR UPDATE',[t.id]);const c=Number((await client.query('SELECT COUNT(*)::int AS count FROM ticket_scans WHERE ticket_id=$1',[t.id])).rows[0].count);if(c>=Number(t.max_scans||6)){scan={accepted:false,count:c};}else{scan={accepted:true,count:c+1};await client.query('INSERT INTO ticket_scans(ticket_id,guest_number,scanned_at) VALUES($1,$2,now())',[t.id,c+1]);}await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}const details=`<p>QR Owner: ${escapeHtml(t.name)}</p><p>Senior: ${escapeHtml(t.guest_of)}</p>${t.category?`<p>Category: ${t.category}</p><p>Guest Number: ${t.group_guest_number}/${t.category}</p>`:`<p>Guest Number: ${scan.count}/${t.max_scans}</p>`}`;if(!scan.accepted)return res.send(page('Already Used',t.category?'This Guest QR code has already been used.':`This QR has reached its ${t.max_scans} scans limit.`,details,'#dc2626'));return res.send(page('Valid Ticket',t.category?`Guest #${t.group_guest_number} checked in successfully!`:`Guest #${scan.count} checked in successfully!`,details));}catch(e){next(e);}});
module.exports=router;
