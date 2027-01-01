const notice = `<details><summary>Privacy &amp; recovery</summary>
<p>Your device encrypts health entries before saving or syncing. Only someone with your vault key can unlock them. Store the key separately in a password manager. Losing it permanently locks you out, even after a password reset.</p>
<p>The operator and Supabase process your email, account activity, device and network metadata, encrypted records, their sizes and timing. FitLog uses these for sign-in, security, sync and service statistics. No advertising or third-party analytics.</p>
<p>Only use a trusted device. An unlocked browser, compromised device or modified website can read your entries. Export files are readable. Sign out to erase this device’s vault copy. Account deletion removes active cloud data. Other offline copies and provider backups may remain until erased or expired.</p></details>`;

function accountForm(title, html) {
  const f = $("#signin");
  f.innerHTML = "<h2>" + title + "</h2>" + html + '<div role="alert"></div>';
  f.onsubmit = (e) => e.preventDefault();
  return f;
}
function runForm(f, fn) {
  f.onsubmit = async (e) => {
    e.preventDefault();
    const button = f.querySelector(".primary");
    if (button.disabled) return;
    button.disabled = true;
    const alert = f.querySelector("[role=alert]");
    alert.textContent = "";
    try {
      await fn(new FormData(f));
    } catch (err) {
      alert.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
}
function accountOptions() {
  $("#create").onclick = () => registration(false);
  $("#forgot").onclick = () => registration(true);
}
function registration(reset) {
  const f = accountForm(
    reset ? "Reset password" : "Join FitLog",
    "<p>" +
      (reset
        ? "Reset your sign-in password by email. This cannot replace your vault key."
        : "Confirm your email, then sign in to create your private vault.") +
      "</p>" +
      '<label>Email address<input required type="email" name="email" autocomplete="email"></label>' +
      (reset
        ? ""
        : '<label>Password<input required type="password" name="password" autocomplete="new-password" minlength="10" placeholder="At least 10 characters"></label>' +
          notice +
          '<label class="agree"><input type="checkbox" required> I agree to the storage and processing described above.</label>') +
      '<button class="primary">' +
      (reset ? "Send reset link" : "Create account") +
      '</button><button type="button" class="link back">Back to sign in</button>',
  );
  f.querySelector(".back").onclick = login;
  runForm(f, async (data) => {
    const email = data.get("email").trim();
    const response = await api(
      reset ? "/auth/v1/recover" : "/auth/v1/signup",
      reset ? { email } : { email, password: data.get("password") },
    );
    if (response?.access_token)
      throw Error("Email confirmation must be enabled by the operator.");
    login();
    $("#signin [role=alert]").textContent = reset
      ? "If registered, check your email for a reset link."
      : "Check your inbox for a confirmation link. If already registered, sign in.";
  });
}
function vaultForm(existing, issued) {
  const secret = existing ? null : vault.generate();
  const f = accountForm(
    existing ? "Unlock FitLog" : "Save your key",
    (existing
      ? "<p>Use your private vault key, including when offline. Password resets do not replace this key.</p>"
      : "<p>Save this private key in your password manager now. You will need it to reopen FitLog on every device. It cannot be recovered.</p>" +
        '<code class="secret"></code><button type="button" class="copy">Copy key</button>') +
      "<label>" +
      (existing ? "Vault key" : "Paste your saved key to confirm") +
      '<input name="secret" required type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></label>' +
      notice +
      (existing
        ? ""
        : '<label class="agree"><input type="checkbox" required> I saved my key and agree to the privacy terms.</label>') +
      '<button class="primary">' +
      (existing ? "Unlock" : "Create vault") +
      '</button><button type="button" class="link back">Use another account</button>',
  );
  if (secret) {
    f.querySelector("code").textContent = secret;
    f.querySelector(".copy").onclick = async (e) => {
      const b = e.currentTarget;
      try {
        await navigator.clipboard.writeText(secret);
        b.textContent = "Copied";
      } catch {
        b.textContent = "Select the key above to copy";
      }
    };
  }
  f.querySelector(".back").onclick = () => {
    localStorage.removeItem(key);
    location.replace(location.pathname);
  };
  runForm(f, async (data) => {
    const entered = data.get("secret").trim();
    if (secret && entered !== secret)
      throw Error("The saved key does not match. Copy it again.");
    const uid = issued?.user.id || session.uid;
    await vault.unlock(uid, entered);
    let proof = existing;
    if (existing) await vault.verify(existing);
    else {
      proof = await vault.proof();
      await api("/rest/v1/fit_vaults", { proof }, issued.access_token);
    }
    if (issued) {
      remember(issued, proof);
      sessionStorage.removeItem("fitlogExpired");
    }
    if (!active()) return location.reload();
    f.replaceChildren();
    await openJournal();
  });
}
async function signedIn(s) {
  const ok = await api("/rest/v1/rpc/fit_verified", {}, s.access_token);
  if (!ok) throw Error("Confirm your email before signing in.");
  const found = await api(
    "/rest/v1/fit_vaults?select=proof&limit=1",
    null,
    s.access_token,
  );
  vaultForm(found[0]?.proof, s);
}
async function serviceTotals() {
  const stats = await api("/rest/v1/rpc/fit_totals", {}, session.access);
  if (!stats) return;
  const f = formBox("Service statistics");
  $("#body").innerHTML =
    "<p>Private vaults · " +
    Number(stats.vaults) +
    "</p><p>Accounts signed in over 7 days · " +
    Number(stats.active) +
    '</p><a href="' +
    project.url
      .replace("https://", "https://supabase.com/dashboard/project/")
      .replace(".supabase.co", "") +
    '/auth/users" target="_blank" rel="noopener noreferrer">Manage accounts in Supabase</a>';
  f.querySelector(".primary").remove();
}
async function removeAccount() {
  const f = formBox("Delete account");
  $("#body").innerHTML =
    '<p>This permanently deletes your account, cloud records and this device’s vault. Other devices may retain offline data. Export first if needed.</p><label>Sign-in password<input type="password" required name="password" autocomplete="current-password"></label><label>Type DELETE<input name="confirm" required pattern="DELETE"></label>';
  f.querySelector(".primary").textContent = "Delete forever";
  runForm(f, async (data) => {
    const fresh = await token({
      email: session.email,
      password: data.get("password"),
    });
    if (!active() || fresh.user.id !== session.uid)
      throw Error("Account mismatch.");
    if (!confirm("Permanently erase this account, including unsynced entries?"))
      return;
    if (
      (await api("/rest/v1/rpc/fit_delete_self", {}, fresh.access_token)) !==
      true
    )
      throw Error("Account was not deleted.");
    await logout(true);
  });
}

// Explicit owner-only copy. Never overwrite newer encrypted edits or tombstones.
async function importLegacy() {
  if (
    !isAdmin ||
    !active() ||
    !(await api("/rest/v1/rpc/pulse_allowed", {}, session.access))
  )
    return;
  if (
    !confirm(
      "Copy RC9 records from this device and your private database? Keep your original backup until you verify the encrypted copy.",
    )
  )
    return;
  const data = [];
  for (;;) {
    const page = await api(
      "/rest/v1/pulse_records?select=id,stamp,payload,deleted&order=id&limit=500&offset=" +
        data.length,
      null,
      session.access,
    );
    data.push(...page);
    if (page.length < 500) break;
  }
  const localRows = await new Promise((resolve, reject) => {
    const req = indexedDB.open("pulse-" + session.uid);
    req.onupgradeneeded = () => req.transaction.abort();
    req.onerror = () =>
      req.error.name === "AbortError" ? resolve([]) : reject(req.error);
    req.onsuccess = () => {
      const old = req.result;
      const all = old.transaction("records").objectStore("records").getAll();
      old.close();
      all.onsuccess = () => resolve(all.result);
      all.onerror = () => reject(all.error);
    };
  });
  await lock(async () => {
    if (!active()) throw Error("Sign in again.");
    await transact([]);
    const current = new Map(rows.map((r) => [r.id, r.stamp]));
    const batch = new Map();
    for (const r of [...data, ...localRows]) {
      if (r.stamp > (current.get(r.id) || 0)) {
        current.set(r.id, r.stamp);
        batch.set(r.id, { ...r, dirty: true });
      }
    }
    await transact([...batch.values()]);
    toast(
      batch.size +
        " records copied. Verify your backup before removing originals.",
    );
  });
  render();
  await sync(true);
}
