/* ==========================================================
   LuminoCare - Enterprise Core Logic & Shared Utilities (v3)
   ========================================================== */

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

const DB = {
    get(key, fallback) {
        try {
            const v = JSON.parse(localStorage.getItem(key));
            return v === null || v === undefined ? fallback : v;
        } catch (e) { return fallback; }
    },
    set(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
};

function hash(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
}

/* ---------- Constants ---------- */
const TYPES = [
    "Light not working",
    "Flickering light",
    "Broken / leaning pole",
    "Exposed wires (danger)",
    "Light on during daytime",
    "Timer / Sensor malfunction",
    "Tree branch obstruction",
    "Other"
];

const STATES = ["Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat",
    "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra",
    "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
    "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands",
    "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh",
    "Lakshadweep", "Puducherry"];

const STATUSES = ["Pending", "Assigned", "In Progress", "Resolved", "Rejected", "Cancelled"];
const PRIORITIES = ["Low", "Medium", "High"];
const OPEN = ["Assigned", "In Progress"];
const CLOSED = ["Resolved", "Rejected", "Cancelled"];

const PLACEHOLDER = "data:image/svg+xml;utf8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">' +
    '<rect width="400" height="300" fill="#16303b"/><circle cx="200" cy="105" r="48" fill="#d8f36a" opacity=".25"/>' +
    '<circle cx="200" cy="105" r="24" fill="#d8f36a"/><rect x="194" y="130" width="12" height="130" fill="#6f8c96"/>' +
    '<rect x="150" y="258" width="100" height="10" rx="4" fill="#6f8c96"/>' +
    '<text x="200" y="291" font-family="Arial" font-size="13" fill="#9fb2b9" text-anchor="middle">Streetlight Evidence</text></svg>'
);

function defaultPriority(type) {
    if (type.indexOf("Exposed") === 0 || type.indexOf("Broken") === 0) return "High";
    if (type === "Other" || type.indexOf("daytime") > -1 || type.indexOf("Tree") === 0) return "Low";
    return "Medium";
}

function getSlaHours(priority) {
    if (priority === "High") return 24;
    if (priority === "Medium") return 48;
    return 72;
}

function checkSlaStatus(c) {
    if (CLOSED.includes(c.status)) return { breached: false, text: "Completed" };
    const limit = getSlaHours(c.priority) * 3600000;
    const elapsed = Date.now() - new Date(c.created).getTime();
    if (elapsed > limit) return { breached: true, text: "SLA Breached" };
    const leftHrs = Math.ceil((limit - elapsed) / 3600000);
    return { breached: false, text: leftHrs + "h left" };
}

/* ---------- Seed Data ---------- */
function daysAgo(n) { return new Date(Date.now() - n * 86400000).toISOString(); }

function seed() {
    if (!DB.get("lc_seeded_v4", false)) {
        DB.set("lc_users", [
            { role: "admin", name: "Municipal Commissioner", email: "admin@luminocare.in", pass: hash("admin@123"), status: "active" },
            { role: "worker", name: "Ravi Kumar", email: "worker1@luminocare.in", pass: hash("worker@123"), status: "active", area: "North Zone", available: true, phone: "9845011223" },
            { role: "worker", name: "Suresh Gowda", email: "worker2@luminocare.in", pass: hash("worker@123"), status: "active", area: "South Zone", available: true, phone: "9845044556" },
            { role: "worker", name: "Anil Sharma", email: "worker3@luminocare.in", pass: hash("worker@123"), status: "active", area: "Central Zone", available: true, phone: "9845077889" },
            { role: "citizen", name: "Aarav Patel", mobile: "9876543210", email: "citizen@luminocare.in", pass: hash("citizen@123"), status: "active", points: 140, created: daysAgo(25) },
            { role: "citizen", name: "Priya Nair", mobile: "9876501234", email: "priya@luminocare.in", pass: hash("citizen@123"), status: "active", points: 95, created: daysAgo(18) }
        ]);

        DB.set("lc_poles", [
            { poleId: "POLE-BLR-101", zone: "North Zone", city: "Bengaluru", state: "Karnataka", street: "MG Road Junction", lat: "12.9716", lng: "77.5946", wattage: "120W LED", status: "Active", installed: "2024-03-15" },
            { poleId: "POLE-PUN-204", zone: "Central Zone", city: "Pune", state: "Maharashtra", street: "Station Road Main", lat: "18.5204", lng: "73.8567", wattage: "150W Smart LED", status: "Faulty", installed: "2023-11-10" },
            { poleId: "POLE-JAI-309", zone: "South Zone", city: "Jaipur", state: "Rajasthan", street: "Civil Lines Circle", lat: "26.9124", lng: "75.7873", wattage: "90W Solar LED", status: "Under Repair", installed: "2025-01-20" },
            { poleId: "POLE-HYD-412", zone: "North Zone", city: "Hyderabad", state: "Telangana", street: "Banjara Hills Rd 3", lat: "17.4126", lng: "78.4482", wattage: "120W LED", status: "Active", installed: "2024-07-08" },
            { poleId: "POLE-MYS-505", zone: "South Zone", city: "Mysuru", state: "Karnataka", street: "Sayyaji Rao Road", lat: "12.3051", lng: "76.6551", wattage: "150W Smart LED", status: "Active", installed: "2025-02-12" }
        ]);

        const mk = (n, citizen, cName, poleId, type, prio, status, city, state, street, lat, lng, days, worker, extra) => {
            const c = {
                id: "LC-" + String(n).padStart(4, "0"),
                citizen: citizen,
                citizenName: cName,
                poleId: poleId || "",
                type: type,
                priority: prio,
                aiConfidence: Math.floor(85 + Math.random() * 13) + "%",
                description: type + " reported at " + street + ". Immediate inspection requested.",
                state: state,
                city: city,
                street: street,
                lat: String(lat),
                lng: String(lng),
                photo: PLACEHOLDER,
                status: status,
                worker: worker || "",
                repairPhoto: "",
                workerNote: "",
                partsUsed: "",
                created: daysAgo(days),
                history: [{ status: "Pending", time: daysAgo(days), note: "Complaint submitted via portal" }]
            };
            return Object.assign(c, extra || {});
        };

        const c1 = mk(1, "citizen@luminocare.in", "Aarav Patel", "POLE-BLR-101", "Light not working", "Medium", "Pending", "Bengaluru", "Karnataka", "MG Road", 12.9716, 77.5946, 0.5);
        const c2 = mk(2, "citizen@luminocare.in", "Aarav Patel", "POLE-PUN-204", "Exposed wires (danger)", "High", "Assigned", "Pune", "Maharashtra", "Station Road", 18.5204, 73.8567, 1.5, "worker1@luminocare.in");
        c2.history.push({ status: "Assigned", time: daysAgo(1.2), note: "Assigned to Ravi Kumar (High Priority SLA)" });

        const c3 = mk(3, "priya@luminocare.in", "Priya Nair", "POLE-JAI-309", "Flickering light", "Medium", "In Progress", "Jaipur", "Rajasthan", "Civil Lines", 26.9124, 75.7873, 3, "worker2@luminocare.in");
        c3.history.push(
            { status: "Assigned", time: daysAgo(2.5), note: "Assigned to Suresh Gowda" },
            { status: "In Progress", time: daysAgo(1.8), note: "Technician on-site testing driver circuit" }
        );

        const c4 = mk(4, "citizen@luminocare.in", "Aarav Patel", "POLE-HYD-412", "Broken / leaning pole", "High", "Resolved", "Hyderabad", "Telangana", "Banjara Hills", 17.4126, 78.4482, 7, "worker1@luminocare.in", {
            repairPhoto: PLACEHOLDER,
            workerNote: "Pole base concrete reinforced and LED fixture replaced.",
            partsUsed: "120W LED Driver, Anchor Bolts",
            resolved: daysAgo(5),
            rating: 5,
            feedback: "Super fast response by the municipal team!"
        });
        c4.history.push(
            { status: "Assigned", time: daysAgo(6.5), note: "Assigned to Ravi Kumar" },
            { status: "In Progress", time: daysAgo(6), note: "Repair crew dispatched" },
            { status: "Resolved", time: daysAgo(5), note: "Pole base concrete reinforced and LED fixture replaced." }
        );

        const c5 = mk(5, "priya@luminocare.in", "Priya Nair", "POLE-MYS-505", "Light on during daytime", "Low", "Resolved", "Mysuru", "Karnataka", "Sayyaji Rao Road", 12.3051, 76.6551, 4, "worker3@luminocare.in", {
            repairPhoto: PLACEHOLDER,
            workerNote: "Faulty daylight photocell sensor replaced.",
            partsUsed: "LDR Photocell Sensor",
            resolved: daysAgo(2),
            rating: 4,
            feedback: "Energy wastage stopped promptly."
        });
        c5.history.push(
            { status: "Assigned", time: daysAgo(3.5), note: "Assigned to Anil Sharma" },
            { status: "Resolved", time: daysAgo(2), note: "Faulty daylight photocell sensor replaced." }
        );

        DB.set("lc_complaints", [c1, c2, c3, c4, c5]);
        DB.set("lc_notices", [
            { id: "N1", title: "Monsoon Safety Drive 2026", text: "Report any exposed streetlight wires or leaning poles immediately. High-priority teams are on 24x7 standby.", time: daysAgo(1) },
            { id: "N2", title: "Citizen Rewards Program", text: "Earn +25 Civic Points for every verified streetlight fault report and climb the Smart City Leaderboard!", time: daysAgo(3) }
        ]);
        DB.set("lc_seeded_v4", true);
    }
}
seed();

/* ---------- Theme ---------- */
function applyTheme() { document.documentElement.setAttribute("data-theme", DB.get("lc_theme", "light")); }
function toggleTheme() { DB.set("lc_theme", DB.get("lc_theme", "light") === "light" ? "dark" : "light"); applyTheme(); }
applyTheme();

/* ---------- Toast & Modal ---------- */
function toast(msg, type) {
    let box = $("#toasts");
    if (!box) { box = document.createElement("div"); box.id = "toasts"; document.body.appendChild(box); }
    const t = document.createElement("div");
    t.className = "toast " + (type || "ok");
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => { t.classList.add("hide"); setTimeout(() => t.remove(), 300); }, 3400);
}

function openModal(title, html, wide) {
    closeModal();
    const o = document.createElement("div");
    o.id = "modalOverlay";
    o.className = "modal-overlay";
    o.innerHTML = '<div class="modal' + (wide ? " wide" : "") + '" role="dialog" aria-modal="true">' +
        '<div class="modal-head"><h3>' + esc(title) + '</h3>' +
        '<button class="icon-btn" onclick="closeModal()" aria-label="Close">✕</button></div>' +
        '<div class="modal-body">' + html + '</div></div>';
    o.addEventListener("mousedown", e => { if (e.target === o) closeModal(); });
    document.body.appendChild(o);
    document.body.style.overflow = "hidden";
    return $(".modal-body", o);
}

function closeModal() {
    const o = $("#modalOverlay");
    if (o) { o.remove(); document.body.style.overflow = ""; }
}
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });

function confirmBox(msg, onYes, yesLabel) {
    openModal("Please confirm",
        '<p class="confirm-text">' + esc(msg) + '</p><div class="modal-actions">' +
        '<button class="btn btn-outline" onclick="closeModal()">Cancel</button>' +
        '<button class="btn btn-danger" id="confirmYes">' + esc(yesLabel || "Yes, continue") + '</button></div>');
    $("#confirmYes").onclick = () => { closeModal(); onYes(); };
}

function promptBox(title, label, onOk, required) {
    openModal(title, '<label class="field-label">' + esc(label) + '</label><textarea id="promptText" rows="4"></textarea>' +
        '<div class="modal-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button>' +
        '<button class="btn" id="promptOk">Submit</button></div>');
    $("#promptOk").onclick = () => {
        const v = $("#promptText").value.trim();
        if (required !== false && !v) { toast("Please enter details.", "err"); return; }
        closeModal();
        onOk(v);
    };
}

function openImage(src) { openModal("Evidence Photo", '<img class="full-img" src="' + src + '" alt="Photo">', true); }

/* ---------- Next-Gen Feature Interactive Preview Modal (Landing Page) ---------- */
const NEXT_GEN_DETAILS = {
    ai: {
        title: "🤖 AI Vision Fault Classifier",
        desc: "Our computer-vision pipeline inspects uploaded streetlight photographs in real time—analyzing luminance levels, structural pole tilt, and junction-box wire exposure to auto-select fault type and priority.",
        role: "citizen-login.html",
        btnText: "Try AI Classifier in Citizen Portal →"
    },
    gis: {
        title: "📍 Interactive GIS & Pole Asset Registry",
        desc: "Every municipal streetlight is indexed with a unique Pole ID (e.g. POLE-BLR-101) and GPS coordinates. Citizens can select a Pole ID or drop a pin directly on the India Leaflet map.",
        role: "citizen-login.html",
        btnText: "Open GIS Fault Map →"
    },
    sla: {
        title: "⏱️ Automated SLA Escalation Engine",
        desc: "High-priority hazards (exposed wires, fallen poles) trigger a strict 24-hour SLA countdown. Breached tickets are highlighted in red on the Admin Command Center for immediate dispatch.",
        role: "admin-login.html",
        btnText: "View SLA Queue in Admin Portal →"
    },
    leaderboard: {
        title: "🏆 Civic Points & Street Guardian Leaderboard",
        desc: "Gamified civic engagement: earn +20 points on signup, +10 points per valid fault report, and +25 bonus points when your reported streetlight is restored.",
        role: "citizen-login.html",
        btnText: "Check Your Leaderboard Rank →"
    },
    proof: {
        title: "📸 Mandatory Before & After Repair Proof",
        desc: "Field technicians must upload an after-repair photograph and log replaced spare parts (LED drivers, photocell sensors, fuses) before closing any ticket.",
        role: "worker-login.html",
        btnText: "Open Field Technician Portal →"
    },
    analytics: {
        title: "📊 Municipal Analytics, CSV Export & JSON Backup",
        desc: "Real-time charts by fault category and resolution status, average turnaround metrics, 1-click CSV reporting, and full JSON database snapshot backup/restore.",
        role: "admin-login.html",
        btnText: "Explore Admin Analytics →"
    },
    print: {
        title: "🖨️ Printable Work Orders & Civic Receipts",
        desc: "Generate clean, print-ready municipal work orders and complaint receipts with full audit timelines, GPS links, and QR/Pole asset metadata.",
        role: "citizen-login.html",
        btnText: "View & Print Complaint Receipt →"
    },
    dark: {
        title: "🌙 Adaptive Night-Vision Dark Mode",
        desc: "Designed specifically for citizens and night-shift repair crews reporting faults on dimly lit streets without screen glare.",
        role: null,
        btnText: "Toggle Dark / Light Mode Now 🌓"
    }
};

function openFeatureDemo(key) {
    const f = NEXT_GEN_DETAILS[key];
    if (!f) return;
    const actionBtn = f.role
        ? '<a href="' + f.role + '" class="btn">' + esc(f.btnText) + '</a>'
        : '<button class="btn" onclick="toggleTheme();closeModal()">' + esc(f.btnText) + '</button>';
    openModal(f.title,
        '<p style="line-height:1.7;margin-bottom:18px">' + esc(f.desc) + '</p>' +
        '<div class="modal-actions"><button class="btn btn-outline" onclick="closeModal()">Close</button>' + actionBtn + '</div>');
}

/* ---------- Helpers ---------- */
function fmtDate(iso) {
    if (!iso) return "-";
    return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function timeAgo(iso) {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " hr ago";
    return Math.floor(s / 86400) + " day(s) ago";
}

function fmtDuration(ms) {
    const h = ms / 3600000;
    return h < 48 ? h.toFixed(1) + " hrs" : (h / 24).toFixed(1) + " days";
}

function stars(n) { n = Math.round(n || 0); return "★".repeat(n) + "☆".repeat(5 - n); }

function fillSelect(id, options, placeholder) {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = (placeholder !== undefined ? '<option value="">' + esc(placeholder) + '</option>' : '') +
        options.map(o => '<option>' + esc(o) + '</option>').join("");
}

function badge(status) {
    return '<span class="badge badge-' + String(status).toLowerCase().replace(/\s+/g, "-") + '">' + esc(status) + '</span>';
}

function prioBadge(p) { return '<span class="prio prio-' + String(p).toLowerCase() + '">' + esc(p) + '</span>'; }

function downloadFile(name, text, mime) {
    const blob = new Blob([text], { type: mime || "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function barChart(el, data, colorFn) {
    if (typeof el === "string") el = $(el);
    if (!el) return;
    const max = Math.max(1, ...data.map(d => d.value));
    el.innerHTML = data.map((d, i) =>
        '<div class="bar-row"><span class="bar-label">' + esc(d.label) + '</span><div class="bar-track">' +
        '<div class="bar-fill" style="width:' + (d.value / max * 100) + '%;background:' + (colorFn ? colorFn(d, i) : 'var(--green)') + '"></div></div>' +
        '<span class="bar-val">' + d.value + '</span></div>'
    ).join("") || '<p class="muted">No data available.</p>';
}

function compressImage(file, maxSize, cb) {
    const reader = new FileReader();
    reader.onload = () => {
        const img = new Image();
        img.onload = () => {
            const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
            const c = document.createElement("canvas");
            c.width = Math.round(img.width * scale);
            c.height = Math.round(img.height * scale);
            c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
            cb(c.toDataURL("image/jpeg", 0.65), img);
        };
        img.onerror = () => toast("Invalid image file selected.", "err");
        img.src = reader.result;
    };
    reader.readAsDataURL(file);
}

/* ---------- Simulated AI Vision Fault Classifier ---------- */
function runAiImageAnalysis(file, imgEl, callback) {
    const fname = (file.name || "").toLowerCase();
    const c = document.createElement("canvas");
    c.width = 40; c.height = 40;
    const ctx = c.getContext("2d");
    ctx.drawImage(imgEl, 0, 0, 40, 40);
    const data = ctx.getImageData(0, 0, 40, 40).data;
    let totalLum = 0;
    for (let i = 0; i < data.length; i += 4) {
        totalLum += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    }
    const avgLum = totalLum / (40 * 40);

    let detectedType = "Light not working";
    let confidence = 89;
    let insight = "Low luminance around luminaire head detected.";

    if (fname.includes("wire") || fname.includes("spark")) {
        detectedType = "Exposed wires (danger)";
        confidence = 96;
        insight = "Hazard signature detected near pole junction box.";
    } else if (fname.includes("pole") || fname.includes("bent") || fname.includes("broken")) {
        detectedType = "Broken / leaning pole";
        confidence = 94;
        insight = "Structural angle deviation (>15°) detected on column.";
    } else if (fname.includes("flicker")) {
        detectedType = "Flickering light";
        confidence = 87;
        insight = "Driver instability pattern identified.";
    } else if (avgLum > 165) {
        detectedType = "Light on during daytime";
        confidence = 92;
        insight = "High ambient daylight combined with active emitter glow.";
    } else if (avgLum < 65) {
        detectedType = "Light not working";
        confidence = 91;
        insight = "Nighttime scene with zero lumen output from fixture.";
    }

    const priority = defaultPriority(detectedType);
    callback({ type: detectedType, priority: priority, confidence: confidence + "%", insight: insight });
}

function togglePass(id, btn) {
    const el = document.getElementById(id);
    if (!el) return;
    el.type = el.type === "password" ? "text" : "password";
    btn.textContent = el.type === "password" ? "👁" : "🙈";
}

function passStrength(input) {
    const v = input.value;
    let s = 0;
    if (v.length >= 8) s++;
    if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++;
    if (/\d/.test(v)) s++;
    if (/[^A-Za-z0-9]/.test(v)) s++;
    const bar = $("#strengthBar");
    if (!bar) return;
    bar.style.width = (s * 25) + "%";
    bar.style.background = ["#d9534f", "#e69b00", "#c8b400", "#4c9a2a", "#2e7d32"][s];
    const t = $("#strengthText");
    if (t) t.textContent = v ? ["Very weak", "Weak", "Okay", "Good", "Strong"][s] : "";
}

/* ---------- Data Accessors ---------- */
function getUsers(role) { return DB.get("lc_users", []).filter(u => !role || u.role === role); }
function saveUsers(list) { DB.set("lc_users", list); }

function getPoles() { return DB.get("lc_poles", []); }
function savePoles(list) { DB.set("lc_poles", list); }

function normalize(c) {
    if (!c.history) c.history = [{ status: c.status || "Pending", time: c.created, note: "Complaint submitted" }];
    if (!c.type) c.type = "Light not working";
    if (!c.priority) c.priority = defaultPriority(c.type);
    if (c.worker === undefined) c.worker = "";
    return c;
}

function getComplaints() { return DB.get("lc_complaints", []).map(normalize); }
function sortNewest(list) { return list.slice().sort((a, b) => new Date(b.created) - new Date(a.created)); }

function safeSave(list) {
    try { DB.set("lc_complaints", list); return true; }
    catch (e) { toast("Storage limit reached. Delete old records.", "err"); return false; }
}

function nextId(list) {
    const max = list.reduce((m, c) => Math.max(m, parseInt(String(c.id).replace(/\D/g, ""), 10) || 0), 0);
    return "LC-" + String(max + 1).padStart(4, "0");
}

function addHistory(c, status, note) {
    c.history.push({ status: status, time: new Date().toISOString(), note: note || "" });
}

function updateComplaint(id, fn) {
    const list = getComplaints();
    const c = list.find(x => x.id === id);
    if (!c) return null;
    fn(c);
    return safeSave(list) ? c : null;
}

function changeStatus(id, status, note, extra) {
    const c = updateComplaint(id, x => {
        x.status = status;
        addHistory(x, status, note);
        if (extra) Object.assign(x, extra);
    });
    if (c) {
        addNotif(c.citizen, 'Complaint ' + c.id + ' updated to "' + status + '".' + (note ? ' (' + note + ')' : ''));
        if (status === "Resolved") {
            awardPoints(c.citizen, 25);
            if (c.poleId) updatePoleStatus(c.poleId, "Active");
        }
    }
    return c;
}

function awardPoints(email, pts) {
    const users = getUsers();
    const u = users.find(x => x.email === email);
    if (u && u.role === "citizen") {
        u.points = (u.points || 0) + pts;
        saveUsers(users);
    }
}

function updatePoleStatus(poleId, status) {
    const poles = getPoles();
    const p = poles.find(x => x.poleId === poleId);
    if (p) {
        p.status = status;
        savePoles(poles);
    }
}

function getNotices() { return DB.get("lc_notices", []); }

function renderNotices(sel) {
    const el = $(sel);
    if (!el) return;
    const n = getNotices().slice().reverse();
    el.innerHTML = n.length ? n.map(x =>
        '<div class="notice"><b>📢 ' + esc(x.title) + '</b><p>' + esc(x.text) + '</p><small>' + fmtDate(x.time) + '</small></div>'
    ).join("") : '<p class="muted">No announcements right now.</p>';
}

/* ---------- Notifications ---------- */
function addNotif(to, text) {
    if (!to) return;
    const l = DB.get("lc_notifs", []);
    l.push({ id: Date.now() + "-" + Math.random(), to: to, text: text, time: new Date().toISOString(), read: false });
    DB.set("lc_notifs", l.slice(-400));
}

function notifyAdmins(text) { getUsers("admin").forEach(a => addNotif(a.email, text)); }

function updateBell() {
    const s = getSession();
    const dot = $("#bellCount");
    if (!s || !dot) return;
    const n = DB.get("lc_notifs", []).filter(x => x.to === s.email && !x.read).length;
    dot.textContent = n;
    dot.style.display = n ? "inline-block" : "none";
}

function showNotifications() {
    const s = getSession();
    if (!s) return;
    const all = DB.get("lc_notifs", []);
    const mine = all.filter(n => n.to === s.email).reverse();
    openModal("🔔 Notifications", mine.length
        ? '<ul class="notif-list">' + mine.map(n =>
            '<li class="' + (n.read ? "" : "unread") + '"><p>' + esc(n.text) + '</p><small>' + timeAgo(n.time) + '</small></li>'
          ).join("") + '</ul><div class="modal-actions"><button class="btn btn-outline" onclick="clearNotifs()">Clear all</button></div>'
        : '<p class="muted">No notifications yet.</p>');
    DB.set("lc_notifs", all.map(n => n.to === s.email ? Object.assign({}, n, { read: true }) : n));
    updateBell();
}

function clearNotifs() {
    const s = getSession();
    DB.set("lc_notifs", DB.get("lc_notifs", []).filter(n => n.to !== s.email));
    closeModal();
    updateBell();
}

/* ---------- Session & Auth ---------- */
function getSession() {
    for (const st of [sessionStorage, localStorage]) {
        try { const v = JSON.parse(st.getItem("lc_session")); if (v) return v; } catch (e) {}
    }
    return null;
}

function setSession(user, remember) {
    (remember ? localStorage : sessionStorage).setItem("lc_session",
        JSON.stringify({ email: user.email, name: user.name, role: user.role }));
}

function logout() {
    sessionStorage.removeItem("lc_session");
    localStorage.removeItem("lc_session");
    window.location.href = "index.html";
}

function currentUser() {
    const s = getSession();
    return s ? getUsers().find(u => u.email === s.email) || null : null;
}

function requireRole(role) {
    const u = currentUser();
    if (!u || u.role !== role || u.status === "blocked") {
        sessionStorage.removeItem("lc_session");
        localStorage.removeItem("lc_session");
        window.location.href = role + "-login.html";
        return null;
    }
    return u;
}

function openPortal(role) { window.location.href = role + "-login.html"; }

function fillDemo(email, pass) {
    const em = $("#loginEmail");
    const pw = $("#loginPassword");
    if (em) em.value = email;
    if (pw) pw.value = pass;
    toast("Demo credentials filled! Click Login to continue.");
}

function doLogin(event, role, target) {
    event.preventDefault();
    const lock = +sessionStorage.getItem("lc_lock") || 0;
    if (Date.now() < lock) { toast("Too many attempts. Wait " + Math.ceil((lock - Date.now()) / 1000) + "s.", "err"); return; }
    const email = $("#loginEmail").value.trim().toLowerCase();
    const pass = $("#loginPassword").value;
    const user = getUsers(role).find(u => u.email === email && u.pass === hash(pass));
    if (!user) {
        const f = (+sessionStorage.getItem("lc_fails") || 0) + 1;
        sessionStorage.setItem("lc_fails", f);
        if (f >= 5) { sessionStorage.setItem("lc_lock", Date.now() + 30000); sessionStorage.setItem("lc_fails", 0); }
        toast("Invalid email or password.", "err");
        return;
    }
    if (user.status === "blocked") { toast("Account suspended. Contact municipal helpdesk.", "err"); return; }
    sessionStorage.setItem("lc_fails", 0);
    const rem = $("#remember");
    setSession(user, rem && rem.checked);
    window.location.href = target;
}

function citizenLogin(e) { doLogin(e, "citizen", "citizen-dashboard.html"); }
function adminLogin(e) { doLogin(e, "admin", "admin-dashboard.html"); }
function workerLogin(e) { doLogin(e, "worker", "worker-dashboard.html"); }

function citizenRegister(event) {
    event.preventDefault();
    const name = $("#citizenName").value.trim();
    const mobile = $("#citizenMobile").value.trim();
    const email = $("#registerEmail").value.trim().toLowerCase();
    const pass = $("#registerPassword").value;
    if (pass !== $("#confirmPassword").value) { toast("Passwords do not match.", "err"); return; }
    const users = getUsers();
    if (users.some(u => u.email === email)) { toast("Email already registered.", "err"); return; }
    users.push({ role: "citizen", name: name, mobile: mobile, email: email, pass: hash(pass), status: "active", points: 20, created: new Date().toISOString() });
    saveUsers(users);
    notifyAdmins("New citizen registered: " + name);
    toast("Account created (+20 Welcome Points)! Redirecting...");
    setTimeout(() => { window.location.href = "citizen-login.html"; }, 1200);
}

function resetPassword(event) {
    event.preventDefault();
    const email = $("#fpEmail").value.trim().toLowerCase();
    const mobile = $("#fpMobile").value.trim();
    const pass = $("#fpNew").value;
    const users = getUsers();
    const u = users.find(x => x.role === "citizen" && x.email === email && x.mobile === mobile);
    if (!u) { toast("No citizen account matches that email and mobile.", "err"); return; }
    u.pass = hash(pass);
    saveUsers(users);
    toast("Password updated successfully.");
    setTimeout(() => { window.location.href = "citizen-login.html"; }, 1200);
}

/* ---------- Shared Profile Forms ---------- */
function saveProfile(event) {
    event.preventDefault();
    const users = getUsers();
    const s = getSession();
    const u = users.find(x => x.email === s.email);
    u.name = $("#pName").value.trim();
    if ($("#pMobile")) u.mobile = $("#pMobile").value.trim();
    if ($("#pArea")) u.area = $("#pArea").value.trim();
    if ($("#pPhone")) u.phone = $("#pPhone").value.trim();
    saveUsers(users);
    setSession(u, !!localStorage.getItem("lc_session"));
    if ($("#userChip")) $("#userChip").textContent = u.name;
    toast("Profile updated.");
}

function changePassword(event) {
    event.preventDefault();
    const users = getUsers();
    const u = users.find(x => x.email === getSession().email);
    if (u.pass !== hash($("#curPass").value)) { toast("Current password is incorrect.", "err"); return; }
    if ($("#newPass").value !== $("#confPass").value) { toast("New passwords do not match.", "err"); return; }
    if ($("#newPass").value.length < 8) { toast("Password must be at least 8 characters.", "err"); return; }
    u.pass = hash($("#newPass").value);
    saveUsers(users);
    event.target.reset();
    toast("Password changed.");
}

/* ---------- Complaint Detail Modal & Printable Slip ---------- */
function timelineHtml(c) {
    return '<ul class="timeline">' + c.history.map(h =>
        '<li><span class="tl-dot"></span><div><b>' + esc(h.status) + '</b> <small>' + fmtDate(h.time) + '</small>' +
        (h.note ? '<p>' + esc(h.note) + '</p>' : '') + '</div></li>'
    ).join("") + '</ul>';
}

function mapLink(c) {
    return "https://www.openstreetmap.org/?mlat=" + encodeURIComponent(c.lat) + "&mlon=" + encodeURIComponent(c.lng) +
        "#map=17/" + encodeURIComponent(c.lat) + "/" + encodeURIComponent(c.lng);
}

function detailHtml(c, full) {
    const w = getUsers("worker").find(x => x.email === c.worker);
    const sla = checkSlaStatus(c);
    const row = (k, v) => '<tr><th>' + k + '</th><td>' + v + '</td></tr>';
    let t = row("Complaint ID", '<b>' + esc(c.id) + '</b> ' + badge(c.status) + ' ' + prioBadge(c.priority)) +
        row("SLA Target", sla.breached ? '<span class="badge badge-sla-breach">⚠ ' + sla.text + '</span>' : '<span class="small muted">' + sla.text + '</span>') +
        (c.poleId ? row("Pole Asset ID", '<b>' + esc(c.poleId) + '</b>') : '') +
        row("Fault Type", esc(c.type) + (c.aiConfidence ? ' <small>(AI Conf: ' + esc(c.aiConfidence) + ')</small>' : '')) +
        row("Description", esc(c.description)) +
        row("Location", esc(c.street) + ', ' + esc(c.city) + ', ' + esc(c.state) +
            ' <a href="' + mapLink(c) + '" target="_blank" rel="noopener">Open Map ↗</a>') +
        row("Reported", fmtDate(c.created));
    if (full) {
        const cu = getUsers("citizen").find(x => x.email === c.citizen);
        t += row("Citizen", esc(c.citizenName) + (cu ? '<br><small>' + esc(cu.email) + ' · ' + esc(cu.mobile || '') + '</small>' : ''));
    }
    t += row("Assigned Worker", w ? esc(w.name) + ' (' + esc(w.area || 'Field') + ')' : 'Unassigned');
    if (c.partsUsed) t += row("Parts Used", esc(c.partsUsed));
    if (c.workerNote) t += row("Worker Note", esc(c.workerNote));
    if (c.rating) t += row("Citizen Rating", '<span class="stars-static">' + stars(c.rating) + '</span>' + (c.feedback ? '<br>' + esc(c.feedback) : ''));
    return '<div class="detail-grid"><div><img class="detail-img" src="' + c.photo + '" alt="Fault photo" onclick="openImage(this.src)">' +
        (c.repairPhoto ? '<p class="muted small">After Repair Proof</p><img class="detail-img" src="' + c.repairPhoto + '" alt="Repair photo" onclick="openImage(this.src)">' : '') +
        '</div><div><table class="kv">' + t + '</table><div style="margin-top:12px" class="no-print"><button class="btn btn-sm btn-outline" onclick="window.print()">🖨 Print Work Order / Receipt</button></div></div></div><h4>Audit & Progress Timeline</h4>' + timelineHtml(c);
}

function viewComplaint(id) {
    const c = getComplaints().find(x => x.id === id);
    if (!c) return;
    const s = getSession();
    openModal("Complaint Details — " + c.id, detailHtml(c, s && s.role === "admin"), true);
}

/* ---------- Leaderboard Helper ---------- */
function renderLeaderboard(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const citizens = getUsers("citizen").sort((a, b) => (b.points || 0) - (a.points || 0));
    el.innerHTML = citizens.length ? '<table><thead><tr><th>Rank</th><th>Citizen</th><th>Reports</th><th>Civic Points</th><th>Badge</th></tr></thead><tbody>' +
        citizens.map((u, idx) => {
            const count = getComplaints().filter(c => c.citizen === u.email).length;
            const pts = u.points || 0;
            const tier = pts >= 120 ? "🌟 Street Guardian" : pts >= 60 ? "💡 Civic Champion" : "🌱 Active Contributor";
            const rCls = idx === 0 ? "rank-1" : idx === 1 ? "rank-2" : idx === 2 ? "rank-3" : "";
            return '<tr><td><span class="rank-badge ' + rCls + '">' + (idx + 1) + '</span></td><td><b>' + esc(u.name) + '</b></td><td>' + count + '</td><td><b>' + pts + ' pts</b></td><td>' + tier + '</td></tr>';
        }).join("") + '</tbody></table>' : '<p class="empty">No leaderboard data yet.</p>';
}

/* ---------- Dashboard Shell ---------- */
function toggleSidebar() { $("#sidebar").classList.toggle("open"); }

function initShell(role, renderers) {
    const user = requireRole(role);
    if (!user) return null;
    if ($("#userChip")) $("#userChip").textContent = user.name;
    const tabs = $$("#sideNav button[data-tab]");
    function show(tab, push) {
        if (!document.getElementById("tab-" + tab)) tab = tabs[0].dataset.tab;
        tabs.forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
        $$(".tab").forEach(s => s.classList.toggle("active", s.id === "tab-" + tab));
        $("#tabTitle").textContent = tabs.find(b => b.dataset.tab === tab).textContent.trim();
        $("#sidebar").classList.remove("open");
        if (renderers[tab]) renderers[tab]();
        updateBell();
        window.scrollTo(0, 0);
        if (push !== false) { try { history.replaceState(null, "", "#" + tab); } catch (e) {} }
    }
    tabs.forEach(b => b.addEventListener("click", () => show(b.dataset.tab)));
    window.showTab = show;
    show(location.hash.slice(1) || tabs[0].dataset.tab, false);
    return user;
}

/* ---------- Home Page ---------- */
function countUp(el, target) {
    if (!el) return;
    el.textContent = "0";
    if (!target) return;
    let n = 0;
    const step = Math.max(1, Math.ceil(target / 30));
    const t = setInterval(() => { n = Math.min(target, n + step); el.textContent = n; if (n >= target) clearInterval(t); }, 35);
}

function trackComplaint(event) {
    event.preventDefault();
    const id = $("#trackId").value.trim().toUpperCase();
    const box = $("#trackResult");
    const c = getComplaints().find(x => x.id === id);
    if (!c) { box.innerHTML = '<div class="track-card err">No complaint found with ID <b>' + esc(id) + '</b>.</div>'; return; }
    box.innerHTML = '<div class="track-card"><h3>' + esc(c.id) + ' ' + badge(c.status) + ' ' + prioBadge(c.priority) + '</h3><p><b>' + esc(c.type) + '</b> — ' +
        esc(c.street) + ', ' + esc(c.city) + '</p><p class="muted small">Reported ' + fmtDate(c.created) + '</p>' + timelineHtml(c) + '</div>';
}

function submitContact(event) {
    event.preventDefault();
    const msgs = DB.get("lc_messages", []);
    msgs.push({ id: "M" + Date.now(), name: $("#cName").value.trim(), email: $("#cEmail").value.trim(),
        message: $("#cMsg").value.trim(), time: new Date().toISOString(), read: false });
    DB.set("lc_messages", msgs);
    notifyAdmins("New inquiry from " + $("#cName").value.trim());
    event.target.reset();
    toast("Message sent! Our municipal team will reply soon.");
}

function initHome() {
    const list = getComplaints();
    countUp($("#statTotal"), list.length);
    countUp($("#statResolved"), list.filter(c => c.status === "Resolved").length);
    countUp($("#statWorkers"), getUsers("worker").length);
    countUp($("#statCitizens"), getUsers("citizen").length);

    const n = getNotices();
    if (n.length && $("#announce")) { $("#announce").style.display = "block"; renderNotices("#noticeBox"); }

    const tg = $("#navToggle"), nav = $("#mainNav");
    if (tg && nav) {
        tg.addEventListener("click", () => nav.classList.toggle("open"));
        $$("#mainNav a").forEach(a => a.addEventListener("click", () => nav.classList.remove("open")));
    }

    const top = $("#toTop");
    if (top) {
        window.addEventListener("scroll", () => { top.style.display = window.scrollY > 500 ? "block" : "none"; });
        top.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    }

    const s = getSession();
    if (s && $("#navDash")) {
        const link = $("#navDash");
        link.href = s.role + "-dashboard.html";
        link.style.display = "inline";
    }
}

document.addEventListener("DOMContentLoaded", () => {
    if (document.body.dataset.page === "home") initHome();
});
