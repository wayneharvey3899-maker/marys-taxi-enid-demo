const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const LANDMARKS = ["Integris Bass Baptist Health Center, 600 S Monroe St, Enid, OK", "St. Mary's Regional Medical Center, 305 S 5th St, Enid, OK",
  "Vance AFB Main Gate, Enid, OK", "Enid Woodring Regional Airport, Enid, OK", "Oakwood Mall, Enid, OK", "NOC Enid, 2929 E Randolph Ave, Enid, OK", "Downtown Square, Enid, OK"];
const LABELS = ["Integris Bass Baptist", "St. Mary's Regional", "Vance AFB Gate", "Woodring Airport", "Oakwood Mall", "NOC Enid", "Downtown Square"];
const STATUSES = ["scheduled", "confirmed", "dispatched", "en_route", "completed", "cancelled", "no_show"];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const todayChicago = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());

// ---------- Local demo data store (no backend; saved in this browser with localStorage) ----------
const DB_KEY = "marysTaxiPublicDemoData_v1";
const CAPACITY = 4;
const ALL_SLOTS = []; for (let h = 5; h < 24; h++) for (const m of [0, 30]) ALL_SLOTS.push(String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0"));
const nowChicagoHM = () => new Intl.DateTimeFormat("en-GB", { timeZone: "America/Chicago", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).replace(/^24/, "00");
const nowStamp = () => new Date().toISOString();
const addDaysLocal = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const HOME = "My home in Enid, OK (driver calls for exact address)";

function seedDB() {
  const t = todayChicago(), tm = addDaysLocal(t, 1);
  const drivers = [
    { id: 1, name: "DEMO Driver A", cab_number: "Cab #1", status: "available" },
    { id: 2, name: "DEMO Driver B", cab_number: "Cab #2", status: "available" },
    { id: 3, name: "DEMO Driver C", cab_number: "Cab #3", status: "off_duty" },
  ];
  const mk = (id, code, name, phone, pickup, drop, date, slot, status, driver_id, access) => ({
    id, confirmation_code: code, rider_name: name, rider_phone: phone, rider_email: "", pickup_address: pickup, dropoff_address: drop,
    ride_date: date, time_slot: slot, passengers: 1, accessibility_notes: access || "", special_notes: "Sample demo ride", round_trip: false,
    return_time_slot: null, status, driver_id: driver_id || null, dispatch_notes: "",
    events: [{ created_at: nowStamp(), event_type: "created", actor: "demo", details: "Sample demo ride" }] });
  const rides = [
    mk(1, "MT-4821", "Dorothy M. (sample)", "580-555-0142", HOME, LANDMARKS[0], t, "10:00", "confirmed", 1, "Walker"),
    mk(2, "MT-7350", "Harold P. (sample)", "580-555-0167", HOME, LANDMARKS[1], t, "13:00", "scheduled", null, ""),
    mk(3, "MT-2196", "Evelyn R. (sample)", "580-555-0188", LANDMARKS[4], HOME, t, "15:30", "dispatched", 2, ""),
    mk(4, "MT-6043", "Walter J. (sample)", "580-555-0119", HOME, LANDMARKS[0], tm, "09:00", "scheduled", null, "Wheelchair"),
    mk(5, "MT-3577", "Ruth A. (sample)", "580-555-0135", HOME, LANDMARKS[6], tm, "13:00", "confirmed", null, ""),
  ];
  return { seedDate: t, nextId: 6, rides, drivers };
}
let db = null;
function loadDB() {
  if (db) return db;
  try { const p = JSON.parse(localStorage.getItem(DB_KEY) || "null"); if (p && Array.isArray(p.rides) && Array.isArray(p.drivers)) db = p; } catch (e) {}
  if (!db) { db = seedDB(); saveDB(); }
  if (db.seedDate !== todayChicago()) { const shift = db.seedDate; db.rides.forEach(r => { if (r.special_notes === "Sample demo ride") { const off = Math.round((new Date(r.ride_date + "T12:00:00Z") - new Date(shift + "T12:00:00Z")) / 86400000); r.ride_date = addDaysLocal(todayChicago(), off); } }); db.seedDate = todayChicago(); saveDB(); }
  return db;
}
function saveDB() { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) {} }
function resetDB() { db = seedDB(); saveDB(); }
const fail = (msg) => { throw Object.assign(new Error(msg), { data: { error: msg } }); };
const withDriver = (r, events) => { const d = { ...r, driver: db.drivers.find(x => x.id === r.driver_id) || null }; if (!events) delete d.events; return d; };
const slotBooked = (date, slot) => db.rides.filter(r => !["cancelled", "no_show"].includes(r.status) && r.ride_date === date && (r.time_slot === slot || (r.round_trip && r.return_time_slot === slot))).length;
function slotList(date) {
  const today = todayChicago(), hm = nowChicagoHM();
  return ALL_SLOTS.map(s => { const booked = slotBooked(date, s); return { time_slot: s, booked, capacity: CAPACITY, available: booked < CAPACITY, past: date < today || (date === today && s <= hm) }; });
}
function newCode() {
  for (let i = 0; i < 500; i++) { const c = "MT-" + (1000 + Math.floor(Math.random() * 9000)); if (!db.rides.some(r => r.confirmation_code === c)) return c; }
  return "MT-" + Date.now().toString().slice(-6);
}
const digits = s => String(s || "").replace(/\D/g, "");
function searchRides(p) {
  let out = db.rides.slice();
  if (p.get("date")) out = out.filter(r => r.ride_date === p.get("date"));
  if (p.get("status")) out = out.filter(r => r.status === p.get("status"));
  const q = (p.get("q") || "").trim().toLowerCase();
  if (q) {
    const qd = digits(q);
    out = out.filter(r => [r.rider_name, r.rider_phone, r.pickup_address, r.dropoff_address, r.confirmation_code].some(v => String(v || "").toLowerCase().includes(q))
      || (qd.length >= 7 && digits(r.rider_phone).endsWith(qd.slice(-10))));
  }
  out.sort((a, b) => (a.ride_date + a.time_slot).localeCompare(b.ride_date + b.time_slot));
  return { rides: out.map(r => withDriver(r, false)) };
}
function createRide(b) {
  b = b || {};
  if (b.idempotency_key) { const ex = db.rides.find(r => r.idempotency_key === b.idempotency_key); if (ex) return withDriver(ex, false); }
  if (!String(b.rider_name || "").trim()) fail("Please enter your name.");
  if (digits(b.rider_phone).length < 10) fail("Please enter a 10-digit phone number.");
  const date = b.ride_date || todayChicago();
  if (date < todayChicago()) fail("The date cannot be in the past.");
  if (!ALL_SLOTS.includes(b.time_slot)) fail("Please pick a pick-up time.");
  if (slotBooked(date, b.time_slot) >= CAPACITY) fail("That pick-up time is full.");
  if (b.round_trip) { if (!ALL_SLOTS.includes(b.return_time_slot)) fail("Please pick a return time."); if (slotBooked(date, b.return_time_slot) >= CAPACITY) fail("That return time is full."); }
  const r = { id: db.nextId++, confirmation_code: newCode(), rider_name: String(b.rider_name).trim(), rider_phone: String(b.rider_phone).trim(),
    rider_email: b.rider_email || "", pickup_address: b.pickup_address || "", dropoff_address: b.dropoff_address || "", ride_date: date, time_slot: b.time_slot,
    passengers: +b.passengers || 1, accessibility_notes: b.accessibility_notes || "", special_notes: b.special_notes || "", round_trip: !!b.round_trip,
    return_time_slot: b.round_trip ? b.return_time_slot : null, status: "scheduled", driver_id: null, dispatch_notes: "", idempotency_key: b.idempotency_key || null,
    events: [{ created_at: nowStamp(), event_type: "created", actor: "rider", details: "Ride booked (demo)" }] };
  db.rides.push(r); saveDB();
  return withDriver(r, false);
}
function findRide(id) { const r = db.rides.find(x => String(x.id) === String(id)); if (!r) fail("Ride not found."); return r; }
function cancelRide(id, body) {
  const r = findRide(id);
  if (r.status !== "cancelled") { r.status = "cancelled"; r.events.push({ created_at: nowStamp(), event_type: "cancelled", actor: (body && body.actor) || "rider", details: (body && body.reason) || "Cancelled" }); saveDB(); }
  return withDriver(r, true);
}
function updateRide(id, body) {
  const r = findRide(id); body = body || {};
  if ("driver_id" in body) { r.driver_id = body.driver_id; const d = db.drivers.find(x => x.id === body.driver_id); r.events.push({ created_at: nowStamp(), event_type: "driver_assigned", actor: "dispatcher", details: d ? d.cab_number + " - " + d.name : "Unassigned" }); }
  if (body.status) { r.status = body.status; r.events.push({ created_at: nowStamp(), event_type: "status", actor: "dispatcher", details: "Status set to " + body.status }); }
  if ("dispatch_notes" in body) r.dispatch_notes = body.dispatch_notes;
  saveDB(); return withDriver(r, true);
}
function stats() {
  const t = todayChicago(), c = s => db.rides.filter(r => r.status === s).length;
  return { today: db.rides.filter(r => r.ride_date === t).length, scheduled: c("scheduled"), confirmed: c("confirmed"), dispatched: c("dispatched"), en_route: c("en_route"), completed: c("completed"), cancelled: c("cancelled"), total: db.rides.length };
}
async function api(path, opts = {}) {
  loadDB();
  const method = (opts.method || "GET").toUpperCase();
  const [p, qs] = path.split("?"); const params = new URLSearchParams(qs || ""); const body = opts.body;
  let m;
  if (p === "/api/slots") { const d = params.get("date") || todayChicago(); return { date: d, slots: slotList(d) }; }
  if (p === "/api/rides" && method === "POST") return createRide(body);
  if (p === "/api/rides") return searchRides(params);
  if ((m = p.match(/^\/api\/rides\/code\/(.+)$/))) { const code = decodeURIComponent(m[1]).toUpperCase(); const r = db.rides.find(x => x.confirmation_code === code); if (!r) fail("No ride found for that confirmation code"); return withDriver(r, true); }
  if ((m = p.match(/^\/api\/rides\/(\d+)\/cancel$/))) return cancelRide(m[1], body);
  if ((m = p.match(/^\/api\/rides\/(\d+)$/))) return method === "PATCH" ? updateRide(m[1], body) : withDriver(findRide(m[1]), true);
  if (p === "/api/stats") return stats();
  if (p === "/api/drivers") return { drivers: db.drivers.map(d => ({ ...d })) };
  if ((m = p.match(/^\/api\/drivers\/(\d+)$/))) { const d = db.drivers.find(x => String(x.id) === m[1]); if (d && body && body.status) d.status = body.status; saveDB(); return d; }
  if (p === "/api/schedule") { const date = params.get("date") || todayChicago(); return { date, slots: slotList(date).map(s => ({ ...s, rides: db.rides.filter(r => r.ride_date === date && (r.time_slot === s.time_slot || (r.round_trip && r.return_time_slot === s.time_slot))) })) }; }
  fail("Unknown request");
}
const fmt12 = t => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

// tabs
$$("#tabs button").forEach(b => b.onclick = () => {
  $$("#tabs button").forEach(x => x.classList.toggle("active", x === b));
  $$(".tab").forEach(t => t.classList.toggle("active", t.id === "tab-" + b.dataset.tab));
  if (b.dataset.tab === "dispatch") loadDispatch();
  if (b.dataset.tab === "priority") loadPriority();
});
function showAdminTab(name) {
  $$("#tabs button").forEach(x => x.classList.toggle("active", x.dataset.tab === name));
  $$("#adminApp .tab").forEach(t => t.classList.toggle("active", t.id === "tab-" + name));
}

// chips
$$(".chips").forEach(c => LANDMARKS.forEach((addr, i) => {
  const b = document.createElement("button"); b.type = "button"; b.textContent = LABELS[i];
  b.onclick = () => { $("#" + c.dataset.target).value = addr; }; c.appendChild(b);
}));

// slots
let idemKey = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random();
function renderSlots(el, hidden, slots, minAfter) {
  el.innerHTML = "";
  slots.forEach(s => {
    const d = document.createElement("div");
    const dis = !s.available || s.past || (minAfter && s.time_slot <= minAfter);
    d.className = "slot" + (!s.available ? " full" : s.past ? " past" : dis ? " past" : "") + (hidden.value === s.time_slot ? " sel" : "");
    d.innerHTML = fmt12(s.time_slot) + `<small>${!s.available ? "full" : (s.capacity - s.booked) + " open"}</small>`;
    if (!dis) d.onclick = () => { hidden.value = s.time_slot; $$(".slot", el).forEach(x => x.classList.remove("sel")); d.classList.add("sel"); if (hidden.id === "timeSlot") loadReturnGrid(); };
    el.appendChild(d);
  });
}
let lastSlots = [];
async function loadSlots() {
  const date = $("#rideDate").value; if (!date) return;
  const data = await api("/api/slots?date=" + date); lastSlots = data.slots;
  $("#timeSlot").value = ""; renderSlots($("#slotGrid"), $("#timeSlot"), lastSlots); loadReturnGrid();
}
function loadReturnGrid() { if ($("#roundTrip").checked) { if ($("#retSlot").value <= $("#timeSlot").value) $("#retSlot").value = ""; renderSlots($("#retGrid"), $("#retSlot"), lastSlots, $("#timeSlot").value); } }
$("#rideDate").value = todayChicago(); $("#rideDate").min = todayChicago(); $("#rideDate").onchange = loadSlots;
$("#roundTrip").onchange = e => { $("#returnBox").hidden = !e.target.checked; $("#retSlot").value = ""; loadReturnGrid(); };

$("#bookForm").onsubmit = async e => {
  e.preventDefault(); const f = e.target, msg = $("#bookMsg"); msg.className = "msg"; msg.textContent = "";
  const body = Object.fromEntries(new FormData(f)); body.passengers = +body.passengers || 1;
  body.round_trip = $("#roundTrip").checked; if (body.round_trip) body.return_time_slot = $("#retSlot").value;
  if (!body.time_slot) { msg.className = "msg err"; msg.textContent = "Please pick a pick-up time."; return; }
  body.idempotency_key = idemKey;
  try {
    const r = await api("/api/rides", { method: "POST", body });
    idemKey = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random();
    const c = $("#confirmCard"); c.hidden = false;
    c.innerHTML = `<h2>Ride requested ✔</h2><div class="code">${esc(r.confirmation_code)}</div>
      <p><b>${esc(r.rider_name)}</b> &bull; ${esc(r.ride_date)} at ${fmt12(r.time_slot)} (Chicago)${r.round_trip ? " &bull; return " + fmt12(r.return_time_slot) : ""}</p>
      <p>${esc(r.pickup_address)} → ${esc(r.dropoff_address)}</p>
      <p class="hint">Save your code to look up or cancel this ride. Demo mode: no text/call/email is sent.</p>`;
    f.reset(); $("#rideDate").value = todayChicago(); $("#returnBox").hidden = true; await loadSlots(); c.scrollIntoView({ behavior: "smooth" });
  } catch (x) { msg.className = "msg err"; msg.textContent = x.message; loadSlots(); }
};

// lookup
function rideCard(r, dispatch) {
  const cab = r.driver ? `${esc(r.driver.cab_number)} (${esc(r.driver.name)})` : "not yet assigned";
  const active = !["completed", "cancelled", "no_show"].includes(r.status);
  return `<div class="ride" data-id="${r.id}"><div class="top"><div><b>${esc(r.confirmation_code)}</b> <span class="pill ${r.status}">${r.status.replace("_", " ")}</span></div>
    <div><b>${esc(r.ride_date)} ${fmt12(r.time_slot)}</b>${r.round_trip ? " ↩ " + fmt12(r.return_time_slot) : ""}</div></div>
    <div class="meta">${esc(r.rider_name)} &bull; ${esc(r.rider_phone)} &bull; ${r.passengers} pax<br>${esc(r.pickup_address)} → ${esc(r.dropoff_address)}<br>Cab: ${cab}
    ${r.accessibility_notes ? "<br>♿ " + esc(r.accessibility_notes) : ""}${r.special_notes ? "<br>📝 " + esc(r.special_notes) : ""}</div>
    ${dispatch ? "" : (active ? `<div class="acts"><button class="sm bad" data-cancel="${r.id}">Cancel ride</button></div>` : "")}</div>`;
}
$("#lookupForm").onsubmit = async e => {
  e.preventDefault(); const q = $("#lookupQ").value.trim(), msg = $("#lookupMsg"), out = $("#lookupResults");
  msg.className = "msg"; msg.textContent = ""; out.innerHTML = "";
  try {
    let rides;
    if (/^mt-?\d+$/i.test(q)) rides = [await api("/api/rides/code/" + encodeURIComponent(q.toUpperCase().replace(/^MT-?/, "MT-")))];
    else rides = (await api("/api/rides?q=" + encodeURIComponent(q))).rides;
    if (!rides.length) { msg.className = "msg err"; msg.textContent = "No rides found."; return; }
    out.innerHTML = rides.map(r => rideCard(r, false)).join("");
    $$("[data-cancel]", out).forEach(b => b.onclick = async () => {
      if (!confirm("Cancel this ride?")) return;
      try { await api(`/api/rides/${b.dataset.cancel}/cancel`, { method: "POST", body: { reason: "Cancelled by rider (self-service)", actor: "rider" } }); $("#lookupForm").requestSubmit(); }
      catch (x) { msg.className = "msg err"; msg.textContent = x.message; }
    });
  } catch (x) { msg.className = "msg err"; msg.textContent = x.message; }
};

// dispatch
STATUSES.forEach(s => $("#fStatus").insertAdjacentHTML("beforeend", `<option value="${s}">${s.replace("_", " ")}</option>`));
$("#fDate").value = todayChicago();
const NEXT = { scheduled: ["confirmed", "Confirm"], confirmed: ["dispatched", "Dispatch"], dispatched: ["en_route", "En Route"], en_route: ["completed", "Complete"] };
let drivers = [];
async function loadDispatch() {
  const st = await api("/api/stats");
  const k = [["Today", st.today], ["Scheduled", st.scheduled], ["Confirmed", st.confirmed], ["Dispatched", st.dispatched], ["En route", st.en_route], ["Completed", st.completed], ["Cancelled", st.cancelled], ["All-time", st.total]];
  $("#kpis").innerHTML = k.map(([l, v]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join("");
  drivers = (await api("/api/drivers")).drivers;
  $("#fleet").innerHTML = drivers.map(d => `<div class="drv"><b>${esc(d.cab_number)}</b> ${esc(d.name)}<br><span class="pill ${d.status}">${d.status.replace("_", " ")}</span><br>
    ${["available", "on_trip", "off_duty"].filter(s => s !== d.status).map(s => `<button class="sm" data-drv="${d.id}" data-st="${s}">${s.replace("_", " ")}</button>`).join(" ")}</div>`).join("");
  $$("[data-drv]").forEach(b => b.onclick = async () => { await api("/api/drivers/" + b.dataset.drv, { method: "PATCH", body: { status: b.dataset.st } }); loadDispatch(); });
  const p = new URLSearchParams(); if ($("#fDate").value) p.set("date", $("#fDate").value); if ($("#fStatus").value) p.set("status", $("#fStatus").value); if ($("#fQ").value.trim()) p.set("q", $("#fQ").value.trim());
  const rides = (await api("/api/rides?" + p)).rides;
  const list = $("#rideList");
  if (!rides.length) { list.innerHTML = '<p class="hint">No rides match these filters.</p>'; return; }
  list.innerHTML = rides.map(r => {
    const nx = NEXT[r.status], active = !["completed", "cancelled", "no_show"].includes(r.status);
    return rideCard(r, true).replace(/<\/div>$/, `<div class="acts">
      <select data-assign="${r.id}"><option value="">Unassigned</option>${drivers.map(d => `<option value="${d.id}" ${r.driver_id === d.id ? "selected" : ""}>${esc(d.cab_number)} ${esc(d.name)}</option>`).join("")}</select>
      ${nx ? `<button class="sm go" data-set="${r.id}" data-status="${nx[0]}">${nx[1]}</button>` : ""}
      ${active ? `<button class="sm bad" data-cancel="${r.id}">Cancel</button><button class="sm bad" data-set="${r.id}" data-status="no_show">No Show</button>` : ""}
      <button class="sm" data-hist="${r.id}">History</button></div>
      <input class="note" data-notes="${r.id}" placeholder="Dispatch notes (saves on Enter / blur)" value="${esc(r.dispatch_notes)}">
      <div class="events" id="ev-${r.id}"></div></div>`);
  }).join("");
  const wrap = async (fn) => { try { await fn(); } catch (x) { alert(x.message); } loadDispatch(); };
  $$("[data-assign]").forEach(s => s.onchange = () => wrap(() => api("/api/rides/" + s.dataset.assign, { method: "PATCH", body: { driver_id: s.value ? +s.value : null } })));
  $$("#rideList [data-set]").forEach(b => b.onclick = () => wrap(() => api("/api/rides/" + b.dataset.set, { method: "PATCH", body: { status: b.dataset.status } })));
  $$("#rideList [data-cancel]").forEach(b => b.onclick = () => { const reason = prompt("Reason for cancelling (optional):"); if (reason === null) return; wrap(() => api(`/api/rides/${b.dataset.cancel}/cancel`, { method: "POST", body: { reason, actor: "dispatcher" } })); });
  $$("[data-notes]").forEach(i => { i.onchange = () => wrap(() => api("/api/rides/" + i.dataset.notes, { method: "PATCH", body: { dispatch_notes: i.value } })); });
  $$("[data-hist]").forEach(b => b.onclick = async () => {
    const el = $("#ev-" + b.dataset.hist); if (el.classList.toggle("open")) {
      const r = await api("/api/rides/" + b.dataset.hist);
      el.innerHTML = r.events.map(e => `${esc(e.created_at.replace("T", " ").slice(0, 19))} &bull; <b>${esc(e.event_type)}</b> by ${esc(e.actor)}: ${esc(e.details)}`).join("<br>");
    }
  });
}
$("#fRefresh").onclick = loadDispatch; $("#fAll").onclick = () => { $("#fDate").value = ""; loadDispatch(); };
["fDate", "fStatus"].forEach(i => $("#" + i).onchange = loadDispatch); $("#fQ").oninput = (() => { let t; return () => { clearTimeout(t); t = setTimeout(loadDispatch, 300); }; })();
loadSlots();

// ================= MARY'S JITTERBUG-FRIENDLY SENIOR FLOW =================
// One action per screen. Mary types only her Name and Phone Number; pickup, drop-off,
// date, passengers and notes use sensible Enid defaults unless she taps a choice.
const S_PLACES = [
  { label: "My Home", addr: "My home in Enid, OK (driver calls for exact address)" },
  { label: "Integris Bass Baptist Hospital", addr: LANDMARKS[0] },
  { label: "St. Mary's Regional Hospital", addr: LANDMARKS[1] },
  { label: "Oakwood Mall", addr: LANDMARKS[4] },
  { label: "Downtown Square", addr: LANDMARKS[6] },
];
const S_DROPS = [
  { label: "Doctor / Integris Bass Baptist", addr: LANDMARKS[0] },
  { label: "St. Mary's Regional Hospital", addr: LANDMARKS[1] },
  { label: "Grocery / Oakwood Mall", addr: LANDMARKS[4] },
  { label: "Downtown Square", addr: LANDMARKS[6] },
  { label: "My Home", addr: S_PLACES[0].addr },
];
const S_STORE = "marysTaxiSenior";
const sLoad = () => { try { return JSON.parse(localStorage.getItem(S_STORE) || "{}"); } catch (e) { return {}; } };
const sSave = (o) => { try { localStorage.setItem(S_STORE, JSON.stringify({ ...sLoad(), ...o })); } catch (e) {} };
let sBook = {};
let sPendingCancel = null;
let sIdem = null;
const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
const addDays = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const niceDate = d => d === todayChicago() ? "Today" : d === addDays(todayChicago(), 1) ? "Tomorrow" : new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const placeLabel = addr => (S_PLACES.find(p => p.addr === addr) || S_DROPS.find(p => p.addr === addr) || {}).label || addr;
const isActive = r => !["completed", "cancelled", "no_show"].includes(r.status);
const STATUS_WORDS = { scheduled: "Booked", confirmed: "Confirmed", dispatched: "Driver on the way soon", en_route: "Driver coming", completed: "Finished", cancelled: "Cancelled", no_show: "Missed" };

function sShow(name) {
  $$("#maryApp .s-screen").forEach(s => s.classList.toggle("active", s.id === "s-" + name));
  window.scrollTo(0, 0);
  const h = $("#s-" + name + " h2"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
  if (name === "book-choice") sRenderChoices();
  if (name === "book-confirm") sRenderSummary();
  if (name === "check") sListRides("check");
  if (name === "cancel") sListRides("cancel");
  if (name === "book-name") setTimeout(() => $("#sName").focus(), 50);
  if (name === "book-phone") setTimeout(() => $("#sPhone").focus(), 50);
}
$$("#maryApp [data-go]").forEach(b => b.onclick = () => {
  if (b.dataset.go === "book-name" && b.closest("#s-home")) sStartBooking();
  sShow(b.dataset.go);
});

function sStartBooking() {
  const saved = sLoad();
  sBook = { name: saved.name || "", phone: saved.phone || "", pickup: S_PLACES[0], drop: S_DROPS[0], when: null };
  sIdem = newKey();
  $("#sName").value = sBook.name; $("#sPhone").value = sBook.phone;
  $("#sNameMsg").textContent = ""; $("#sPhoneMsg").textContent = "";
}

// Step 1: name
$("#sNameForm").onsubmit = e => {
  e.preventDefault(); const v = $("#sName").value.trim(), m = $("#sNameMsg");
  if (v.length < 2) { m.className = "s-msg err"; m.textContent = "Please type your name."; $("#sName").focus(); return; }
  m.textContent = ""; sBook.name = v; sShow("book-phone");
};
// Step 2: phone
$("#sPhoneForm").onsubmit = e => {
  e.preventDefault(); const v = $("#sPhone").value.trim(), m = $("#sPhoneMsg");
  const digits = v.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 11) { m.className = "s-msg err"; m.textContent = "Please type your 10-digit phone number."; $("#sPhone").focus(); return; }
  m.textContent = ""; sBook.phone = v; sShow("book-choice");
};

// Step 3: one-tap when + where
async function slotData(date) { return (await api("/api/slots?date=" + date)).slots; }
const openSlots = slots => slots.filter(s => s.available && !s.past);
async function sWhenOptions() {
  const today = todayChicago(), tomorrow = addDays(today, 1);
  const [t, tm] = await Promise.all([slotData(today), slotData(tomorrow)]);
  const opts = [], ot = openSlots(t);
  if (ot.length) opts.push({ key: "asap", label: "As Soon As Possible", sub: "Today at " + fmt12(ot[0].time_slot), date: today, slot: ot[0].time_slot });
  const pick = (slots, want) => openSlots(slots).find(s => s.time_slot >= want);
  [["Today at 10:00 AM", today, t, "10:00"], ["Today at 1:00 PM", today, t, "13:00"],
   ["Tomorrow at 9:00 AM", tomorrow, tm, "09:00"], ["Tomorrow at 1:00 PM", tomorrow, tm, "13:00"]].forEach(([label, date, slots, want]) => {
    const s = openSlots(slots).find(x => x.time_slot === want);
    if (s && !opts.some(o => o.date === date && o.slot === s.time_slot)) opts.push({ key: label, label, sub: s.time_slot !== want ? "Next open time: " + fmt12(s.time_slot) : fmt12(s.time_slot), date, slot: s.time_slot });
  });
  return opts;
}
function sChoiceBtn(label, sub, selected, aria) {
  const b = document.createElement("button"); b.type = "button";
  b.className = "s-choice" + (selected ? " sel" : "");
  b.innerHTML = esc(label) + (sub ? "<small>" + esc(sub) + "</small>" : "");
  b.setAttribute("aria-pressed", selected ? "true" : "false");
  b.setAttribute("aria-label", aria);
  return b;
}
async function sRenderChoices() {
  const msg = $("#sChoiceMsg"); msg.textContent = "";
  const box = $("#sWhenBtns"); box.innerHTML = '<p class="s-help">Loading times&hellip;</p>';
  let opts = [];
  try { opts = await sWhenOptions(); } catch (x) { msg.className = "s-msg err"; msg.textContent = "Could not load times. Please try again."; }
  box.innerHTML = "";
  if (!sBook.when || !opts.some(o => o.key === sBook.when.key)) sBook.when = opts[0] || null;
  if (!opts.length) box.innerHTML = '<p class="s-msg err">Sorry, no pick-up times are open right now.</p>';
  opts.forEach(o => {
    const b = sChoiceBtn(o.label, o.sub, sBook.when && sBook.when.key === o.key, "Pick-up time: " + o.label + ", " + o.sub + ". Tap to choose.");
    b.onclick = () => { sBook.when = o; sRenderChoices(); };
    box.appendChild(b);
  });
  const pb = $("#sPickupBtns"); pb.innerHTML = "";
  S_PLACES.forEach(p => {
    const b = sChoiceBtn(p.label, "", sBook.pickup.label === p.label, "Pick me up at " + p.label + ". Tap to choose.");
    b.onclick = () => { sBook.pickup = p; if (sBook.drop.addr === p.addr) sBook.drop = S_DROPS.find(d => d.addr !== p.addr); sRenderChoices(); };
    pb.appendChild(b);
  });
  $("#sPickupChosen").textContent = "Pick-up: " + sBook.pickup.label + "   \u2022   Going to: " + sBook.drop.label;
  const db = $("#sDropBtns"); db.innerHTML = "";
  S_DROPS.filter(d => d.addr !== sBook.pickup.addr).forEach(d => {
    const b = sChoiceBtn(d.label, "", sBook.drop.label === d.label, "Going to " + d.label + ". Tap to choose.");
    b.onclick = () => { sBook.drop = d; sRenderChoices(); };
    db.appendChild(b);
  });
}
$("#sChoiceNext").onclick = () => {
  if (!sBook.when) { const m = $("#sChoiceMsg"); m.className = "s-msg err"; m.textContent = "Please tap a pick-up time."; return; }
  sShow("book-confirm");
};

// Step 4: confirm
function sSummaryHtml(b) {
  return `<div><b>Name:</b> ${esc(b.name)}</div><div><b>Phone:</b> ${esc(b.phone)}</div>
    <div><b>When:</b> ${esc(niceDate(b.when.date))} at ${fmt12(b.when.slot)}</div>
    <div><b>Pick-up:</b> ${esc(b.pickup.label)}</div><div><b>Going to:</b> ${esc(b.drop.label)}</div>`;
}
function sRenderSummary() { $("#sSummary").innerHTML = sSummaryHtml(sBook); $("#sBookMsg").textContent = ""; }
function sRideHtml(r) {
  return `<div><b>When:</b> ${esc(niceDate(r.ride_date))} at ${fmt12(r.time_slot)}</div>
    <div><b>Pick-up:</b> ${esc(placeLabel(r.pickup_address))}</div><div><b>Going to:</b> ${esc(placeLabel(r.dropoff_address))}</div>`;
}
$("#sConfirmBtn").onclick = async () => {
  const btn = $("#sConfirmBtn"), msg = $("#sBookMsg"); btn.disabled = true; msg.textContent = "";
  try {
    const r = await api("/api/rides", { method: "POST", body: {
      rider_name: sBook.name, rider_phone: sBook.phone,
      pickup_address: sBook.pickup.addr, dropoff_address: sBook.drop.addr,
      ride_date: sBook.when.date, time_slot: sBook.when.slot, passengers: 1,
      accessibility_notes: "", special_notes: "Booked from Mary's senior (Jitterbug) screen",
      round_trip: false, idempotency_key: sIdem } });
    sSave({ name: sBook.name, phone: sBook.phone, codes: [...new Set([r.confirmation_code, ...(sLoad().codes || [])])].slice(0, 10) });
    $("#sDoneCode").textContent = r.confirmation_code;
    $("#sDoneSummary").innerHTML = sRideHtml(r);
    sShow("book-done");
    loadSlots();
  } catch (x) {
    msg.className = "s-msg err"; msg.textContent = "Sorry, that time is no longer open. Please go back and pick another time. (" + x.message + ")";
  } finally { btn.disabled = false; }
};

// Check / cancel lists (uses rides booked on this phone/browser; lookup by phone or code is optional)
async function sMyRides() {
  const codes = sLoad().codes || [];
  const out = [];
  for (const c of codes) { try { out.push(await api("/api/rides/code/" + encodeURIComponent(c))); } catch (e) {} }
  return out;
}
function sRideCard(r, mode) {
  return `<div class="s-ride"><div><span class="s-ride-code">${esc(r.confirmation_code)}</span><span class="s-status ${r.status}">${esc(STATUS_WORDS[r.status] || r.status)}</span></div>
    ${sRideHtml(r)}<div><b>Name:</b> ${esc(r.rider_name)}</div>
    ${mode === "cancel" && isActive(r) ? `<button class="s-btn s-red" data-scancel="${r.id}" aria-label="Cancel ride ${esc(r.confirmation_code)} on ${esc(niceDate(r.ride_date))} at ${fmt12(r.time_slot)}.">CANCEL THIS RIDE</button>` : ""}</div>`;
}
const sFound = { check: null, cancel: null };
async function sListRides(mode, query) {
  const box = mode === "check" ? $("#sCheckResults") : $("#sCancelResults");
  box.innerHTML = '<p class="s-help">Loading&hellip;</p>';
  let rides;
  try {
    if (query) {
      if (/^mt-?\d+$/i.test(query)) rides = [await api("/api/rides/code/" + encodeURIComponent(query.toUpperCase().replace(/^MT-?/, "MT-")))];
      else rides = (await api("/api/rides?q=" + encodeURIComponent(query))).rides;
      sFound[mode] = rides;
    } else if (sFound[mode]) rides = sFound[mode];
    else rides = await sMyRides();
  } catch (x) { box.innerHTML = '<p class="s-msg err">No ride found. Please check the number or code.</p>'; $("#" + (mode === "check" ? "sCheckLookup" : "sCancelLookup")).open = true; return; }
  if (mode === "cancel") rides = rides.filter(isActive);
  if (!rides.length) {
    box.innerHTML = mode === "cancel" ? '<p class="s-help">You have no rides to cancel.</p>' : '<p class="s-help">No rides found yet. Open the box below to look up with your phone number or code.</p>';
    $("#" + (mode === "check" ? "sCheckLookup" : "sCancelLookup")).open = true;
    return;
  }
  rides = [...rides].sort((a, b) => (a.ride_date + a.time_slot).localeCompare(b.ride_date + b.time_slot));
  box.innerHTML = rides.map(r => sRideCard(r, mode)).join("");
  $$("[data-scancel]", box).forEach(b => b.onclick = () => {
    sPendingCancel = rides.find(r => String(r.id) === b.dataset.scancel);
    $("#sCancelSummary").innerHTML = `<div><b>Code:</b> ${esc(sPendingCancel.confirmation_code)}</div>` + sRideHtml(sPendingCancel);
    $("#sCancelMsg").textContent = "";
    sShow("cancel-confirm");
  });
}
$("#sCheckRefresh").onclick = () => { sFound.check = null; sListRides("check"); };
$("#sCheckForm").onsubmit = e => { e.preventDefault(); const q = $("#sCheckQ").value.trim(); if (q) sListRides("check", q); };
$("#sCancelForm").onsubmit = e => { e.preventDefault(); const q = $("#sCancelQ").value.trim(); if (q) sListRides("cancel", q); };
$("#sCancelYes").onclick = async () => {
  if (!sPendingCancel) return;
  try {
    await api(`/api/rides/${sPendingCancel.id}/cancel`, { method: "POST", body: { reason: "Cancelled by rider (Mary's senior screen)", actor: "rider" } });
    $("#sCancelDoneSummary").innerHTML = `<div><b>Code:</b> ${esc(sPendingCancel.confirmation_code)}</div>` + sRideHtml(sPendingCancel);
    sFound.check = null; sFound.cancel = null; sPendingCancel = null;
    sShow("cancel-done"); loadDispatchSafe();
  } catch (x) { const m = $("#sCancelMsg"); m.className = "s-msg err"; m.textContent = "Sorry, this ride could not be cancelled. " + x.message; }
};
function loadDispatchSafe() { if (!$("#adminApp").hidden) loadDispatch(); }

// Admin board toggle
$("#openAdmin").onclick = () => {
  $("#maryApp").hidden = true; $("#adminApp").hidden = false;
  document.body.classList.remove("senior"); document.body.classList.add("admin-mode");
  showAdminTab("dispatch"); loadDispatch(); window.scrollTo(0, 0);
};
$("#exitAdmin").onclick = () => {
  $("#adminApp").hidden = true; $("#maryApp").hidden = false;
  document.body.classList.add("senior"); document.body.classList.remove("admin-mode");
  sShow("home");
};

// Admin: Mary's Taxi daily schedule (read-only)
$("#pDate").value = todayChicago();
async function loadPriority() {
  const msg = $("#priorityMsg"); msg.className = "msg"; msg.textContent = "";
  try {
    const p = await api("/api/schedule?date=" + ($("#pDate").value || todayChicago()));
    const rows = p.slots.filter(s => s.rides.length);
    $("#priorityView").innerHTML = "<p><b>" + esc(p.date) + "</b> &bull; Mary's Taxi daily schedule &bull; up to " + CAPACITY + " rides per time slot</p>" +
      (rows.length ? '<table class="ptable"><tr><th>Time</th><th>Booked</th><th>Rides</th></tr>' +
      rows.map(s => '<tr class="' + (s.booked >= s.capacity ? "filled" : "") + '"><td>' + fmt12(s.time_slot) + "</td><td>" + s.booked + " / " + s.capacity + "</td><td>" +
        s.rides.map(r => esc(r.confirmation_code) + " &middot; " + esc(r.rider_name) + " (" + esc(r.status.replace("_", " ")) + ")").join("<br>") + "</td></tr>").join("") + "</table>"
      : '<p class="hint">No rides booked on this date.</p>');
  } catch (x) { msg.className = "msg err"; msg.textContent = x.message; }
}
$("#pRefresh").onclick = loadPriority; $("#pDate").onchange = loadPriority;

// Reset demo data
const resetBtn = $("#resetDemo");
if (resetBtn) resetBtn.onclick = () => { if (!confirm("Reset the demo data to the starting sample rides?")) return; resetDB(); try { localStorage.removeItem(S_STORE); } catch (e) {} loadDispatch(); loadPriority(); loadSlots(); };
