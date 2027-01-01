const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog");
const icons = {
  home: "M3 10l9-7 9 7v11h-7v-7h-4v7H3Z",
  progress: "M3 20h18M4 15l6-7 4 4 7-9",
  pulse: "M1 12h6l3-8 4 16 3-8h6",
  mail: "M2 5h20v14H2zM2 6l10 7L22 6",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3",
  eye: "M1 12Q12-4 23 12Q12 28 1 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  arrow: "M3 12h17m-6-6 6 6-6 6",
  food: "M4 3v6q3 5 6 0V3M7 3v18M19 21V3q-6 4-5 11h5",
  workout: "M2 9v6m3-9v12m14-12v12m3-9v6M5 12h14",
  weight: "M3 3h18v18H3zM7 9q5-5 10 0m-5 2 2-4",
  recipe: "M5 3h14v18H5Q1 19 5 17h14M3 19V5l2-2m4 5h6m-6 4h4",
  settings: "M2 7h6m4 0h10M2 17h10m4 0h6M8 5v4h4V5zM12 15v4h4v-4z",
};
const icon = (n) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  icons[n] +
  '"/></svg>';
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;")
    .replaceAll(">", "&gt;");
const btn = (label, action, cls = "") =>
  `<button type="button" class="${cls}" data-action="${esc(action)}">${label}</button>`;
const field = (label, name, value = "", type = "text", attrs = "") =>
  `<label>${label}<input required name="${name}" type="${type}" ${type === "number" ? 'inputmode="' + (["sets", "reps", "age", "days", "feet"].includes(name) ? "numeric" : "decimal") + '"' : ""} value="${esc(value)}" ${attrs}></label>`;
const num = (label, n, v, min = 0.01) =>
  field(label, n, v, "number", 'step="any" min="' + min + '"');
const select = (label, n, list, v) =>
  `<label>${label}<select name="${n}">${list.map((x) => `<option ${x === v ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`;
const logo = '<strong class="brand">' + icon("pulse") + "JP's FitLog</strong>";
let message;
function toast(s) {
  $("output").textContent = s;
  clearTimeout(message);
  message = setTimeout(() => ($("output").textContent = ""), 5000);
}
const local = (d = new Date()) =>
  new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
let date = local().slice(0, 10),
  page = "Home",
  session,
  db,
  rows = [],
  state = "Saved offline",
  busy = false,
  filter = "",
  timer;
const shift = (i) => {
  let d = new Date(date + "T12:00");
  d.setDate(d.getDate() + i);
  return local(d).slice(0, 10);
};
const project = Object.freeze({"url": "https://gvdjnfpdpoyfchtjihwv.supabase.co", "apikey": "sb_publishable_KcXk4BNtNeTV5JsroHr63Q_JcnBWR2G"});
const key = "fitlogVaultSession", config = project;
let isAdmin=false, unlocked=false;
// Dashboard recovery emails use an implicit Supabase redirect. Never store
// this session or send a recovery credential to a user-editable endpoint.
function recoveryLink() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  if (!fragment.has("access_token") && !fragment.has("error") &&
      !query.has("error") && fragment.get("type") !== "recovery") return false;
  history.replaceState(null, "", location.pathname);
  const valid = fragment.get("type") === "recovery" && !fragment.has("error");
  if (fragment.get("type")==="signup" && fragment.get("access_token") && !fragment.has("error")) {
    login();
    $("#signin [role=alert]").textContent="Email link received. Sign in to continue.";
    return true;
  }
  const access = valid && fragment.get("access_token");
  fragment.delete("refresh_token");
  fragment.delete("access_token");
  recoverPassword(access);
  return true;
}

async function recoverPassword(access) {
  login();
  const form = document.getElementById("signin");
  form.onsubmit = e => e.preventDefault();
  const expired = "This link is invalid or expired. Request a new password recovery email.";
  function finish(title, message) {
    form.innerHTML = '<h2></h2><p role="status"></p><button type="button" class="primary">Return to FitLog</button>';
    form.querySelector("h2").textContent = title;
    form.querySelector("p").textContent = message;
    form.querySelector("button").onclick = () => location.replace(location.pathname);
  }
  if (!access) return finish("Link unavailable", expired);
  form.innerHTML = '<h2>Reset password</h2><p role="status">Checking your link…</p>';
  const send = (path, method, body) => fetch(project.url + path, {
    method, cache: "no-store", redirect: "error", credentials: "omit",
    signal: AbortSignal.timeout(18000),
    headers: { apikey: project.apikey, Authorization: "Bearer " + access,
      "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  try {
    const allowed = await send("/rest/v1/rpc/fit_verified", "POST", {});
    if (!allowed.ok || (await allowed.json()) !== true)
      return finish("Link unavailable", allowed.status >= 500 ?
        "Could not verify your account. Request a fresh link when online." : expired);
  } catch {
    return finish("Connection problem", "Go online and request a fresh recovery link.");
  }
  form.innerHTML = `<h2>Reset password</h2><p>Choose a new FitLog password with at least 8 characters.</p>
    <label>New password<input type="password" name="first" autocomplete="new-password" minlength="8" required></label>
    <label>Confirm password<input type="password" name="second" autocomplete="new-password" minlength="8" required></label>
    <div role="alert"></div><button class="primary">Update password</button>`;
  const button = form.querySelector("button");
  const error = form.querySelector("[role=alert]");
  form.onsubmit = async e => {
    e.preventDefault();
    if (button.disabled) return;
    const password = form.elements.first.value;
    if (password.length < 8 || password !== form.elements.second.value) {
      error.textContent = "Enter the same password in both fields, at least 8 characters long.";
      return;
    }
    button.disabled = true;
    error.textContent = "Updating…";
    try {
      const result = await send("/auth/v1/user", "PUT", { password });
      if (result.ok) {
        form.reset();
        finish("Password updated", "Sign in to FitLog with your new password.");
        await send("/auth/v1/logout?scope=local", "POST", {}).catch(() => {});
        return;
      }
      if ([401,403].includes(result.status)) return finish("Link expired", expired);
      const reason = await result.json().catch(() => ({}));
      error.textContent = reason?.error_code === "same_password" ?
        "Choose a password different from the current one." :
        result.status === 429 ? "Wait a few minutes before trying again." :
        "Password update rejected. Try a longer, unique password or request a fresh link.";
    } catch {
      error.textContent = "Could not confirm the update. Check your connection and try signing in.";
    } finally {
      button.disabled = false;
    }
  };
}

function login() {
  main.innerHTML = `<div class="gate"><header>${logo}</header><section class="login"><aside><div><small>PERSONAL HEALTH TRACKER</small><h1>Small steps.<br><em>Steady progress.</em></h1></div></aside>
 <form id="signin"><h2>Welcome back</h2><p>Sign in to JP's FitLog.</p>
 <label>Email address<div class="input">${icon("mail")}<input name="email" type="email" autocomplete="username" placeholder="you@example.com" required></div></label>
 <label>Password<div class="input">${icon("lock")}<input name="password" type="password" autocomplete="current-password" placeholder="Enter your password" required>${btn(icon("eye") + '<span class="sr">Show or hide password</span>', "eye")}</div></label>
 <button class="primary">Sign in ${icon("arrow")}</button>
 <button type="button" class="link" id="create">Create account</button><button type="button" class="link" id="forgot">Forgot password?</button>
  <div role="alert"></div></form></section><footer>${icon("lock")} Private by design <b>·</b> Offline after first login</footer></div>`;

  if (sessionStorage.fitlogExpired)
    $("[role=alert]").textContent =
      "Sign in again to resume sync. Your local records are still on this device.";
  accountOptions();
  $("#signin").onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    $(".primary").disabled = true;
    try {
      const s = await token({ email: f.email.trim(), password: f.password });
      await signedIn(s);
    } catch (err) {
      $("[role=alert]").textContent = err.message;
      $("#signin .primary").disabled = false;
    }
  };
}
async function api(path, body, jwt) {
  const res = await fetch(config.url + path, {
    method: body ? "POST" : "GET",
    headers: {
      apikey: config.apikey,
      "Content-Type": "application/json",
      ...(jwt ? { Authorization: "Bearer " + jwt } : {}),
      ...(Array.isArray(body)
        ? { Prefer: "resolution=merge-duplicates,return=minimal" }
        : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(18000),
  });
  const data = await res.text();
  if (
    !res.ok &&
    path.startsWith("/auth/v1/token?grant_type=refresh_token") &&
    [400, 401, 403].includes(res.status)
  ) {
    throw new Error("Sign in again to resume sync.", { cause: "revoked" });
  }
  if (!res.ok && path === "/auth/v1/token?grant_type=password") {
    let code;
    try {
      code = JSON.parse(data)?.error_code;
    } catch {
      // Non-JSON responses use the generic HTTP error below.
    }
    if (code === "invalid_credentials")
      throw Error("Check your FitLog email and password. Try resetting your sign-in password.");
    if (code === "email_not_confirmed")
      throw Error("Confirm your FitLog email before signing in.");
    if (res.status === 429)
      throw Error("Too many attempts. Wait a few minutes before signing in again.");
  }
  if (!res.ok)
    throw Error(
      res.status === 401 && jwt
        ? "Session expired. Reconnect in Settings."
        : "Request failed (" +
            res.status +
            "). Check credentials and project setup.",
    );
  return data ? JSON.parse(data) : null;
}
const token = (body) =>
  api(
    "/auth/v1/token?grant_type=" +
      (body.password ? "password" : "refresh_token"),
    body,
  );
async function checkOwner(s) {
  if (
    !active() ||
    s.user.id !== session.uid ||
    (await api("/rest/v1/rpc/fit_verified", {}, s.access_token)) !== true
  )
    throw Error("This account is not authorized.", { cause: "revoked" });
  if (!active()) throw Error("Signed out");
  remember(s);
}
function remember(s,proof=session?.proof) {
  session = {
    uid: s.user.id, proof,
    email: s.user.email,
    access: s.access_token,
    refresh: s.refresh_token,
    expires: Date.now() + s.expires_in * 1000,
  };
  localStorage[key] = JSON.stringify(session);
}
const lock = (fn) => navigator.locks.request("pulse-data", fn);
async function transact(changes) {
  const sealed=await Promise.all(changes.map(vault.pack));
  const encrypted=await new Promise((resolve,reject)=>{
    const tx=db.transaction("records",sealed.length?"readwrite":"readonly");
    const store=tx.objectStore("records");
    for(const r of sealed)store.put(r);
    const all=store.getAll();
    tx.oncomplete=()=>resolve(all.result);
    tx.onabort=()=>reject(tx.error);
  });
  rows=(await Promise.all(encrypted.map(vault.unpack))).sort((a,b)=>a.stamp-b.stamp||a.id.localeCompare(b.id));
}
const active = () =>
  session &&
  localStorage[key] &&
  JSON.parse(localStorage[key]).uid === session.uid;
async function save(batch, quiet = false) {
  await lock(async () => {
    if (!active()) throw Error("Signed out");
    await transact([]);
    let stamp = rows.reduce((n, r) => Math.max(n, r.stamp + 1), Date.now());
    await transact(
      batch.map(({ id = crypto.randomUUID(), deleted = false, ...p }) => ({
        id,
        deleted,
        payload: deleted
          ? {}
          : { ...p, date: p.date || date, time: p.time || local().slice(11) },
        stamp: stamp++,
        dirty: true,
      })),
    );
  });
  if (quiet) {
    status("Saved offline");
    sync();
    return;
  }
  modal.close();
  state = "Saved offline";
  render();
  sync();
}
function status(s) {
  state = s;
  if ($("#state")) $("#state").textContent = s;
}
async function sync(manual = false) {
  if (!active() || !unlocked || busy) return;
  if (!navigator.onLine) {
    status("Saved offline");
    return;
  }
  busy = true;
  status("Syncing");
  try {
    await navigator.locks.request("pulse-sync", async () => {
      if (!active()) return;
      session = JSON.parse(localStorage[key]);
      if (session.expires < Date.now() + 60000) {
        const s = await token({ refresh_token: session.refresh });
        await checkOwner(s);
      }
      const before = JSON.stringify(records());
      await lock(() => transact([]));
      if (!active()) return;
      const pending=await Promise.all(rows.filter(r=>r.dirty).map(async r=>{
        const {id,stamp,box}=await vault.pack(r);
        return {id,stamp,box,owner_id:session.uid};
      }));
      const path = "/rest/v1/fit_entries";
      for (let i = 0; i < pending.length; i += 250)
        await api(path, pending.slice(i, i + 250), session.access);
      const remote = [];
      for (;;) {
        const chunk = await api(
          path +
            "?select=id,stamp,box&order=id&limit=500&offset=" +
            remote.length,
          null,
          session.access,
        );
        remote.push(...await Promise.all(chunk.map(vault.unpack)));
        if (chunk.length < 500) break;
      }
      await lock(async () => {
        if (!active()) return;
        await transact([]);
        const map = new Map(rows.map((r) => [r.id, r]));
        await transact(
          remote.filter(
            (r) =>
              !map.has(r.id) ||
              map.get(r.id).stamp < r.stamp ||
              (map.get(r.id).stamp === r.stamp &&
                (map.get(r.id).dirty ||
                  map.get(r.id).deleted !== r.deleted ||
                  JSON.stringify(map.get(r.id).payload) !==
                    JSON.stringify(r.payload))),
          ),
        );
        if (
          before !== JSON.stringify(records()) &&
          !modal.open &&
          !$("main form")
        )
          render();
        status(rows.some((r) => r.dirty) ? "Saved offline" : "Synced");
      });
    });
  } catch (e) {
    status("Saved offline");
    if (
      e.cause === "revoked" &&
      active() &&
      session.refresh === JSON.parse(localStorage[key]).refresh
    ) {
      // Keep pending IndexedDB writes tied to this owner until reauthentication.
      sessionStorage.fitlogExpired = "1";
      localStorage.removeItem(key);
      main.replaceChildren();
      modal.close();
      modal.replaceChildren();
      location.reload();
      return;
    }
    if (manual) toast(e.message);
  } finally {
    busy = false;
  }
}
async function logout(deleted=false) {
  await lock(async () => {
    await transact([]);
    if (
      !deleted && !confirm(
        rows.some((r) => r.dirty)
          ? "Unsynced records will be permanently lost. Sign out and erase them anyway?"
          : "Sign out and erase local health data?",
      )
    )
      return;
    const tx = db.transaction("records", "readwrite");
    tx.objectStore("records").clear();
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    sessionStorage.removeItem("fitlogAsked");
    localStorage.removeItem(key);
    sessionStorage.removeItem("fitlogRange");
    main.replaceChildren();
    modal.close();
    modal.replaceChildren();
    if (navigator.onLine)
      await api("/auth/v1/logout?scope=local", {}, session.access).catch(
        () => {},
      );
    location.reload();
  });
}
window.addEventListener("storage", (e) => {
  if ((e.key === key || e.key === null) && !active()) {
    main.replaceChildren();
    modal.close();
    modal.replaceChildren();
    location.reload();
  }
});
if ("serviceWorker" in navigator) {
  const controlled = !!navigator.serviceWorker.controller;
  let interacted = false;
  for (const event of ["input", "pointerdown", "keydown"])
    document.addEventListener(event, () => (interacted = true), { once: true });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (controlled && !interacted && !modal.open && !recovering && !unlocked) location.reload();
    else if (controlled)
      toast("Update ready. Save your changes and reopen FitLog.");
  });
  navigator.serviceWorker
    .register("./sw.js", { updateViaCache: "none" })
    .catch(() => toast("Offline files unavailable. Reopen online."));
}
const records = (type, d) =>
  rows
    .filter(
      (r) =>
        !r.deleted &&
        (!type || r.payload.type === type) &&
        (!d || r.payload.date === d),
    )
    .map((r) => ({ ...r.payload, id: r.id }))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
const settings = () => ({ ...defaults, ...records("Settings")[0] });
const split = (s) => [
  ...new Set(
    s
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];
const meals = () => split(settings().meals);
const items = (d) =>
  records(null, d).flatMap((r) =>
    r.type === "Recipe" || r.type === "Saved"
      ? (r.parts || ingredients(r.grams)).map((x) => ({ ...r, ...x }))
      : ["Food", "Creatine"].includes(r.type)
        ? [r]
        : [],
  );
function ingredients(g) {
  return [
    [1, g],
    [8, g / 40],
    [6, g / 2],
    [5, g / 4],
  ].map(([i, grams]) => ({
    name: library[i][0],
    values: library[i].slice(1),
    grams: +grams.toFixed(6),
  }));
}
const sum = (list) =>
  list.reduce(
    (a, x) => a.map((v, i) => v + (x.grams * x.values[i]) / 100),
    [0, 0, 0, 0],
  );
const fmt = (n) => +n.toFixed(2);
const labels = ["kcal", "Protein (g)", "Carbs (g)", "Fat (g)"];
const nutrients = (a) => a.map((n, i) => fmt(n) + " " + labels[i]).join(" · ");
const panel = (title, content) =>
  `<section><h3>${esc(title)}</h3>${content}</section>`;
const empty = "<p>No entries yet.</p>";
const edit = (r) => btn("Edit", "edit:" + r.id, "link");
const line = (desc, right) =>
  `<div class="line"><span>${desc}</span>${right}</div>`;
const add = (t) => btn("+ Add " + t.toLowerCase(), "add:" + t, "primary");
function totals() {
  const a = sum(items(date)),
    s = settings();
  return `<section class="totals"><div class="grid">${a.map((n, i) => `<div><small>${labels[i]}</small><h2>${fmt(n)}</h2>${i < 2 ? goal(n, i ? s.protein : s.calories) : ""}</div>`).join("")}</div>${tick()}</section>`;
}
function goal(n, target) {
  return `<progress max="${target}" value="${n}"></progress><div>${fmt(Math.abs(target - n))} ${n > target ? "over" : "left"} of ${target}</div>`;
}
function tick() {
  const r = records("Creatine", date)[0];
  return btn(
    (r ? "✓" : "○") +
      " Creatine · " +
      (r?.grams || settings().creatine) +
      " g powder" +
      (r ? " · " + r.time : ""),
    "tick",
    r?"pill taken":"pill",
  );
}
const cfg = () => ({ ...options, ...settings().catalog });
const unique = (a) => [...new Set(a)];
const foodName = (a) => a[1] + (a[2] === "Standard" ? "" : " · " + a[2]);
const legacyFood = (r) => [
  r.category || "Custom",
  r.name,
  "Standard",
  ...r.values,
  0,
];
function catalog(type) {
  if (type === "Food")
    return [...cfg().foods, ...records("Custom").map(legacyFood)];
  const lifts = [...cfg().lifts];
  for (const k of ["Push", "Pull", "Legs"]) {
    if (settings()[k] !== defaults[k])
      for (const exercise of split(settings()[k]))
        lifts.push([k, "Imported", exercise, "Original", "Standard"]);
  }
  return lifts;
}
const recentRecords = (type) =>
  rows
    .filter((r) => !r.deleted && r.payload.type === type)
    .map((r) => ({ ...r.payload, id: r.id }))
    .reverse();
const last = (type) => recentRecords(type)[0] || {};
const keysFor = (t) => (t === "Food" ? foodKeys : liftKeys);
const keyOf = (t, x) =>
  x.path?.join(" · ") || (t === "Food" ? x.name : x.exercise);
const units = () => settings().unit || "kg";
const factor = () => (units() === "kg" ? 1 : 2.2046226218);
const showMass = (kg) => fmt(kg * factor()) + " " + units();
let [range, from, until] = JSON.parse(sessionStorage.fitlogRange || '[7,"",""]');
function bounds() {
  return range === "Custom" ? [from, until] : [shift(1 - range), date];
}
function within(x) {
  const [start, end] = bounds();
  return x.date >= start && x.date <= end;
}
function ranges() {
  const [start, end] = bounds();
  return (
    '<div class="tools ranges">' +
    [...cfg().ranges, "Custom"]
      .map((n) =>
        btn(
          n === "Custom" ? n : n + " days",
          "range:" + n,
          n === range ? "selected" : "",
        ),
      )
      .join("") +
    (range === "Custom"
      ? field("From", "from", start, "date") + field("To", "until", end, "date")
      : "") +
    "</div>"
  );
}
function chart(title, data) {
  if (!data.length) return panel(title, empty);
  const max = Math.max(1, ...data.map((x) => x[1]));
  const columns = data
    .map(
      ([d, v]) =>
        '<div title="' +
        esc(d) +
        " · " +
        fmt(v) +
        '"><i style="height:' +
        (v / max) * 104 +
        'px"></i></div>',
    )
    .join("");
  const values = data
    .map(([d, v]) => line(esc(d), "<strong>" + fmt(v) + "</strong>"))
    .join("");
  return panel(
    title,
    "<small>Peak · " +
      fmt(Math.max(...data.map((a) => a[1]))) +
      '</small><div class="bars">' +
      columns +
      "</div>" +
      line(esc(data[0][0]), data.length > 1 ? esc(data.at(-1)[0]) : "") +
      "<details><summary>View recorded values</summary>" +
      values +
      "</details>",
  );
}
function calorieChart() {
  const [start, end] = bounds(),
    days = [];
  const totals = new Map();
  for (const x of items())
    totals.set(
      x.date,
      (totals.get(x.date) || 0) + (x.values[0] * x.grams) / 100,
    );
  const d = new Date(start + "T12:00");
  while (local(d).slice(0, 10) <= end && days.length < 3660) {
    const day = local(d).slice(0, 10);
    days.push([day, totals.get(day) || 0]);
    d.setDate(d.getDate() + 1);
  }
  return totals.size && days.some(([d]) => totals.has(d))
    ? chart(
        "Calories · kcal",
        days.filter(([d]) => totals.has(d)),
      )
    : panel(
        "Calories · kcal",
        "<p>Add food in this date range to see calories.</p>",
      );
}
function savedMeals() {
  return panel(
    "Saved meals",
    btn("Save a meal from this day", "bundle") +
      records("Bundle")
        .map((r) =>
          line(
            esc(r.name) + "<small>" + nutrients(sum(r.parts)) + "</small>",
            '<div class="tools">' +
              btn("Log", "bundle:" + r.id) +
              btn("Remove", "delete:" + r.id, "link") +
              "</div>",
          ),
        )
        .join(""),
  );
}
function foodPage() {
  const list = items(date);
  return (
    totals() +
    '<div class="tools">' +
    add("Food") +
    btn("Copy yesterday", "copy") +
    btn("+ Custom food", "add:Custom") +
    "</div>" +
    panel(
      "Daily food log",
      list.length
        ? `<div class="scroll"><table><thead><tr><th>Item</th><th>g</th><th>kcal</th><th>P</th><th>C</th><th>F</th><th></th></tr></thead><tbody>${[
            ...new Set([...meals(), ...list.map((x) => x.meal)]),
          ]
            .map((m) => {
              let part = list.filter((x) => x.meal === m);
              return part.length
                ? `<tr><th colspan="7">${esc(m)}</th></tr>` +
                    part
                      .map((r) =>
                        tableRow(
                          esc(r.name) +
                            "<small>" +
                            r.time +
                            (r.type === "Recipe" ? " · Recipe" : "") +
                            "</small>",
                          [r],
                          r.type === "Creatine"
                            ? btn("Undo", "tick", "link")
                            : edit(r),
                        ),
                      )
                      .join("") +
                    tableRow("Meal total", part)
                : "";
            })
            .join(
              "",
            )}${tableRow("Day total", list)}</tbody></table></div><p>P / C / F = protein, carbs and fat in grams.</p>`
        : empty,
    ) +
    savedMeals() +
    ranges() +
    calorieChart() +
    panel(
      "Custom foods · per 100 g",
      records("Custom")
        .map((r) =>
          line(esc(r.name) + "<p>" + nutrients(r.values) + "</p>", edit(r)),
        )
        .join("") || empty,
    )
  );
}
function tableRow(name, list, action = "") {
  return `<tr class="${action ? "" : "total"}"><td>${name}</td><td>${action ? list[0].grams : fmt(list.reduce((a, r) => a + r.grams, 0))}</td>${sum(
    list,
  )
    .map((n) => "<td>" + fmt(n) + "</td>")
    .join("")}<td>${action}</td></tr>`;
}
function weightPage() {
  const all = records("Weight").filter((r) => r.date <= date),
    week = all.filter((r) => r.date >= shift(-6)),
    r = records("Weight", date)[0];
  return (
    panel(
      "Body weight",
      line(
        r ? showMass(r.kg) + " · " + r.time : "No weigh-in",
        r ? edit(r) : add("Weight"),
      ) +
        "<p>7-day average · " +
        (week.length
          ? showMass(week.reduce((a, x) => a + x.kg, 0) / week.length)
          : "—") +
        "</p>Total change · " +
        (all.length ? showMass(all.at(-1).kg - all[0].kg) : "—"),
    ) +
    bmiCard() +
    ranges() +
    bodyTrends()
  );
}
const workoutName = (r) => keyOf("Workout", r);
const setSummary = (r) =>
  esc(r.setType || "") +
  " · " +
  r.sets +
  " × " +
  r.reps +
  " · " +
  showMass(r.kg) +
  " · " +
  fmt(liftVolume(r)) +
  " kg lifted";
function progress(name) {
  const history = records("Workout").filter((r) => workoutName(r) === name);
  const end = modal.open ? date : bounds()[1];
  const previous = history.filter((r) => r.date < end).at(-1),
    loads = history.filter((r) => r.date <= end).map((r) => r.kg);
  const filtered = history.filter(within);
  return (
    "<p>Last session · " +
    (previous
      ? previous.date +
        "<br>" +
        history
          .filter((r) => r.date === previous.date)
          .map(setSummary)
          .join("<br>")
      : "—") +
    "</p><strong>Personal best · " +
    (loads.length ? showMass(Math.max(...loads)) : "—") +
    "</strong>" +
    trend(
      "Best load · " + units(),
      unique(filtered.map((r) => r.date)).map((d) => [
        d,
        Math.max(...filtered.filter((r) => r.date === d).map((r) => r.kg)) *
          factor(),
      ]),
    )
  );
}
function timers(rest) {
  return (
    '<div class="tools">' +
    (rest ? cfg().rest : cfg().cook)
      .map((n) =>
        btn(n + (rest ? " sec" : " min"), "timer:" + (rest ? n / 60 : n)),
      )
      .join("") +
    btn("Reset", "timer:0") +
    '<strong id="clock"></strong></div>'
  );
}
function workoutPage() {
  return (
    '<div class="tools">' +
    add("Workout") +
    btn("+ Custom exercise", "custom:Workout") +
    "</div>" +
    panel("Rest timer", timers(true)) +
    panel(
      "Session",
      records(null, date)
        .filter((r) => ["Workout", "Activity"].includes(r.type))
        .map((r) =>
          r.type === "Activity"
            ? line(activitySummary(r), edit(r))
            : line(
                esc(workoutName(r)) +
                  "<p>" +
                  r.time +
                  " · " +
                  setSummary(r) +
                  "</p>",
                edit(r),
              ),
        )
        .join("") || empty,
    ) +
    ranges() +
    weekly(bounds()[1]) +
    strengthPanel()
  );
}
function recipePage() {
  return (
    panel("Air fryer chicken", '<form id="recipe"></form>') +
    panel(
      "Meals logged",
      records("Recipe", date)
        .map((r) =>
          line(
            esc(r.meal) +
              " · " +
              esc(r.flavour || "Classic") +
              " · " +
              r.grams +
              " g chicken",
            edit(r),
          ),
        )
        .join("") || empty,
    )
  );
}
const area = (title, k, v) =>
  "<label>" +
  esc(title) +
  '<textarea required name="' +
  k +
  '">' +
  esc(v) +
  "</textarea></label>";
function settingsPage() {
  const s = settings();
  const opts = Object.entries(fields)
    .map(([k, label]) =>
      area(
        label,
        k,
        cfg()
          [k].map((a) => (Array.isArray(a) ? a.join(" | ") : a))
          .join("\n"),
      ),
    )
    .join("");
  return (
    profileCard() +
    panel(
      "Targets & preferences",
      '<form id="prefs"><div class="pair">' +
        num("Calories (kcal)", "calories", s.calories) +
        num("Protein (g)", "protein", s.protein) +
        select("Body & load units", "unit", options.units, units()) +
        "</div>" +
        area("Meals · comma separated", "meals", s.meals) +
        '<div class="pair">' +
        num("Isabgol (g)", "fiber", s.fiber) +
        num("Pea protein (g)", "pea", s.pea) +
        num("Creatine powder (g)", "creatine", s.creatine) +
        "</div><details><summary>Edit catalogues & timers</summary><p>One option per line. Use | to separate columns. Portion keys are fiber, pea and creatine. Use 0 for grams only.</p>" +
        opts +
        '</details><button class="primary">Save settings</button></form>',
    ) +
    panel(
      "Privacy & data",
      "<p>" +
        esc(session.email) +
        '</p><div class="tools">' +
        '<p>Exports are unencrypted. Keep backups private. Your vault key is required after locking or reopening.</p>' +
        (isAdmin ? btn("Service statistics","statistics")+btn("Import private RC9 records","legacy") : btn("Delete account","erase","danger")) +
        btn("Lock vault","lock")+
        btn("Export JSON", "json") +
        btn("Export CSV", "csv") +
        btn("Import JSON / CSV", "import") +
        '<input type="file" hidden id="upload" accept=".csv,.json">' +
        btn("Reconnect", "reconnect") +
        btn("Sign out", "logout", "danger") +
        "</div>",
    )
  );
}
function checkCatalog(c) {
  for (const k of Object.keys(fields)) {
    if (!Array.isArray(c[k]) || !c[k].length) throw Error("Empty list · " + k);
    for (const a of c[k]) {
      const size = { foods: 8, lifts: 5, flavours: 3, sides: 2 }[k];
      if (["spices", "sets"].includes(k) && typeof a !== "string")
        throw Error("Invalid label");
      if (size) {
        if (
          !Array.isArray(a) ||
          !a
            .slice(0, { foods: 3, lifts: 5, flavours: 2, sides: 1 }[k])
            .every((x) => typeof x === "string" && !/[|\n]/.test(x))
        )
          throw Error("Check labels in " + k);
        if (
          !Array.isArray(a) ||
          a.length !== size ||
          a.some((x) => !String(x).trim())
        )
          throw Error("Check columns in " + k);
        if (
          k === "foods" &&
          !a
            .slice(3)
            .every(
              (n, i) =>
                (i === 4 && ["fiber", "pea", "creatine"].includes(n)) ||
                (Number.isFinite(n) && n >= 0),
            )
        )
          throw Error("Check food values");
        if (
          ["flavours", "sides"].includes(k) &&
          !(Number.isFinite(a.at(-1)) && a.at(-1) >= 0)
        )
          throw Error("Invalid grams");
      } else if (
        ["rest", "cook", "ranges"].includes(k) &&
        (!Number.isInteger(a) || a < 1 || a > 3660)
      )
        throw Error("Check " + k);
    }
  }
  const names = c.foods.map(foodName);
  if (unique(names).length !== names.length)
    throw Error("Duplicate food variation");
  for (const name of [
    library[1][0],
    library[8][0],
    library[13][0],
    library[11][0],
  ])
    if (!names.includes(name)) throw Error("Required food · " + name);
  for (const [name] of c.sides)
    if (!names.includes(name) || [1, 8, 13].some((i) => library[i][0] === name))
      throw Error("Check side name · " + name);
  if (unique(c.sides.map((a) => a[0])).length !== c.sides.length)
    throw Error("Duplicate side");
}
function preferences(patch) {
  const { date: d, time: t, ...old } = records("Settings")[0] || {};
  return {
    ...defaults,
    ...old,
    ...patch,
    id: "preferences",
    type: "Settings",
    date: local().slice(0, 10),
  };
}
async function updatePrefs(f) {
  const data = values(f),
    catalog = {};
  if (!split(data.meals).length) throw Error("Add at least one meal");
  for (const k in fields) {
    catalog[k] = data[k]
      .trim()
      .split(/\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        if (["rest", "cook", "ranges"].includes(k)) return +s;
        if (["sets", "spices"].includes(k)) return s;
        return s.split("|").map((x, i) => {
          x = x.trim();
          return ((k === "foods" && i >= 3) ||
            (k === "flavours" && i === 2) ||
            (k === "sides" && i === 1)) &&
            x &&
            !isNaN(x)
            ? +x
            : x;
        });
      });
    delete data[k];
  }
  checkCatalog(catalog);
  await save([preferences({ ...data, catalog })]);
  toast("Settings saved");
}
const pages = {
  Food: foodPage,
  Workout: workoutPage,
  Weight: weightPage,
  Recipe: recipePage,
  Progress: progressPage,
  Settings: settingsPage,
};
function home() {
  const w = records("Weight", date)[0],
    n = records("Workout", date).length + records("Activity", date).length;
  return (
    '<section class="daily"><div><small>Daily reflection</small><blockquote id="daily-quote">'+esc(quoteForDay())+'</blockquote></div></section>'+
    (profile() ? "" : profileCard()) +
    totals() +
    '<div class="cards">' +
    Object.keys(pages)
      .slice(0, 4)
      .map((t, i) =>
        btn(
          icon(t.toLowerCase()) +
            "<h3>" +
            t +
            "</h3><span>" +
            [
              items(date).length + " items",
              n + " training logs",
              w ? showMass(w.kg) : "Add weigh-in",
              "Air fryer chicken",
            ][i] +
            "</span>" +
            icon("arrow"),
          "page:" + t,
        ),
      )
      .join("") +
    "</div>" +
    ranges() +
    weekly(bounds()[1], true) +
    nutritionTrends() +
    bodyTrends()
  );
}
function render() {
  if (range !== "Custom" && !cfg().ranges.includes(range))
    range = cfg().ranges[0];
  main.innerHTML = `<header>${btn(logo, "page:Home", "plain")}<div class="tools">${btn(icon("settings") + '<span class="sr">Settings</span>', "page:Settings", "round")}</div></header><nav>${["Home", ...Object.keys(pages).slice(0, 5)].map((p) => btn(icon(p.toLowerCase()) + p, "page:" + p, p === page ? "selected" : "")).join("")}</nav><div class="line wrap heading"><h1>${page === "Home" ? (date === today() ? (profile() ? "Hi, " + esc(profile().displayName) : "Today") : "Overview") : page}</h1>${page === "Settings" ? "" : '<input aria-label="Log date" type="date" value="' + date + '">'}</div><article>${(pages[page] || home)()}</article><footer><span id="state">${state}</span>${btn("Sync now", "sync", "link")}</footer>`;

  if ($("#recipe")) recipeForm($("#recipe"));
  if ($("#prefs")) {
    const f = $("#prefs");
    f.addEventListener(
      "invalid",
      (e) => {
        if (e.target.closest("details"))
          e.target.closest("details").open = true;
      },
      true,
    );
    f.onsubmit = (e) => {
      e.preventDefault();
      updatePrefs(f).catch(fail);
    };
    $("#upload").onchange = (e) => restore(e.target.files[0]).catch(fail);
  }
  if ($("[name=filter]"))
    $("[name=filter]").onchange = (e) => {
      filter = e.target.value;
      render();
    };
  const d = $('[aria-label="Log date"]');
  if (d)
    d.onchange = () => {
      if (d.value) {
        date = d.value;
        render();
      }
    };
  if ($("[name=from]"))
    for (const el of [$("[name=from]"), $("[name=until]")])
      el.onchange = () => {
        const start = $("[name=from]").value,
          end = $("[name=until]").value;
        if (
          !start ||
          !end ||
          end < start ||
          new Date(end) - new Date(start) > 3659 * 86400000
        )
          return toast("Choose an ordered range up to 3,660 days.");
        from = start;
        until = end;
        sessionStorage.fitlogRange = JSON.stringify([range, from, until]);
        render();
      };
}
const mealField = (m) =>
  select("Meal", "meal", [...new Set([...meals(), ...(m ? [m] : [])])], m);
function values(f) {
  let obj = Object.fromEntries(new FormData(f));
  for (const input of f.querySelectorAll("input[type=number]"))
    obj[input.name] = input.valueAsNumber;
  for (const input of f.querySelectorAll("[data-amount]"))
    obj[input.name] = Number(input.value);
  return obj;
}
function formBox(title, r = {}) {
  modal.innerHTML =
    "<form>" +
    line("<h3>" + esc(title) + "</h3>", btn("Close", "close", "link")) +
    '<div id="body"></div><div role="alert"></div><button class="primary">Save</button>' +
    (r.id ? btn("Delete", "delete:" + r.id, "danger") : "") +
    "</form>";
  modal.showModal();
  modal.scrollTop = 0;
  return $("dialog form");
}
function submit(f, fn) {
  f.onsubmit = async (e) => {
    e.preventDefault();
    const button = f.querySelector(".primary");
    button.disabled = true;
    try {
      await fn(values(f));
    } catch (err) {
      fail(err);
    } finally {
      button.disabled = false;
    }
  };
}
const timeField = (r) =>
  field("Time", "time", r.time || local().slice(11), "time");
function stepper(label, k, v, step = 1, min = 0) {
  const whole = k === "sets" || k === "reps";
  return `<div class="step">
    <label>${esc(label)}<input required type="text" name="${k}" data-amount
      data-min="${min}" inputmode="${whole ? "numeric" : "decimal"}"
      autocomplete="off" value="${esc(v)}" placeholder="0"></label>
    <button type="button" aria-label="Decrease ${esc(label)}" data-action="step:${k}:-${step}">−</button>
    <button type="button" aria-label="Increase ${esc(label)}" data-action="step:${k}:${step}">+</button>
  </div>`;
}
// First tap replaces the previous amount. Further taps can position the caret.
let tappedNumber;
document.addEventListener("pointerdown", ({target}) => {
  tappedNumber = target.matches("input[data-amount],input[type=number]") &&
    target !== document.activeElement ? target : null;
}, true);
document.addEventListener("click", ({target}) => {
  if (target === tappedNumber && target === document.activeElement) {
    const before = target.value;
    requestAnimationFrame(() => {
      if (target === document.activeElement && target.value === before) target.select();
    });
  }
  tappedNumber = null;
}, true);
document.addEventListener("focusin", ({target}) => {
  if (target.matches('input[data-amount],input[type=number]') && target.value)
    target.select();
});
function checkAmount(input) {
  const whole = input.inputMode === "numeric";
  const text = input.value;
  const value = Number(text);
  const valid = (whole ? /^[0-9]+$/ : /^(?:[0-9]+[.]?[0-9]*|[.][0-9]+)$/).test(text)
    && Number.isFinite(value) && value >= Number(input.dataset.min)
    && (!whole || Number.isSafeInteger(value));
  input.setCustomValidity(valid || !text ? "" : whole ?
    "Enter a whole number of at least 1." : "Enter a number of at least " + input.dataset.min + ".");
}
modal.addEventListener("input", ({target}) => {
  if (!target.matches("[data-amount]")) return;
  if (target.value.includes(",")) {
    const cursor = target.selectionStart;
    target.value = target.value.replace(",", ".");
    target.setSelectionRange(cursor, cursor);
  }
  checkAmount(target);
}, true);
function custom(type, r = {}) {
  const food = type === "Food",
    f = formBox(food ? "Custom food" : "Custom exercise", r);
  $("#body").innerHTML = r.id
    ? field("Food name", "name", r.name)
    : keysFor(type)
        .map((k) => field(k[0].toUpperCase() + k.slice(1), k))
        .join("");
  if (food)
    $("#body").innerHTML +=
      '<p>Per 100 grams</p><div class="pair">' +
      labels.map((s, i) => num(s, "macro" + i, r.values?.[i], 0)).join("") +
      "</div>" +
      (r.id ? "" : num("Grams per piece (0 if unused)", "piece", 0, 0));
  submit(f, async (x) => {
    const vals = labels.map((_, i) => x["macro" + i]);
    if (r.id) return save([{ ...r, name: x.name, values: vals }]);
    const row = keysFor(type).map((k) => x[k].trim());
    if (row.some((s) => !s || /[|\n]/.test(s)))
      throw Error("Fill each option without |");
    if (food) row.push(...vals, x.piece);
    const k = food ? "foods" : "lifts";
    const c = { ...cfg(), [k]: [...cfg()[k], row] };
    checkCatalog(c);
    await save([preferences({ catalog: c })]);
    editor(type, {}, row);
  });
}
function projectedNutrition(id, meal, parts) {
  const others = items(date).filter((x) => x.id !== id);
  const day = sum([...others, ...parts]),
    s = settings();
  const selected = sum([...others.filter((x) => x.meal === meal), ...parts]);
  return (
    '<div class="projected"><small>' +
    esc(meal) +
    " after saving</small>" +
    nutrients(selected) +
    "<small>Day after saving</small>" +
    nutrients(day) +
    '<div class="pair"><div>Calories' +
    goal(day[0], s.calories) +
    "</div><div>Protein (g)" +
    goal(day[1], s.protein) +
    "</div></div></div>"
  );
}
function editor(type, r = {}, initial) {
  if (type === "Activity") return activityForm(r);
  if (type === "Custom") return custom("Food", r);
  if (type === "Recipe") {
    const f = formBox("Edit air fryer chicken", r);
    return recipeForm(f, r);
  }
  const f = formBox((r.id ? "Edit " : "Add ") + type.toLowerCase(), r);
  if (type === "Weight") return weightForm(f, r);
  if (type === "Saved") {
    $("#body").innerHTML =
      mealField(r.meal) +
      r.parts
        .map((a, i) => num(esc(a.name) + " (g)", "g" + i, a.grams, 0))
        .join("") +
      timeField(r) +
      '<p id="live"></p>';
    const parts = () =>
      r.parts.map((a, i) => ({ ...a, grams: values(f)["g" + i] }));
    f.oninput = () => ($("#live").textContent = nutrients(sum(parts())));
    f.oninput();
    return submit(f, (x) =>
      save([{ ...r, meal: x.meal, time: x.time, parts: parts() }]),
    );
  }
  const food = type === "Food",
    keys = keysFor(type),
    source = catalog(type),
    prev = r.id ? r : last(type);
  let idx = source.findIndex((a) =>
    initial
      ? a === initial || JSON.stringify(a) === JSON.stringify(initial)
      : prev.path
        ? a.slice(0, keys.length).join(" · ") === prev.path.join(" · ")
        : food && foodName(a) === prev.name,
  );
  if (idx < 0 && r.id && (prev.name || prev.exercise)) {
    const archived =
      prev.path ||
      (food
        ? ["Imported", prev.name, "Standard"]
        : ["Imported", "Previous", prev.exercise, "Original", "Standard"]);
    idx = source.push(food ? [...archived, ...prev.values, 0] : archived) - 1;
  }
  if (idx < 0) idx = 0;
  const path = (i) => source[i].slice(0, keys.length),
    title = (i) => path(i).join(" · ");
  const recent = unique(
    recentRecords(type).map((x) =>
      source.findIndex(
        (a, i) =>
          title(i) === keyOf(type, x) || (food && foodName(a) === x.name),
      ),
    ),
  )
    .filter((i) => i >= 0)
    .slice(0, 4);
  const fav = new Set(settings()["fav" + type] || []);
  const sets = cfg().sets;
  $("#body").innerHTML =
    (food ? mealField(prev.meal) : "") +
    '<input type="search" placeholder="Search ' +
    (food ? "foods" : "exercises") +
    '" aria-label="Search"><div class="quick"></div><div class="pair path"></div><div class="tools">' +
    btn("☆ Favourite", "star") +
    btn("+ Add custom", "custom:" + type) +
    "</div>" +
    (food
      ? '<div id="portion"></div>'
      : select("Set type", "setType", sets, prev.setType || sets[1]) +
        stepper("Sets", "sets", prev.sets || 3, 1, 1) +
        stepper("Reps", "reps", prev.reps || 10, 1, 1) +
        stepper(
          "Load (" + units() + ")",
          "kg",
          fmt((prev.kg || 0) * factor()),
          2.5,
        )) +
    timeField(r) +
    '<div id="live"></div>';
  const el = f.elements;
  function shortcuts() {
    const q = f.querySelector("[type=search]").value.toLowerCase();
    const ids = source.map((_, i) => i);
    const buttons = (name, ids) =>
      ids.length
        ? "<small>" +
          name +
          '</small><div class="tools">' +
          ids.map((i) => btn(esc(title(i)), "pick:" + i)).join("") +
          "</div>"
        : "";
    $(".quick").innerHTML = q
      ? buttons(
          "Results",
          ids.filter((i) => title(i).toLowerCase().includes(q)),
        ) || "<p>No matches</p>"
      : buttons(
          "Favourites",
          ids.filter((i) => fav.has(title(i))),
        ) + buttons("Recent", recent);
    $("[data-action=star]").textContent = fav.has(title(idx))
      ? "★ Favourite"
      : "☆ Favourite";
  }
  function unitSize() {
    return +source[idx][7] || +settings()[source[idx][7]] || 0;
  }
  function grams() {
    return +(
      +el.grams.value *
      (el.portion.value === options.portions[0] ? 1 : unitSize())
    ).toFixed(6);
  }
  function macros() {
    return r.name === foodName(source[idx])
      ? r.values
      : source[idx].slice(3, 7);
  }
  function preview() {
    if (food) checkAmount(el.grams);
    const incomplete = f.querySelector("[data-amount]:invalid");
    if (incomplete) {
      $(food ? "#live" : "#live strong").textContent = incomplete.validationMessage;
      return;
    }
    if (food) {
      const a = { grams: grams(), values: macros() };
      $("#live").innerHTML =
        "<strong>" +
        a.grams +
        " g · " +
        nutrients(sum([a])) +
        "</strong>" +
        projectedNutrition(r.id, el.meal.value, [a]) +
        (foodName(source[idx]) === library[11][0]
          ? fmt(a.grams * 0.75) + " g creatine"
          : "");
    } else {
      const volume = fmt(+el.sets.value * el.reps.value * el.kg.value);
      $("#live strong").textContent = el.setType.value + " · " + volume + " " + units() + " volume";
    }
  }
  function choose(i) {
    idx = i;
    // History depends on the exercise, not each keystroke in the set.
    if (!food) $("#live").innerHTML = "<strong></strong>" + progress(title(i));
    const selected = path(i);
    let list = source;
    $(".path").innerHTML = keys
      .map((k, j) => {
        const choices = unique(list.map((a) => a[j]));
        list = list.filter((a) => a[j] === selected[j]);
        return select(k[0].toUpperCase() + k.slice(1), k, choices, selected[j]);
      })
      .join("");
    if (food) {
      const size = unitSize(),
        unit = options.portions[typeof source[idx][7] === "string" ? 2 : 1];
      const same = prev.name === foodName(source[idx]);
      $("#portion").innerHTML =
        select(
          "Measure",
          "portion",
          size ? [options.portions[0], unit] : [options.portions[0]],
          same && (!r.id || prev.amount * size === prev.grams) && prev.portion,
        ) +
        stepper(
          "Amount",
          "grams",
          same
            ? r.id &&
              prev.portion !== options.portions[0] &&
              prev.amount * size !== prev.grams
              ? prev.grams
              : prev.amount || prev.grams
            : size || 100,
          1,
          0.001,
        ) +
        (size
          ? btn(
              "1 " + unit.slice(0, -1).toLowerCase() + " · " + size + " g",
              "one",
            )
          : "");
    }
    shortcuts();
    preview();
  }
  f.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const [action, i] = b.dataset.action?.split(":") || [];
    if (action === "pick") {
      f.querySelector("[type=search]").value = "";
      choose(+i);
    }
    if (action === "one") {
      el.portion.selectedIndex = 1;
      el.grams.value = 1;
      preview();
    }
    if (action === "star") {
      fav.has(title(idx)) ? fav.delete(title(idx)) : fav.add(title(idx));
      shortcuts();
      save([preferences({ ["fav" + type]: [...fav] })], true).catch(fail);
    }
  };
  f.oninput = (e) => {
    if (e.target.type === "search") return shortcuts();
    const j = keys.indexOf(e.target.name);
    if (j >= 0)
      return choose(
        source.findIndex((a) =>
          keys.slice(0, j + 1).every((k, i) => a[i] === el[k].value),
        ),
      );
    if (e.target.name === "portion")
      el.grams.value = el.portion.selectedIndex ? 1 : unitSize();
    preview();
  };
  f.classList.add(food ? "food-entry" : "gym-entry");
  const body = f.querySelector("#body");
  if (!food) {
    trainingSelect(f, r, "Gym");
    const row = document.createElement("div");
    row.className = "entry-types";
    row.append(el.kind.closest("label"), el.setType.closest("label"));
    body.prepend(row);
  }
  body.append(body.querySelector("[data-action=star]").parentElement);
  const quick = body.querySelector(".quick");
  const search = body.querySelector("input[type=search]");
  const more = body.querySelector("[data-action=star]").parentElement;
  more.before(quick);
  search.addEventListener("input", () => {
    if (search.value) search.after(quick);
    else more.before(quick);
  });
  f.addEventListener("click", e => {
    if (e.target.closest('[data-action^="pick:"]')) more.before(quick);
  });
  choose(idx);
  submit(f, async (x) => {
    const data = { type, id: r.id, time: x.time, path: path(idx) };
    if (food) {
      Object.assign(data, {
        meal: x.meal,
        grams: grams(),
        amount: x.grams,
        portion: x.portion,
        name: foodName(source[idx]),
        values: macros(),
      });
      if (data.name === library[11][0]) {
        if (records("Creatine", date).length)
          throw Error("Already logged. Undo the tick first.");
        data.type = "Creatine";
        data.id = "creatine-" + date;
      }
    } else {
      if (!Number.isInteger(x.sets) || !Number.isInteger(x.reps))
        throw Error("Use whole sets and reps.");
      Object.assign(data, {
        exercise: x.exercise,
        sets: x.sets,
        reps: x.reps,
        kg: x.kg / factor(),
        setType: x.setType,
      });
      filter = title(idx);
    }
    await save([
      data,
      ...(r.id && r.id !== data.id ? [{ id: r.id, deleted: true }] : []),
    ]);
  });
}
function recipeForm(f, r = {}) {
  const c = cfg(),
    prev = r.id ? r : last("Recipe"),
    g = prev.grams || 200,
    flavours = [...c.flavours];
  const flavour = () =>
    flavours.find((a) => a[0] === f.elements.flavour.value) || flavours[0];
  const components = [
    library[1][0],
    library[8][0],
    library[13][0],
    ...c.sides.map((a) => a[0]),
  ];
  const original = prev.parts || (prev.grams ? ingredients(g) : []);
  for (const a of original)
    if (!components.includes(a.name)) components.push(a.name);
  const found = (n) => original.find((a) => a.name === n);
  const base = [200, 5, flavours[0][2], ...c.sides.map((a) => a[1])];
  const formHTML =
    '<div class="flavour-picker"><input type="search" aria-label="Search flavours" placeholder="Search flavours"><div class="flavour-options"></div><div class="tools">' +
    btn("☆ Favourite", "flavour-star") +
    btn("+ Custom flavour", "flavour-add") +
    '</div></div><div class="pair">' +
    mealField(prev.meal) +
    select(
      "Flavour",
      "flavour",
      flavours.map((a) => a[0]),
      prev.flavour,
    ) +
    select("Spice level", "spice", c.spices, prev.spice) +
    timeField(r) +
    '</div><div class="pair">' +
    components
      .map((name, i) =>
        num(
          esc(name) + " (g)",
          i ? "part" + i : "grams",
          found(name)?.grams ??
            (i === 0 ? g : original.length ? 0 : (base[i] * g) / 200),
          i ? 0 : 1,
        ),
      )
      .join("") +
    '</div><p>Set any side to 0 g to leave it out.</p><div class="preview"></div><ol><li>Cut evenly. Mix with oil and <span class="seasoning"></span>. Adjust seasoning to taste.</li><li>Preheat to 190°C. Cook 15–20 min, flipping halfway. Check thin pieces earlier and allow longer for thick pieces. The centre must reach 74°C.</li><li>Rest 5 min. Serve with the selected sides.</li></ol>' +
    timers(false);
  if (r.id) $("#body").innerHTML = formHTML;
  else f.innerHTML = formHTML + '<button class="primary">Log meal</button>';
  const picker = f.querySelector(".flavour-picker");
  const fav = new Set(settings().favRecipe || []);
  const recent = unique(
    recentRecords("Recipe")
      .map((r) => r.flavour)
      .filter(Boolean),
  ).slice(0, 3);
  function shortcuts() {
    const q = picker.querySelector("input").value.toLowerCase();
    picker.querySelector(".flavour-options").innerHTML =
      '<div class="tools">' +
      flavours
        .map(([name], i) =>
          q
            ? name.toLowerCase().includes(q)
              ? btn(esc(name), "flavour:" + i)
              : ""
            : fav.has(name) || recent.includes(name)
              ? btn(
                  (fav.has(name) ? "★ " : "Recent · ") + esc(name),
                  "flavour:" + i,
                )
              : "",
        )
        .join("") +
      "</div>";
    picker.querySelector("[data-action=flavour-star]").textContent = fav.has(
      flavour()[0],
    )
      ? "★ Favourite"
      : "☆ Favourite";
  }
  picker.onclick = async (e) => {
    const [a, n] = e.target.closest("button")?.dataset.action?.split(":") || [];
    if (a === "flavour") {
      f.elements.flavour.selectedIndex = +n;
      f.elements.flavour.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (a === "flavour-star") {
      const name = flavour()[0];
      fav.has(name) ? fav.delete(name) : fav.add(name);
      shortcuts();
      await save([preferences({ favRecipe: [...fav] })], true).catch(fail);
    }
    if (a === "flavour-add") {
      const name = prompt("Flavour name")?.trim();
      if (!name || flavours.some((a) => a[0] === name)) return;
      const seasoning = prompt("Seasonings")?.trim();
      if (!seasoning) return;
      const curd = Number(prompt("Curd grams for 200 g chicken", "0"));
      const next = { ...c, flavours: [...flavours, [name, seasoning, curd]] };
      try {
        checkCatalog(next);
        await save([preferences({ catalog: next })], true);
        flavours.push([name, seasoning, curd]);
        f.elements.flavour.add(new Option(name, name, true, true));
        f.elements.flavour.dispatchEvent(new Event("input", { bubbles: true }));
      } catch (err) {
        fail(err);
      }
    }
  };
  const parts = () =>
    components
      .map((name, i) => ({
        name,
        grams: +f.elements[i ? "part" + i : "grams"].value,
        values:
          (r.id && found(name)?.values) ||
          c.foods.find((a) => foodName(a) === name)?.slice(3, 7) ||
          found(name)?.values,
      }))
      .filter((a) => a.grams > 0);
  function refresh(e) {
    shortcuts();

    const grams = +f.elements.grams.value;
    if (e?.target.name === "grams")
      components.forEach((name, i) => {
        if (i)
          f.elements["part" + i].value = fmt(
            ((i === 2 ? flavour()[2] : base[i] || 0) * grams) / 200,
          );
      });
    if (e?.target.name === "flavour")
      f.elements.part2.value = fmt((flavour()[2] * grams) / 200);
    f.querySelector(".seasoning").textContent =
      flavour()[1] + " (" + f.elements.spice.value + ")";
    f.querySelector(".preview").innerHTML =
      "<strong>" +
      nutrients(sum(parts())) +
      "</strong><small>Seasoning to taste is excluded. Oil, curd and sides are included at the weights above.</small>" +
      projectedNutrition(r.id, f.elements.meal.value, parts());
  }
  f.oninput = refresh;
  refresh();
  submit(f, (x) =>
    save([
      {
        id: r.id,
        type: "Recipe",
        flavour: x.flavour,
        spice: x.spice,
        grams: x.grams,
        meal: x.meal,
        time: x.time,
        parts: parts(),
      },
    ]),
  );
}
function bundle(id) {
  const saved = records("Bundle").find((x) => x.id === id),
    list = items(date).filter((x) => x.type !== "Creatine");
  if (!saved && !list.length) return toast("Log food before saving a meal.");
  const f = formBox(saved ? "Log " + saved.name : "Save a meal");
  $("#body").innerHTML = saved
    ? mealField(saved.meal) + timeField({})
    : field("Meal name", "name") +
      select("Source meal", "meal", unique(list.map((x) => x.meal)));
  submit(f, (x) =>
    save([
      {
        ...x,
        type: saved ? "Saved" : "Bundle",
        name: saved?.name || x.name,
        parts:
          saved?.parts ||
          list
            .filter((a) => a.meal === x.meal)
            .map(({ name, grams, values }) => ({ name, grams, values })),
      },
    ]),
  );
}
function download(format) {
  const data = records();
  const cols = ["id", "date", "time", "type", "record"];
  const csv = [
    cols,
    ...data.map((r) => [r.id, r.date, r.time, r.type, JSON.stringify(r)]),
  ]
    .map((row) =>
      row.map((s) => '"' + String(s).replaceAll('"', '""') + '"').join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.download = "JP's FitLog " + local().slice(0, 10) + "." + format;
  a.href = URL.createObjectURL(
    new Blob(
      [
        format === "csv"
          ? csv
          : JSON.stringify(
              { app: "JP's FitLog", version: 3, records: data },
              null,
              2,
            ),
      ],
      { type: format === "csv" ? "text/csv" : "application/json" },
    ),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function readCSV(s) {
  const rows = [];
  let row = [],
    value = "",
    quoted = false;
  for (let i = 0; i <= s.length; i++) {
    const ch = s[i] ?? "\n";
    if (ch === '"') {
      if (quoted && s[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (ch === "," || ch === "\n")) {
      row.push(value);
      value = "";
      if (ch === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (ch !== "\r" || quoted) value += ch;
  }
  if (quoted) throw Error("Incomplete CSV");
  const headers = rows.shift();
  return rows.map((a) => {
    if (headers.includes("record"))
      return JSON.parse(a[headers.indexOf("record")]);
    const obj = {};
    headers.forEach((k, i) => {
      if (!a[i]) return;
      if (k === "values") obj[k] = a[i].split(",").map(Number);
      else if (
        [
          "grams",
          "kg",
          "sets",
          "reps",
          "calories",
          "protein",
          "fiber",
          "pea",
          "creatine",
        ].includes(k)
      )
        obj[k] = +a[i];
      else if (/^[a-zA-Z]+$/.test(k)) obj[k] = a[i];
    });
    return obj;
  });
}
function validate(r) {
  const macro = (a) =>
    Array.isArray(a) &&
    a.length === 4 &&
    a.every((n) => Number.isFinite(n) && n >= 0);
  const part = (a) =>
    typeof a.name === "string" &&
    Number.isFinite(a.grams) &&
    a.grams >= 0 &&
    macro(a.values);
  const positive = (n) => Number.isFinite(n) && n > 0;
  if (
    !r ||
    typeof r.id !== "string" ||
    !/^([a-zA-Z0-9_-]+)$/.test(r.id) ||
    !/^\d{4}-\d\d-\d\d$/.test(r.date) ||
    !Number.isFinite(Date.parse(r.date)) ||
    new Date(r.date).toISOString().slice(0, 10) !== r.date ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.time) ||
    r.deleted !== undefined
  )
    return false;
  if (
    ["flavour", "name", "meal", "setType", "exercise", "category"].some(
      (k) => k in r && typeof r[k] !== "string",
    )
  )
    return false;
  if (
    r.path &&
    (!Array.isArray(r.path) || !r.path.every((x) => typeof x === "string"))
  )
    return false;
  switch (r.type) {
    case "Food":
    case "Creatine":
      return part(r) && typeof r.meal === "string";
    case "Custom":
      return macro(r.values) && typeof r.name === "string";
    case "Profile":
      return validProfile(r);
    case "Activity":
      return validActivity(r);
    case "Weight":
      return positive(r.kg) && (r.waist == null || between(r.waist, 10, 350));
    case "Workout":
      return (
        Number.isInteger(r.reps) &&
        Number.isInteger(r.sets) &&
        positive(r.reps) &&
        positive(r.sets) &&
        Number.isFinite(r.kg) &&
        r.kg >= 0 &&
        typeof r.exercise === "string"
      );
    case "Recipe":
      if (!positive(r.grams)) return false;
      if (!r.parts) return true;
    case "Bundle":
    case "Saved":
      return Array.isArray(r.parts) && r.parts.every(part);
    case "Settings":
      if (r.catalog) checkCatalog(r.catalog);
      if (r.accent && !/^#[a-f0-9]{6}$/i.test(r.accent)) return false;
      return (
        r.id === "preferences" &&
        typeof r.meals === "string" &&
        split(r.meals).length &&
        ["calories", "protein", "pea", "fiber", "creatine"].every((k) =>
          positive(r[k]),
        ) &&
        (!r.unit || options.units.includes(r.unit)) &&
        ["Push", "Pull", "Legs"].every(
          (k) => !r[k] || typeof r[k] === "string",
        ) &&
        ["favFood", "favWorkout", "favRecipe"].every(
          (k) => !r[k] || Array.isArray(r[k]),
        )
      );
    default:
      return false;
  }
}
async function restore(file) {
  if (!file) return;
  $("#upload").value = "";
  const s = (await file.text()).replace(/^\uFEFF/, "");
  const parsed = file.name.toLowerCase().endsWith(".csv")
    ? readCSV(s)
    : JSON.parse(s);
  const data = parsed.records || parsed;
  if (!Array.isArray(data) || !data.every(validate))
    throw Error("Invalid FitLog backup. No records imported.");
  const seen = new Set(rows.map((a) => a.id)),
    batch = [];
  for (const r of data)
    if (!seen.has(r.id)) {
      seen.add(r.id);
      batch.push(r);
    }
  if (!batch.length) return toast("No new records. Existing IDs are kept.");
  if (
    confirm(
      "Import " +
        batch.length +
        " new records? Existing IDs and deletions will be kept.",
    )
  )
    await save(batch);
}
function fail(e) {
  if (modal.open && $("dialog [role=alert]"))
    $("dialog [role=alert]").textContent = e.message;
  else toast(e.message);
}
document.onclick = async (e) => {
  const b = e.target.closest("[data-action]");
  if (!b) return;
  let [action, arg] = b.dataset.action.split(":");
  if (action === "eye") {
    const p = $("[name=password]");
    p.type = p.type === "text" ? "password" : "text";
    return;
  }
  if (!active()) return;
  try {
    switch (action) {
      case "profile":
        profileForm();
        break;
      case "standard": {
        const p = profile();
        await save([
          {
            ...p,
            date: today(),
            time: local().slice(11),
            standard: standards[+arg],
          },
        ]);
        break;
      }
      case "import":
        $("#upload").click();
        break;
      case "bundle":
        bundle(arg);
        break;
      case "custom":
        custom(arg);
        break;
      case "step": {
        const el = b.closest("form").elements[arg];
        el.value = +Math.max(
          +(el.dataset.min ?? el.min),
          (el.validity.valid ? Number(el.value) : 0) + Number(b.dataset.action.split(":")[2]),
        ).toFixed(6);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        break;
      }
      case "range": {
        if (arg === "Custom") {
          [from, until] = bounds();
          range = arg;
        } else range = +arg;
        sessionStorage.fitlogRange = JSON.stringify([range, from, until]);
        render();
        break;
      }
      case "page":
        page = arg;
        render();
        window.scrollTo(0, 0);
        break;
      case "close":
        modal.close();
        break;
      case "sync":
        await sync(true);
        break;
      case "statistics": await serviceTotals();break;
      case "legacy": await importLegacy();break;
      case "erase": await removeAccount();break;
      case "lock": location.reload();break;
      case "logout":
        await logout();
        break;
      case "json":
      case "csv":
        download(action);
        break;
      case "add":
        editor(arg);
        break;
      case "edit": {
        const r = records().find((x) => x.id === arg);
        editor(r.type, r);
        break;
      }
      case "delete":
        if (confirm("Delete this record?"))
          await save([{ id: arg, deleted: true }]);
        break;
      case "portion":
        $("dialog [name=grams]").value = arg;
        $("dialog form").oninput();
        break;
      case "copy": {
        const previous = records(null, shift(-1)).filter((r) =>
          ["Food", "Recipe", "Saved"].includes(r.type),
        );
        if (!previous.length) return toast("No meals yesterday.");
        const fresh = previous.filter(
          (r) =>
            !rows.some(
              (x) =>
                x.id ===
                  "copy-" +
                    date +
                    "-" +
                    r.id.replace(/^copy-\d{4}-\d{2}-\d{2}-/, "") && !x.deleted,
            ),
        );
        if (!fresh.length) return toast("Already copied yesterday’s meals.");
        if (confirm("Copy yesterday’s meals into this day?"))
          await save(
            fresh.map((r) => ({
              ...r,
              id:
                "copy-" +
                date +
                "-" +
                r.id.replace(/^copy-\d{4}-\d{2}-\d{2}-/, ""),
              date,
            })),
          );
        break;
      }
      case "tick": {
        const r = records("Creatine", date)[0];
        await save([
          r
            ? { id: r.id, deleted: true }
            : {
                type: "Creatine",
                id: "creatine-" + date,
                name: library[11][0],
                grams: settings().creatine,
                values: cfg()
                  .foods.find((a) => foodName(a) === library[11][0])
                  .slice(3, 7),
                meal: meals()[0],
              },
        ]);
        break;
      }
      case "timer":
        timer = +arg ? Date.now() + arg * 60000 : 0;
        clock();
        break;
      case "reconnect":
        modal.innerHTML =
          "<form><h3>Reconnect</h3>" +
          field(
            "Password",
            "password",
            "",
            "password",
            'autocomplete="current-password"',
          ) +
          '<div role="alert"></div><button class="primary">Sign in</button>' +
          btn("Cancel", "close") +
          "</form>";
        modal.showModal();
        $("dialog form").onsubmit = async (event) => {
          event.preventDefault();
          try {
            const s = await token({
              email: session.email,
              ...values(event.target),
            });
            await checkOwner(s);
            modal.close();
            sync(true);
          } catch (e) {
            fail(e);
          }
        };
    }
  } catch (err) {
    fail(err);
  }
};
function clock() {
  const left = Math.max(0, Math.ceil((timer - Date.now()) / 1000));
  if (document.querySelectorAll("#clock").length)
    for (const clockEl of document.querySelectorAll("#clock"))
      clockEl.textContent = timer
        ? Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0")
        : "";
  if (timer && !left) {
    timer = 0;
    toast("Timer finished");
    navigator.vibrate?.(400);
  }
}
async function start() {
  if (!localStorage[key]) return login();
  session = JSON.parse(localStorage[key]);
  login();
  vaultForm(session.proof);
}
async function openJournal() {
  const open = indexedDB.open("fitlog-sealed-" + session.uid, 1);
  open.onupgradeneeded = () =>
    open.result.createObjectStore("records", { keyPath: "id" });
  open.onerror = () => toast("Allow browser storage and reload.");
  open.onsuccess = async () => {
    db = open.result;
    try { await transact([]); }
    catch { login(); $("#signin [role=alert]").textContent="Cannot read the local vault. Keep this device intact and verify your key.";return; }
    if (!active()) return location.reload();
    unlocked=true;
    render();
    sync().then(async () => {
      if (!active()) return;
      try {
        isAdmin=await api("/rest/v1/rpc/pulse_allowed",{},session.access)===true;
        if(isAdmin&&page==="Settings"&&!modal.open)render();
      } catch {}

      if (
        active() &&
        !profile() &&
        page === "Home" &&
        !modal.open &&
        !sessionStorage.fitlogAsked
      ) {
        sessionStorage.fitlogAsked = "1";
        profileForm();
      }
    });
    window.ononline = () => sync();
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) sync();
    });
    window.onoffline = () => status("Saved offline");
    setInterval(() => sync(), 30000);
    setInterval(clock, 500);
    let today = local().slice(0, 10);
    setInterval(() => {
      const now = local().slice(0, 10);
      if (now !== today && !modal.open && !$("main form")) {
        if (date === today) {
          date = now;
          render();
        }
        today = now;
      }
    }, 15000);
  };
}
window.onpageshow = (e) => {
  if (e.persisted && !active()) location.reload();
};
const recovering = recoveryLink();
if (!recovering) start();
window.addEventListener("hashchange", () => {
  if (/^#(?:.*&)?(?:access_token|error|type=recovery)/.test(location.hash)) location.reload();
});

// Safari moves the visual viewport when its keyboard opens. Keep the dialog
// and the focused field inside the visible area, above the submit action.
function fitViewport() {
  // Let Safari handle keyboard scrolling on the standalone sign-in form.
  if (document.getElementById("signin")) return;
  const view = window.visualViewport;
  const height = view?.height || innerHeight;
  const offset = view?.offsetTop || 0;
  const css = document.documentElement.style;
  css.setProperty("--visible-height", height + "px");
  css.setProperty("--visible-top", offset + "px");
  css.setProperty(
    "--covered",
    Math.max(0, innerHeight - height - offset) + "px",
  );
  const node = document.activeElement;
  if (!node?.matches("input:not([type=checkbox]),textarea,select")) return;
  requestAnimationFrame(() => {
    if (node !== document.activeElement) return;
    const rect = node.getBoundingClientRect();
    const box = modal.open ? modal.getBoundingClientRect() : null;
    const top = (box?.top ?? offset) + 8;
    const bottom = (box?.bottom ?? offset + height) - 78;
    if (rect.bottom > bottom || rect.top < top) {
      const delta =
        rect.top - top - Math.max(0, (bottom - top - rect.height) / 2);
      if (box) modal.scrollTop += delta;
      else window.scrollBy(0, delta);
    }
  });
}
fitViewport();
window.visualViewport?.addEventListener("resize", fitViewport);
window.visualViewport?.addEventListener("scroll", fitViewport);
window.addEventListener("resize", fitViewport);
document.addEventListener("focusin", fitViewport);
