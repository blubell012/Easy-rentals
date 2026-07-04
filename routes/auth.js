const express = require('express');
const router = express.Router();
const db = require('../config/db');

router.post('/login', (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ success: false, message: 'Username and password are required' });
    }

    db.query(
        'SELECT id, username FROM users WHERE username = ? AND password = ? LIMIT 1',
        [username, password],
        (err, results) => {
            if (err) return res.status(500).json({ success: false, message: err.sqlMessage || err.message });

            if (results.length > 0) {
                res.json({ success: true, user: results[0] });
            } else {
                res.status(401).json({ success: false, message: 'Invalid username or password' });
            }
        }
    );
});

module.exports = router;
