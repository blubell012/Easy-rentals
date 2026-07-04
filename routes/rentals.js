const express = require('express');
const router = express.Router();
const db = require('../config/db');
// CREATE rental
router.post('/', async (req, res) => {
    res.status(400).json({
        error: 'Complete Razorpay payment before confirming a booking.'
    });
});


// GET all rentals (admin) --stored procedure sp_get_rentals_report()
router.get('/', (req, res) => {
    db.query('CALL sp_get_rentals_report()', (err, results) => {
        if (err) return res.status(500).json(err);
        res.json(results[0]);
    });
});


// PUT complete rental (mark vehicle returned) -- sp_complete_rental()
router.put('/complete/:id', (req, res) => {
    const rentalId = req.params.id;
    db.query('CALL sp_complete_rental(?)', [rentalId], (err) => {
        if (err) return res.status(500).json(err);
        res.json({ message: 'Rental completed, vehicle is now available' });
    });
});
module.exports = router;
