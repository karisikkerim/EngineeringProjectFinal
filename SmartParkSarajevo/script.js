// ------------------------------
// Unified Parking Management
// ------------------------------

// Initialize parking data if not exists
function getParkingData() {
    return JSON.parse(localStorage.getItem('parkingData')) || { parkingSlots: [], subscribers: [], history: [] };
}

function saveParkingData(data) {
    localStorage.setItem('parkingData', JSON.stringify(data));
}

// Occupy a parking slot
function occupySlot(slotNumber, plate, isSubscriber = false, isElectric = false) {
    const data = getParkingData();
    const slots = data.parkingSlots;

    // Prevent duplicate plate
    const duplicate = slots.find(s => s && s.occupied && s.plate === plate);
    if (duplicate) {
        alert(`Car with plate ${plate} is already parked in slot ${duplicate.slot}`);
        return false;
    }

    // Prevent occupying already taken slot
    if (slots[slotNumber] && slots[slotNumber].occupied) {
        alert(`Slot ${slotNumber + 1} is already occupied by ${slots[slotNumber].plate}. Choose a different slot.`);
        return false;
    }

    const entryTime = Date.now();

    slots[slotNumber] = {
        occupied: true,
        plate: plate,
        subscriber: isSubscriber,
        entryTime: isSubscriber ? null : entryTime,
        cost: 0,
        isElectric: isElectric || false,
        slot: slotNumber + 1 // human-readable
    };

    saveParkingData(data);
    updateSignallingBoard();
    return true;
}

// Free a parking slot with payment if needed
function freeSlot(slotNumber) {
    const data = getParkingData();
    const slot = data.parkingSlots[slotNumber];
    if (!slot || !slot.occupied) return;

    // Payment for non-subscribers
    if (!slot.subscriber) {
        const amountDue = slot.cost;
        const paymentMethod = prompt(`Select payment method for ${slot.plate} (cash/card/sms):`);
        if (!["cash", "card", "sms"].includes(paymentMethod.toLowerCase())) {
            alert("Invalid payment method.");
            return;
        }
        const paidAmount = parseFloat(prompt(`Amount to pay: ${amountDue.toFixed(2)} BAM`));
        if (paidAmount !== amountDue) {
            alert("Incorrect payment amount. Exit blocked.");
            return;
        }
        slot.paymentMethod = paymentMethod;
    }

    slot.occupied = false;
    slot.exitTime = Date.now();

    // Log history
    data.history.push(slot);
    saveParkingData(data);
    updateSignallingBoard();
}

// Subscribe a car
function addSubscriber(plate) {
    const data = getParkingData();
    const existing = data.subscribers.find(s => s.plate === plate);
    if (existing) {
        alert("Car is already a subscriber.");
        return;
    }

    const paymentMethod = prompt("Select payment method for subscription (cash/card/sms):");
    if (!["cash", "card", "sms"].includes(paymentMethod.toLowerCase())) {
        alert("Invalid payment method.");
        return;
    }

    const paidAmount = parseFloat(prompt("Enter 40 BAM for subscription:"));
    if (paidAmount !== 40) {
        alert("Incorrect payment amount.");
        return;
    }

    // Add subscriber
    data.subscribers.push({ plate: plate, paymentMethod, subscribedAt: Date.now() });

    // Also update parkingSlots if exists
    let slotIndex = data.parkingSlots.findIndex(s => s.plate === plate);
    if (slotIndex === -1) slotIndex = data.parkingSlots.length;
    data.parkingSlots[slotIndex] = {
        occupied: false,
        plate: plate,
        subscriber: true,
        slot: slotIndex + 1,
        entryTime: null,
        cost: 0,
        isElectric: false
    };

    // Log in history
    data.history.push({ ...data.parkingSlots[slotIndex], subscription: true, paymentMethod });

    saveParkingData(data);
    updateSignallingBoard();
    alert(`Subscription successful for ${plate}`);
}

// Update parking costs for real-time display
function updateCosts() {
    const data = getParkingData();
    data.parkingSlots.forEach(slot => {
        if (slot && slot.occupied && !slot.subscriber) {
            const minutesParked = Math.floor((Date.now() - slot.entryTime) / 1000 / 30); // 1 BAM per 30s
            slot.cost = minutesParked;
        }
    });
    saveParkingData(data);
}
setInterval(updateCosts, 30000);

// Solar energy update
function updateSolarEnergy() {
    const data = getParkingData();
    for (let i = 18; i < 20; i++) { // slots 19-20
        const slot = data.parkingSlots[i];
        if (slot && slot.occupied && slot.isElectric) {
            const minutes = (Date.now() - slot.entryTime) / 60000;
            slot.energyCharged = (minutes * 0.5).toFixed(2); // kWh
        }
    }
    saveParkingData(data);
}
setInterval(updateSolarEnergy, 5000);

// Signalling board update
function updateSignallingBoard() {
    const data = getParkingData();
    const freeNormal = data.parkingSlots.filter((s, i) => i >= 0 && i < 18 && (!s || !s.occupied)).length;
    const freeElectric = data.parkingSlots.filter((s, i) => i >= 18 && i < 20 && (!s || !s.occupied)).length;
    const subscribers = data.subscribers.map(s => s.plate);

    const board = document.getElementById('signallingBoard');
    if (board) {
        board.innerHTML = `
            Free normal slots: ${freeNormal}<br>
            Free electric slots: ${freeElectric}<br>
            Subscribers: ${subscribers.join(', ')}
        `;
    }
}
setInterval(updateSignallingBoard, 5000);

// ------------------------------
// Handle Parking Entry from index.html
// ------------------------------
function handleParkEntry() {
    const plate = document.getElementById("entryPlate").value.trim();
    if (!plate) return alert("Please enter plate number.");

    const type = document.getElementById("entryType").value;
    const isSubscriber = type === "subscriber";
    const isElectric = document.getElementById("entryElectric").checked;

    let slotNum = parseInt(document.getElementById("entrySlot").value);
    const data = getParkingData();

    // If user entered a slot manually
    if (!isNaN(slotNum) && slotNum >= 1 && slotNum <= 20) {
        slotNum -= 1; // zero-based index
        const slot = data.parkingSlots[slotNum];
        if (slot && slot.occupied) {
            alert(`Slot ${slotNum + 1} is already occupied by ${slot.plate}. Choose a different slot.`);
            return;
        }
    } else {
        // Auto-assign slot
        if (isElectric) {
            slotNum = data.parkingSlots.findIndex((s, i) => i >= 18 && i < 20 && (!s || !s.occupied));
            if (slotNum === -1) { alert("All electric slots are full."); return; }
        } else {
            slotNum = data.parkingSlots.findIndex((s, i) => i < 18 && (!s || !s.occupied));
            if (slotNum === -1) { alert("All normal slots are full."); return; }
        }
    }

    // Occupy slot using unified function
    if (occupySlot(slotNum, plate, isSubscriber, isElectric)) {
        alert(`${plate} successfully parked in slot ${slotNum + 1}.`);
        document.getElementById("entryPlate").value = "";
        document.getElementById("entrySlot").value = "";
        document.getElementById("entryElectric").checked = false;
    }
}

// ------------------------------
// Handle Parking Exit from index.html with payment check
// ------------------------------
function handleParkExit() {
    const plate = document.getElementById("exitPlate").value.trim();
    if (!plate) return alert("Please enter plate number.");

    const data = getParkingData();
    const slotIndex = data.parkingSlots.findIndex(s => s && s.occupied && s.plate === plate);
    if (slotIndex === -1) return alert("Car not found in the parking lot.");

    freeSlot(slotIndex); // unified freeSlot handles payment if needed
    alert(`${plate} has exited the parking.`);
    document.getElementById("exitPlate").value = "";
}

// ------------------------------
// Highlight Active Link
// ------------------------------
function updateActiveLink() {
    const navLinks = document.querySelectorAll('header nav a');
    const currentPage = window.location.pathname.split("/").pop() || "index.html";
    navLinks.forEach(link => {
        if (link.getAttribute('href') === currentPage) link.classList.add('active');
        else link.classList.remove('active');
    });
}
updateActiveLink();

// Animated Page Switch
const mainContent = document.querySelector('.main-content');
const sideLeft = document.querySelector('.side.left');
const sideRight = document.querySelector('.side.right');
const navLinksAnimated = document.querySelectorAll('header nav a');

navLinksAnimated.forEach(link => {
    link.addEventListener('click', e => {
        e.preventDefault();
        const targetPage = link.getAttribute('href');
        if (window.location.pathname.endsWith(targetPage)) return;
        if (mainContent) mainContent.classList.add('fade-out');
        if (sideLeft) sideLeft.style.opacity = 0;
        if (sideRight) sideRight.style.opacity = 0;
        setTimeout(() => { window.location.href = targetPage; }, 500);
    });
});

// ------------------------------
// Occupied Slots Page: Clickable Slots
// ------------------------------
function initOccupiedSlots() {
    const data = getParkingData();
    const container = document.getElementById("slotsContainer"); // your div containing slots
    if (!container) return;

    container.innerHTML = ""; // clear existing

    for (let i = 0; i < 20; i++) {
        const slot = data.parkingSlots[i];
        const btn = document.createElement("button");
        btn.innerText = i + 1;
        btn.style.width = "60px";
        btn.style.height = "60px";
        btn.style.margin = "5px";
        btn.style.borderRadius = "5px";

        if (slot && slot.occupied) {
            btn.style.backgroundColor = slot.subscriber ? "#2ecc71" : "#e74c3c";
            btn.title = slot.plate + (slot.subscriber ? " (Subscriber)" : "");
        } else {
            btn.style.backgroundColor = "#3498db";
            btn.title = "Free";
        }

        btn.addEventListener("click", () => {
            if (!slot || !slot.occupied) {
                const plate = prompt(`Enter plate number for slot ${i + 1}:`);
                if (!plate) return;
                const type = prompt("Subscriber? yes/no").toLowerCase() === "yes";
                const electric = prompt("Electric? yes/no").toLowerCase() === "yes";
                const success = occupySlot(i, plate, type, electric);
                if (success) initOccupiedSlots(); // refresh
            } else {
                if (confirm(`Free slot ${i + 1} occupied by ${slot.plate}?`)) {
                    freeSlot(i);
                    initOccupiedSlots();
                }
            }
        });

        container.appendChild(btn);
    }
}


// Call this on page load in occupied.html
initOccupiedSlots();

