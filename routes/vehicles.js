const express = require('express');
const router = express.Router();
const db = require('../config/db');

// GET all vehicles grouped by name (customer UI) -- sp_get_vehicle_catalog()
router.get("/", (req, res) => {
  db.query("CALL sp_get_vehicle_catalog()", (err, results) => {
    if (err) return res.status(500).json(err);
    res.json(results[0]);
  });
});


// GET all individual vehicles (admin table) -- sp_get_vehicle_inventory()
router.get("/all", (req, res) => {
  db.query("CALL sp_get_vehicle_inventory()", (err, results) => {
    if (err) return res.status(500).json(err);
    res.json(results[0]);
  });
});


// PUT make vehicle available (admin action)
router.put("/make-available/:id", (req, res) => {
  const vehicleId = req.params.id;

  db.query(
    "UPDATE vehicles SET status = 'Available' WHERE id = ?",
    [vehicleId],
    (err) => {
      if (err) return res.status(500).json(err);
      res.json({ message: 'Vehicle is now available' });
    }
  );
});


module.exports = router;
