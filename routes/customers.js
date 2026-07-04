const express = require('express');
const router = express.Router();
const db = require('../config/db');

// GET all customers -- stored procedure sp_get_customers_list()
router.get('/', (req, res) => {
    db.query('CALL sp_get_customers_list()', (err, results) => {
        if (err) return res.status(500).json(err);
        res.json(results[0]);
    });
});

// ADD customer
router.post('/', (req, res) => {
    const { first_name, last_name, age, phone, address, license_number } = req.body;

    if (!first_name || !phone) {
        return res.status(400).json({ error: "Missing required fields" });
    }

    const sql = `
        INSERT INTO customers 
        (first_name, last_name, age, phone, address, license_number)
        VALUES (?, ?, ?, ?, ?, ?)
    `;

    db.query(sql, [first_name, last_name, age, phone, address, license_number], (err, result) => {
        if (err) return res.status(500).json(err);

        res.json({
            message: 'Customer added',
            customer_id: result.insertId
        });
    });
});

module.exports = router;
