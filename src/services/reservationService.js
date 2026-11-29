// src/services/reservationService.js
const db = require('../config/database');

async function holdSeats({ userId, workshopId, seatCount }) {
  const client = await db.getClient();

  try {
    // Begin transaction
    await client.query('BEGIN');

    // 1. Lock the workshop row immediately so concurrent transactions queue up
    const workshopResult = await client.query(
      `SELECT id, title, available_seats 
       FROM workshops 
       WHERE id = $1 
       FOR UPDATE`,
      [workshopId]
    );

    if (workshopResult.rows.length === 0) {
      throw new Error('WORKSHOP_NOT_FOUND');
    }

    const workshop = workshopResult.rows[0];

    // 2. CRITICAL: Check available seats AFTER securing the lock
    if (workshop.available_seats < seatCount) {
      throw new Error('INSUFFICIENT_SEATS');
    }

    // 3. Decrement available seats
    await client.query(
      `UPDATE workshops 
       SET available_seats = available_seats - $1 
       WHERE id = $2`,
      [seatCount, workshopId]
    );

    // 4. Calculate expiration time (10 minutes from now)
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    // 5. Create the HELD reservation
    const reservationResult = await client.query(
      `INSERT INTO reservations (user_id, workshop_id, seat_count, status, expires_at)
       VALUES ($1, $2, $3, 'HELD', $4)
       RETURNING id, status, expires_at, created_at`,
      [userId, workshopId, seatCount, expiresAt]
    );

    await client.query('COMMIT');
    return reservationResult.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Confirms a HELD reservation (simulating successful payment)
 */
async function confirmReservation(reservationId) {
  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // 1. Fetch reservation
    const resResult = await client.query(
      `SELECT id, workshop_id, seat_count, status, expires_at 
       FROM reservations 
       WHERE id = $1 
       FOR UPDATE`,
      [reservationId]
    );

    if (resResult.rows.length === 0) {
      throw new Error('RESERVATION_NOT_FOUND');
    }

    const reservation = resResult.rows[0];

    // 2. Validate status and expiration
    if (reservation.status !== 'HELD') {
      throw new Error(`RESERVATION_ALREADY_${reservation.status}`);
    }

    if (new Date() > new Date(reservation.expires_at)) {
      throw new Error('RESERVATION_EXPIRED');
    }

    // 3. Update status to CONFIRMED
    await client.query(
      `UPDATE reservations SET status = 'CONFIRMED' WHERE id = $1`,
      [reservationId]
    );

    await client.query('COMMIT');
    return { reservationId, status: 'CONFIRMED' };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Cancels a reservation and restores available seats to the workshop
 */
async function cancelReservation(reservationId) {
  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    const resResult = await client.query(
      `SELECT id, workshop_id, seat_count, status 
       FROM reservations 
       WHERE id = $1 
       FOR UPDATE`,
      [reservationId]
    );

    if (resResult.rows.length === 0) {
      throw new Error('RESERVATION_NOT_FOUND');
    }

    const reservation = resResult.rows[0];

    if (reservation.status === 'CONFIRMED' || reservation.status === 'CANCELLED') {
      throw new Error(`CANNOT_CANCEL_${reservation.status}`);
    }

    // If it was still HELD, restore the seats back to the workshop inventory
    if (reservation.status === 'HELD') {
      await client.query(
        `UPDATE workshops SET available_seats = available_seats + $1 WHERE id = $2`,
        [reservation.seat_count, reservation.workshop_id]
      );
    }

    await client.query(
      `UPDATE reservations SET status = 'CANCELLED' WHERE id = $1`,
      [reservationId]
    );

    await client.query('COMMIT');
    return { reservationId, status: 'CANCELLED' };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { holdSeats, confirmReservation, cancelReservation };