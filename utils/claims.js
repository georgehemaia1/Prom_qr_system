const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const db = require('../database/db');
function hashClaimToken(token) { return crypto.createHash('sha256').update(token).digest('hex'); }
async function issueClaimLink(ticketId, client = db) {
  const token = `${uuidv4()}${uuidv4().replace(/-/g, '')}`;
  const tokenHash = hashClaimToken(token);
  await client.query(`INSERT INTO ticket_claims (ticket_id, token_hash, token_value, created_at, claimed_at, revoked_at)
    VALUES ($1,$2,$3,now(),NULL,NULL) ON CONFLICT(ticket_id) DO UPDATE SET token_hash=EXCLUDED.token_hash,
    token_value=EXCLUDED.token_value, created_at=now(), claimed_at=NULL, revoked_at=NULL`, [ticketId, tokenHash, token]);
  return token;
}
module.exports = { hashClaimToken, issueClaimLink };
