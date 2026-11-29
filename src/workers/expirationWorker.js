// src/workers/expirationWorker.js
const db = require('../config/database');

async function processExpiredReservations() {
  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // 1. Find all expired HELD reservations and lock them
    const expiredRes = await client.query(
      `SELECT id, workshop_id, seat_count 
       FROM reservations 
       WHERE status = 'HELD' AND expires_at < NOW() 
       FOR UPDATE`
    );

    if (expiredRes.rows.length === 0) {
      await client.query('COMMIT');
      return;
    }

    console.log(`🧹 Found ${expiredRes.rows.length} expired reservation(s). Restoring seats...`);

    for (const resItem of expiredRes.rows) {
      // 2. Restore available seats to workshop
      await client.query(
        `UPDATE workshops SET available_seats = available_seats + $1 WHERE id = $2`,
        [resItem.seat_count, resItem.workshop_id]
      );

      // 3. Mark reservation as EXPIRED
      await client.query(
        `UPDATE reservations SET status = 'EXPIRED' WHERE id = $1`,
        [resItem.id]
      );
    }

    await client.query('COMMIT');
    console.log('✨ Expiration sweep completed successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Error processing expired reservations:', err.message);
  } finally {
    client.release();
  }
}

// Run the worker every 60 seconds when started
function startExpirationWorker() {
  setInterval(processExpiredReservations, 60 * 1000);
  console.log('⏰ Expiration background worker initialized (runs every 60s)');
}

module.exports = { startExpirationWorker, processExpiredReservations };