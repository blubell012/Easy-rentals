function query(db, sql, params = []) {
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

function toMysqlDateTime(date) {
    const pad = (value) => value.toString().padStart(2, '0');

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

async function getBookingQuote(db, bookingDetails) {
    const {
        vehicle_name, pickup_datetime, drop_datetime
    } = bookingDetails;

    if (!pickup_datetime || !drop_datetime) {
        const error = new Error("Invalid dates");
        error.status = 400;
        throw error;
    }

    const start = new Date(pickup_datetime);
    const end = new Date(drop_datetime);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        const error = new Error("Invalid pickup or drop time");
        error.status = 400;
        throw error;
    }

    if (end <= start) {
        const error = new Error("Drop time must be after pickup time");
        error.status = 400;
        throw error;
    }

    const hours = Math.ceil((end - start) / (1000 * 60 * 60));
    if (hours < 24) {
        const error = new Error("Minimum booking is 24 hours");
        error.status = 400;
        throw error;
    }

    const pickupDateTimeForDb = toMysqlDateTime(start);
    const dropDateTimeForDb = toMysqlDateTime(end);

    const vehicles = await query(
        db,
        "SELECT * FROM vehicles WHERE vehicle_name = ? AND status = 'Available' LIMIT 1",
        [vehicle_name]
    );

    if (!vehicles.length) {
        const error = new Error("No available vehicle of this type");
        error.status = 404;
        throw error;
    }

    const vehicle = vehicles[0];
    const functionRows = await query(
        db,
        `SELECT 
            fn_rental_duration_hours(?, ?) AS calculated_hours,
            fn_estimated_cost(?, ?, ?) AS calculated_cost`,
        [pickupDateTimeForDb, dropDateTimeForDb, vehicle.id, pickupDateTimeForDb, dropDateTimeForDb]
    );
    const total_cost = Number(functionRows[0].calculated_cost);

    return {
        hours: Number(functionRows[0].calculated_hours || hours),
        pickupDateTimeForDb,
        dropDateTimeForDb,
        total_cost,
        vehicle
    };
}

async function createBooking(db, bookingDetails, paymentStatus = 'Paid') {
    const {
        first_name, last_name, age, phone,
        address, license_number
    } = bookingDetails;

    if (!age || age < 18) {
        const error = new Error("Customer must be at least 18");
        error.status = 400;
        throw error;
    }

    if (!/^\d{10}$/.test(phone)) {
        const error = new Error("Phone must be 10 digits");
        error.status = 400;
        throw error;
    }

    const quote = await getBookingQuote(db, bookingDetails);
    const { hours, pickupDateTimeForDb, dropDateTimeForDb, total_cost, vehicle } = quote;

    const customerRows = await query(
        db,
        "SELECT id FROM customers WHERE license_number = ? OR phone = ? LIMIT 1",
        [license_number, phone]
    );

    let customerId;

    if (customerRows.length > 0) {
        customerId = customerRows[0].id;
        await query(
            db,
            `UPDATE customers
             SET first_name = ?, last_name = ?, age = ?, phone = ?, address = ?, license_number = ?
             WHERE id = ?`,
            [first_name, last_name, age, phone, address, license_number, customerId]
        );
    } else {
        const customerResult = await query(
            db,
            `INSERT INTO customers
             (first_name, last_name, age, phone, address, license_number)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [first_name, last_name, age, phone, address, license_number]
        );

        customerId = customerResult.insertId;
    }

    const rentalResult = await query(
        db,
        `INSERT INTO rentals
         (customer_id, vehicle_id, first_name, last_name, age, customer_phone, address, license_number,
         pickup_datetime, drop_datetime, total_hours, total_cost, payment_status, rental_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`,
        [customerId, vehicle.id, first_name, last_name, age, phone, address, license_number,
            pickupDateTimeForDb, dropDateTimeForDb, hours, total_cost, paymentStatus]
    );

    await query(
        db,
        "UPDATE vehicles SET status = 'Rented' WHERE id = ?",
        [vehicle.id]
    );

    const paymentResult = await query(
        db,
        "INSERT INTO payments (rental_id, amount, status) VALUES (?, ?, ?)",
        [rentalResult.insertId, total_cost, paymentStatus]
    );

    return {
        rental_id: rentalResult.insertId,
        receipt_number: "ER-" + rentalResult.insertId.toString().padStart(5, "0"),
        total_cost,
        total_hours: hours,
        vehicle_id: vehicle.id,
        vehicle_registration: vehicle.registration_number,
        payment_record_id: paymentResult.insertId
    };
}

module.exports = {
    createBooking,
    getBookingQuote,
    toMysqlDateTime
};
