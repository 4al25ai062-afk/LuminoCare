/* Worker Portal Logic (v3 - Clean Syntax) */
document.addEventListener("DOMContentLoaded", () => {
    const user = initShell("worker", {
        jobs: renderWorkerJobs,
        completed: renderWorkerCompleted,
        profile: loadWorkerProfile
    });
    if (!user) return;
});

function toggleWorkerDuty(avail) {
    const users = getUsers();
    const u = users.find(x => x.email === getSession().email);
    if (u) {
        u.available = avail;
        saveUsers(users);
        toast(avail ? "You are now ON DUTY." : "Status set to OFF DUTY.");
    }
}

function renderWorkerJobs() {
    const u = currentUser();
    $("#dutyToggle").checked = u.available !== false;

    const allMine = getComplaints().filter(c => c.worker === u.email);
    const active = sortNewest(allMine.filter(c => OPEN.includes(c.status)));
    const done = allMine.filter(c => c.status === "Resolved");

    $("#wAssignedCount").textContent = allMine.filter(c => c.status === "Assigned").length;
    $("#wProgressCount").textContent = allMine.filter(c => c.status === "In Progress").length;
    $("#wDoneCount").textContent = done.length;

    const rated = done.filter(c => c.rating);
    $("#wRatingAvg").textContent = rated.length
        ? (rated.reduce((s, c) => s + c.rating, 0) / rated.length).toFixed(1) + " ★"
        : "N/A";

    const box = $("#workerJobsList");
    if (!active.length) {
        box.innerHTML = '<p class="empty">🎉 Zero pending work orders! You are all caught up.</p>';
        return;
    }

    box.innerHTML = active.map(c => {
        const sla = checkSlaStatus(c);
        const safeId = esc(c.id);
        return '<div class="job-card">' +
            '<img class="job-img" src="' + c.photo + '" onclick="openImage(this.src)">' +
            '<div style="flex:1">' +
                '<h3>' + safeId + ' — ' + esc(c.type) + ' ' + prioBadge(c.priority) + ' ' + badge(c.status) + '</h3>' +
                '<p><b>Location:</b> ' + esc(c.street) + ', ' + esc(c.city) + ' (' + esc(c.state) + ') ' +
                (c.poleId ? '• <b>Pole:</b> ' + esc(c.poleId) : '') + '</p>' +
                '<p><b>Details:</b> ' + esc(c.description) + '</p>' +
                '<p class="small"><b>SLA Target:</b> ' + (sla.breached ? '<span style="color:var(--danger);font-weight:bold">' + sla.text + '</span>' : sla.text) + '</p>' +
                '<div class="job-actions">' +
                    '<a class="btn btn-sm btn-outline" href="' + mapLink(c) + '" target="_blank" rel="noopener">🧭 Navigate GPS ↗</a>' +
                    (c.status === "Assigned" ? '<button type="button" class="btn btn-sm btn-info" onclick="startRepairJob(\'' + safeId + '\')">🔧 Start On-Site Repair</button>' : '') +
                    '<button type="button" class="btn btn-sm" onclick="openCompleteModal(\'' + safeId + '\')">✅ Complete & Upload Proof</button>' +
                    '<button type="button" class="btn btn-sm btn-outline" onclick="viewComplaint(\'' + safeId + '\')">Work Order</button>' +
                '</div>' +
            '</div>' +
        '</div>';
    }).join("");
}

function startRepairJob(id) {
    changeStatus(id, "In Progress", "Technician arrived on-site and started repair");
    toast("Job " + id + " marked In Progress.");
    renderWorkerJobs();
}

function openCompleteModal(id) {
    let proofDataUrl = "";
    const body = openModal("Complete Repair — " + id,
        '<label>1. Upload After-Repair Photo Proof *</label>' +
        '<input type="file" id="repairProofInput" accept="image/*" capture="environment" required>' +
        '<img id="repairProofPreview" style="display:none;max-height:180px;margin-top:10px;border-radius:8px">' +
        '<label>2. Spare Parts / Components Replaced</label>' +
        '<input type="text" id="partsInput" placeholder="e.g. 120W LED Driver, Photocell Sensor, Fuse">' +
        '<label>3. Technician Resolution Note *</label>' +
        '<textarea id="workNoteInput" placeholder="Describe work completed and voltage/lux verification..." required></textarea>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" onclick="closeModal()">Cancel</button>' +
        '<button type="button" class="btn" id="finishJobBtn">Submit & Close Ticket</button></div>');

    $("#repairProofInput", body).onchange = e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        compressImage(f, 800, url => {
            proofDataUrl = url;
            const img = $("#repairProofPreview", body);
            img.src = url;
            img.style.display = "block";
        });
    };

    $("#finishJobBtn", body).onclick = () => {
        const note = $("#workNoteInput", body).value.trim();
        const parts = $("#partsInput", body).value.trim();
        if (!note) { toast("Please enter a technician resolution note.", "err"); return; }

        changeStatus(id, "Resolved", note, {
            repairPhoto: proofDataUrl || PLACEHOLDER,
            workerNote: note,
            partsUsed: parts || "Standard maintenance",
            resolved: new Date().toISOString()
        });
        notifyAdmins("Technician resolved complaint " + id);
        closeModal();
        toast("Great job! Repair " + id + " completed.");
        renderWorkerJobs();
    };
}

function renderWorkerCompleted() {
    const u = currentUser();
    const done = sortNewest(getComplaints().filter(c => c.worker === u.email && c.status === "Resolved"));
    const tbody = $("#workerCompletedTable");
    if (!done.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty">No completed repairs yet.</td></tr>';
        return;
    }
    tbody.innerHTML = done.map(c =>
        '<tr><td><img class="thumb" src="' + (c.repairPhoto || c.photo) + '" onclick="openImage(this.src)"></td>' +
        '<td><b>' + esc(c.id) + '</b><br><small>' + fmtDate(c.resolved) + '</small></td>' +
        '<td>' + esc(c.type) + '</td><td>' + esc(c.street) + ', ' + esc(c.city) + '</td>' +
        '<td>' + esc(c.partsUsed || "-") + '</td>' +
        '<td>' + (c.rating ? '<span class="stars-static">' + stars(c.rating) + '</span>' : '<small class="muted">Unrated</small>') + '</td></tr>'
    ).join("");
}

function loadWorkerProfile() {
    const u = currentUser();
    $("#pName").value = u.name;
    $("#pArea").value = u.area || "";
    $("#pPhone").value = u.phone || "";
}
