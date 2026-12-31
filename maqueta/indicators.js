// Indicadores asistenciales y de gestión (docs/17 PED-66). Sigue el «Diccionario institucional de
// indicadores y fórmulas» del 29/12/2026: los códigos (R04, O05…) son los de ese documento.
// Puro: recibe pacientes, recepciones y camas; no usa la pantalla ni el estado.
//
// Tres reglas que valen para todo:
//  - Denominador 0 = «No calculable», nunca 0 %. Lo que falta se informa aparte, no se cuenta como «No».
//  - Cada uno tiene su unidad: evento obstétrico (madre), recién nacido o episodio de internación.
//  - Días-paciente (DP): presentes al cierre del día más los que entraron y salieron ese día. No incluye el
//    día de egreso. Los días con soporte (DA) sí lo incluyen: nunca se usan para la ocupación.
(function (global) {
  const DAY = 86400000;
  const dn = (iso) => Math.round(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
  const isoOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
  const isDate = (v) => /^\d{4}-\d{2}-\d{2}/.test(String(v || ""));
  const num = (v) => (v === "" || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
  const fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const digits = (s) => String(s || "").replace(/\D/g, "");

  // ---------------------------------------------------------------- Clasificación (sección 2)

  // [id, etiqueta, desde, hasta) en días de gestación.
  const GA_GROUPS = [
    ["ext", "Extremadamente prematuro (< 28)", 0, 196], ["muy", "Muy prematuro (28 a 31+6)", 196, 224], ["mod", "Prematuro moderado (32 a 33+6)", 224, 238],
    ["tar", "Prematuro tardío (34 a 36+6)", 238, 259], ["ter", "Término (37 a 41+6)", 259, 294], ["pos", "Postérmino (≥ 42)", 294, Infinity]
  ];
  const WT_BANDS = [
    ["w0", "< 500 g", 0, 500], ["w1", "500 a 749 g", 500, 750], ["w2", "750 a 999 g", 750, 1000], ["w3", "1.000 a 1.499 g", 1000, 1500],
    ["w4", "1.500 a 1.999 g", 1500, 2000], ["w5", "2.000 a 2.499 g", 2000, 2500], ["w6", "2.500 a 3.999 g", 2500, 4000], ["w7", "≥ 4.000 g", 4000, Infinity]
  ];
  const inBand = (bands, v) => (v === null ? null : bands.find(([, , a, b]) => v >= a && v < b)[0]);
  const gaDaysOf = (o) => { const w = num(o.gaWeeks); return w === null ? null : w * 7 + (num(o.gaDays) || 0); };
  // Corrección del médico (29/12/2026): menos de 26 semanas o menos de 750 g. Con un solo dato alcanza para
  // decir que sí; para decir que no hacen falta los dos.
  function isMicro(ga, wt) {
    if ((ga !== null && ga < 182) || (wt !== null && wt < 750)) return true;
    return ga === null || wt === null ? null : false;
  }

  const FILTERS = {
    origin: [["all", "Nacidos acá y afuera"], ["in", "Nacidos acá (inborn)"], ["out", "Nacidos afuera (outborn)"]],
    ga: [["all", "Todas las EG"], ["<28", "Menos de 28 semanas"], ["<32", "Menos de 32 semanas"], ["<37", "Menos de 37 semanas"], [">=37", "37 semanas o más"]],
    weight: [["all", "Todos los pesos"], ["<1000", "Menos de 1.000 g"], ["<1500", "Menos de 1.500 g"], ["<2500", "Menos de 2.500 g"], [">=2500", "2.500 g o más"]]
  };
  const cut = (f, v, k) => (v === null ? false : f[0] === "<" ? v < Number(f.slice(1)) * k : v >= Number(f.slice(2)) * k);
  function passes(x, f) {
    if (f.origin && f.origin !== "all" && x.inborn !== (f.origin === "in")) return false;
    if (f.ga && f.ga !== "all" && !cut(f.ga, x.ga, 7)) return false;
    return !(f.weight && f.weight !== "all" && !cut(f.weight, x.wt, 1));
  }
  const isFiltered = (f) => ["origin", "ga", "weight"].some((k) => f[k] && f[k] !== "all");

  // ---------------------------------------------------------------- Estado a los 28 días

  // Si el bebé reingresó, manda su última internación: el desenlace puede estar ahí.
  const lastEpisode = (patients, p) => (p && digits(p.hc) ? patients.filter((x) => digits(x.hc) === digits(p.hc) && x.birthDate === p.birthDate && isDate(x.admitDate)) : []).reduce((a, b) => (b.admitDate >= (a.admitDate || "") ? b : a), p);

  // Lo que la app ya sabe manda; después, lo que respondió el equipo. «derived» = no se responde a mano.
  function status28(rec, p, todayIso) {
    const birth = dn(rec.date);
    const dead = (age, derived) => (age < 28 ? { state: "dead", age, derived } : { state: "alive", derived });
    if (rec.destination === "Fallecido en sala de partos") return dead(0, true);
    if (p) {
      const out = isDate(p.dischargeDate) ? dn(p.dischargeDate) : null;
      if (p.status === "fallecido" && out !== null) return dead(out - birth, true);
      const seen = out !== null ? out : dn(todayIso);
      if (seen - birth >= 28) return { state: "alive", derived: true };
    }
    const m = rec.status28 || {};
    if (m.state === "Fallecido" && isDate(m.deathDate)) return dead(dn(m.deathDate) - birth, false);
    if (m.state === "Vivo") return { state: "alive", derived: false };
    return dn(todayIso) < birth + 28 ? { state: "pending", due: isoOf(birth + 28), derived: false } : { state: "unknown", derived: false };
  }

  // ---------------------------------------------------------------- Modelo

  const RESP = [["AA", "Aire ambiente", ["AA"]], ["O2", "Oxígeno de bajo flujo", ["O2", "CN"]], ["CNAF", "Alto flujo", ["CNAF"]], ["CPAP", "CPAP", ["CPAP"]],
    ["NIPPV", "NIPPV", ["NIPPV", "BiPAP"]], ["VMC", "Ventilación convencional", ["VMC"]], ["VAFO", "Alta frecuencia", ["VAFO"]], ["ECMO", "ECMO", ["ECMO"]]];
  const respRank = (m) => RESP.findIndex(([, , list]) => list.includes(m));
  const LEVEL = { CE: 0, UTI2: 1, UTI1: 1, UCI: 2 };
  const byDate = (list) => (list || []).filter((r) => isDate(r.date)).map((r, i) => ({ r, i })).sort((a, b) => a.r.date.localeCompare(b.r.date) || String(a.r.time || "").localeCompare(String(b.r.time || "")) || a.i - b.i).map((x) => x.r);

  function build({ patients, receptions, beds, today }) {
    const T = dn(today);
    const recs = receptions || [];
    const byPatient = new Map(recs.filter((r) => r.patientId).map((r) => [r.patientId, r]));
    const recOf = (p) => byPatient.get(p.id) || (digits(p.motherDni) ? recs.find((r) => !r.patientId && r.date === p.birthDate && digits(r.f.motherDni) === digits(p.motherDni) && (!r.f.sex || !p.sex || r.f.sex === p.sex)) : null) || null;

    const eps = patients.filter((p) => isDate(p.admitDate || p.birthDate)).map((p) => {
      const a = p.admission || {};
      const h = p.hosp || {};
      const rec = recOf(p);
      const closed = p.status === "egresado" || p.status === "fallecido";
      const out = closed && isDate(p.dischargeDate) ? dn(p.dischargeDate) : null;
      const here = rec || (a.origin === "Intramuros" && ["Sala de partos", "Internación conjunta"].includes(a.originSector));
      const e = { p, a, hc: digits(p.hc), rec, admit: dn(p.admitDate || p.birthDate), birth: isDate(p.birthDate) ? dn(p.birthDate) : null, out, last: out === null ? T : out,
        inborn: here ? true : a.origin && a.origin !== "Intramuros" ? false : null, ga: gaDaysOf(p), wt: num(p.birthWeight),
        condition: closed ? (p.status === "fallecido" ? "Fallecido" : (p.discharge || {}).condition || "") : null, reason: (p.discharge || {}).transferReason || "", temp: num(a.tempC) };
      e.levels = byDate(p.levelHistory);
      e.resp = byDate(h.respEvents).filter((r) => respRank(r.modality) >= 0);
      e.lines = (h.catheters || []).filter((c) => isDate(c.insertDate)).map((c) => ({ type: c.type, from: dn(c.insertDate), to: isDate(c.removeDate) ? dn(c.removeDate) : e.last }));
      e.npt = [];
      byDate(h.nutrEvents).filter((r) => r.route === "Parenteral").forEach((r) => {
        const open = e.npt.find((x) => x.to === null);
        if (/suspensi/i.test(r.event || "")) { if (open) open.to = dn(r.date); } else if (!open) e.npt.push({ from: dn(r.date), to: null });
      });
      e.npt.forEach((x) => { if (x.to === null) x.to = e.last; });
      // DVA sin último día: solo se cuenta el día registrado y se avisa.
      const cardio = byDate(h.cardioEvents);
      e.dva = cardio.map((r, i) => {
        if (r.dva !== "Sí") return null;
        const stop = cardio.slice(i + 1).find((x) => x.dva === "No");
        const to = isDate(r.dvaEnd) ? dn(r.dvaEnd) : stop ? dn(stop.date) : null;
        return { from: dn(r.date), to: to === null ? dn(r.date) : to, open: to === null };
      }).filter(Boolean);
      return e;
    }).sort((x, y) => x.admit - y.admit);

    // Primer ingreso de cada recién nacido: por historia clínica.
    eps.forEach((e, i) => {
      e.prev = e.hc ? eps.slice(0, i).filter((x) => x.hc === e.hc && x.birth === e.birth).pop() || null : null;
      e.first = !e.prev && e.a.readmission !== "Sí";
    });

    const births = recs.filter((r) => isDate(r.date)).map((r) => {
      const ep = eps.find((e) => e.rec === r && e.first) || eps.find((e) => e.rec === r) || null;
      return { rec: r, f: r.f || {}, ep, day: dn(r.date), inborn: true, ga: gaDaysOf(r.f || {}), wt: num((r.f || {}).birthWeight), st: status28(r, ep ? lastEpisode(patients, ep.p) : null, today) };
    }).sort((x, y) => x.day - y.day);
    // Un evento obstétrico = misma madre y nacimientos en el mismo día o el siguiente. Sin madre, uno por bebé.
    const seen = [];
    births.forEach((b) => {
      const key = digits(b.f.motherDni) || fold(b.f.motherName);
      const same = key && seen.find((x) => x.key === key && b.day - x.day <= 1);
      if (same) b.event = same.id;
      else { b.event = b.rec.id; seen.push({ key, day: b.day, id: b.event }); }
    });

    const list = (Array.isArray(beds) && beds.length ? beds : []).filter((x) => num(x.beds) !== null).sort((x, y) => String(x.from || "").localeCompare(String(y.from || "")));
    const bedsOn = (d) => { const iso = isoOf(d); const hit = list.filter((x) => !x.from || x.from <= iso).pop() || list[0]; return hit ? Number(hit.beds) : null; };
    const all = eps.map((e) => e.admit).concat(births.map((b) => b.day));
    const start = all.length ? dn(`${isoOf(Math.min(...all)).slice(0, 7)}-01`) : T;
    return { eps, births, bedsOn, today: T, start };
  }

  // ---------------------------------------------------------------- Períodos

  const monthStart = (ym) => dn(`${ym}-01`);
  const addMonths = (ym, n) => { const [y, m] = ym.split("-").map(Number); const k = y * 12 + m - 1 + n; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`; };
  const monthEnd = (ym) => monthStart(addMonths(ym, 1)) - 1;
  const PERIODS = [["month", "Mes"], ["ytd", "Acumulado del año"], ["r12", "Últimos 12 meses"]];

  // El período no empieza antes del primer dato cargado: si no, los meses sin cargar contarían camas vacías.
  function periodOf(model, kind, ym) {
    const first = kind === "month" ? ym : kind === "ytd" ? `${ym.slice(0, 4)}-01` : addMonths(ym, -11);
    const from = monthStart(first);
    const end = monthEnd(ym);
    return { kind, ym, from: Math.max(from, model.start), to: Math.min(end, model.today), wantedFrom: from, partial: model.today < end, clipped: from < model.start };
  }
  // Período previo de la misma extensión. En un mes en curso, los mismos días del mes anterior. Sin datos
  // cargados en todo ese tramo, null: no se compara contra algo incompleto.
  function previousOf(model, per) {
    const back = per.kind === "month" ? -1 : -12;
    const ym = addMonths(per.ym, back);
    const from = monthStart(addMonths(isoOf(per.wantedFrom).slice(0, 7), back));
    if (from < model.start) return null;
    const to = per.partial ? Math.min(monthEnd(ym), monthStart(ym) + (per.to - monthStart(per.ym))) : monthEnd(ym);
    return { kind: per.kind, ym, from, to, wantedFrom: from, partial: per.partial, clipped: false };
  }
  function monthsOf(model) {
    const out = [];
    for (let ym = isoOf(model.today).slice(0, 7); monthStart(ym) >= model.start; ym = addMonths(ym, -1)) out.push(ym);
    return out;
  }

  // ---------------------------------------------------------------- Cálculo

  const NONE = "No hay casos en el período";
  const ratio = (n, d, scale, extra) => Object.assign({ n, d, value: d > 0 ? (n / d) * scale : null, why: d > 0 ? "" : NONE }, extra);
  const pct = (n, d, extra) => ratio(n, d, 100, Object.assign({ unit: "pct" }, extra));
  const mil = (n, d, extra) => ratio(n, d, 1000, Object.assign({ unit: "mil" }, extra));
  const count = (n, extra) => Object.assign({ n, d: null, value: n, unit: "n", why: "" }, extra);
  const no = (unit, why) => ({ n: null, d: null, value: null, unit, why });
  const median = (list) => { if (!list.length) return null; const s = [...list].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const known = (list, get) => list.filter((x) => { const v = get(x); return v !== "" && v !== null && v !== undefined; });

  function dist(list, bands, get) {
    const ok = list.filter((x) => get(x) !== null);
    return { rows: bands.map(([id, label]) => Object.assign({ id, label }, pct(ok.filter((x) => inBand(bands, get(x)) === id).length, ok.length))), known: ok.length, missing: list.length - ok.length };
  }

  function compute(model, per, filters) {
    const f = filters || {};
    const sub = isFiltered(f);
    const inP = (d) => d !== null && d >= per.from && d <= per.to;
    const D = Math.max(0, per.to - per.from + 1);
    const eps = model.eps.filter((e) => passes(e, f));
    const r = {};

    // ---- Nacimientos y recepción. Las recepciones son los nacidos vivos en el hospital.
    const outOnly = f.origin === "out";
    const nv = outOnly ? [] : model.births.filter((b) => inP(b.day) && passes(b, f));
    const NOT_HERE = "Es solo de nacidos en el hospital";
    const birthOnly = (x) => (outOnly ? no(x.unit, NOT_HERE) : x);
    const yes = (b, k) => b.f[k] === "Sí";
    // La reanimación «No» cierra las maniobras: no quedan sin responder.
    const answered = (b, k) => b.f.resuscitation === "No" || (b.f[k] !== "" && b.f[k] !== undefined);
    const events = [...new Set(nv.map((b) => b.event))].map((id) => nv.filter((b) => b.event === id));
    const withRoute = events.filter((ev) => ev.some((b) => b.f.deliveryType));
    r.R01 = birthOnly(count(nv.length, { events: events.length }));
    r.R04 = birthOnly(pct(withRoute.filter((ev) => ev.some((b) => /ces[aá]rea/i.test(b.f.deliveryType))).length, withRoute.length, { missing: events.length - withRoute.length }));
    const vpp = nv.filter((b) => answered(b, "vppi"));
    r.R13 = birthOnly(pct(vpp.filter((b) => yes(b, "vppi")).length, vpp.length, { missing: nv.length - vpp.length }));
    const CRIT = ["intubation", "chestCompressions", "adrenaline"];
    const crit = nv.filter((b) => CRIT.some((k) => yes(b, k)) || CRIT.every((k) => answered(b, k)));
    r.R19 = birthOnly(pct(crit.filter((b) => CRIT.some((k) => yes(b, k))).length, crit.length, { missing: nv.length - crit.length }));

    const started = eps.filter((e) => inP(e.admit));
    const direct = started.filter((e) => e.inborn && e.first && (e.rec ? e.rec.destination === "Neonatología" && !["Consultorio", "Guardia"].includes(e.a.originSector) : e.a.originSector === "Sala de partos"));
    const withT = direct.filter((e) => e.temp !== null);
    r.R25 = birthOnly(pct(withT.filter((e) => e.temp >= 36.5 && e.temp <= 37.5).length, withT.length, { missing: direct.length - withT.length, low: withT.filter((e) => e.temp < 36.5).length, high: withT.filter((e) => e.temp > 37.5).length }));
    r.R26 = birthOnly(pct(withT.length, direct.length));

    // ---- Ingresos y perfil
    const pr = started.filter((e) => e.first);
    r.I01 = count(pr.length, { episodes: started.length });
    const stayed = nv.filter((b) => b.ep && !["Consultorio", "Guardia"].includes(b.ep.a.originSector));
    r.I02 = birthOnly(pct(stayed.length, nv.length));
    const place = pr.filter((e) => e.inborn !== null);
    r.I03 = pct(place.filter((e) => e.inborn).length, place.length, { missing: pr.length - place.length, outborn: place.filter((e) => !e.inborn).length });
    r.I07 = dist(pr, GA_GROUPS, (e) => e.ga);
    r.I08 = dist(pr, WT_BANDS, (e) => e.wt);
    const wOk = pr.filter((e) => e.wt !== null);
    r.I08cuts = [[2500, "Menos de 2.500 g"], [1500, "Menos de 1.500 g"], [1000, "Menos de 1.000 g"]].map(([g, label]) => Object.assign({ id: `lt${g}`, label }, pct(wOk.filter((e) => e.wt < g).length, wOk.length)));
    const micro = pr.map((e) => isMicro(e.ga, e.wt));
    r.I09 = pct(micro.filter((m) => m === true).length, micro.filter((m) => m !== null).length, { missing: micro.filter((m) => m === null).length });
    const both = pr.filter((e) => e.ga !== null && e.wt !== null);
    r.I10 = { known: both.length, missing: pr.length - both.length, cells: WT_BANDS.map(([w]) => GA_GROUPS.map(([g]) => both.filter((e) => inBand(WT_BANDS, e.wt) === w && inBand(GA_GROUPS, e.ga) === g).length)) };

    // ---- Egresos
    const egs = eps.filter((e) => inP(e.out));
    const cond = (c) => egs.filter((e) => e.condition === c);
    const home = cond("Alta a domicilio");
    const moved = cond("Derivado a otra institución");
    const E = egs.length;
    r.A01 = count(E);
    r.A02 = pct(home.length, E);
    r.A03 = pct(cond("Pase a otro servicio (pediatría)").length, E);
    r.A04 = pct(moved.length, E, { reasons: moved.reduce((o, e) => { const k = e.reason || "Sin responder"; o[k] = (o[k] || 0) + 1; return o; }, {}) });
    const noReason = moved.filter((e) => !e.reason).length;
    r.A05 = pct(moved.filter((e) => /^L[ií]mite/.test(e.reason)).length, E, { missing: noReason });
    r.A06 = pct(moved.filter((e) => /^Falta de capacidad/.test(e.reason)).length, E, { missing: noReason });
    let unclear = 0;
    const back = home.filter((e) => {
      const next = model.eps.find((x) => x.prev === e && x.admit - e.out <= 3);
      if (!next) return false;
      if (next.a.readmitPlanned === "No" && next.a.readmitSame === "Sí") return true;
      if (next.a.readmitPlanned !== "Sí" && next.a.readmitSame !== "No") unclear++;
      return false;
    });
    r.A07 = pct(back.length, home.length, { missing: unclear, provisional: home.some((e) => e.out + 3 > model.today) });
    const stays = egs.map((e) => Math.max(1, e.out - e.admit));
    r.A10 = { n: stays.reduce((a, b) => a + b, 0), d: E, value: E ? stays.reduce((a, b) => a + b, 0) / E : null, unit: "days", why: E ? "" : NONE, median: median(stays) };

    // ---- Mortalidad
    r.M01 = pct(cond("Fallecido").length, E);
    const died = (from, to) => nv.filter((b) => b.st.state === "dead" && b.st.age >= from && b.st.age < to).length;
    const pending = nv.filter((b) => b.st.state === "pending").length;
    const unknown = nv.filter((b) => b.st.state === "unknown").length;
    const follow = { pending, unknown, provisional: pending + unknown > 0 };
    r.M03 = birthOnly(mil(died(0, 28), nv.length, follow));
    r.M04 = birthOnly(mil(died(0, 7), nv.length, follow));
    r.M05 = birthOnly(mil(died(7, 28), nv.length, follow));
    const strata = [["Menos de 1.500 g", (b) => (b.wt === null ? null : b.wt < 1500)], ["Menos de 1.000 g", (b) => (b.wt === null ? null : b.wt < 1000)], ["Menos de 32 semanas", (b) => (b.ga === null ? null : b.ga < 224)],
      ["Menos de 28 semanas", (b) => (b.ga === null ? null : b.ga < 196)], ["Microprematuros", (b) => isMicro(b.ga, b.wt)]];
    r.M07 = strata.map(([label, test]) => { const g = nv.filter((b) => test(b) === true); return Object.assign({ label }, birthOnly(mil(g.filter((b) => b.st.state === "dead").length, g.length))); });
    r.M09 = pct(pr.filter((e) => e.condition === "Alta a domicilio").length, pr.length, { pending: pr.filter((e) => e.out === null).length, moved: pr.filter((e) => e.condition && !["Alta a domicilio", "Fallecido"].includes(e.condition)).length,
      provisional: pr.some((e) => e.condition !== "Alta a domicilio" && e.condition !== "Fallecido") });
    r.M13 = birthOnly(pct(nv.length - pending - unknown, nv.length, { pending, unknown }));

    // ---- Días: censo, cuidados y soportes
    const daily = [];
    let DP = 0, DCD = 0, bedDays = 0;
    const levels = [0, 0, 0];
    let noLevel = 0, DA = 0, noResp = 0;
    const respDays = RESP.map(() => 0);
    const respAny = RESP.map(() => 0);
    const days = { arm: 0, central: 0, cua: 0, npt: 0, dva: 0 };
    const who = { arm: new Set(), central: new Set() };
    const ptr = eps.filter((e) => e.admit <= per.to && e.last >= per.from);
    for (let d = per.from; d <= per.to; d++) {
      let close = 0, same = 0;
      const beds = model.bedsOn(d);
      for (const e of ptr) {
        if (e.admit > d || e.last < d) continue;
        const present = e.out === null || e.out > d;
        const both1 = e.admit === d && e.out === d;
        if (present) close++; else if (both1) same++;
        if (present || both1) {
          let lv = null;
          for (const h of e.levels) { const k = dn(h.date); if (k < d) lv = LEVEL[h.level] ?? lv; else if (k === d && LEVEL[h.level] !== undefined) lv = lv === null ? LEVEL[h.level] : Math.max(lv, LEVEL[h.level]); else if (k > d) break; }
          if (lv === null) noLevel++; else levels[lv]++;
        }
        // Exposiciones: también el día de egreso. Si cambió de soporte en el día, cuentan los dos.
        DA++;
        const today = new Set();
        let before = -1;
        for (const h of e.resp) { const k = dn(h.date); if (k < d) before = respRank(h.modality); else if (k === d) today.add(respRank(h.modality)); else break; }
        if (before >= 0) today.add(before);
        if (!today.size) noResp++;
        else {
          respDays[Math.max(...today)]++;
          today.forEach((k) => { respAny[k]++; });
          if (today.has(5) || today.has(6)) { days.arm++; who.arm.add(e); }
        }
        const on = (x) => x.from <= d && x.to >= d;
        if (e.lines.some((x) => x.type !== "CAU" && on(x))) { days.central++; who.central.add(e); }
        if (e.lines.some((x) => x.type === "CAU" && on(x))) days.cua++;
        if (e.npt.some(on)) days.npt++;
        if (e.dva.some(on)) days.dva++;
      }
      DP += close + same;
      if (beds !== null) { DCD += beds; if (beds > 0) bedDays++; }
      daily.push({ d, close, dp: close + same, beds });
    }
    const dvaOpen = ptr.flatMap((e) => e.dva).filter((x) => x.open && inP(x.from)).length;
    const CAP = "No se calcula por grupo: las camas son de todo el servicio";
    const cap = (x) => (sub ? no(x.unit, CAP) : DCD ? x : no(x.unit, "Faltan las camas operativas"));
    const CPP = D ? DCD / D : 0;
    r.O01 = count(DP, { unit: "pd" });
    r.O04 = { n: DP, d: D, value: D ? DP / D : null, unit: "avg", why: D ? "" : NONE };
    r.O05 = cap(pct(DP, DCD));
    const occ = daily.filter((x) => x.beds > 0);
    const peak = occ.reduce((m, x) => (!m || x.dp / x.beds > m.dp / m.beds ? x : m), null);
    r.O06 = cap(peak ? pct(peak.dp, peak.beds, { day: isoOf(peak.d) }) : no("pct", NONE));
    r.O08 = cap(pct(occ.filter((x) => x.close >= x.beds).length, bedDays));
    r.O09 = cap(pct(occ.filter((x) => x.close > x.beds).length, bedDays));
    r.O10 = cap({ n: E, d: CPP, value: CPP ? E / CPP : null, unit: "turn", why: "" });
    r.O12 = cap(E ? { n: DCD - DP, d: E, value: (DCD - DP) / E, unit: "days", why: "" } : no("days", NONE));
    const lvKnown = levels[0] + levels[1] + levels[2];
    r.C01 = [["UCI", levels[2]], ["UTI", levels[1]], ["Básicos", levels[0]]].map(([label, n]) => Object.assign({ label }, pct(n, lvKnown)));
    r.C03 = pct(levels[2] + levels[1], lvKnown, { missing: noLevel });
    r.DA = DA;
    r.C12 = { rows: RESP.map(([id, label], i) => Object.assign({ id, label }, pct(respDays[i], DA - noResp))).reverse(), known: DA - noResp, missing: noResp };
    r.C13 = count(days.arm, { unit: "pd", babies: who.arm.size, of: DA });
    r.C15 = count(days.central, { unit: "pd", babies: who.central.size, of: DA, cua: days.cua });
    const expo = (label, n, extra) => Object.assign({ label }, pct(n, DA), extra);
    r.C09 = [expo("Ventilación mecánica (ARM)", days.arm), expo("NIPPV", respAny[4]), expo("CPAP", respAny[3]), expo("Alto flujo", respAny[2]), expo("Oxígeno de bajo flujo", respAny[1]),
      expo("Drogas vasoactivas", days.dva, { missing: dvaOpen }), expo("Nutrición parenteral", days.npt), expo("Vía central (CVU, PICC, CVC)", days.central), expo("Catéter arterial umbilical", days.cua)];
    r.daily = daily.map((x) => ({ date: isoOf(x.d), close: x.close, beds: x.beds }));
    r.cohort = started.map((e) => e.p);
    return r;
  }

  // Cambio contra el período previo: cantidades en %, porcentajes en puntos. Previo 0 = no calculable.
  function change(cur, prev) {
    if (!cur || !prev || cur.value === null || prev.value === null) return null;
    if (cur.unit === "pct" || cur.unit === "mil") return { kind: cur.unit === "pct" ? "pp" : "pm", value: cur.value - prev.value };
    return prev.value === 0 ? { kind: "nc" } : { kind: "pct", value: ((cur.value - prev.value) / prev.value) * 100 };
  }

  // Las 12 tarjetas y qué dice cada una.
  const CARDS = [
    ["R01", "Nacidos vivos", "Recién nacidos registrados en Recepciones"],
    ["I01", "Pacientes ingresados", "Bebés con su primer ingreso a Neonatología en el período"],
    ["O01", "Días-paciente", "Suma de pacientes al cierre de cada día, más los que entraron y salieron ese día"],
    ["O05", "Ocupación global", "Días-paciente ÷ días-cama operativos"],
    ["A10", "Estancia media al egreso", "Días de internación de los egresados ÷ egresos. Mínimo 1 día por egreso"],
    ["O10", "Giro-cama", "Egresos ÷ camas operativas promedio"],
    ["C03", "Días de cuidados intensivos", "Días-paciente en UCI y UTI ÷ días-paciente. Cada día cuenta el nivel más alto"],
    ["C13", "Días de ARM", "Días con ventilación convencional o alta frecuencia. Si hubo las dos, es un solo día"],
    ["C15", "Días de vía central", "Días con CVU, PICC o CVC. Si hubo dos, es un solo día. El catéter arterial umbilical va aparte"],
    ["M01", "Mortalidad bruta de Neo", "Fallecidos en Neonatología ÷ egresos. Incluye los de 28 días o más"],
    ["M03", "Mortalidad neonatal institucional", "Nacidos en el hospital que fallecieron antes de los 28 días ÷ nacidos vivos, por mil. Incluye a los que no se internaron y a los fallecidos en otro lugar"],
    ["A07", "Reingreso no programado a 72 h", "Altas a domicilio que volvieron sin programarse, por el mismo problema, hasta 3 días después ÷ altas a domicilio"]
  ];
  const DEFS = CARDS.concat([
    ["R04", "Cesáreas", "Eventos obstétricos con cesárea ÷ eventos obstétricos. Un embarazo doble es un solo evento"],
    ["R13", "VPP al nacer", "Recibidos con ventilación a presión positiva ÷ recibidos"],
    ["R19", "Recepción crítica", "Intubación, compresiones o adrenalina ÷ recibidos. Cada bebé, una sola vez"],
    ["R25", "Normotermia al ingreso", "Nacidos acá que ingresaron desde la recepción con 36,5 a 37,5 °C ÷ los que tienen temperatura"],
    ["R26", "Temperatura registrada", "Con temperatura al ingreso ÷ nacidos acá que ingresaron desde la recepción"],
    ["I02", "Tasa de ingreso institucional", "Nacidos en el período que se internaron en Neo antes del alta de su nacimiento ÷ nacidos vivos"],
    ["I03", "Nacidos acá (inborn)", "Primeros ingresos nacidos en el hospital ÷ primeros ingresos con lugar de nacimiento conocido, aunque hayan entrado por consultorio o guardia"],
    ["I09", "Microprematuros", "Primeros ingresos con menos de 26 semanas o menos de 750 g ÷ los que tienen EG y peso"],
    ["A01", "Egresos", "Altas, pases, traslados y fallecidos. Un cambio de nivel dentro de Neo no es un egreso"],
    ["A02", "Altas a domicilio", "Altas a domicilio ÷ egresos"],
    ["A03", "Pases a otro servicio", "Pases dentro del hospital ÷ egresos"],
    ["A04", "Traslados a otra institución", "Derivados ÷ egresos"],
    ["A05", "Por límite terapéutico", "Derivados porque la prestación no está disponible ÷ egresos"],
    ["A06", "Por falta de capacidad", "Derivados por falta de cama, equipo o personal ÷ egresos"],
    ["O04", "Censo promedio", "Días-paciente ÷ días del período"],
    ["O06", "Día de mayor ocupación", "La ocupación más alta de un día"],
    ["O08", "Días con la unidad llena", "Días con pacientes al cierre iguales o mayores que las camas ÷ días"],
    ["O09", "Días con sobreocupación", "Días con más pacientes al cierre que camas ÷ días"],
    ["O12", "Intervalo de sustitución", "(Días-cama − días-paciente) ÷ egresos: días que una cama queda libre entre dos bebés"],
    ["C12", "Soporte respiratorio de cada día", "Cada día cuenta una vez, con el soporte más intenso ÷ días de atención con soporte registrado"],
    ["C09", "Días con cada soporte", "Días con el soporte ÷ días de atención, incluido el de egreso. No se suman: puede haber varios en un día"],
    ["M04", "Mortalidad neonatal precoz", "Fallecidos antes de los 7 días ÷ nacidos vivos, por mil"],
    ["M05", "Mortalidad neonatal tardía", "Fallecidos entre los 7 y los 27 días ÷ nacidos vivos, por mil"],
    ["M07", "Mortalidad por peso y EG", "Fallecidos antes de los 28 días de cada grupo ÷ nacidos vivos de ese grupo, por mil"],
    ["M09", "Vivos al alta a domicilio", "Primeros ingresos del período que se fueron vivos a su casa ÷ primeros ingresos del período"],
    ["M13", "Seguimiento a 28 días", "Nacidos con estado conocido a los 28 días, o fallecidos antes ÷ nacidos vivos"]
  ]);

  global.NEOSALUD_INDICATORS = { build, compute, change, periodOf, previousOf, monthsOf, addMonths, isoOf, lastEpisode, status28, isMicro, isFiltered, gaDaysOf, inBand, GA_GROUPS, WT_BANDS, FILTERS, PERIODS, CARDS, DEFS };
})(typeof window !== "undefined" ? window : globalThis);
