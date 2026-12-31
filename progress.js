// Profile and activity rows use the same owner-protected store as the journal.
const trainingTypes = [
  "Gym",
  "Cardio",
  "Walking",
  "Running",
  "Cycling",
  "Swimming",
  "Sports",
  "Yoga",
  "Rest day",
  "Custom",
];
const endurance = trainingTypes.slice(1, 6);
const intensities = ["Light", "Moderate", "Vigorous"];
const genders = ["Male", "Female", "Other", "Prefer not to say"];
const goals = ["Lose", "Maintain", "Gain muscle"];
const standards = ["Asian Indian", "WHO international"];
const profile = () => records("Profile")[0];
const today = () => local().slice(0, 10);
const between = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const validText = (s) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= 60;
const bounded = (label, k, v, min, max, step = "any", optional = false) => {
  const input = field(
    label,
    k,
    v ?? "",
    "number",
    `min="${min}" max="${max}" step="${step}"`,
  );
  return optional ? input.replace("input required", "input") : input;
};
function validProfile(p) {
  return (
    p.id === "profile" &&
    validText(p.displayName) &&
    Number.isInteger(p.age) &&
    between(p.age, 1, 120) &&
    genders.includes(p.gender) &&
    goals.includes(p.goal) &&
    between(p.height, 40, 275) &&
    between(p.startKg, 2, 700) &&
    (p.targetKg == null || between(p.targetKg, 2, 700)) &&
    standards.includes(p.standard) &&
    Number.isInteger(p.days) &&
    between(p.days, 0, 7) &&
    Array.isArray(p.training) &&
    p.training.length > 0 &&
    p.training.every((x) => trainingTypes.includes(x)) &&
    (!p.training.includes("Custom") || validText(p.custom)) &&
    (!p.days || p.training.some((x) => x !== "Rest day"))
  );
}
function profileCard() {
  const p = profile();
  return (
    '<section class="welcome"><div><small>' +
    (p ? "PERSONAL PROFILE" : "GET STARTED") +
    "</small><h3>" +
    (p ? esc(p.displayName) : "Make FitLog yours") +
    "</h3><span>" +
    (p
      ? esc(p.goal) + " · " + p.days + " training days per week"
      : "Set up your goals, training and measurements.") +
    "</span></div>" +
    btn(p ? "Edit profile" : "Set up profile", "profile", "primary") +
    "</section>"
  );
}
function profileForm() {
  const p = profile() || {},
    f = formBox(p.id ? "Edit profile" : "Welcome to FitLog");
  const existing = records("Weight", today())[0];
  const latest = records("Weight")
    .filter((x) => x.date <= today())
    .at(-1);
  const kg = existing?.kg ?? latest?.kg ?? p.startKg;
  const choose = (label, k, list, v) =>
    select(label, k, ["", ...list], v)
      .replace("<select ", "<select required ")
      .replace(
        "<option ></option>",
        '<option value="" disabled ' +
          (v ? "" : "selected") +
          ">Choose…</option>",
      );
  const heightUnits = ["cm", "ft / in"];
  f.classList.add("profileForm");
  f.querySelector(".primary").textContent = p.id
    ? "Save profile"
    : "Finish setup";
  $("#body").innerHTML =
    "<p>Update these details anytime in Settings.</p>" +
    field(
      "Your name",
      "displayName",
      p.displayName,
      "text",
      'maxlength="60" autocomplete="given-name" pattern=".*\\S.*"',
    ) +
    '<div class="pair">' +
    bounded("Age in years", "age", p.age, 1, 120, 1) +
    choose("Gender", "gender", genders, p.gender) +
    select("Height unit", "heightUnit", heightUnits, p.heightUnit) +
    '<div id="heightFields"></div>' +
    bounded("Current weight (kg)", "startKg", kg, 2, 700) +
    bounded(
      "Goal weight (kg) · optional",
      "targetKg",
      p.targetKg,
      2,
      700,
      "any",
      true,
    ) +
    choose("Goal", "goal", goals, p.goal) +
    bounded("Training days per week", "days", p.days, 0, 7, 1) +
    "</div><small>" +
    (existing
      ? "Changing weight here updates today’s weigh-in."
      : p.id
        ? "Changing weight here logs a weigh-in for today."
        : "This will log your first weigh-in for today.") +
    "</small><fieldset><legend>Training types · choose at least one</legend>" +
    trainingTypes
      .map(
        (t) =>
          '<label><input type="checkbox" name="training" value="' +
          t +
          '" ' +
          (p.training?.includes(t) ? "checked" : "") +
          "><span>" +
          t +
          "</span></label>",
      )
      .join("") +
    '</fieldset><div id="customType"></div><div id="standard">' +
    select("Adult BMI reference", "standard", standards, p.standard) +
    '</div><div id="previewBMI"></div>';
  const el = f.elements;
  function heightFields(cm) {
    const inches = +(cm / 2.54).toFixed(3);
    $("#heightFields").innerHTML =
      el.heightUnit.value === "cm"
        ? bounded("Height (cm)", "cm", cm || "", 40, 275)
        : '<div class="feet">' +
          bounded("Feet", "feet", cm ? Math.floor(inches / 12) : "", 0, 9, 1) +
          bounded(
            "Inches",
            "inches",
            cm ? +(inches % 12).toFixed(3) : "",
            0,
            11.999,
          ) +
          "</div>";
  }
  heightFields(p.height);
  const height = () =>
    el.cm
      ? +el.cm.value
      : +((12 * +el.feet.value + +el.inches.value) * 2.54).toFixed(3);
  function refresh(e) {
    if (e?.target === el.heightUnit) heightFields(height());
    const custom = f.querySelector('[value="Custom"]').checked;
    if (custom && !el.custom)
      $("#customType").innerHTML = field(
        "Custom training name",
        "custom",
        p.custom,
        "text",
        'maxlength="60"',
      );
    if (!custom) $("#customType").innerHTML = "";
    const age = +el.age.value;
    $("#standard").hidden = age < 18;
    $("#previewBMI").innerHTML =
      between(height(), 40, 275) &&
      between(+el.startKg.value, 2, 700) &&
      between(age, 1, 120)
        ? bmiDisplay(
            { height: height(), age, standard: el.standard.value },
            { kg: +el.startKg.value },
          )
        : "";
  }
  f.oninput = refresh;
  refresh();
  submit(f, async (x) => {
    const data = {
      id: "profile",
      type: "Profile",
      date: today(),
      displayName: x.displayName.trim(),
      age: x.age,
      gender: x.gender,
      height: height(),
      heightUnit: x.heightUnit,
      startKg: x.startKg,
      targetKg: Number.isFinite(x.targetKg) ? x.targetKg : null,
      goal: x.goal,
      days: x.days,
      training: new FormData(f).getAll("training"),
      custom: x.custom?.trim() || "",
      standard: x.standard,
    };
    if (!validProfile(data))
      throw Error(
        "Check your name, height and training types. Select an active type for training days.",
      );
    if (!p.id && profile())
      throw Error("Your profile just synced. Reopen to edit it.");
    const batch = [data];
    if ((!p.id && !existing) || kg !== x.startKg) {
      const current = records("Weight", today())[0];
      if (current?.kg !== existing?.kg)
        throw Error("Today’s weight changed. Reopen your profile.");
      batch.push({
        ...existing,
        id: existing?.id || "weight-" + today(),
        type: "Weight",
        date: today(),
        kg: x.startKg,
      });
    }
    await save(batch);
  });
}
const bmiValue = (kg, cm) => kg / (cm / 100) ** 2;
const bandsFor = (p) =>
  p.age < 18
    ? []
    : p.standard === standards[1]
      ? [18.5, 25, 30]
      : [18.5, 23, 25];
const bandNames = ["Underweight", "Healthy", "Overweight", "Obese"];
const category = (value, p) =>
  p.age < 18 ? "" : bandNames[bandsFor(p).filter((n) => value >= n).length];
function bmiDisplay(p, w) {
  if (!p || !w) return "";
  const b = bmiValue(w.kg, p.height),
    cuts = bandsFor(p),
    area = (p.height / 100) ** 2;
  const pct = (n) => Math.max(0, Math.min(100, ((n - 12) / 25) * 100));
  const waist = w.waist
    ? "<p>Waist " +
      fmt(w.waist) +
      " cm · Waist-to-height ratio " +
      (w.waist / p.height).toFixed(2) +
      "</p>"
    : "";
  return (
    '<div class="bmi"><small>Body mass index' +
    (cuts.length ? " · " + esc(p.standard) : "") +
    '</small><div class="line"><h2>' +
    b.toFixed(1) +
    "</h2><strong>" +
    category(b, p) +
    "</strong></div>" +
    (cuts.length
      ? '<div class="gauge">' +
        [...cuts, 37]
          .map(
            (n, i) =>
              '<i style="width:' +
              (pct(n) - pct(cuts[i - 1] || 12)) +
              '%"></i>',
          )
          .join("") +
        '<b style="left:' +
        pct(b) +
        '%"></b></div><div class="cutmarks">' +
        cuts
          .map((c) => '<span style="left:' + pct(c) + '%">' + c + "</span>")
          .join("") +
        "</div><p>Healthy range · " +
        showMass(cuts[0] * area) +
        " to below " +
        showMass(cuts[1] * area) +
        "</p>"
      : "<p>Under 18 · Adult categories do not apply. Use age-specific growth guidance.</p>") +
    waist +
    "<small>BMI is approximate and cannot separate muscle from fat.</small></div>"
  );
}
function bmiCard() {
  const p = profile(),
    w = records("Weight")
      .filter((x) => x.date <= date)
      .at(-1);
  if (!p) return profileCard();
  return panel(
    "BMI",
    (w
      ? "<small>Weigh-in · " + w.date + "</small>" + bmiDisplay(p, w)
      : "<p>Log your weight to calculate BMI.</p>") +
      (p.age >= 18
        ? '<div class="tools">' +
          standards
            .map((s, i) =>
              btn(s, "standard:" + i, p.standard === s ? "selected" : ""),
            )
            .join("") +
          "</div>"
        : ""),
  );
}
function weightForm(f, r) {
  const value =
    r.kg ||
    records("Weight")
      .filter((x) => x.date <= date)
      .at(-1)?.kg;
  $("#body").innerHTML =
    stepper(
      "Body weight (" + units() + ")",
      "kg",
      value ? fmt(value * factor()) : "",
      0.1,
      0.01,
    ) +
    bounded("Waist (cm) · optional", "waist", r.waist, 10, 350, "any", true) +
    timeField(r) +
    '<div id="previewBMI"></div>';
  const kg = () =>
    r.kg && +f.elements.kg.value === fmt(r.kg * factor())
      ? r.kg
      : +f.elements.kg.value / factor();
  f.oninput = () =>
    ($("#previewBMI").innerHTML =
      kg() > 0
        ? bmiDisplay(profile(), { kg: kg(), waist: +f.elements.waist.value })
        : "");
  f.oninput();
  submit(f, (x) => {
    if (!between(kg(), 2, 700))
      throw Error("Enter a weight between 2 and 700 kg.");
    return save([
      {
        id: r.id || "weight-" + date,
        type: "Weight",
        time: x.time,
        kg: kg(),
        waist: Number.isFinite(x.waist) ? x.waist : null,
      },
    ]);
  });
}
function validActivity(x) {
  if (!trainingTypes.slice(1).includes(x.kind)) return false;
  if (x.kind === "Rest day") return true;
  return (
    validText(x.activity) &&
    between(x.minutes, 1, 1440) &&
    intensities.includes(x.intensity) &&
    (!endurance.includes(x.kind) ||
      (between(x.distance, 0, 2000) &&
        (x.speed == null || between(x.speed, 0, 250)) &&
        (x.incline == null || between(x.incline, -100, 100))))
  );
}
function trainingSelect(f, r, kind) {
  const choices = unique([...(profile()?.training || []), ...trainingTypes]);
  $("#body").insertAdjacentHTML(
    "afterbegin",
    select("Training type", "kind", choices, kind),
  );
  f.elements.kind.onchange = (e) => {
    const next = e.target.value;
    if (next === "Gym")
      editor(
        "Workout",
        r.type === "Workout"
          ? r
          : { ...last("Workout"), id: r.id, time: r.time },
      );
    else activityForm(r, next);
  };
}
function activityForm(r = {}, kind = r.kind) {
  const f = formBox((r.id ? "Edit" : "Log") + " training", r),
    rest = kind === "Rest day",
    a = kind === r.kind ? r : {};
  const label =
    kind === "Custom" ? profile()?.custom || "" : kind === "Cardio" ? "" : kind;
  $("#body").innerHTML =
    (rest
      ? "<p>Rest days do not count towards active days.</p>"
      : field(
          "Activity",
          "activity",
          a.activity || label,
          "text",
          'maxlength="60"',
        ) +
        '<div class="pair">' +
        bounded("Minutes", "minutes", a.minutes, 1, 1440) +
        select(
          "Intensity",
          "intensity",
          intensities,
          a.intensity || "Moderate",
        ) +
        (endurance.includes(kind)
          ? bounded("Distance (km)", "distance", a.distance ?? 0, 0, 2000) +
            bounded(
              "Speed (km/h) · optional",
              "speed",
              a.speed,
              0,
              250,
              "any",
              true,
            ) +
            bounded(
              "Incline (%) · optional",
              "incline",
              a.incline,
              -100,
              100,
              "any",
              true,
            )
          : "") +
        "</div>") + timeField(r);
  trainingSelect(f, r, kind);
  submit(f, (x) => {
    const record = { id: r.id, type: "Activity", kind, time: x.time };
    if (!rest)
      Object.assign(record, {
        activity: x.activity.trim(),
        minutes: x.minutes,
        intensity: x.intensity,
      });
    if (endurance.includes(kind))
      Object.assign(record, {
        distance: x.distance,
        speed: Number.isFinite(x.speed) ? x.speed : null,
        incline: Number.isFinite(x.incline) ? x.incline : null,
      });
    if (!validActivity(record))
      throw Error("Enter a valid activity name and measurements.");
    return save([record]);
  });
}
const activitySummary = (x) =>
  x.kind === "Rest day"
    ? "Rest day · " + x.time
    : esc(x.activity) +
      "<p>" +
      x.time +
      " · " +
      x.minutes +
      " min · " +
      x.intensity +
      (x.distance != null ? " · " + x.distance + " km" : "") +
      (x.speed != null ? " · " + x.speed + " km/h" : "") +
      (x.incline != null ? " · " + x.incline + "% incline" : "") +
      "</p>";
const liftVolume = (r) => r.sets * r.reps * r.kg;
function moveDay(d, n) {
  const a = new Date(d + "T12:00:00Z");
  a.setUTCDate(a.getUTCDate() + n);
  return a.toISOString().slice(0, 10);
}
const monday = (d) =>
  moveDay(d, -((new Date(d + "T12:00Z").getUTCDay() + 6) % 7));
function trainingStats(start, end, entries = records()) {
  const days = new Set(),
    muscles = new Map();
  let kg = 0,
    minutes = 0,
    lifts = 0,
    cardio = 0,
    sessions = 0;
  for (const x of entries) {
    if (
      x.date < start ||
      x.date > end ||
      !["Workout", "Activity"].includes(x.type)
    )
      continue;
    sessions++;
    if (x.type === "Workout") {
      const muscle = x.path?.[1] || "Unspecified";
      muscles.set(muscle, (muscles.get(muscle) || 0) + x.sets);
      kg += liftVolume(x);
      lifts++;
    } else if (endurance.includes(x.kind)) {
      minutes += x.minutes;
      cardio++;
    }
    if (x.kind !== "Rest day") days.add(x.date);
  }
  return { kg, minutes, active: days.size, muscles, lifts, cardio, sessions };
}
function weekly(end, compare = false) {
  const start = monday(end),
    current = trainingStats(start, end),
    previous = trainingStats(moveDay(start, -7), moveDay(end, -7));
  const cards = [
    ["Total lifted", "kg", "kg", "lifts"],
    ["Cardio", "minutes", "min", "cardio"],
    ["Active days", "active", "days", "sessions"],
  ]
    .map(([title, key, unit, count]) => {
      const diff = fmt(current[key] - previous[key]);
      const display = (n) =>
        fmt(n) + " " + (unit === "days" && Math.abs(n) === 1 ? "day" : unit);
      const change =
        previous[count] && current[count]
          ? (diff > 0 ? "+" : "") +
            display(diff) +
            " · last " +
            display(previous[key])
          : "Need logs in both weeks";
      return (
        "<div><small>" +
        title +
        "</small><h3>" +
        (current[count] ? display(current[key]) : "—") +
        "</h3>" +
        (compare ? "<small>" + change + "</small>" : "") +
        "</div>"
      );
    })
    .join("");
  return panel(
    compare ? "This week vs last week" : "This week",
    "<small>" +
      start +
      " to " +
      end +
      (compare ? " · compared with the same weekdays one week earlier" : "") +
      '</small><div class="stats">' +
      cards +
      '</div><strong>Sets per muscle</strong><div class="muscles">' +
      ([...current.muscles]
        .map(([name, n]) => "<span>" + esc(name) + " · " + n + "</span>")
        .join("") ||
        "<small>Log a gym session to see sets by muscle.</small>") +
      "</div>",
  );
}
function weeklyBars() {
  const [start, end] = bounds(),
    logs = records().filter(
      (x) => within(x) && ["Workout", "Activity"].includes(x.type),
    );
  const kg = [],
    minutes = [];
  for (let d = monday(start); d <= end; d = moveDay(d, 7)) {
    const data = trainingStats(d, moveDay(d, 6), logs);
    if (data.lifts) kg.push([d, data.kg]);
    if (data.cardio) minutes.push([d, data.minutes]);
  }
  const plot = (label, data) =>
    data.length
      ? chart(label, data)
      : panel(label, "<p>Log a session in this range to start tracking.</p>");
  return (
    '<div class="plots">' +
    plot("Weekly lifting · kg", kg) +
    plot("Weekly cardio · min", minutes) +
    "</div><small>Bars start on Monday. Only logged weeks and selected dates are included.</small>"
  );
}
// Each point is a recorded day. Missing days are never replaced by zero.
function trend(
  title,
  data,
  {
    target,
    average = false,
    cuts = [],
    hint = "Log another day to see a trend.",
  } = {},
) {
  if (!data.length)
    return panel(
      title,
      "<p>No entries in this range. Add a record or widen the dates.</p>",
    );
  const nums = data.flatMap((a) => a.slice(1)).concat(cuts);
  if (target != null) nums.push(target);
  const low = Math.min(...nums),
    high = Math.max(...nums),
    pad = Math.max(0.5, (high - low) * 0.1);
  const bottom = Math.max(0, low - pad),
    top = high + pad;
  const first = Date.parse(data[0][0]),
    lastDay = Date.parse(data.at(-1)[0]);
  const x = (d) =>
    first === lastDay
      ? 225
      : 53 + ((Date.parse(d) - first) / (lastDay - first)) * 341;
  const y = (v) => 160 - (144 * (v - bottom)) / (top - bottom);
  const stroke = (v, cls) => `<path class="${cls}" d="M53 ${y(v)}H394"/>`;
  const labels = [top, (top + bottom) / 2, bottom]
    .map(
      (v) =>
        stroke(v, "guide") +
        `<text x="46" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(1)}</text>`,
    )
    .join("");
  const bands = cuts.length
    ? [...cuts, top]
        .map(
          (n, i) =>
            `<rect class="zone z${i}" x="53" y="${y(n)}" width="341" height="${y(cuts[i - 1] ?? bottom) - y(n)}"/>`,
        )
        .join("")
    : "";
  function curve(i, cls) {
    const dots = data.map((a) => [x(a[0]), y(a[i])]);
    return (
      `<g class="${cls}"><polyline points="${dots.map((pair) => pair.join(",")).join(" ")}"/>` +
      dots
        .map(
          ([cx, cy], j) =>
            `<circle cx="${cx}" cy="${cy}" r="${dots.length > 100 ? 1.3 : 3}"><title>${data[j][0]} · ${fmt(data[j][i])}</title></circle>`,
        )
        .join("") +
      "</g>"
    );
  }
  const legend =
    (average ? "<span>··· 7-day average</span>" : "") +
    (target != null ? "<span>– – Target " + fmt(target) + "</span>" : "") +
    (cuts.length
      ? bandNames
          .map((n, i) => '<span class="key z' + i + '">' + n + "</span>")
          .join("")
      : "");
  const svg = `<svg class="trend" viewBox="0 0 410 190" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>${bands}${labels}${target != null ? stroke(target, "target") : ""}${curve(1, "actual")}${average ? curve(2, "average") : ""}<text x="53" y="182">${data[0][0]}</text><text x="394" text-anchor="end" y="182">${data.length > 1 ? data.at(-1)[0] : ""}</text></svg>`;
  return panel(
    title,
    '<div class="legend">' +
      legend +
      "</div>" +
      svg +
      (data.length < 2 ? "<small>" + hint + "</small>" : "") +
      "<details><summary>View recorded values</summary>" +
      data
        .map(([d, v, avg]) =>
          line(
            d,
            "<strong>" +
              fmt(v) +
              (average ? " · avg " + fmt(avg) : "") +
              "</strong>",
          ),
        )
        .join("") +
      "</details>",
  );
}
function bodyTrends() {
  const p = profile(),
    all = records("Weight"),
    chosen = all.filter(within);
  const weight = chosen.map((r) => {
    const start = moveDay(r.date, -6);
    const week = all.filter((x) => x.date >= start && x.date <= r.date);
    return [
      r.date,
      r.kg * factor(),
      (week.reduce((sum, x) => sum + x.kg, 0) * factor()) / week.length,
    ];
  });
  return (
    '<div class="plots">' +
    trend("Weight · " + units(), weight, {
      average: true,
      target: p?.targetKg ? p.targetKg * factor() : null,
    }) +
    (p
      ? trend(
          "BMI trend",
          chosen.map((r) => [r.date, bmiValue(r.kg, p.height)]),
          { cuts: bandsFor(p) },
        )
      : "") +
    "</div>"
  );
}
function nutritionTrends() {
  const totals = new Map();
  for (const item of items().filter(within)) {
    const v = totals.get(item.date) || [0, 0];
    for (let i = 0; i < 2; i++) v[i] += (item.grams * item.values[i]) / 100;
    totals.set(item.date, v);
  }
  return (
    '<div class="plots">' +
    ["Calories · kcal", "Protein · g"]
      .map((label, i) =>
        trend(
          label,
          [...totals].map(([date, a]) => [date, a[i]]),
          { target: i ? settings().protein : settings().calories },
        ),
      )
      .join("") +
    "</div>"
  );
}
function strengthPanel() {
  const list = unique([
    ...records("Workout").reverse().map(workoutName),
    ...catalog("Workout").map((a) => a.join(" · ")),
  ]);
  if (!list.includes(filter)) filter = list[0];
  return panel(
    "Strength by variation",
    select("Variation", "filter", list, filter) +
      '<div class="strength">' +
      progress(filter) +
      "</div>",
  );
}
function progressPage() {
  return (
    ranges() +
    weekly(bounds()[1], true) +
    (profile() ? "" : profileCard()) +
    bodyTrends() +
    weeklyBars() +
    strengthPanel() +
    nutritionTrends()
  );
}
