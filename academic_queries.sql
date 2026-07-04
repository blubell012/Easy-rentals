USE rental_system;

/* BASIC QUERIES */

-- 1. View all customers
SELECT * FROM customers ORDER BY id;

-- 2. View all vehicles
SELECT * FROM vehicles ORDER BY id;

-- 3. Show only available vehicles
SELECT id, vehicle_name, registration_number, price_per_hour
FROM vehicles
WHERE status = 'Available'
ORDER BY id;

-- 4. Show only rented vehicles
SELECT id, vehicle_name, registration_number, status
FROM vehicles
WHERE status = 'Rented'
ORDER BY id;

-- 5. Show all paid payments
SELECT id, rental_id, amount, status
FROM payments
WHERE status = 'Paid'
ORDER BY id DESC;

-- 6. Show active rentals
SELECT id, customer_id, vehicle_id, rental_status
FROM rentals
WHERE rental_status = 'Active'
ORDER BY id DESC;

-- 7. Count vehicles by status
SELECT status, COUNT(*) AS total_vehicles
FROM vehicles
GROUP BY status;


/* COMPLEX QUERIES */

-- 1. Customer-wise rental history with vehicle details
SELECT
    c.id AS customer_id,
    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    v.vehicle_name,
    v.registration_number,
    r.pickup_datetime,
    r.drop_datetime,
    r.total_cost,
    r.rental_status
FROM customers c
JOIN rentals r ON c.id = r.customer_id
JOIN vehicles v ON r.vehicle_id = v.id
ORDER BY c.id, r.id;

-- 2. Vehicle-wise revenue report
SELECT
    v.vehicle_name,
    COUNT(r.id) AS total_bookings,
    COALESCE(SUM(r.total_cost), 0) AS total_revenue
FROM vehicles v
LEFT JOIN rentals r ON v.id = r.vehicle_id AND r.payment_status = 'Paid'
GROUP BY v.vehicle_name
ORDER BY total_revenue DESC;

-- 3. Top customers by spending
SELECT
    c.id AS customer_id,
    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    COUNT(r.id) AS total_rentals,
    COALESCE(SUM(r.total_cost), 0) AS total_spent
FROM customers c
LEFT JOIN rentals r ON c.id = r.customer_id
GROUP BY c.id, c.first_name, c.last_name
ORDER BY total_spent DESC;

-- 4. Month-wise rental and revenue summary
SELECT
    DATE_FORMAT(pickup_datetime, '%Y-%m') AS booking_month,
    COUNT(id) AS total_bookings,
    COALESCE(SUM(total_cost), 0) AS total_revenue
FROM rentals
WHERE payment_status = 'Paid'
GROUP BY DATE_FORMAT(pickup_datetime, '%Y-%m')
ORDER BY booking_month;


/* SUPPORT TABLES FOR TRIGGERS */

CREATE TABLE IF NOT EXISTS rental_activity_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    rental_id INT,
    action_type VARCHAR(50),
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payment_activity_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    payment_id INT,
    rental_id INT,
    old_status VARCHAR(20),
    new_status VARCHAR(20),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);


/* FUNCTIONS */
/* deterministic function always returns the same output for the same input.*/

DROP FUNCTION IF EXISTS fn_rental_duration_hours;
DROP FUNCTION IF EXISTS fn_estimated_cost;
DROP FUNCTION IF EXISTS fn_customer_full_name;
DROP FUNCTION IF EXISTS fn_vehicle_availability;

DELIMITER //

CREATE FUNCTION fn_rental_duration_hours(
    p_pickup DATETIME,
    p_drop DATETIME
)
RETURNS INT
DETERMINISTIC
BEGIN
    RETURN TIMESTAMPDIFF(HOUR, p_pickup, p_drop);
END //

CREATE FUNCTION fn_estimated_cost(
    p_vehicle_id INT,
    p_pickup DATETIME,
    p_drop DATETIME
)
RETURNS DECIMAL(10,2)
DETERMINISTIC
BEGIN
    DECLARE v_price DECIMAL(10,2);
    DECLARE v_hours INT;

    SELECT price_per_hour INTO v_price
    FROM vehicles
    WHERE id = p_vehicle_id;

    SET v_hours = TIMESTAMPDIFF(HOUR, p_pickup, p_drop);

    RETURN v_price * v_hours;
END //

CREATE FUNCTION fn_customer_full_name(
    p_customer_id INT
)
RETURNS VARCHAR(120)
DETERMINISTIC
BEGIN
    DECLARE v_name VARCHAR(120);

    SELECT CONCAT(first_name, ' ', last_name)
    INTO v_name
    FROM customers
    WHERE id = p_customer_id;

    RETURN v_name;
END //

CREATE FUNCTION fn_vehicle_availability(
    p_vehicle_id INT
)
RETURNS VARCHAR(20)
DETERMINISTIC
BEGIN
    DECLARE v_status VARCHAR(20);

    SELECT status INTO v_status
    FROM vehicles
    WHERE id = p_vehicle_id;

    RETURN v_status;
END //

DELIMITER ;


/* STORED PROCEDURES */

DROP PROCEDURE IF EXISTS sp_get_customers_list;
DROP PROCEDURE IF EXISTS sp_get_dashboard_summary;
DROP PROCEDURE IF EXISTS sp_get_payments_report;
DROP PROCEDURE IF EXISTS sp_get_rentals_report;
DROP PROCEDURE IF EXISTS sp_get_vehicle_catalog;
DROP PROCEDURE IF EXISTS sp_get_vehicle_inventory;
DROP PROCEDURE IF EXISTS sp_complete_rental;

DELIMITER //

CREATE PROCEDURE sp_get_customers_list()
BEGIN
    SELECT *
    FROM customers
    ORDER BY id;
END //

CREATE PROCEDURE sp_get_dashboard_summary()
BEGIN
    SELECT
        (SELECT COUNT(*) FROM customers) AS customers,
        (SELECT COUNT(*) FROM vehicles) AS vehicles,
        (SELECT COUNT(*) FROM rentals) AS rentals,
        (SELECT COUNT(*) FROM rentals WHERE rental_status IN ('Pending', 'Booked', 'Active')) AS activeRentals,
        (SELECT COUNT(*) FROM vehicles WHERE status = 'Available') AS availableVehicles,
        (
            SELECT vehicle_name
            FROM (
                SELECT v.vehicle_name, COUNT(r.id) AS total_bookings
                FROM rentals r
                JOIN vehicles v ON r.vehicle_id = v.id
                GROUP BY v.vehicle_name
                ORDER BY total_bookings DESC, v.vehicle_name ASC
                LIMIT 1
            ) AS most_rented
        ) AS mostRentedVehicle;
END //

CREATE PROCEDURE sp_get_payments_report()
BEGIN
    SELECT
        p.id,
        p.rental_id,
        r.first_name,
        r.last_name,
        fn_customer_full_name(r.customer_id) AS customer_name,
        r.customer_phone,
        v.vehicle_name,
        p.amount,
        p.status
    FROM payments p
    JOIN rentals r ON p.rental_id = r.id
    JOIN vehicles v ON r.vehicle_id = v.id
    ORDER BY p.id DESC;
END //


CREATE PROCEDURE sp_get_rentals_report()
BEGIN
    SELECT
        r.id,
        r.customer_id,
        r.vehicle_id,
        r.first_name,
        r.last_name,
        fn_customer_full_name(r.customer_id) AS customer_name,
        v.vehicle_name,
        v.registration_number,
        r.pickup_datetime,
        r.drop_datetime,
        fn_rental_duration_hours(r.pickup_datetime, r.drop_datetime) AS total_hours,
        r.total_cost,
        r.payment_status,
        r.rental_status
    FROM rentals r
    JOIN vehicles v ON r.vehicle_id = v.id
    ORDER BY r.id DESC;
END //


CREATE PROCEDURE sp_get_vehicle_catalog()
BEGIN
    SELECT
        vehicle_name AS name,
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'Available' THEN 1 ELSE 0 END) AS available,
        MIN(price_per_hour) AS price_per_hour,
        MIN(image_url) AS image
    FROM vehicles
    GROUP BY vehicle_name
    ORDER BY vehicle_name;
END //


CREATE PROCEDURE sp_get_vehicle_inventory()
BEGIN
    SELECT
        id,
        vehicle_name AS name,
        model,
        registration_number,
        price_per_hour,
        fn_vehicle_availability(id) AS status
    FROM vehicles
    ORDER BY id;
END //


CREATE PROCEDURE sp_complete_rental(IN p_rental_id INT)
BEGIN
    DECLARE v_vehicle_id INT;

    SELECT vehicle_id INTO v_vehicle_id
    FROM rentals
    WHERE id = p_rental_id;

    UPDATE rentals
    SET rental_status = 'Completed'
    WHERE id = p_rental_id;

    UPDATE vehicles
    SET status = 'Available'
    WHERE id = v_vehicle_id;
END //

DELIMITER ;


/* TRIGGERS */
/* thru bookingServices.js and rentals.js*/
DROP TRIGGER IF EXISTS trg_after_rental_insert;
DROP TRIGGER IF EXISTS trg_after_rental_update;
DROP TRIGGER IF EXISTS trg_before_payment_insert;
DROP TRIGGER IF EXISTS trg_after_payment_update;

DELIMITER //

CREATE TRIGGER trg_after_rental_insert      
AFTER INSERT ON rentals
FOR EACH ROW
BEGIN
    INSERT INTO rental_activity_log (rental_id, action_type, description)
    VALUES (
        NEW.id,
        'RENTAL_CREATED',
        CONCAT('Rental created for customer ', NEW.first_name, ' ', NEW.last_name)
    );
END //

CREATE TRIGGER trg_after_rental_update     
AFTER UPDATE ON rentals
FOR EACH ROW
BEGIN
    IF OLD.rental_status <> NEW.rental_status THEN
        INSERT INTO rental_activity_log (rental_id, action_type, description)
        VALUES (
            NEW.id,
            'RENTAL_STATUS_CHANGED',
            CONCAT('Rental status changed from ', OLD.rental_status, ' to ', NEW.rental_status)
        );
    END IF;
END //

CREATE TRIGGER trg_before_payment_insert     
BEFORE INSERT ON payments
FOR EACH ROW
BEGIN
    IF NEW.status IS NULL OR NEW.status = '' THEN
        SET NEW.status = 'Pending';
    END IF;
END //

CREATE TRIGGER trg_after_payment_update    
AFTER UPDATE ON payments
FOR EACH ROW
BEGIN
    IF OLD.status <> NEW.status THEN
        INSERT INTO payment_activity_log (payment_id, rental_id, old_status, new_status)
        VALUES (NEW.id, NEW.rental_id, OLD.status, NEW.status);

        UPDATE rentals
        SET payment_status = NEW.status
        WHERE id = NEW.rental_id;
    END IF;
END //

DELIMITER ;