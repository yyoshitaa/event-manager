// src/server.js
const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const { 
  holdSeats, 
  confirmReservation, 
  cancelReservation 
} = require('./services/reservationService');
const db = require('./config/database');

const app = express();
app.use(express.json());
app.use(cors());

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', boutique: 'La Petite Fête is open ✨' });
});

// GET: List all workshops (Serves HTML for browsers, JSON for API clients)
app.get('/api/v1/workshops', async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM workshops ORDER BY starts_at ASC');
    
    // Check if request comes from a browser expecting HTML
    const acceptsHtml = req.headers.accept && req.headers.accept.includes('text/html');
    if (acceptsHtml) {
      return res.sendFile(path.join(__dirname, '../views/workshops.html'));
    }

    // Default to JSON response for API clients
    res.json(result.rows);
  } catch (err) {
    console.error('\n========== WORKSHOPS ERROR ==========');
    console.error('Message:', err.message);
    console.error('Code:', err.code);
    console.error('Detail:', err.detail);
    console.error('Hint:', err.hint);
    console.error('Stack:', err.stack);
    console.error('====================================\n');
    
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET: List only active HELD reservations for the user's cart
app.get('/api/v1/users/:userId/reservations', async (req, res) => {
  try {
    const { userId } = req.params;
    const result = await db.query(
      `SELECT r.id, r.workshop_id, r.seat_count, r.status, r.expires_at, r.created_at,
              w.title, w.price_cents, w.venue_name
       FROM reservations r
       JOIN workshops w ON r.workshop_id = w.id
       WHERE r.user_id = $1 AND r.status = 'HELD'
       ORDER BY r.created_at DESC`,
      [userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching user reservations:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});


 // GET: List confirmed tickets for a user
app.get('/api/v1/users/:userId/tickets', async (req, res) => {
  try {
    const { userId } = req.params;

    const result = await db.query(
      `SELECT r.id, r.workshop_id, r.seat_count, r.status, r.created_at,
              w.title, w.price_cents, w.venue_name, w.starts_at
       FROM reservations r
       JOIN workshops w ON r.workshop_id = w.id
       WHERE r.user_id = $1 AND r.status = 'CONFIRMED'
       ORDER BY r.created_at DESC`,
      [userId]
    );

    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching confirmed tickets:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});


// POST: Hold seats atomically
app.post('/api/v1/workshops/:id/hold', async (req, res) => {
  const workshopId = req.params.id;
  const { userId, seatCount } = req.body;

  if (!userId) {
    return res.status(400).json({ error: 'userId is required' });
  }

  try {
    const reservation = await holdSeats({
      userId,
      workshopId,
      seatCount: seatCount || 1,
    });
    res.status(201).json({
      message: 'Seat successfully held for 10 minutes 🎀',
      reservation,
    });
  } catch (err) {
    if (err.message === 'INSUFFICIENT_SEATS') {
      return res.status(409).json({ error: 'So sorry, fully booked!' });
    }
    if (err.message === 'WORKSHOP_NOT_FOUND') {
      return res.status(404).json({ error: 'Workshop not found' });
    }
    res.status(500).json({ error: err.message });
  }
});

// POST: Confirm a reservation hold (Payment simulation)
app.post('/api/v1/reservations/:id/confirm', async (req, res) => {
  try {
    const result = await confirmReservation(req.params.id);
    res.json({ message: 'Reservation successfully confirmed! 🌸', result });
  } catch (err) {
    if (err.message === 'RESERVATION_NOT_FOUND') return res.status(404).json({ error: 'Reservation not found' });
    if (err.message === 'RESERVATION_EXPIRED') return res.status(400).json({ error: 'Hold has expired' });
    res.status(400).json({ error: err.message });
  }
});

// POST: Cancel a reservation
app.post('/api/v1/reservations/:id/cancel', async (req, res) => {
  try {
    const result = await cancelReservation(req.params.id);
    res.json({ message: 'Reservation cancelled, seats restored 🎀', result });
  } catch (err) {
    if (err.message === 'RESERVATION_NOT_FOUND') return res.status(404).json({ error: 'Reservation not found' });
    res.status(400).json({ error: err.message });
  }
});

const { startExpirationWorker } = require('./workers/expirationWorker');

// Start background worker on server boot
startExpirationWorker();

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🌸 La Petite Fête backend running on port ${PORT}`);
});