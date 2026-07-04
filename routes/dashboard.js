const express = require("express");
const router = express.Router();
const db = require('../config/db');

function query(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.query(sql, params, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }

      resolve(rows);
    });
  });
}


//stored procedure sp_get_dashboard_summary()
router.get("/summary", (req, res) => {
  Promise.all([
    query("CALL sp_get_dashboard_summary()"),
    query("SELECT COUNT(*) AS availableVehicles FROM vehicles WHERE status = 'Available'"),
    query(`
      SELECT v.vehicle_name AS mostRentedVehicle
      FROM rentals r
      JOIN vehicles v ON r.vehicle_id = v.id
      GROUP BY v.vehicle_name
      ORDER BY COUNT(r.id) DESC, v.vehicle_name ASC
      LIMIT 1
    `)
  ])
    .then(([summaryRows, availableRows, mostRentedRows]) => {
      const summary = summaryRows[0][0] || {};

      summary.availableVehicles = availableRows[0]?.availableVehicles ?? summary.availableVehicles ?? 0;
      summary.mostRentedVehicle = mostRentedRows[0]?.mostRentedVehicle ?? summary.mostRentedVehicle ?? "None";

      res.json(summary);
    })
    .catch((err) => res.status(500).json(err));
});

module.exports = router;
