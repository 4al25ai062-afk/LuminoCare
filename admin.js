/* Admin Dashboard Logic (v3 - Clean Syntax) */
let aMap = null;

document.addEventListener("DOMContentLoaded", () => {
    const user = initShell("admin", {
        overview: renderAdminOverview,
        complaints: renderAdminComplaints,
        livemap: renderAdminLiveMap,
        poles: renderPoleRegistry,
        workers: renderWorkersTab,
        citizens: renderCitizensTab,
        notices: renderNoticesTab,
        system: () => {}
    });
    if (!user) return;
    fillSelect("aFilterStatus", STATUSES, "All Statuses");
    fillSelect("aFilterPrio", PRIORITIES, "All Priorities");
    fillSelect("newPoleState", STATES);
});

function renderAdminOverview() {
    const list = getComplaints();
    $("#aTotal").textContent = list.length;
    $("#aPending").textContent = list.filter(c => c.status === "Pending").length;
    $("#aOpen").textContent = list.filter(c => OPEN.includes(c.status)).length;
    $("#aResolved").textContent = list.filter(c => c.status === "Resolved").length;
    $("#aSlaBreach").textContent = list.filter(c => checkSlaStatus(c).breached).length;

    const resolvedList = list.filter(c => c.status === "Resolved" && c.resolved);
    if (resolvedList.length) {
        const avgMs = resolvedList.reduce((acc, c) => acc + (new Date(c.resolved) - new Date(c.created)), 0) / resolvedList.length;
        $("#aAvgTime").textContent = fmtDuration(avgMs);
    } else {
        $("#aAvgTime").textContent = "N/A";
    }

    barChart("#chartTypes", TYPES.map(t => ({
        label: t,
        value: list.filter(c => c.type === t).length
    })).filter(x => x.value > 0));

    barChart("#chartStatuses", STATUSES.map(s => ({
        label: s,
        value: list.filter(c => c.status === s).length
    })));

    const urgent = sortNewest(list.filter(c => !CLOSED.includes(c.status) && (c.priority === "High" || checkSlaStatus(c).breached)));
    const tbody = $("#aUrgentList");
    tbody.innerHTML = urgent.length ? urgent.map(c => {
        const sla = checkSlaStatus(c);
        const w = getUsers("worker").find(x => x.email === c.worker);
        return '<tr><td><b>' + esc(c.id) + '</b></td><td>' + esc(c.type) + ' ' + prioBadge(c.priority) + '</td>' +
            '<td>' + esc(c.street) + ', ' + esc(c.city) + '</td>' +
            '<td>' + (sla.breached ? '<span class="badge badge-sla-breach">' + sla.text + '</span>' : sla.text) + '</td>' +
            '<td>' + (w ? esc(w.name) : '<span class="muted">Unassigned</span>') + '</td>' +
            '<td><button type="button" class="btn btn-sm" onclick="showTab(\'complaints\')">Manage</button></td></tr>';
    }).join("") : '<tr><td colspan="6" class="empty">No urgent escalations right now.</td></tr>';
}

function renderAdminComplaints() {
    const q = ($("#aSearch").value || "").toLowerCase();
    const st = $("#aFilterStatus").value;
    const pr = $("#aFilterPrio").value;
    let list = sortNewest(getComplaints());
    if (st) list = list.filter(c => c.status === st);
    if (pr) list = list.filter(c => c.priority === pr);
    if (q) list = list.filter(c => (c.id + " " + c.citizenName + " " + c.street + " " + c.city + " " + c.poleId).toLowerCase().includes(q));

    const workers = getUsers("worker").filter(w => w.status === "active");
    const tbody = $("#aComplaintTable");
    if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty">No complaints match your filters.</td></tr>';
        return;
    }

    tbody.innerHTML = list.map(c => {
        const sla = checkSlaStatus(c);
        const safeId = esc(c.id);
        const workerOpts = '<option value="">-- Unassigned --</option>' +
            workers.map(w => '<option value="' + esc(w.email) + '"' + (c.worker === w.email ? ' selected' : '') + '>' +
                esc(w.name) + ' (' + esc(w.area || 'General') + ')</option>').join("");

        return '<tr>' +
            '<td><img class="thumb" src="' + c.photo + '" onclick="openImage(this.src)"></td>' +
            '<td><b>' + safeId + '</b><br><small>' + fmtDate(c.created) + '</small></td>' +
            '<td>' + esc(c.type) + '<br>' + prioBadge(c.priority) + '</td>' +
            '<td>' + esc(c.street) + ', ' + esc(c.city) + (c.poleId ? '<br><small>Pole: <b>' + esc(c.poleId) + '</b></small>' : '') + '</td>' +
            '<td>' + badge(c.status) + '<br><small>' + sla.text + '</small></td>' +
            '<td><select onchange="assignWorkerToComplaint(\'' + safeId + '\', this.value)" ' + (CLOSED.includes(c.status) ? 'disabled' : '') + '>' + workerOpts + '</select></td>' +
            '<td><div class="actions">' +
                '<button type="button" class="btn btn-sm btn-outline" onclick="viewComplaint(\'' + safeId + '\')">View</button>' +
                (!CLOSED.includes(c.status) ? '<button type="button" class="btn btn-sm btn-danger" onclick="rejectComplaint(\'' + safeId + '\')">Reject</button>' : '') +
            '</div></td>' +
            '</tr>';
    }).join("");
}

function assignWorkerToComplaint(id, workerEmail) {
    if (!workerEmail) return;
    const w = getUsers("worker").find(x => x.email === workerEmail);
    changeStatus(id, "Assigned", "Assigned to technician " + w.name, { worker: workerEmail });
    addNotif(workerEmail, "New repair job assigned: " + id);
    toast("Assigned " + id + " to " + w.name);
    renderAdminComplaints();
}

function rejectComplaint(id) {
    promptBox("Reject Complaint " + id, "Reason for rejection (visible to citizen):", reason => {
        changeStatus(id, "Rejected", "Rejected: " + reason);
        toast("Complaint " + id + " marked Rejected.");
        renderAdminComplaints();
    });
}

function exportComplaintsCsv() {
    const list = getComplaints();
    const headers = ["ID", "Citizen", "PoleID", "Type", "Priority", "Status", "City", "State", "Street", "Created", "Resolved"];
    const rows = list.map(c => [c.id, c.citizenName, c.poleId, c.type, c.priority, c.status, c.city, c.state, c.street, c.created, c.resolved || ""]
        .map(v => '"' + String(v || "").replace(/"/g, '""') + '"').join(","));
    downloadFile("luminocare_complaints_" + new Date().toISOString().slice(0, 10) + ".csv", headers.join(",") + "\n" + rows.join("\n"), "text/csv");
    toast("CSV report downloaded.");
}

function renderAdminLiveMap() {
    if (!aMap && typeof L !== "undefined") {
        aMap = L.map("adminFullMap").setView([20.5937, 78.9629], 5);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap" }).addTo(aMap);
    }
    if (aMap && typeof L !== "undefined") {
        setTimeout(() => {
            aMap.invalidateSize();
            aMap.eachLayer(layer => { if (layer instanceof L.Marker) aMap.removeLayer(layer); });
            getComplaints().forEach(c => {
                if (c.lat && c.lng) {
                    L.marker([+c.lat, +c.lng]).addTo(aMap)
                        .bindPopup("<b>" + esc(c.id) + "</b> (" + esc(c.status) + ")<br>" + esc(c.type) + "<br>" + esc(c.street) + ", " + esc(c.city));
                }
            });
        }, 200);
    }
}

function renderPoleRegistry() {
    const poles = getPoles();
    $("#poleTableBody").innerHTML = poles.map(p => {
        const pid = esc(p.poleId);
        return '<tr><td><b>' + pid + '</b></td><td>' + esc(p.zone) + '</td>' +
            '<td>' + esc(p.street) + ', ' + esc(p.city) + '</td><td>' + esc(p.wattage) + '</td>' +
            '<td>' + badge(p.status === "Active" ? "Resolved" : "Pending") + ' <small>' + esc(p.status) + '</small></td>' +
            '<td><button type="button" class="btn btn-sm btn-danger" onclick="deletePole(\'' + pid + '\')">Remove</button></td></tr>';
    }).join("");
}

function addNewPole(event) {
    event.preventDefault();
    const poles = getPoles();
    const poleId = $("#newPoleId").value.trim().toUpperCase();
    if (poles.some(p => p.poleId === poleId)) { toast("Pole ID already exists.", "err"); return; }
    poles.push({
        poleId: poleId,
        zone: $("#newPoleZone").value,
        wattage: $("#newPoleWatt").value.trim(),
        state: $("#newPoleState").value,
        city: $("#newPoleCity").value.trim(),
        street: $("#newPoleStreet").value.trim(),
        lat: $("#newPoleLat").value.trim(),
        lng: $("#newPoleLng").value.trim(),
        status: "Active",
        installed: new Date().toISOString().slice(0, 10)
    });
    savePoles(poles);
    event.target.reset();
    toast("Pole " + poleId + " registered in municipal GIS.");
    renderPoleRegistry();
}

function deletePole(poleId) {
    savePoles(getPoles().filter(p => p.poleId !== poleId));
    toast("Pole removed.");
    renderPoleRegistry();
}

function renderWorkersTab() {
    const workers = getUsers("worker");
    const complaints = getComplaints();
    $("#workerTableBody").innerHTML = workers.map(w => {
        const active = complaints.filter(c => c.worker === w.email && OPEN.includes(c.status)).length;
        const done = complaints.filter(c => c.worker === w.email && c.status === "Resolved").length;
        return '<tr><td><b>' + esc(w.name) + '</b><br><small>' + esc(w.email) + '</small></td>' +
            '<td>' + esc(w.area || "General") + '</td><td>' + esc(w.phone || "-") + '</td>' +
            '<td>' + (w.available !== false ? "🟢 On Duty" : "🔴 Off Duty") + '</td>' +
            '<td><b>' + active + '</b></td><td>' + done + '</td>' +
            '<td>' + badge(w.status) + '</td></tr>';
    }).join("");
}

function addWorkerAccount(event) {
    event.preventDefault();
    const users = getUsers();
    const email = $("#wEmail").value.trim().toLowerCase();
    if (users.some(u => u.email === email)) { toast("Email already exists.", "err"); return; }
    users.push({
        role: "worker",
        name: $("#wName").value.trim(),
        email: email,
        area: $("#wZone").value,
        phone: $("#wPhone").value.trim(),
        pass: hash($("#wPass").value),
        status: "active",
        available: true
    });
    saveUsers(users);
    event.target.reset();
    toast("Field technician added.");
    renderWorkersTab();
}

function renderCitizensTab() {
    renderLeaderboard("adminLeaderboardBox");
    const citizens = getUsers("citizen");
    $("#citizenTableBody").innerHTML = citizens.map(u => {
        const em = esc(u.email);
        return '<tr><td><b>' + esc(u.name) + '</b></td><td>' + em + '</td><td>' + esc(u.mobile || "-") + '</td>' +
            '<td>' + (u.points || 0) + ' pts</td><td>' + badge(u.status) + '</td>' +
            '<td><button type="button" class="btn btn-sm btn-outline" onclick="toggleUserBlock(\'' + em + '\')">' +
            (u.status === "blocked" ? "Unblock" : "Suspend") + '</button></td></tr>';
    }).join("");
}

function toggleUserBlock(email) {
    const users = getUsers();
    const u = users.find(x => x.email === email);
    if (u) {
        u.status = u.status === "blocked" ? "active" : "blocked";
        saveUsers(users);
        toast("Updated account status for " + u.name);
        renderCitizensTab();
    }
}

function renderNoticesTab() {
    renderNotices("#adminNoticesList");
    const msgs = DB.get("lc_messages", []).slice().reverse();
    $("#contactMessagesList").innerHTML = msgs.length ? msgs.map(m =>
        '<div class="notice"><b>' + esc(m.name) + '</b> <small>(' + esc(m.email) + ')</small><p>' + esc(m.message) + '</p><small>' + fmtDate(m.time) + '</small></div>'
    ).join("") : '<p class="muted">No citizen messages yet.</p>';
}

function publishNotice(event) {
    event.preventDefault();
    const notices = getNotices();
    notices.push({ id: "N" + Date.now(), title: $("#nTitle").value.trim(), text: $("#nText").value.trim(), time: new Date().toISOString() });
    DB.set("lc_notices", notices);
    event.target.reset();
    toast("Announcement published live.");
    renderNoticesTab();
}

function downloadFullBackup() {
    const snapshot = {
        exportedAt: new Date().toISOString(),
        users: getUsers(),
        complaints: getComplaints(),
        poles: getPoles(),
        notices: getNotices()
    };
    downloadFile("luminocare_backup_" + new Date().toISOString().slice(0, 10) + ".json", JSON.stringify(snapshot, null, 2), "application/json");
    toast("Full JSON backup downloaded.");
}

function restoreFullBackup(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const data = JSON.parse(reader.result);
            if (data.users) saveUsers(data.users);
            if (data.complaints) safeSave(data.complaints);
            if (data.poles) savePoles(data.poles);
            if (data.notices) DB.set("lc_notices", data.notices);
            toast("Database restored successfully!");
            renderAdminOverview();
        } catch (e) {
            toast("Invalid JSON backup file.", "err");
        }
    };
    reader.readAsText(file);
}

function resetDemoDatabase() {
    confirmBox("Reset all data back to initial demo records? Any new entries will be cleared.", () => {
        localStorage.removeItem("lc_seeded_v4");
        seed();
        toast("Demo database restored.");
        renderAdminOverview();
    }, "Reset Now");
}
