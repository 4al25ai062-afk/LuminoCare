/* Citizen Dashboard Logic (v3 - Clean Syntax) */
let cMap = null, cMarker = null, currentPhotoData = "";

document.addEventListener("DOMContentLoaded", () => {
    const user = initShell("citizen", {
        overview: renderCitizenOverview,
        report: initCitizenReportForm,
        history: renderCitizenHistory,
        leaderboard: () => renderLeaderboard("citizenLeaderboardBox"),
        profile: loadCitizenProfile
    });
    if (!user) return;
    fillSelect("faultType", TYPES);
    fillSelect("state", STATES, "-- Select State --");
    fillSelect("cFilterStatus", STATUSES, "All Statuses");
});

function renderCitizenOverview() {
    const u = currentUser();
    const mine = getComplaints().filter(c => c.citizen === u.email);
    $("#cTotal").textContent = mine.length;
    $("#cOpen").textContent = mine.filter(c => !CLOSED.includes(c.status)).length;
    $("#cResolved").textContent = mine.filter(c => c.status === "Resolved").length;
    $("#cPoints").textContent = u.points || 0;
    renderNotices("#cNotices");
}

function initCitizenReportForm() {
    const poles = getPoles();
    const sel = $("#poleSelect");
    sel.innerHTML = '<option value="">-- Select Registered Pole ID (or enter manually) --</option>' +
        poles.map(p => '<option value="' + esc(p.poleId) + '">' + esc(p.poleId) + ' — ' + esc(p.street) + ' (' + esc(p.city) + ')</option>').join("");

    if (!cMap && typeof L !== "undefined") {
        cMap = L.map("indiaMap").setView([20.5937, 78.9629], 5);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: "© OpenStreetMap"
        }).addTo(cMap);
        cMap.on("click", e => {
            setCitizenPin(e.latlng.lat.toFixed(5), e.latlng.lng.toFixed(5));
        });
    }
    if (cMap) setTimeout(() => cMap.invalidateSize(), 200);
}

function setCitizenPin(lat, lng) {
    $("#latitude").value = lat;
    $("#longitude").value = lng;
    $("#locationMessage").textContent = "Pinned coordinates: " + lat + ", " + lng;
    if (cMap && typeof L !== "undefined") {
        if (cMarker) cMarker.setLatLng([lat, lng]);
        else cMarker = L.marker([lat, lng]).addTo(cMap);
        cMap.setView([lat, lng], 15);
    }
}

function detectCitizenLocation() {
    if (!navigator.geolocation) { toast("Geolocation not supported by your browser.", "err"); return; }
    $("#locationMessage").textContent = "Fetching GPS coordinates...";
    navigator.geolocation.getCurrentPosition(pos => {
        setCitizenPin(pos.coords.latitude.toFixed(5), pos.coords.longitude.toFixed(5));
        toast("Live GPS location captured!");
    }, () => {
        toast("Unable to get GPS. Click directly on the map to pin location.", "warn");
    });
}

function applyPolePreset(poleId) {
    if (!poleId) return;
    const p = getPoles().find(x => x.poleId === poleId);
    if (!p) return;
    $("#state").value = p.state;
    $("#city").value = p.city;
    $("#street").value = p.street;
    setCitizenPin(p.lat, p.lng);
    toast("Auto-filled location from " + poleId);
}

function handlePhotoUpload(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    compressImage(file, 800, (dataUrl, imgEl) => {
        currentPhotoData = dataUrl;
        const prev = $("#photoPreview");
        prev.src = dataUrl;
        prev.style.display = "block";

        runAiImageAnalysis(file, imgEl, res => {
            $("#faultType").value = res.type;
            $("#faultPriority").value = res.priority;
            $("#aiConf").textContent = res.confidence + " AI Match";
            $("#aiInsight").textContent = "Detected: " + res.type + " (" + res.priority + " Priority) — " + res.insight;
            $("#aiBox").classList.add("show");
            toast("AI Classifier auto-selected: " + res.type);
        });
    });
}

function submitCitizenComplaint(event) {
    event.preventDefault();
    const u = currentUser();
    const list = getComplaints();
    const id = nextId(list);
    const poleId = $("#poleSelect").value;
    const type = $("#faultType").value;
    const priority = $("#faultPriority").value;
    const conf = $("#aiConf").textContent || "88%";

    const newComplaint = {
        id: id,
        citizen: u.email,
        citizenName: u.name,
        poleId: poleId,
        type: type,
        priority: priority,
        aiConfidence: conf,
        description: $("#faultDescription").value.trim(),
        state: $("#state").value,
        city: $("#city").value.trim(),
        street: $("#street").value.trim(),
        lat: $("#latitude").value.trim(),
        lng: $("#longitude").value.trim(),
        photo: currentPhotoData || PLACEHOLDER,
        status: "Pending",
        worker: "",
        repairPhoto: "",
        workerNote: "",
        partsUsed: "",
        created: new Date().toISOString(),
        history: [{ status: "Pending", time: new Date().toISOString(), note: "Complaint submitted with AI pre-check" }]
    };

    list.push(newComplaint);
    if (!safeSave(list)) return;

    if (poleId) updatePoleStatus(poleId, "Faulty");
    awardPoints(u.email, 10);
    notifyAdmins("New " + priority + " Priority complaint " + id + " in " + newComplaint.city);

    event.target.reset();
    currentPhotoData = "";
    $("#photoPreview").style.display = "none";
    $("#aiBox").classList.remove("show");
    toast("Complaint " + id + " submitted! You earned +10 Civic Points.");
    showTab("history");
}

function renderCitizenHistory() {
    const u = currentUser();
    const q = ($("#cSearch").value || "").toLowerCase();
    const st = $("#cFilterStatus").value;
    let mine = sortNewest(getComplaints().filter(c => c.citizen === u.email));
    if (st) mine = mine.filter(c => c.status === st);
    if (q) mine = mine.filter(c => (c.id + " " + c.type + " " + c.street + " " + c.city).toLowerCase().includes(q));

    const tbody = $("#complaintList");
    if (!mine.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty">No complaints match your filter.</td></tr>';
        return;
    }

    tbody.innerHTML = mine.map(c => {
        const sla = checkSlaStatus(c);
        const safeId = esc(c.id);
        let btns = '<button type="button" class="btn btn-sm btn-outline" onclick="viewComplaint(\'' + safeId + '\')">Details</button>';
        if (c.status === "Pending") {
            btns += ' <button type="button" class="btn btn-sm btn-danger" onclick="cancelCitizenComplaint(\'' + safeId + '\')">Cancel</button>';
        }
        if (c.status === "Resolved" && !c.rating) {
            btns += ' <button type="button" class="btn btn-sm" onclick="openRateModal(\'' + safeId + '\')">⭐ Rate</button>';
        }
        return '<tr>' +
            '<td><img class="thumb" src="' + c.photo + '" onclick="openImage(this.src)"></td>' +
            '<td><b>' + safeId + '</b><br><small>' + fmtDate(c.created) + '</small></td>' +
            '<td>' + esc(c.type) + '<br>' + prioBadge(c.priority) + '</td>' +
            '<td>' + esc(c.street) + ', ' + esc(c.city) + '</td>' +
            '<td>' + badge(c.status) + '<br><small>' + sla.text + '</small></td>' +
            '<td><div class="actions">' + btns + '</div></td>' +
            '</tr>';
    }).join("");
}

function cancelCitizenComplaint(id) {
    confirmBox("Are you sure you want to cancel complaint " + id + "?", () => {
        changeStatus(id, "Cancelled", "Cancelled by citizen");
        toast("Complaint " + id + " cancelled.");
        renderCitizenHistory();
    }, "Yes, Cancel");
}

function openRateModal(id) {
    let selectedStars = 5;
    const body = openModal("Rate Repair Service — " + id,
        '<p class="muted">How satisfied are you with the streetlight restoration?</p>' +
        '<div class="rating-input" id="starPicker">' +
        [1,2,3,4,5].map(n => '<span data-v="' + n + '" class="on">★</span>').join("") +
        '</div><label>Feedback Comment</label><textarea id="rateComment" placeholder="Share your experience..."></textarea>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" onclick="closeModal()">Close</button>' +
        '<button type="button" class="btn" id="submitRateBtn">Submit Rating</button></div>');

    $$("#starPicker span", body).forEach(sp => {
        sp.onclick = () => {
            selectedStars = +sp.dataset.v;
            $$("#starPicker span", body).forEach(s => s.classList.toggle("on", +s.dataset.v <= selectedStars));
        };
    });

    $("#submitRateBtn", body).onclick = () => {
        const fb = $("#rateComment", body).value.trim();
        updateComplaint(id, c => { c.rating = selectedStars; c.feedback = fb; });
        closeModal();
        toast("Thank you for rating repair " + id + "!");
        renderCitizenHistory();
    };
}

function loadCitizenProfile() {
    const u = currentUser();
    $("#pName").value = u.name;
    $("#pMobile").value = u.mobile || "";
    $("#pEmail").value = u.email;
}
