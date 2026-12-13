WhatsApp Send Center
====================

Open /admin/send-center after signing in to the admin dashboard.

For each ticket with a valid Egyptian mobile number:
1. Click Open WhatsApp. This opens WhatsApp with the guest's personal claim link prefilled.
2. Send the message manually in WhatsApp.
3. Return to the dashboard and click Mark Sent.
4. Use Mark Failed or Reset if needed.

The dashboard does not send messages automatically and cannot detect whether you actually pressed Send in WhatsApp.

The first visit creates the ticket_message_status table and adds ticket_claims.token_value in Neon. For existing unclaimed tickets whose old claim token was stored only as a hash, a new claim link is issued once so it can be sent from the dashboard; this invalidates the old unclaimed link. Newly created tickets store the current token value for the admin send workflow.
