const express = require("express");
const crypto = require("crypto");
const https = require("https");
const router = express.Router();
const db = require('../config/db');
const { createBooking, getBookingQuote } = require('../services/bookingService');

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "";
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "";
const RAZORPAY_API_HOST = "api.razorpay.com";

function query(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.query(sql, params, (err, results) => {
      if (err) {
        reject(err);
        return;
      }

      resolve(results);
    });
  });
}

function requireRazorpayKeys(res) {
  if (RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET) {
    return true;
  }

  res.status(500).json({
    error: "Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET before starting the server."
  });
  return false;
}

function createRazorpayOrder(orderPayload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(orderPayload);

    const request = https.request({
      hostname: RAZORPAY_API_HOST,
      path: "/v1/orders",
      method: "POST",
      headers: {
        ...getRazorpayHeaders(body)
      }
    }, (response) => {
      let raw = "";

      response.on("data", (chunk) => {
        raw += chunk;
      });

      response.on("end", () => {
        let parsed;

        try {
          parsed = JSON.parse(raw);
        } catch (err) {
          reject(new Error("Failed to parse Razorpay response"));
          return;
        }

        if (response.statusCode >= 400) {
          const error = new Error(parsed.error?.description || parsed.error?.reason || "Unable to create Razorpay order");
          error.status = response.statusCode;
          reject(error);
          return;
        }

        resolve(parsed);
      });
    });

    request.on("error", reject);
    request.write(body);
    request.end();
  });
}

function getRazorpayHeaders(body = "") {
  const auth = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString("base64");
  const headers = {
    "Authorization": `Basic ${auth}`
  };

  if (body) {
    headers["Content-Type"] = "application/json";
    headers["Content-Length"] = Buffer.byteLength(body);
  }

  return headers;
}

function fetchRazorpayPayment(paymentId) {
  return new Promise((resolve, reject) => {
    const request = https.request({
      hostname: RAZORPAY_API_HOST,
      path: `/v1/payments/${paymentId}`,
      method: "GET",
      headers: getRazorpayHeaders()
    }, (response) => {
      let raw = "";

      response.on("data", (chunk) => {
        raw += chunk;
      });

      response.on("end", () => {
        let parsed;

        try {
          parsed = JSON.parse(raw);
        } catch (err) {
          reject(new Error("Failed to parse Razorpay payment response"));
          return;
        }

        if (response.statusCode >= 400) {
          const error = new Error(parsed.error?.description || "Unable to fetch Razorpay payment");
          error.status = response.statusCode;
          reject(error);
          return;
        }

        resolve(parsed);
      });
    });

    request.on("error", reject);
    request.end();
  });
}

// stored procedure sp_get_payments_report()
router.get("/", async (req, res) => {
  try {
    const results = await query("CALL sp_get_payments_report()");
    res.json(results[0]);
  } catch (err) {
    res.status(500).json({ error: err.sqlMessage || err.message || "Database error" });
  }
});

router.post("/create-order", async (req, res) => {
  if (!requireRazorpayKeys(res)) return;

  const booking = req.body.booking;

  if (!booking) {
    return res.status(400).json({ error: "Booking details are required" });
  }

  try {
    const quote = await getBookingQuote(db, booking);

    const receipt = `rcpt_${Date.now()}`;
    const order = await createRazorpayOrder({
      amount: Math.round(quote.total_cost * 100),
      currency: "INR",
      receipt,
      notes: {
        vehicle_name: booking.vehicle_name
      }
    });

    res.json({
      key: RAZORPAY_KEY_ID,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency
    });
  } catch (err) {
    console.error("Create order error:", err);
    res.status(err.status || 500).json({
      error: err.message || "Unable to create Razorpay order"
    });
  }
});

router.post("/verify-booking", async (req, res) => {
  if (!requireRazorpayKeys(res)) return;

  const {
    razorpay_payment_id,
    razorpay_order_id,
    razorpay_signature,
    booking
  } = req.body;

  if (!razorpay_payment_id || !razorpay_order_id || !razorpay_signature) {
    return res.status(400).json({ error: "Missing Razorpay payment details" });
  }

  if (!booking) {
    return res.status(400).json({ error: "Booking details are required" });
  }

  const expectedSignature = crypto
    .createHmac("sha256", RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  if (expectedSignature !== razorpay_signature) {
    return res.status(400).json({ error: "Payment signature verification failed" });
  }

  try {
    const payment = await fetchRazorpayPayment(razorpay_payment_id);

    if (payment.status !== "captured") {
      return res.status(400).json({
        error: `Payment is not captured yet. Current Razorpay status: ${payment.status}`
      });
    }

    const savedBooking = await createBooking(db, booking, 'Paid');
    res.json({
      message: "Payment verified and booking confirmed",
      rental_id: savedBooking.rental_id,
      receipt_number: savedBooking.receipt_number,
      total_cost: savedBooking.total_cost,
      total_hours: savedBooking.total_hours,
      vehicle_registration: savedBooking.vehicle_registration,
      payment_record_id: savedBooking.payment_record_id,
      payment_id: razorpay_payment_id,
      payment_method: payment.method || "Razorpay"
    });
  } catch (err) {
    console.error("Verify booking error:", err);
    res.status(err.status || 500).json({
      error: err.sqlMessage || err.message || "Unable to confirm booking after payment"
    });
  }
});

module.exports = router;


