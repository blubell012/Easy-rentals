const container = document.getElementById("vehicleCatalog");
const bookingForm = document.getElementById("bookingForm");
const payBookingBtn = document.getElementById("payBookingBtn");
const newBookingBtn = document.getElementById("newBookingBtn");
const downloadBillBtn = document.getElementById("downloadBillBtn");

function resetBookingFlow() {
    document.getElementById("previewForm").reset();
    bookingForm.reset();
    document.getElementById("bookingTitle").innerText = "Book Vehicle";
    document.getElementById("previewBox").classList.add("hidden");
    document.getElementById("bookingSection").classList.add("hidden");
    document.getElementById("receiptSection").classList.add("hidden");
    setBookingButtonLoading(false);

    window.selectedVehicle = null;
    window.bookingData = null;
}

function setBookingButtonLoading(isLoading) {
    if (!payBookingBtn) return;

    payBookingBtn.disabled = isLoading;
    payBookingBtn.innerText = isLoading ? "Processing Payment..." : "Pay & Confirm Booking";
}

function getBookingFormData() {
    const age = parseInt(document.getElementById("bookAge").value, 10);
    if (age < 18) {
        alert("Customer must be at least 18 years old");
        return null;
    }

    const phone = document.getElementById("bookPhone").value.trim();
    if (!/^\d{10}$/.test(phone)) {
        alert("Phone number must be exactly 10 digits");
        return null;
    }

    return {
        first_name: document.getElementById("bookFirstName").value.trim(),
        last_name: document.getElementById("bookLastName").value.trim(),
        age,
        phone,
        address: document.getElementById("bookAddress").value.trim(),
        license_number: document.getElementById("bookLicenseNumber").value.trim(),
        ...window.bookingData
    };
}

function getErrorMessage(result) {
    return result?.error || result?.sqlMessage || result?.message || "Unknown error";
}

function formatReceiptDate(value) {
    return new Date(value).toLocaleString("en-IN", {
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    });
}

function showReceipt(result, bookingData) {
    const receiptNumber = result.receipt_number || `ER-${result.rental_id}`;
    const paymentMethod = result.payment_method
        ? result.payment_method.toUpperCase()
        : "Razorpay";

    document.getElementById("bookingSection").classList.add("hidden");
    document.getElementById("receiptSection").classList.remove("hidden");

    document.getElementById("receiptNumber").innerText = receiptNumber;

    document.getElementById("receiptCustomer").innerText =
        `${bookingData.first_name} ${bookingData.last_name}`.trim();
    document.getElementById("receiptPhone").innerText = bookingData.phone;
    document.getElementById("receiptLicense").innerText = bookingData.license_number;
    document.getElementById("receiptAddress").innerText = bookingData.address;

    document.getElementById("receiptVehicle").innerText = bookingData.vehicle_name;
    document.getElementById("receiptPickup").innerText = formatReceiptDate(bookingData.pickup_datetime);
    document.getElementById("receiptDrop").innerText = formatReceiptDate(bookingData.drop_datetime);
    document.getElementById("receiptHours").innerText =
        `${result.total_hours || window.bookingData.total_hours} hrs`;

    document.getElementById("receiptPaymentMethod").innerText = paymentMethod;
    document.getElementById("receiptTotal").innerText =
        `Rs ${Number(result.total_cost).toFixed(2)}`;
    document.getElementById("receiptPaymentId").innerText =
        `Payment ID: ${result.payment_id}`;

    window.latestReceipt = {
        receiptNumber,
        paymentMethod,
        result,
        bookingData
    };

    document.getElementById("receiptSection").scrollIntoView({ behavior: "smooth" });
}

// LOAD VEHICLES 
async function loadVehicles() {
    try {
        const res = await fetch("/api/vehicles");
        const data = await res.json();

        container.innerHTML = data.map((v) => `
            <div class="vehicle-card">
                <h3>${v.name}</h3>
                <p class="avail-badge ${v.available > 0 ? "badge-available" : "badge-unavailable"}">
                    ${v.available > 0 ? `${v.available} of ${v.total} Available` : "Not Available"}
                </p>
                <img src="${v.image}" class="vehicle-img" alt="${v.name}" />
                <div class="vehicle-card-footer">
                    <p class="price-tag">Rs ${v.price_per_hour}/hr</p>
                    <p class="min-note">Min booking: 24 hrs</p>
                    <button 
                        class="book-btn ${v.available > 0 ? "available" : "unavailable"}"
                        ${v.available === 0 ? "disabled" : ""}
                        onclick="startBooking('${v.name.replace(/'/g, "\\'")}', ${v.price_per_hour})">
                        ${v.available > 0 ? "Book Now" : "Not Available"}
                    </button>
                </div>
            </div>
        `).join("");

    } catch (err) {
        console.error("Error loading vehicles:", err);
        container.innerHTML = "<p style='text-align:center;color:#c94b4b;'>Failed to load vehicles. Please ensure the server is running.</p>";
    }
}

// START BOOKING 
function startBooking(vehicleName, price) {
    const section = document.getElementById("bookingSection");
    section.classList.remove("hidden");
    section.scrollIntoView({ behavior: "smooth" });

    document.getElementById("selectedVehicleName").value = vehicleName;
    document.getElementById("bookingTitle").innerText = "Book " + vehicleName;

    document.getElementById("previewBox").classList.add("hidden");
    document.getElementById("previewForm").reset();
    bookingForm.reset();

    window.selectedVehicle = {
        name: vehicleName,
        price
    };
    window.bookingData = null;
    setBookingButtonLoading(false);
}

//  PREVIEW (date + time step) 
document.getElementById("previewForm").addEventListener("submit", function (e) {
    e.preventDefault();

    const pickupDate = document.getElementById("pickupDate").value;
    const pickupTime = document.getElementById("pickupTime").value;
    const dropDate = document.getElementById("dropDate").value;
    const dropTime = document.getElementById("dropTime").value;

    const pickup = new Date(`${pickupDate}T${pickupTime}`);
    const drop = new Date(`${dropDate}T${dropTime}`);

    if (Number.isNaN(pickup.getTime()) || Number.isNaN(drop.getTime())) {
        alert("Please select valid pickup and drop dates/times");
        return;
    }

    if (drop <= pickup) {
        alert("Drop date/time must be after pickup");
        return;
    }

    const hours = Math.ceil((drop - pickup) / (1000 * 60 * 60));
    if (hours < 24) {
        alert("Minimum booking is 24 hours");
        return;
    }

    const total = window.selectedVehicle.price * hours;

    document.getElementById("previewBox").classList.remove("hidden");
    document.getElementById("summaryVehicle").innerText = "Vehicle: " + window.selectedVehicle.name;
    document.getElementById("summaryHours").innerText = "Duration: " + hours + " hours";
    document.getElementById("summaryPrice").innerText = "Total Cost: Rs " + total.toFixed(2);

    window.bookingData = {
        vehicle_name: window.selectedVehicle.name,
        pickup_datetime: pickup.toISOString(),
        drop_datetime: drop.toISOString(),
        total_cost: total,
        total_hours: hours
    };
});

async function openRazorpayCheckout(order, bookingData) {
    return new Promise((resolve, reject) => {
        if (typeof window.Razorpay === "undefined") {
            reject(new Error("Razorpay checkout failed to load"));
            return;
        }

        const razorpay = new window.Razorpay({
            key: order.key,
            amount: order.amount,
            currency: order.currency,
            name: "Easy Rentals",
            description: `Booking for ${bookingData.vehicle_name}`,
            order_id: order.order_id,
            handler: async function (response) {
                try {
                    const verifyRes = await fetch("/api/payments/verify-booking", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            ...response,
                            booking: bookingData
                        })
                    });

                    const verifyResult = await verifyRes.json();

                    if (!verifyRes.ok) {
                        reject(new Error(getErrorMessage(verifyResult)));
                        return;
                    }

                    resolve(verifyResult);
                } catch (err) {
                    reject(err);
                }
            },
            prefill: {
                name: `${bookingData.first_name} ${bookingData.last_name}`.trim(),
                contact: bookingData.phone
            },
            notes: {
                vehicle_name: bookingData.vehicle_name
            },
            theme: {
                color: "#1f7a8c"
            },
            modal: {
                ondismiss: function () {
                    reject(new Error("Payment was cancelled"));
                }
            }
        });

        razorpay.on("payment.failed", function (response) {
            const reason = response?.error?.description || response?.error?.reason || "Payment failed";
            reject(new Error(reason));
        });

        razorpay.open();
    });
}

//  FINAL BOOKING (customer details + payment) 
bookingForm.addEventListener("submit", async function (e) {
    e.preventDefault();

    if (!window.bookingData || !window.selectedVehicle) {
        alert("Please select date and time first.");
        return;
    }

    const bookingData = getBookingFormData();
    if (!bookingData) return;

    try {
        setBookingButtonLoading(true);

        const orderRes = await fetch("/api/payments/create-order", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                booking: {
                    vehicle_name: bookingData.vehicle_name,
                    pickup_datetime: bookingData.pickup_datetime,
                    drop_datetime: bookingData.drop_datetime
                }
            })
        });

        const order = await orderRes.json();

        if (!orderRes.ok) {
            alert("Payment setup failed: " + getErrorMessage(order));
            return;
        }

        const result = await openRazorpayCheckout(order, bookingData);
        showReceipt(result, bookingData);
        await loadVehicles();
    } catch (err) {
        console.error("Booking error:", err);
        alert(err.message || "Server error. Please try again.");
    } finally {
        setBookingButtonLoading(false);
    }
});

//  DATE LIMITS 
function setDateLimits() {
    const today = new Date();
    const maxDate = new Date();
    maxDate.setDate(today.getDate() + 14);

    const format = (d) => d.toISOString().split("T")[0];

    document.getElementById("pickupDate").min = format(today);
    document.getElementById("pickupDate").max = format(maxDate);
    document.getElementById("dropDate").min = format(today);
    document.getElementById("dropDate").max = format(maxDate);
}

//  TIME DROPDOWN 
function populateTimeOptions() {
    const pickup = document.getElementById("pickupTime");
    const drop = document.getElementById("dropTime");

    pickup.innerHTML = "";
    drop.innerHTML = "";

    for (let hour = 6; hour <= 22; hour++) {
        const time = `${hour.toString().padStart(2, "0")}:00`;
        pickup.add(new Option(time, time));
        drop.add(new Option(time, time));
    }
}

//  INIT 
if (newBookingBtn) {
    newBookingBtn.addEventListener("click", resetBookingFlow);
}

if (downloadBillBtn) {
    downloadBillBtn.addEventListener("click", function () {
        if (!window.latestReceipt) return;

        const { receiptNumber, paymentMethod, result, bookingData } = window.latestReceipt;

        const billText = `
EASY RENTALS - BOOKING BILL

Receipt No: ${receiptNumber}
Payment ID: ${result.payment_id}

CUSTOMER DETAILS
Name: ${bookingData.first_name} ${bookingData.last_name}
Phone: ${bookingData.phone}
License Number: ${bookingData.license_number}
Address: ${bookingData.address}

RIDE DETAILS
Vehicle: ${bookingData.vehicle_name}
Pickup: ${formatReceiptDate(bookingData.pickup_datetime)}
Drop: ${formatReceiptDate(bookingData.drop_datetime)}
Duration: ${result.total_hours || window.bookingData.total_hours} hrs

PAYMENT DETAILS
Payment Option Used: ${paymentMethod}
Amount Paid: Rs ${Number(result.total_cost).toFixed(2)}
        `.trim();

        const blob = new Blob([billText], { type: "text/plain" });
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.href = url;
        link.download = `${receiptNumber}-bill.txt`;
        link.click();

        URL.revokeObjectURL(url);
    });
}

window.onload = () => {
    loadVehicles();
    setDateLimits();
    populateTimeOptions();
    resetBookingFlow();
};
