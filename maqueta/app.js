(function () {
  const DATA = window.NEOSALUD_DATA;
  const ENG = window.NEOSALUD_ENGINE;
  const SCHEMA = window.NEOSALUD_SCHEMA;
  const TL = window.NEOSALUD_TIMELINES;
  const COHORT = window.NEOSALUD_COHORT;
  const ARREST = window.NEOSALUD_ARREST;
  const BRAND = window.NEOSALUD_BRAND;
  const CATALOGS = window.NEOSALUD_CATALOGS;
  const DOCV = window.NEOSALUD_DOCVIEW;
  const XLSX = window.NEOSALUD_XLSX;
  const SHEET = window.NEOSALUD_SHEET;
  const INDICATORS = window.NEOSALUD_INDICATORS;
  const DASHBOARD = window.NEOSALUD_DASHBOARD;
  // Nombres anteriores de los orígenes de la foto (docs/17 PED-64). Se usa al preparar el estado guardado.
  const REC_ORIGIN_NAMES = { "Cartilla individual": "Cartilla de sala de partos", "Carnet perinatal": "Carnet perinatal online" };
  const GROWTH = window.NEOSALUD_GROWTH;
  const STORAGE_KEY = "neosalud.maqueta.v1";

  let state = loadState();
  let ui = {
    route: "unidad", // unidad | ingreso | hosp | epicrisis | importar | estadisticas | exportacion | configuracion
    unitSearch: "",
    selectedPatientId: state.patients[0]?.id || null,
    heTab: "resumen",         // pestaña de «Hospitalización y epicrisis»
    heFilter: "activos",      // activos | egresados | todos
    heSearch: "",
    adminTab: "usuarios",
    ingresoSearch: "",
    patientFilters: { text: "", status: "all", sector: "all", gaGroup: "all" },
    ingresoVarFilter: "",
    collapsedSections: {},
    dxSearch: "",
    statsFilters: { period: "all", from: "", to: "", outcome: "all", sector: "all", isolation: "all", gaGroup: "all", weightGroup: "all", sex: "all", origin: "all" },
    statsTab: "resumen",
    importStep: 1,
    activeBatch: null,
    exportPreviewSheet: "metadatos",
    importMode: "planilla",
    docImport: null,
    draftLoading: null,
    importLoading: null,
    exportLoading: null,
    vm: { kind: "meds", text: "", show: "activos", limit: 50 } // Configuración → Vademécum
  };

  function runImportLoader(fileName, onComplete) {
    ui.importStep = 2;
    ui.importLoading = {
      title: `Analizando ${fileName}`,
      stepText: "Leyendo columnas y validando formato de planilla...",
      pct: 28
    };
    render();
    setTimeout(() => {
      if (!ui.importLoading) return;
      ui.importLoading = {
        title: `Analizando ${fileName}`,
        stepText: "Verificando barrera de 3 identificadores (HC, sexo y fecha de nacimiento)...",
        pct: 68
      };
      render();
    }, 380);
    setTimeout(() => {
      if (!ui.importLoading) return;
      ui.importLoading = {
        title: `Analizando ${fileName}`,
        stepText: "Preparando bandeja de revisión humana...",
        pct: 96
      };
      render();
    }, 760);
    setTimeout(() => {
      ui.importLoading = null;
      onComplete();
    }, 1050);
  }

  function loadState() {
    let st = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === DATA.STATE_VERSION && Array.isArray(parsed.patients)) st = parsed;
      }
    } catch (e) { /* fallback to seed */ }
    return prepareState(st || DATA.createSeedState());
  }

  // Lleva los registros viejos al formato v2 y completa respuestas y controles de la demo.
  function prepareState(st) {
    if (!st.roles) {
      st.roles = DATA.ROLES.map((r) => ({ id: r.id, label: r.roleLabel, permissions: Object.assign({}, r.permissions) }))
        .concat(DATA.EXTRA_ROLES.map((r) => ({ id: r.id, label: r.label, permissions: Object.assign({}, r.permissions) })));
    }
    if (!st.users) {
      st.users = DATA.ROLES.map((r) => ({ id: `u-${r.id}`, name: r.name, matricula: r.matricula, initials: r.initials, roleId: r.id, active: true }))
        .concat(DATA.EXTRA_USERS.map((u) => Object.assign({}, u)));
      st.activeUserId = `u-${st.activeRoleId || "planta"}`;
    }
    upgradeRoles(st);
    st.roles.forEach((r) => { if (DATA.ROLE_LABELS[r.id]) r.label = DATA.ROLE_LABELS[r.id]; });
    st.roles.sort((a, b) => DATA.ROLE_ORDER.indexOf(a.id) - DATA.ROLE_ORDER.indexOf(b.id));
    if (!st.financiers) st.financiers = JSON.parse(JSON.stringify(DATA.FINANCIERS));
    if (!st.indicationTemplates) st.indicationTemplates = DATA.INDICATION_TEMPLATES.map((t) => Object.assign({}, t));
    if (!st.indicationTemplates.some((t) => t.kind === "base")) {
      // Plantillas por patología → modelos por nivel + complementos. Las propias del servicio quedan como complemento.
      const own = st.indicationTemplates.filter((t) => !DATA.LEGACY_TEMPLATE_IDS.includes(t.id) && t.id !== "tpl-icter").map((t) => Object.assign({ kind: "addon" }, t));
      st.indicationTemplates = DATA.INDICATION_TEMPLATES.map((t) => Object.assign({}, t)).concat(own);
      st.patients.forEach((p) => {
        const a = p.admission || {};
        if (own.some((t) => t.id === a.indicationProfile)) a.indicationAddons = [a.indicationProfile];
        if (!st.indicationTemplates.some((t) => t.kind === "base" && t.id === a.indicationProfile)) a.indicationProfile = "";
      });
    }
    upgradeServiceTemplates(st);
    if (!st.catalogs) st.catalogs = CATALOGS.seed();
    if (!st.kaiserVersion) st.kaiserVersion = "2024";
    if (!Number(st.serviceBeds)) st.serviceBeds = DATA.SERVICE_BEDS;
    if (!Array.isArray(st.bedHistory)) st.bedHistory = [{ from: "", beds: Number(st.serviceBeds) }]; // docs/17 PED-66
    if (!Array.isArray(st.receptions)) st.receptions = null; // se genera al final, con los pacientes ya preparados
    if (st.levelProtocol === undefined) st.levelProtocol = "";
    // docs/15 PED-49. null = Jefatura lo quitó: no se vuelve a poner.
    if (st.institutionLogo === undefined) st.institutionLogo = BRAND.logo;
    if (!st.institutionName || st.institutionName === BRAND.OLD_NAME) st.institutionName = BRAND.name;
    st.patients.forEach((p) => {
      SCHEMA.migrateAdmissionV4(p);
      p.hosp = p.hosp || {};
      TL.upgradeRecords(p);
      TL.seedSeries(p);
      migrateLegacyAnswers(p);
      SCHEMA.migrateNeuroV3(p);
      DATA.ensureCareFields(p, ENG.todayFor(p));
    });
    upgradeScreening(st);
    plainAdmissionDiagnoses(st);
    conciseEpicrises(st);
    codesAfterName(st);
    demoAdditions(st);
    const doctors = (st.users || []).filter((u) => u.roleId !== "obstetricia" && /^(Dra?\.)/.test(u.name)).map((u) => u.name);
    if (!st.receptions) st.receptions = window.NEOSALUD_COHORT.generateReceptions(st.patients, doctors);
    if (!st.receptionHistory) {
      const has = new Set(st.receptions.map((r) => r.patientId).filter(Boolean));
      st.receptions = st.receptions.concat(window.NEOSALUD_COHORT.generateReceptionHistory(st.patients, doctors).filter((r) => !r.patientId || !has.has(r.patientId)));
      st.receptionHistory = true;
    }
    st.receptions.forEach((r) => { if (REC_ORIGIN_NAMES[r.photoOrigin]) r.photoOrigin = REC_ORIGIN_NAMES[r.photoOrigin]; });
    return st;
  }

  // Textos del servicio (10/12/2026): los modelos que siguen con el texto de ejemplo sin editar pasan
  // al texto del servicio; los editados se respetan. Se suman los bloques respiratorios que falten.
  function upgradeServiceTemplates(st) {
    const first = (t) => String(t.text || "").split("\n")[0].trim();
    st.indicationTemplates = st.indicationTemplates.map((t) => {
      const fresh = DATA.INDICATION_TEMPLATES.find((x) => x.id === t.id);
      const stale = t.id === "tpl-icter" ? t.text === DATA.EXAMPLE_ICTER_TEXT : t.example && DATA.EXAMPLE_TEMPLATE_FIRST_LINES[t.id] === first(t);
      return fresh && stale ? Object.assign({}, fresh, { name: t.name === "Ictericia" ? fresh.name : t.name, active: t.active }) : t;
    });
    // docs/14 PED-39 y docs/17 PED-61: los encabezados anteriores de VNI pasan al bloque único e Ictericia
    // pasa a modelo. El texto que el servicio haya editado se respeta.
    const OLD_VNI = ["Soporte respiratorio · VNI:", "Soporte respiratorio · CPAP:"];
    st.indicationTemplates = st.indicationTemplates.map((t) => {
      const fresh = DATA.INDICATION_TEMPLATES.find((x) => x.id === t.id);
      if (!fresh) return t;
      if (t.id === "tpl-resp-vni" && OLD_VNI.includes(first(t))) {
        const untouched = String(t.text).split("\n").slice(1).join("\n") === fresh.text.split("\n").slice(1).join("\n");
        return Object.assign({}, untouched ? fresh : t, { name: fresh.name, modalities: fresh.modalities, confirm: false, active: t.active,
          text: untouched ? fresh.text : String(t.text).replace(first(t), fresh.text.split("\n")[0]) });
      }
      if (t.id === "tpl-resp-vmi" && (t.modalities || []).includes("VAFO")) return Object.assign({}, t, { modalities: fresh.modalities, name: t.name === "Respiratorio · VMI" ? fresh.name : t.name });
      if (t.id === "tpl-icter" && (t.kind === "addon" || !t.onlyLevels)) return Object.assign({}, t, { kind: "base", onlyLevels: fresh.onlyLevels, name: t.name === "Ictericia" ? fresh.name : t.name });
      return t;
    });
    retireHalo(st);
    retireRespBlocks(st);
    const respAt = st.indicationTemplates.findIndex((t) => t.id === "tpl-resp");
    const missing = DATA.INDICATION_TEMPLATES.filter((t) => t.kind === "resp-block" && !st.indicationTemplates.some((x) => x.id === t.id)).map((t) => Object.assign({}, t));
    if (missing.length) st.indicationTemplates.splice(respAt >= 0 ? respAt + 1 : st.indicationTemplates.length, 0, ...missing);
    // PED-18: la plantilla de indicaciones al alta se suma al final si el estado guardado no la tiene.
    DATA.INDICATION_TEMPLATES.filter((t) => t.kind === "discharge" && !st.indicationTemplates.some((x) => x.id === t.id))
      .forEach((t) => st.indicationTemplates.push(Object.assign({}, t)));
    // Mismo orden que las plantillas del servicio; las propias, al final.
    const order = (t) => { const i = DATA.INDICATION_TEMPLATES.findIndex((x) => x.id === t.id); return i < 0 ? 1000 : i; };
    st.indicationTemplates = st.indicationTemplates.map((t, i) => [t, i]).sort((a, b) => order(a[0]) - order(b[0]) || a[1] - b[1]).map(([t]) => t);
    // La foto de un documento firmado sigue el mismo cambio de nombre: si no, la migración lo mostraría
    // como modificado después de la firma. El texto firmado no se toca.
    const wasAddon = (p) => (p.admission && p.admission.indicationAddons || []).includes("tpl-icter");
    const snapshotFix = (p) => {
      const snap = p.admissionDraft && p.admissionDraft.snapshot;
      const list = snap ? String(snap.indicationAddons || "").split(",").filter(Boolean) : [];
      if (!list.includes("tpl-icter")) return;
      snap.indicationAddons = list.filter((x) => x !== "tpl-icter").join(",");
      if (p.admission.indicationProfile === "tpl-icter" && ["", "tpl-basico"].includes(snap.indicationProfile || "")) snap.indicationProfile = "tpl-icter";
    };
    // «Básico + Ictericia» pasa a «Modelo Ictericia». Con UCI o UTI se conserva ese modelo. El texto ya
    // generado no cambia; queda anotado en la auditoría.
    st.patients.forEach((p) => {
      const a = p.admission || {};
      if (!wasAddon(p)) { snapshotFix(p); return; }
      a.indicationAddons = a.indicationAddons.filter((x) => x !== "tpl-icter");
      const toModel = a.indicationProfile === "tpl-basico" || (!a.indicationProfile && (!p.sector || p.sector === "CE"));
      if (toModel) a.indicationProfile = "tpl-icter";
      snapshotFix(p);
      (st.auditLog || (st.auditLog = [])).unshift({ ts: nowStamp(), user: "Sistema", role: "Actualización de la maqueta", action: "Ictericia pasó a modelo",
        target: `${p.id} (${p.fullName})`, detail: toModel ? "«+ Ictericia» → Modelo Ictericia" : "Se quitó el complemento «+ Ictericia»; se conserva el modelo elegido" });
    });
  }

  // docs/15 PED-50: el halo está en desuso. Quien lo tenía elegido queda sin bloque respiratorio, con
  // auditoría; la foto del borrador acompaña el cambio para no marcarlo como modificado.
  function retireHalo(st) {
    const HALO = "tpl-resp-halo";
    st.indicationTemplates = st.indicationTemplates.filter((t) => t.id !== HALO);
    st.patients.forEach((p) => {
      const a = p.admission || {};
      if (a.indicationRespBlock !== HALO) return;
      a.indicationRespBlock = "";
      const snap = p.admissionDraft && p.admissionDraft.snapshot;
      if (snap && snap.indicationRespBlock === HALO) snap.indicationRespBlock = "";
      (st.auditLog || (st.auditLog = [])).unshift({ ts: nowStamp(), user: "Sistema", role: "Actualización de la maqueta", action: "Halo en desuso",
        target: `${p.id} (${p.fullName})`, detail: "Se quitó «Halo» del soporte a indicar" });
    });
  }

  // docs/17 PED-61: «CPAP ciclado (NIPPV)» se une a VNI y alta frecuencia deja de ofrecerse. Si el servicio
  // había editado alguno de los dos textos, queda copiado en la auditoría.
  function retireRespBlocks(st) {
    const GONE = {
      "tpl-resp-nippv": { to: "tpl-resp-vni", name: "CPAP ciclado (NIPPV)", text: "Soporte respiratorio · CPAP ciclado (NIPPV):\nCPAP / NIPPV: PEEP _____ cmH2O; PIM _____ cmH2O; FR _____/min; flujo 8 l/min; Ti _____ s; FiO2 para saturación objetivo." },
      "tpl-resp-vafo": { to: "", name: "Alta frecuencia (VAFO)", text: "Soporte respiratorio · Alta frecuencia (VAFO):\nParámetros: _____." }
    };
    const log = (action, target, detail) => (st.auditLog || (st.auditLog = [])).unshift({ ts: nowStamp(), user: "Sistema", role: "Actualización de la maqueta", action, target, detail });
    st.indicationTemplates = st.indicationTemplates.filter((t) => {
      const g = GONE[t.id];
      if (g && String(t.text).trim() !== g.text) log("Bloque respiratorio retirado", g.name, `Tenía un texto editado: ${String(t.text).replace(/\n/g, " / ")}`);
      return !g;
    });
    st.patients.forEach((p) => {
      const a = p.admission || {};
      const g = GONE[a.indicationRespBlock];
      if (!g) return;
      const was = a.indicationRespBlock;
      a.indicationRespBlock = g.to;
      const snap = p.admissionDraft && p.admissionDraft.snapshot;
      if (snap && snap.indicationRespBlock === was) snap.indicationRespBlock = g.to;
      log("Soporte a indicar", `${p.id} (${p.fullName})`, g.to ? `«${g.name}» → «VNI (CPAP / NIPPV)»` : `Se quitó «${g.name}» del soporte a indicar`);
    });
  }

  // docs/15 PED-55: los roles que ya existían conservan lo que podían hacer; se suma Obstetricia con su
  // usuario de demostración.
  function upgradeRoles(st) {
    if (!st.roles.some((r) => r.id === "obstetricia")) {
      const role = DATA.EXTRA_ROLES.find((r) => r.id === "obstetricia");
      st.roles.push({ id: role.id, label: role.label, permissions: Object.assign({}, role.permissions) });
      if (!st.users.some((u) => u.id === "u-obstetricia")) st.users.push(Object.assign({}, DATA.EXTRA_USERS.find((u) => u.id === "u-obstetricia")));
    }
    st.roles.forEach(({ permissions: p }) => {
      if (p.viewClinical === undefined) p.viewClinical = true;
      if (p.receptions === undefined) p.receptions = !!p.createPatient;
    });
  }

  // docs/15 PED-53: respuestas de los potenciales auditivos en las palabras del servicio. «Sin resultado
  // aún» no tiene equivalente: queda sin responder, con lo descartado en la auditoría.
  function upgradeScreening(st) {
    const MAP = { "Normal en ambos oídos": "Pasa", "Alterado · derivar a ORL": "No pasa / refiere", "Realizado · sin resultado aún": "" };
    st.patients.forEach((p) => {
      const d = p.discharge || {};
      const old = d.screenAbr;
      if (!(old in MAP)) return;
      d.screenAbr = MAP[old];
      const lost = d.screenAbr ? [] : [["screenAbrDate", "fecha", ENG.fmtDate], ["screenAbrNote", "observaciones", String]].filter(([k]) => d[k]).map(([k, lab, fmt]) => { const v = fmt(d[k]); d[k] = ""; return `${lab}: ${v}`; });
      const snap = p.epicrisisDraft && p.epicrisisDraft.snapshot;
      if (snap && snap.screenAbr === old) snap.screenAbr = d.screenAbr;
      (st.auditLog || (st.auditLog = [])).unshift({ ts: nowStamp(), user: "Sistema", role: "Actualización de la maqueta", action: "Opciones de AABR",
        target: `${p.id} (${p.fullName})`, detail: `${old} → ${d.screenAbr || "Sin responder"}${lost.length ? ` · Subcampos descartados: ${lost.join(", ")}` : ""}` });
    });
  }

  // docs/15 PED-54: los borradores sin firmar que ya estaban generados pierden los códigos de la sección 5.
  // Un ingreso firmado no se toca.
  function plainAdmissionDiagnoses(st) {
    const clean = (text) => String(text || "")
      .replace("5. DIAGNÓSTICOS DE INGRESO (SNOMED CT · CIE-10)", "5. DIAGNÓSTICOS DE INGRESO")
      .replace(/^(\d+\. .+?) · SNOMED CT [^·\n]+ · CIE-10 [^·\n]+$/gm, "$1");
    st.patients.forEach((p) => {
      const dr = p.admissionDraft;
      if (!dr || dr.validated || !dr.text) return;
      dr.text = clean(dr.text);
      if (dr.generatedText) dr.generatedText = clean(dr.generatedText);
    });
  }

  // docs/16 PED-57: las epicrisis guardadas con el formato anterior se rearman concisas si nadie las tocó:
  // borradores sin editar y las que la demo trae firmadas. Una firmada o editada por el servicio queda igual.
  function conciseEpicrises(st) {
    const list = st.patients.filter((p) => {
      const dr = p.epicrisisDraft;
      return dr && dr.text && /^Cobertura de cronología:/m.test(dr.text) && dr.text === dr.generatedText && !(dr.versions || []).length && !ENG.computeDraftDiff(p, "epicrisis").length;
    });
    if (!list.length) return;
    const seeds = DATA.createSeedState().patients;
    // Respuestas de la demo que se contradecían (ictericia sin hiperbilirrubinemia, hierro después del alta).
    const FIXED = ["hyperbili", "phototherapy", "phototherapyType", "exchangeTransfusion", "ivig", "ironDay", "vitDDay", "zincDay", "vitAcdDay", "phosphateDay", "calciumDay", "enteralFullDay", "minWeightDay"];
    list.forEach((p) => {
      const dr = p.epicrisisDraft;
      if (dr.validated) {
        const seed = seeds.find((x) => x.id === p.id && x.fullName === p.fullName && x.epicrisisDraft.validated
          && x.epicrisisDraft.validatedAt === dr.validatedAt && x.epicrisisDraft.validatedBy === dr.validatedBy);
        if (!seed) return;
        FIXED.forEach((k) => { if (seed.hosp[k] !== undefined) p.hosp[k] = seed.hosp[k]; });
      }
      dr.text = ENG.generateEpicrisisDraft(p);
      dr.generatedText = dr.text;
      dr.snapshot = ENG.epicrisisSnapshot(p);
      (st.auditLog || (st.auditLog = [])).unshift({ ts: nowStamp(), user: "Sistema", role: "Actualización de la maqueta", action: "Epicrisis concisa",
        target: `${p.id} (${p.fullName})`, detail: dr.validated ? "Epicrisis de ejemplo rearmada solo con lo positivo" : "Borrador sin editar rearmado solo con lo positivo" });
    });
  }

  // Datos nuevos de los pacientes ficticios (docs/17) en una maqueta ya guardada. Solo en los que trae la
  // demo y donde no hay respuesta; a los pacientes cargados por el servicio no se les agrega nada.
  function demoAdditions(st) {
    const missing = st.patients.filter((p) => p.admission && p.admission.caseNumber === undefined);
    if (!missing.length) return;
    const seeds = DATA.createSeedState().patients;
    missing.forEach((p) => {
      const seed = seeds.find((x) => x.id === p.id && x.fullName === p.fullName && x.birthDate === p.birthDate);
      if (!seed) return;
      ["caseNumber", "readmission"].forEach((k) => { if (p.admission[k] === undefined && seed.admission[k] !== undefined) p.admission[k] = seed.admission[k]; });
      (p.hosp.cardioEvents || []).forEach((r) => {
        const s = (seed.hosp.cardioEvents || []).find((x) => x.id === r.id && x.date === r.date);
        if (s && s.dvaEnd && r.dvaEnd === undefined && r.dva === "Sí") r.dvaEnd = s.dvaEnd;
      });
    });
  }

  // docs/17 PED-62: en las epicrisis el código va después del nombre y entre paréntesis. Se cambia en los
  // borradores (lo editado a mano se conserva) y en las firmadas que trae la demo sin tocar; una firmada
  // por el servicio queda como se firmó.
  function codesAfterName(st) {
    const swap = (text) => DATA.CIE10_CATALOG.reduce((t, d) => t.split(`${d.code} - ${d.label}`).join(`${d.label} (CIE-10 ${d.code})`), String(text || ""))
      .replace(/^((?:11\. )?DIAGNÓSTICOS DE EGRESO|\d+\. DIAGNÓSTICOS DE EGRESO) \(CIE-10\)$/m, "$1");
    let seeds = null;
    st.patients.forEach((p) => {
      const dr = p.epicrisisDraft;
      if (!dr || !dr.text) return;
      const next = swap(dr.text);
      if (next === dr.text) return;
      if (dr.validated) {
        seeds = seeds || DATA.createSeedState().patients;
        const seed = seeds.find((x) => x.id === p.id && x.fullName === p.fullName && x.epicrisisDraft.validated && x.epicrisisDraft.validatedAt === dr.validatedAt && x.epicrisisDraft.validatedBy === dr.validatedBy);
        if (!seed || dr.text !== dr.generatedText || (dr.versions || []).length) return;
      }
      dr.text = next;
      if (dr.generatedText) dr.generatedText = swap(dr.generatedText);
      (st.auditLog || (st.auditLog = [])).unshift({ ts: nowStamp(), user: "Sistema", role: "Actualización de la maqueta", action: "Códigos después del diagnóstico",
        target: `${p.id} (${p.fullName})`, detail: "CIE-10 entre paréntesis, después del nombre" });
    });
  }

  // Migraciones de formato de estado guardado: solo reescriben lo que ya estaba cargado en el
  // formato nuevo. Nunca crean respuestas: lo no registrado sigue «Sin responder» (las respuestas
  // de la demo ficticia se completan al crearla, en cohort.js deriveDemoAnswers).
  function migrateLegacyAnswers(p) {
    const h = p.hosp || (p.hosp = {});
    const n = h.neuro;
    if (n && n.usDone === undefined && n.cranialUs) {
      n.usDone = n.cranialUs === "No realizada" ? "No" : "Sí";
      n.cranialUs = n.cranialUs === "No realizada" ? "" : n.cranialUs === "Normal" ? "Sin hallazgos" : n.cranialUs;
    }
    if (n && n.mriDone === undefined && n.mri) {
      n.mriDone = n.mri === "No realizada" ? "No" : "Sí";
      n.mri = n.mri === "No realizada" ? "" : n.mri === "Normal" ? "Sin hallazgos" : n.mri;
    }
    // Neuroimagen (PED-14, 10/12/2026): «realizada: Sí» pasa a un estudio sin fecha con el hallazgo
    // cargado (o sin responder). «No» queda como dato anterior (D14); no crea estudios.
    if (n) {
      [["usDone", "cranialUs", "Ecografía cerebral", "usFinding", "us"], ["mriDone", "mri", "Resonancia magnética", "mriFinding", "mri"]]
        .forEach(([done, val, type, key, tag]) => {
          if (n[done] === "Sí") {
            const img = h.neuroImaging || (h.neuroImaging = []);
            const id = `nimg-mig-${p.id}-${tag}`;
            if (!img.some((r) => r.id === id)) img.push({ id, date: "", day: "", type, [key]: n[val] || "", migrated: true });
            delete n[done];
            delete n[val];
          } else if (!n[val]) delete n[val];
          if (n[done] === "" || n[done] === undefined) delete n[done];
        });
    }
    if (h.cardio && h.cardio.dapInvasive === "Cierre percutáneo") h.cardio.dapInvasive = "Cierre percutáneo (cateterismo)";
    // Cardiovascular (PED-11, 10/12/2026): «Ecocardiograma: Sí» pasa a un evento sin fecha con el ductus,
    // la droga (sin n.º de ciclo: no se inventa, D17) y el cierre invasivo cargados. «No» queda como dato
    // anterior. La cardiopatía congénita sigue siendo una pregunta por paciente (D16).
    const c = h.cardio;
    if (c && c.echo === "Sí") {
      const ev = h.cardioEvents || (h.cardioEvents = []);
      const id = `cardio-mig-${p.id}`;
      if (!ev.some((r) => r.id === id)) {
        ev.push({ id, date: "", day: "", echo: "Sí", dap: c.dap || "", dapTx: c.dapMed === "No" ? "Ninguno" : c.dapMed || "",
          dapInvasive: c.dapInvasive || "", migrated: true });
      }
      ["echo", "dap", "dapMed", "dapInvasive"].forEach((k) => delete c[k]);
    }
    if (c) ["echo", "dap", "dapMed", "dapInvasive"].forEach((k) => { if (c[k] === "") delete c[k]; });
    // Fototerapia pasó a ser rama de «Hiperbilirrubinemia» (10/12/2026). Con fototerapia «Sí» la
    // hiperbilirrubinemia está implícita; con «No» no se deduce nada y queda sin responder.
    if (h.hyperbili === undefined && h.phototherapy === "Sí") h.hyperbili = "Sí";
    // Metabólico (PED-16, 10/12/2026): «Hipoglucemia = Sí» pasa a ser un evento sin fecha y con las
    // preguntas de tratamiento sin responder. «No» queda como dato anterior (D14): no crea eventos
    // ni dice nada de las otras alteraciones.
    if (h.hypoglycemia === "Sí") {
      h.metabEvents = h.metabEvents || [];
      if (!h.metabEvents.some((e) => e.id === `metab-mig-${p.id}`)) h.metabEvents.unshift({ id: `metab-mig-${p.id}`, date: "", day: "", alteration: "Hipoglucemia", migrated: true });
      delete h.hypoglycemia;
    }
    // DBP a las 36 semanas: se calcula con la EG y los días de internación (no se inventa: internado
    // y sin llegar a las 36 semanas queda vacío).
    const ga = Number(p.gaWeeks);
    if (ga && ga < 36 && h.dbpEval36 === undefined) {
      const pma = ga + ENG.getPatientStayDays(p) / 7;
      h.dbpEval36 = pma >= 36 ? "Sí" : isActive(p) ? "" : "No evaluable";
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) { /* ignore quota */ }
  }

  // Perfil activo = usuario de la sesión + permisos de su rol (los administra la jefatura).
  // Conserva la forma de antes (id del rol, name, roleLabel, initials, matricula, permissions).
  function activeUser() {
    return state.users.find((u) => u.id === state.activeUserId && u.active) || state.users.find((u) => u.active) || state.users[0];
  }

  function roleOf(roleId) {
    return state.roles.find((r) => r.id === roleId) || state.roles[0];
  }

  function activeRole() {
    const u = activeUser();
    const role = roleOf(u.roleId);
    return { id: role.id, userId: u.id, name: u.name, matricula: u.matricula, initials: u.initials, roleLabel: role.label, permissions: role.permissions };
  }

  // Sesión simulada: vive en la pestaña del navegador; al abrir la maqueta se elige un perfil.
  const SESSION_KEY = "neosalud.maqueta.session";
  function hasSession() {
    try { return sessionStorage.getItem(SESSION_KEY) === "1"; } catch (e) { return true; }
  }
  function setSession(on) {
    try { if (on) sessionStorage.setItem(SESSION_KEY, "1"); else sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* sin almacenamiento: se trabaja igual */ }
  }

  function activePatient() {
    return state.patients.find((p) => p.id === ui.selectedPatientId) || state.patients[0] || null;
  }

  function esc(v) {
    return String(v ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function nowStamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function logAudit(action, target, detail) {
    const r = activeRole();
    state.auditLog.unshift({
      ts: nowStamp(),
      user: r.name,
      role: r.roleLabel,
      action,
      target,
      detail
    });
    if (state.auditLog.length > 500) state.auditLog.length = 500;
    saveState();
  }

  function toast(msg) {
    const region = document.getElementById("toast-region");
    while (region.children.length >= 2) {
      region.firstElementChild.remove();
    }
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    region.appendChild(el);
    setTimeout(() => { el.remove(); }, 3400);
  }

  function statusBadge(status) {
    const map = {
      ingreso_incompleto: ["Ingreso incompleto", "status-incomp"],
      hospitalizado: ["Hospitalizado", "status-hosp"],
      en_alta: ["En alta", "status-alta"],
      egresado: ["Egresado", "status-egr"],
      fallecido: ["Fallecido", "status-fall"]
    };
    const [label, cls] = map[status] || [status, "status-na"];
    return `<span class="status-pill ${cls}">${esc(label)}</span>`;
  }

  function iconSvg(name) {
    const paths = {
      home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
      users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      baby: '<circle cx="12" cy="8" r="4"/><path d="M6 21v-1a6 6 0 0 1 12 0v1"/><path d="M10.5 7.5h.01M13.5 7.5h.01"/>',
      clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 2h6v4H9z"/><path d="M9 11h6M9 15h4"/>',
      activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
      file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
      upload: '<path d="M12 16V4m0 0-4 4m4-4 4 4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
      chart: '<path d="M4 20V10m6 10V4m6 16v-7m4 7H2"/>',
      gauge: '<path d="M4 18a9 9 0 1 1 16 0"/><path d="m12 14 4-5"/><circle cx="12" cy="14" r="1.2"/>',
      download: '<path d="M12 4v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'
    };
    return `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ""}</svg>`;
  }

  function isPatientRoute(r) {
    return r === "ingreso";
  }

  // Secciones a las que llega el usuario activo: sin «Ver historias clínicas», solo Recepciones (y
  // Administración si administra). Vale para el menú y para cualquier enlace.
  function canSee(section) {
    const perms = activeRole().permissions;
    if (section === "admin") return !!perms.admin;
    return perms.viewClinical || section === "recepciones";
  }
  const canAdmit = () => { const { createPatient, viewClinical } = activeRole().permissions; return !!(createPatient && viewClinical); };

  function navigate(route, patientId) {
    if (patientId) ui.selectedPatientId = patientId;
    // Internación y egreso viven en la sección «Hospitalización y epicrisis».
    if (route === "hosp" || route === "epicrisis") {
      ui.heTab = route === "epicrisis" ? "epicrisis" : "resumen";
      const p = activePatient();
      if (p && !isActive(p) && ui.heFilter === "activos") ui.heFilter = "todos";
      route = "he";
    }
    ui.route = route === "inicio" || route === "pacientes" ? "unidad" : route;
    closeDrawer();
    render();
    document.getElementById("main").focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openDrawer() {
    document.getElementById("rail").classList.add("open");
    document.getElementById("drawer-scrim").hidden = false;
  }

  function closeDrawer() {
    document.getElementById("rail").classList.remove("open");
    document.getElementById("drawer-scrim").hidden = true;
  }

  function openModal(title, bodyHtml, footHtml) {
    document.getElementById("modal-title").textContent = title;
    const bodyEl = document.getElementById("modal-body");
    bodyEl.innerHTML = bodyHtml;
    bodyEl.scrollTop = 0;
    document.getElementById("modal-foot").innerHTML = footHtml || '<button class="btn btn-secondary" type="button" data-close-modal>Cerrar</button>';
    document.getElementById("modal-backdrop").hidden = false;
    enhanceSelects(document.getElementById("modal-backdrop"));
  }

  function closeModal() {
    if (document.activeElement && document.activeElement.id === "dis-ind-text") document.activeElement.blur(); // guarda lo escrito (Escape)
    ddClose(false);
    dropRecPhoto();
    document.getElementById("modal-backdrop").hidden = true;
    document.querySelector(".modal-dialog")?.classList.remove("modal-wide", "modal-sheet");
    ui.recDraft = null;
    ui.sheetReset = false;
    if (ui.sheetDirty) { ui.sheetDirty = false; render(); } // el panel del ingreso muestra quién la editó
  }

  function renderNav() {
    const activeCount = state.patients.filter((p) => p.status === "hospitalizado" || p.status === "ingreso_incompleto").length;
    const pendingImport = ui.activeBatch ? ui.activeBatch.rows.filter((r) => r.decision === "pending").length : 0;
    const unsignedAdm = state.patients.filter((p) => p.status === "ingreso_incompleto" || (isActive(p) && !p.admissionDraft.validated)).length;
    const r = activeRole();
    // Accesos por tarea (docs/08 §2). Administración solo para quien administra usuarios.
    const items = [
      { id: "unidad", label: "Inicio", icon: "home", count: activeCount, hint: "internados" },
      { id: "recepciones", label: "Recepciones", icon: "baby", count: null },
      { id: "ingresos", label: "Ingreso", icon: "clipboard", count: unsignedAdm || null, hint: "ingresos sin firmar" },
      { id: "he", label: "Hospitalización y epicrisis", icon: "activity", count: null },
      { id: "importar", label: "Importar datos", icon: "upload", count: pendingImport || null, hint: "filas por revisar" },
      { id: "tablero", label: "Tablero", icon: "gauge", count: null },
      { id: "estadisticas", label: "Estadísticas", icon: "chart", count: null },
      { id: "exportacion", label: "Exportar", icon: "download", count: null },
      { id: "configuracion", label: "Configuración", icon: "settings", count: null },
      { id: "admin", label: "Administración", icon: "users", count: null }
    ].filter((it) => canSee(it.id));
    const current = navSection(ui.route);
    document.getElementById("rail-nav").innerHTML = items.map((it) => `
      <button class="nav-item ${current === it.id ? "active" : ""}" type="button" data-nav="${it.id}" ${current === it.id ? 'aria-current="page"' : ""}>
        <span class="nav-item-main">${iconSvg(it.icon)}<span>${esc(it.label)}</span></span>
        ${it.count !== null ? `<span class="nav-count" title="${it.count} ${esc(it.hint || "")}">${it.count}</span>` : ""}
      </button>
    `).join("");
  }

  // La ficha de ingreso de un paciente pertenece a la sección Ingreso.
  function navSection(route) {
    if (isPatientRoute(route)) return "ingresos";
    if (route === "vademecum") return "configuracion";
    return route === "inicio" || route === "pacientes" ? "unidad" : route;
  }

  function renderTopbar() {
    const r = activeRole();
    document.getElementById("role-avatar").textContent = r.initials;
    document.getElementById("role-name").textContent = r.name;
    document.getElementById("role-label").textContent = r.roleLabel;

    const titles = {
      unidad: "Inicio",
      recepciones: "Recepciones",
      ingresos: "Ingreso",
      he: "Hospitalización y epicrisis",
      importar: "Importar datos",
      tablero: "Tablero",
      estadisticas: "Estadísticas",
      exportacion: "Exportar",
      configuracion: "Configuración",
      admin: "Administración"
    };
    const p = activePatient();
    const crumb = isPatientRoute(ui.route) && p
      ? `<button class="crumb-link" type="button" data-nav="ingresos">Ingreso</button><span aria-hidden="true">/</span><strong>${esc(p.fullName)}</strong>`
      : ui.route === "vademecum"
      ? `<button class="crumb-link" type="button" data-nav="configuracion">Configuración</button><span aria-hidden="true">/</span><strong>Vademécum</strong>`
      : `<strong>${esc(titles[navSection(ui.route)] || "NeoSalud")}</strong>`;
    document.getElementById("breadcrumb").innerHTML = crumb;
  }

  // Cabecera de la historia: quién es el bebé y en qué paso de la internación estás.
  function renderPatientStrip() {
    const el = document.getElementById("patient-strip");
    const p = isPatientRoute(ui.route) ? activePatient() : null;
    if (!p) {
      el.hidden = true;
      el.innerHTML = "";
      return;
    }
    const canEdit = activeRole().permissions.editClinical;
    const steps = historySteps(p);
    const facts = [
      ENG.num(p.gaWeeks) === null ? "EG sin responder" : `${ENG.fmtGa(p.gaWeeks, p.gaDays)} semanas`,
      ENG.fmtWeight(p.birthWeight, "peso sin responder"),
      dayOfLife(p) === null ? null : `día ${dayOfLife(p)} de vida`,
      correctedGaFact(p),
      isActive(p) ? (p.sector ? sectorName(p.sector) : "sin nivel de cuidados") : null
    ].filter(Boolean);
    el.hidden = false;
    el.innerHTML = `
      <div class="history-head">
        <button class="back-link" type="button" data-nav="unidad">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
          Volver a la unidad
        </button>
        <div class="history-id">
          <h1 class="history-name">${esc(p.fullName)}</h1>
          ${statusBadge(p.status)}
          ${isIsolated(p) ? `<span class="iso-badge" title="${esc(p.isolation.reason || "")}">${esc(isolationText(p))}</span>` : ""}
          ${canEdit && isActive(p) ? `<button class="btn btn-ghost btn-sm" type="button" data-transfer-patient="${esc(p.id)}">Cambiar nivel de cuidados</button>
          <button class="btn btn-ghost btn-sm" type="button" data-isolation-patient="${esc(p.id)}">${isIsolated(p) ? "Editar aislamiento" : "Indicar aislamiento"}</button>` : ""}
          ${arrestButtonHtml(p)}
          ${historyButtonHtml(p)}
        </div>
        <p class="history-facts">${facts.map(esc).join(", ")} <span class="mono history-ids">${esc(p.id)}${p.hc ? `, ${esc(p.hc)}` : ""}${p.admission.caseNumber ? `, caso ${esc(p.admission.caseNumber)}` : ""}</span></p>
        <nav class="hsteps" aria-label="Pasos de la internación">
          ${steps.map((s, i) => `
            <button class="hstep ${ui.route === s.route ? "is-current" : ""} hstep-${s.tone}" type="button" data-nav="${s.route}" ${ui.route === s.route ? 'aria-current="step"' : ""}>
              <span class="hstep-num" aria-hidden="true">${i + 1}</span>
              <span class="hstep-text"><span class="hstep-title">${esc(s.title)}</span><span class="hstep-state">${esc(s.state)}</span></span>
            </button>`).join("")}
        </nav>
      </div>
    `;
  }

  function isActive(p) {
    return p.status === "hospitalizado" || p.status === "ingreso_incompleto";
  }

  function sectorName(id) {
    const s = DATA.SECTORS.find((x) => x.id === id);
    return s ? s.name : id;
  }

  // Nombre corto más descripción, para listas desplegables («UTI 1 · Terapia intermedia…»).
  // El nivel lo elige el médico según el protocolo del servicio; la maqueta no sugiere ninguno.
  function levelProtocolHint(inline) {
    return inline
      ? "según el protocolo de categorización del servicio."
      : `<div class="level-hint"><span class="field-hint">Según el protocolo de categorización del servicio.</span>${levelProtocolDetails()}</div>`;
  }

  // «Ver protocolo»: síntesis operativa de niveles del protocolo del servicio (borrador v0.2,
  // anexo 1), desplegable en el lugar para no perder lo cargado en el formulario. Si se configuró
  // el enlace al documento completo, se ofrece también.
  function levelProtocolDetails() {
    const url = (state.levelProtocol || "").trim();
    const link = /^https?:\/\//i.test(url) ? `<p class="field-hint"><a href="${esc(url)}" target="_blank" rel="noopener">Abrir el protocolo completo</a></p>` : "";
    return `
      <details class="protocol-summary">
        <summary>Ver protocolo</summary>
        <p class="field-hint">Síntesis operativa de niveles del protocolo del servicio (borrador v0.2). Orienta; el nivel lo decide el médico y, si cumple un criterio de un nivel mayor, prevalece ese.</p>
        <ul class="protocol-levels">
          ${DATA.LEVEL_PROTOCOL_SUMMARY.map((r) => `<li><strong>${esc(r[0])}</strong><dl><dt>Condición predominante</dt><dd>${esc(r[1])}</dd><dt>Recursos característicos</dt><dd>${esc(r[2])}</dd><dt>Destino habitual</dt><dd>${esc(r[3])}</dd></dl></li>`).join("")}
        </ul>
        ${link}
      </details>`;
  }

  function levelOptionLabel(s) {
    return s.full && s.full !== s.name ? `${s.name} · ${s.full}` : s.name;
  }

  function levelRank(id) {
    const s = DATA.SECTORS.find((x) => x.id === id);
    return s ? s.rank : 99;
  }

  // Acepta el id, el nombre o los sectores de la versión anterior (planillas viejas).
  function normalizeLevel(v) {
    const t = fold(v).replace(/[\s_-]/g, "");
    if (!t) return "";
    const legacy = { ucin: "UCI", intermedios: "UTI2", prealta: "CE", cuidadosespeciales: "CE" };
    if (legacy[t]) return legacy[t];
    const s = DATA.SECTORS.find((x) => fold(x.id) === t || fold(x.name).replace(/\s/g, "") === t);
    return s ? s.id : "";
  }

  function isIsolated(p) {
    return !!(p.isolation && p.isolation.active);
  }

  function isolationText(p) {
    const types = (p.isolation && p.isolation.types) || [];
    return isIsolated(p) ? `Aislamiento${types.length ? `: ${types.join(" + ").toLowerCase()}` : ""}` : "";
  }

  // Días en cada nivel según el recorrido registrado (hasta el egreso o la fecha de la demo).
  function levelDays(p) {
    const out = {};
    const hist = p.levelHistory || [];
    const end = isActive(p) ? ENG.todayFor(p) : (p.dischargeDate || ENG.todayFor(p));
    hist.forEach((h, i) => {
      const to = i + 1 < hist.length ? hist[i + 1].date : end;
      const d = Math.max(0, Math.round((Date.parse(to) - Date.parse(h.date)) / 86400000));
      out[h.level] = (out[h.level] || 0) + d;
    });
    return out;
  }

  function levelMoveKind(from, to) {
    if (!from) return "Ingreso";
    return levelRank(to) < levelRank(from) ? "Escalada" : "Descenso";
  }

  function levelTrailHtml(p) {
    const hist = p.levelHistory || [];
    if (!hist.length) return `<p class="field-hint">Sin recorrido registrado.</p>`;
    return `<ol class="level-trail">${hist.map((h) => {
      const kind = levelMoveKind(h.from, h.level);
      return `<li class="level-step level-${kind.toLowerCase()}">
        <span class="level-step-date mono">${esc(ENG.fmtDate(h.date) || h.date)}</span>
        <span><strong>${esc(sectorName(h.level))}</strong> <span class="level-kind">${esc(kind)}</span>${h.reason && h.reason !== "Ingreso" ? `<span class="todo-text">${esc(h.reason)}</span>` : ""}</span>
      </li>`;
    }).join("")}</ol>`;
  }

  // EG corregida en las cabeceras (docs/13 PED-31): solo internados y mientras sea < 44 semanas.
  function correctedGaFact(p) {
    if (!isActive(p)) return null;
    const c = ENG.correctedGa(p);
    if (!c) return ENG.num(p.gaWeeks) === null || !p.birthDate ? "EG corregida sin dato" : null;
    return c.weeks < 44 ? `EG corregida ${ENG.fmtCorrectedGa(c)}` : null;
  }

  function dayOfLife(p) {
    if (!p.birthDate) return null;
    const end = isActive(p) ? ENG.todayFor(p) : (p.dischargeDate || ENG.todayFor(p));
    return Math.max(0, Math.round((Date.parse(end) - Date.parse(p.birthDate)) / 86400000));
  }

  // Estado de cada paso, en palabras: lo que conviene mirar primero.
  function historySteps(p) {
    const adm = p.admissionDraft;
    const epi = p.epicrisisDraft;
    const admState = adm.validated
      ? (ENG.computeDraftDiff(p, "admission").length ? ["Firmado, con cambios posteriores", "action"] : ["Firmado", "ok"])
      : adm.text ? ["Borrador sin firmar", "action"] : ["Sin completar", "action"];
    const stay = ENG.getPatientStayDays(p);
    const hospState = [`${stay} ${stay === 1 ? "día" : "días"}${p.hosp.respCoverage === "completa" ? "" : ", cronología abierta"}`, "neutral"];
    const epiState = epi.validated ? ["Epicrisis firmada", "ok"] : isActive(p) ? ["Al dar el alta", "neutral"] : ["Epicrisis sin firmar", "action"];
    return [
      { route: "ingreso", title: "Ingreso", state: admState[0], tone: admState[1] },
      { route: "hosp", title: "Internación", state: hospState[0], tone: hospState[1] },
      { route: "epicrisis", title: "Egreso", state: epiState[0], tone: epiState[1] }
    ];
  }

  // Paso que se abre al tocar una cuna: el que necesita atención.
  function defaultStepFor(p) {
    if (p.status === "ingreso_incompleto" || !p.admissionDraft.validated) return "ingreso";
    if (isActive(p)) return "hosp";
    return "epicrisis";
  }

  // ===================== UNIDAD (cunas por sector) =====================
  // Lo que hay que resolver por paciente, de más a menos urgente.
  function patientIssues(p) {
    const issues = [];
    if (p.status === "ingreso_incompleto") issues.push({ tone: "action", text: "Ingreso sin firmar", route: "ingreso" });
    else if (p.admissionDraft.validated && ENG.computeDraftDiff(p, "admission").length) issues.push({ tone: "action", text: "Ingreso firmado con cambios posteriores", route: "ingreso" });
    if (isActive(p)) {
      const missing = coreMissingFields(p).length;
      if (missing) issues.push({ tone: "missing", text: missing === 1 ? "Falta 1 dato del ingreso" : `Faltan ${missing} datos del ingreso`, route: "ingreso" });
      if (ENG.num(p.gaWeeks) !== null && ENG.num(p.gaWeeks) < 32 && p.hosp.respCoverage !== "completa") {
        issues.push({ tone: "missing", text: "Cronología respiratoria abierta", route: "hosp" });
      }
    }
    return issues;
  }

  function fold(t) {
    return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  }

  // ===================== FICHA DE INGRESO DECLARATIVA (schema.js) =====================
  function sectionKeywords(sec) {
    return [sec.title, sec.sub, ...sec.fields.map((f) => f.label)].join(" ");
  }

  function optionPairs(f) {
    return (f.options || []).map((o) => (Array.isArray(o) ? o : [o, o]));
  }

  function fieldDisplayValue(f, v) {
    if (Array.isArray(v)) return v.join(", ");
    const pair = optionPairs(f).find(([val]) => String(val) === String(v));
    return pair ? pair[1] : String(v);
  }

  function fieldControlHtml(f, p, canEdit, parent) {
    const v = SCHEMA.readField(p, f);
    const id = `fx-${f.key}`;
    const dataAttr = `data-sfield="${f.key}"`;
    // Dato único: lo cargado en Recepciones se muestra leído en la ficha, no se vuelve a cargar.
    const fromRec = fromReception(p, f.key);
    if (fromRec) canEdit = false;
    const dis = canEdit ? "" : "disabled";
    let control;
    if (f.type === "yesno") {
      // No · Sí como botones (un clic) y el resto de respuestas en un selector aparte.
      const other = SCHEMA.YESNO_OTHER.includes(v);
      const seg = (val) => `<button class="yn-btn${v === val ? " is-on" : ""}" type="button" data-yn="${f.key}" data-yn-val="${val}" aria-pressed="${v === val}" ${dis}>${val}</button>`;
      control = `<div class="yn" role="group" aria-labelledby="${id}-lab">
        ${seg("No")}${seg("Sí")}
        <select class="select yn-other${other ? " is-on" : ""}" id="${id}" ${dataAttr} aria-label="${esc(f.label)}: otra respuesta" ${dis}>
          <option value="${other ? "" : esc(v)}">${other ? "Quitar" : "Otra…"}</option>
          ${SCHEMA.YESNO_OTHER.map((o) => `<option value="${o}" ${o === v ? "selected" : ""}>${o}</option>`).join("")}
        </select>
      </div>`;
    } else if (f.type === "checkgroup") {
      const list = Array.isArray(v) ? v : [];
      control = `<div class="check-grid" role="group" aria-labelledby="${id}-lab">
        ${/* Un valor cargado que no está en la lista se muestra igual y se puede quitar. */ f.options.concat(list.filter((x) => !f.options.includes(x))).map((o, i) => `<label class="check-item${list.includes(o) ? " is-on" : ""}${o === f.exclusive ? " is-exclusive" : ""}">
          <input type="checkbox" data-check="${f.key}" data-check-val="${esc(o)}" id="${id}-${i}" ${list.includes(o) ? "checked" : ""} ${dis} />
          <span>${esc(o)}</span></label>`).join("")}
      </div>`;
    } else if (f.type === "combo") {
      const coverage = SCHEMA.readField(p, SCHEMA.FIELD_BY_KEY.coverage);
      const list = ((state.financiers || {})[coverage] || []);
      control = `<input class="input" id="${id}" type="text" list="${id}-list" ${dataAttr} value="${esc(v)}" placeholder="Buscar o escribir" autocomplete="off" ${dis} />
        <datalist id="${id}-list">${list.map((o) => `<option value="${esc(o)}"></option>`).join("")}</datalist>`;
    } else if (f.type === "select") {
      const opts = optionPairs(f);
      // Un valor cargado que no está en la lista (dato importado o de otra versión) se muestra igual.
      if (v !== "" && !opts.some(([val]) => String(val) === String(v))) opts.push([v, (f.legacy && f.legacy[v]) || `${v} (valor cargado)`]);
      control = `<select class="select" id="${id}" ${dataAttr} ${dis}>
        <option value="">Sin responder</option>
        ${opts.map(([val, lab]) => `<option value="${esc(val)}" ${String(val) === String(v) ? "selected" : ""}>${esc(lab)}</option>`).join("")}
      </select>`;
    } else {
      const type = ["number", "date", "time"].includes(f.type) ? f.type : "text";
      const attrs = [
        f.min !== undefined ? `min="${f.min}"` : "",
        f.max !== undefined ? `max="${f.max}"` : "",
        f.step ? `step="${f.step}"` : ""
      ].join(" ");
      control = f.type === "textarea"
        ? `<textarea class="textarea" id="${id}" ${dataAttr} rows="3" placeholder="${esc(f.placeholder || "Sin responder")}" ${dis}>${esc(v)}</textarea>`
        : `<input class="input${f.type === "number" ? " num" : ""}${f.mono ? " mono" : ""}" id="${id}" type="${type}" ${dataAttr} value="${esc(v)}" placeholder="${esc(f.placeholder || "Sin responder")}" ${attrs} ${dis} />`;
    }
    const badge = f.core || f.optional ? "" : ` <span class="badge-confirm" title="Variable propuesta: confirmar con el servicio si se registra">A confirmar</span>`;
    const branch = parent
      ? ` is-branch" title="Se muestra porque «${esc(parent.label)}» es «${esc(fieldDisplayValue(parent, SCHEMA.readField(p, parent)))}»`
      : "";
    const mark = parent ? `<span class="branch-mark" aria-hidden="true">↳</span>` : "";
    const wide = f.type === "textarea" || f.type === "checkgroup" ? " field-wide" : "";
    const help = fromRec
      ? `<span class="field-hint from-reception">Tomado de Recepciones (${esc(fromRec.id)}, ${esc(ENG.fmtDate(fromRec.date))}): se carga una sola vez.</span>`
      : f.help ? `<span class="field-hint">${esc(f.help)}</span>` : "";
    const rowStart = f.rowStart ? " row-start" : "";
    return `<div class="field${v === "" ? " is-empty" : ""}${wide}${rowStart}${branch}"><label for="${id}" id="${id}-lab">${mark}${esc(f.label)}${badge}</label>${control}${help}</div>`;
  }

  // ===================== DECISIONES PENDIENTES (docs/17 §5) =====================
  // Mismo número que en ese documento y en el mensaje al médico. Al resolverse una, se quita de esta
  // lista y con eso desaparecen sus carteles.
  const DECISIONS = [
    { n: 26, where: "Epicrisis", text: "Lo contestado «No» tampoco sale (por ejemplo, convulsiones: No). Sí salen los resultados aunque sean normales: ecocardiograma, pesquisas, vacunas y serologías. El motivo de ingreso copia el ingreso firmado, con sus «No». ¿Está bien así?" },
    { n: 27, where: "Epicrisis › Descargar resumen de internación", text: "El resumen de internación, para el bebé que sigue internado, todavía marca lo que falta. ¿También va solo con lo positivo?" },
    { n: 28, where: "Epicrisis › Indicaciones al alta", text: "Falta el texto que usa el servicio para las indicaciones al alta. El que está es de ejemplo." },
    { n: 29, where: "Tablero y Estadísticas", text: "Microprematuro: se cuenta con menos de 26 semanas o menos de 750 g. ¿Uno de 750 g justos entra?" },
    { n: 30, where: "Ficha de ingreso › Hoja de indicaciones", text: "Hoy hay una sola hoja, la del ingreso. ¿Quieren una por día, que arranque copiando la del día anterior?" },
    { n: 31, where: "Ficha de ingreso › Hoja de indicaciones", text: "Cafeína: ¿por qué vía y cada cuántas horas sale? El texto del ingreso no lo dice y la hoja lo marca para completar." },
    { n: 32, where: "Ficha de ingreso › N.º de caso", text: "N.º de caso: ¿quién lo asigna y en qué momento? Hoy se escribe a mano y puede quedar para después." },
    { n: 33, where: "Configuración › Camas operativas", text: "¿Cuántas camas operativas tuvo el servicio en cada mes de 2026? La ocupación y el giro-cama dependen de ese número. Hoy hay 12 de ejemplo." },
    { n: 34, where: "Recepciones › A los 28 días", text: "¿Quién averigua cómo está a los 28 días el bebé que se fue de alta? Sin ese dato, la mortalidad neonatal queda provisional." },
    { n: 35, where: "Recepciones › Desde fotos", text: "Hoy las fotos se ven al lado del formulario y los datos se escriben a mano. Para que se lean solos hay que mandar la foto a un servicio externo. ¿El hospital lo autoriza?" }
  ];
  const DECISION_ASSETS = [];
  const pickDecisions = (ids) => DECISIONS.concat(DECISION_ASSETS).filter((d) => ids.includes(d.n));
  const decisionLabel = (d) => typeof d.n === "number" ? `Pregunta ${d.n}` : `Falta recibir ${d.n}`;
  const decisionItems = (list, where) => `<ul>${list.map((d) => `<li><strong>${decisionLabel(d)}${d.urgent ? " · urgente" : ""}.</strong> ${esc(d.text)}${where ? ` <span class="decision-where">Está en: ${esc(d.where)}</span>` : ""}</li>`).join("")}</ul>`;
  // Cartel de la pantalla donde se ve cada decisión.
  function decisionNote(...ids) {
    const open = pickDecisions(ids);
    return open.length ? `<div class="decision-note" role="note"><p><strong>Pendiente de decisión del servicio.</strong> El número es el de la pregunta que va en el mensaje.</p>${decisionItems(open)}</div>` : "";
  }
  function decisionIndexHtml() {
    if (!DECISIONS.length && !DECISION_ASSETS.length) return "";
    return `<details class="panel decision-index" id="decision-index"><summary>Pendiente de decisión: ${DECISIONS.length} preguntas para el servicio</summary>
      <div class="decision-note"><p>Lo que ves en estas partes es provisorio hasta tener la respuesta.</p>${decisionItems(DECISIONS, true)}
      ${DECISION_ASSETS.length ? `<p><strong>Falta recibir</strong></p>${decisionItems(DECISION_ASSETS, true)}` : ""}</div></details>`;
  }

  function schemaSectionHtml(sec, p, canEdit, ctx) {
    const visible = sec.fields.filter((f) => SCHEMA.conditionMet(p, f)
      && (f.onlyWhen !== "kaiser" || ctx.kaiserApplicable)
      && (f.onlyWhen !== "neocosur" || ENG.calcNeocosur(p, "mort").applicable));
    const inSection = new Set(sec.fields.map((f) => f.key));
    const opensBranch = (f) => f.showIf && f.showIf.notEq === undefined;
    const childrenOf = (key) => visible.filter((f) => opensBranch(f) && f.showIf.key === key);
    // Los subcampos de una rama se dibujan inmediatamente después de su campo padre,
    // marcados como rama, para que la grilla no deje filas vacías.
    const renderGroup = (list, parent) => list.map((f) => {
      const kids = childrenOf(f.key);
      return fieldControlHtml(f, p, canEdit, parent) + (kids.length ? renderGroup(kids, f) : "");
    }).join("");
    if (!visible.length) return "";
    // Campos con «group» (bloques de una casilla de patologías obstétricas): se dibujan juntos,
    // con su título, debajo de la grilla de casillas, como en el sistema de referencia.
    const grouped = visible.filter((f) => f.group);
    const groupNames = [...new Set(grouped.map((f) => f.group))];
    const groupHtml = groupNames.map((g) => `
      <div class="sub-block field-wide">
        <h3 class="sub-block-title"><span class="branch-mark" aria-hidden="true">↳</span>${esc(g)}</h3>
        <div class="form-grid">${grouped.filter((f) => f.group === g).map((f) => fieldControlHtml(f, p, canEdit)).join("")}</div>
      </div>`).join("");
    const renderGroupWithBlocks = (list) => list.map((f) => {
      if (f.group) return "";
      const kids = childrenOf(f.key).filter((k) => !k.group);
      return fieldControlHtml(f, p, canEdit) + (kids.length ? renderGroup(kids, f) : "") + (f.type === "checkgroup" ? groupHtml : "");
    }).join("");
    const roots = visible.filter((f) => !f.group && (!opensBranch(f) || !inSection.has(f.showIf.key)));
    // Un dato opcional vacío no es un pendiente.
    const due = visible.filter((f) => !f.optional || SCHEMA.readField(p, f) !== "");
    const filled = due.filter((f) => SCHEMA.readField(p, f) !== "").length;
    const toConfirm = visible.filter((f) => !f.core && !f.optional).length;
    const open = ctx.forceOpen || !ui.collapsedSections[sec.id];
    return `
      <details class="panel form-section" data-section="${sec.id}" ${open ? "open" : ""}>
        <summary class="panel-head">
          <div>
            <h2 class="panel-title">${esc(sec.title)}</h2>
            <p class="panel-sub">${esc(sec.sub)}</p>
          </div>
          <div class="section-meta">
            <span class="status-pill ${filled === due.length ? "status-ok" : filled ? "status-warn" : "status-na"} num">${sec.offRoutine && !appliesTo(p, sec.applies, sec) ? "Opcional" : `${filled}/${due.length} completos`}</span>
            ${toConfirm ? `<span class="badge-confirm">${toConfirm} a confirmar</span>` : ""}
            <svg class="section-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </div>
        </summary>
        <div class="panel-body">
          <div class="form-grid">${renderGroupWithBlocks(roots)}</div>
          ${ctx.after || ""}
        </div>
      </details>`;
  }

  // Antropometría al nacer: Fenton 2025 e Intergrowth-21st lado a lado.
  function growthTableHtml(p) {
    const size = ENG.calcBirthSize(p);
    const cell = (g) => g.ready
      ? `<span class="num">Z ${String(g.zScore).replace(".", ",")}</span> <span class="field-hint">P${String(g.percentile).replace(".", ",")}</span>`
      : `<span class="field-hint">${esc(g.reason === "sin dato" ? "—" : g.reason)}</span>`;
    const rows = [["Peso", p.birthWeight, "g", "weight"], ["Talla", p.birthLength, "cm", "length"], ["Perímetro cefálico", p.birthHc, "cm", "hc"]];
    const f = size.refs.fenton;
    const ig = size.refs.intergrowth;
    return `
      <div class="growth-box" aria-live="polite">
        <div class="table-wrap">
          <table class="clinical-table growth-table">
            <thead><tr><th>Medida</th><th>Fenton 2025</th><th>Intergrowth-21st</th></tr></thead>
            <tbody>
              ${rows.map(([label, v, unit, key]) => `<tr><td><strong>${label}</strong> <span class="num">${v === "" || v === undefined ? "—" : esc(String(v).replace(".", ",")) + " " + unit}</span></td><td>${cell(f[key])}</td><td>${cell(ig[key])}</td></tr>`).join("")}
              <tr class="growth-class"><td><strong>Clasificación por peso</strong></td><td>${esc(f.classification || "—")}</td><td>${esc(ig.classification || "—")}</td></tr>
            </tbody>
          </table>
        </div>
        ${size.discordant ? `<div class="banner banner-warn" style="margin-top:10px"><div>Las referencias no coinciden en la clasificación por peso: revisá cuál se informa.</div></div>` : ""}
        <p class="field-hint" style="margin:8px 0 0">Z-score y percentil por sexo y EG. Intergrowth-21st cubre 24+0 a 42+6 semanas. <span class="badge-confirm" title="Producción: coeficientes oficiales de cada referencia">Tablas aproximadas de la maqueta</span></p>
      </div>`;
  }

  // Parto: lo que se cargó en otro apartado se muestra leído, sin volver a pedirlo.
  function partoReadoutHtml(p) {
    const a = p.admission;
    const path = Array.isArray(a.obPath) ? a.obPath : [];
    const chorioOpen = path.includes("RPO") || path.includes("Infección ovular");
    const item = (label, val, from) => `<div class="derived-item"><span class="derived-label">${esc(label)}</span><span class="derived-val">${esc(val)}</span><span class="field-hint">tomado de ${esc(from)}</span></div>`;
    return `
      <div class="derived-strip" style="margin-top:16px">
        ${item("Corioamnionitis clínica", chorioOpen ? ENG.fieldText(p, "chorioClinical") : "No aplica (sin RPO ni infección ovular)", "Patologías obstétricas")}
        ${item("Corioamnionitis histológica", chorioOpen ? ENG.fieldText(p, "chorioHisto") : "No aplica", "Patologías obstétricas")}
        ${item("Estreptococo grupo B", ENG.fieldText(p, "gbs"), "Serologías y tamizajes")}
      </div>`;
  }

  // El fármaco que queda tiene que figurar entre los usados: se avisa, no se corrige solo (docs/13 D29).
  function anticonvulsantNoteHtml(p) {
    const a = ENG.deriveAnticonvulsants(p);
    return a.unlisted.length
      ? `<div class="banner banner-warn" style="margin-top:16px"><div>Queda con <strong>${esc(a.unlisted.join(", ").toLowerCase())}</strong>, que no figura entre los anticonvulsivantes 1 a 3: revisá los usados o el que queda.</div></div>`
      : "";
  }

  // Trastornos hipertensivos del embarazo: dato que agrupa SHIE y HTA crónica (base de datos y estadística).
  function embarazoReadoutHtml(p) {
    const h = ENG.hypertensiveDisorders(p);
    if (!h.value) return "";
    return `
      <div class="derived-strip" style="margin-top:16px">
        <div class="derived-item"><span class="derived-label">Trastornos hipertensivos del embarazo</span><span class="derived-val">${esc(h.value)}</span><span class="field-hint">${h.items.length ? esc(h.items.join(" · ")) : "agrupa SHIE y HTA crónica"}</span></div>
      </div>`;
  }

  function calcBox(title, tone, pill, body) {
    return `<div class="calc-box ${tone}" aria-live="polite"><div class="calc-header"><strong>${title}</strong>${pill}</div>${body}</div>`;
  }

  function calculatorsHtml(p) {
    const a = p.admission;
    const crib = ENG.calcCrib2(p.gaWeeks, p.birthWeight, p.sex, a.tempC, a.gasBe);
    const neo = ENG.calcNeocosur(p);
    const kaiser = ENG.calcKaiserFor(p);
    const rule = ENG.SCORE_RULES.crib2.text;
    const out = [];
    if (crib.applicable) {
      out.push(crib.ready
        ? calcBox(`Score CRIB II · mortalidad (se aplica con ${rule})`, crib.score >= 12 ? "is-danger" : crib.score >= 8 ? "is-warn" : "",
          `<span class="status-pill ${crib.score >= 12 ? "status-danger" : "status-hosp"} num">Puntaje: ${crib.score} · ${esc(crib.level)}</span>`,
          `<div class="field-hint">Con sexo, EG (${esc(ENG.fmtGa(p.gaWeeks, p.gaDays))} sem), peso (${esc(ENG.fmtWeight(p.birthWeight))}), temperatura de ingreso (${esc(a.tempC)} °C) y EB de gases en sangre (${esc(a.gasBe)} mmol/L). <span class="badge-confirm">Puntaje aproximado de la maqueta</span></div>`)
        : calcBox(`Score CRIB II · mortalidad (se aplica con ${rule})`, "", `<span class="status-pill status-warn">No calculable</span>`,
          `<div class="field-hint">Falta: ${crib.missing.map(esc).join(", ")}. El puntaje no se estima con datos incompletos.</div>`));
    }
    for (const n of [neo.mort, neo.hic]) {
      if (!n.applicable) continue;
      const field = n.kind === "mort" ? "neocosurMort" : "neocosurHic";
      out.push(calcBox(`${esc(n.title)} (se aplica con ${esc(n.rule)})`, "is-neocosur",
        n.result ? `<span class="status-pill status-hosp num">Score: ${esc(n.result)}</span>` : `<span class="status-pill status-na">Calcular en neocosur.org</span>`,
        `<div class="neo-inputs">${n.inputs.map((r) => `<div class="neo-input${r.value ? "" : " is-missing"}"><span class="derived-label">${esc(r.label)}</span><span class="derived-val">${esc(r.value || "Sin responder")}</span><span class="field-hint">${esc(r.from)}</span></div>`).join("")}</div>
         <div class="field-hint" style="margin-top:6px">${n.missing.length ? `Falta: ${n.missing.map(esc).join(", ")}. ` : "Datos completos. "}El modelo no está disponible para calcularlo acá: se copian estos valores en la página oficial (${esc(n.ref)}).</div>
         <div class="kaiser-official">
           <button class="btn btn-secondary btn-sm" type="button" data-neocosur-verify="${n.kind}">Calcular en neocosur.org</button>
           <div class="field"><label for="neo-${n.kind}">Score obtenido (0 a 1)</label><input class="input num" id="neo-${n.kind}" type="text" inputmode="decimal" data-afield="${field}" value="${esc(n.result)}" placeholder="Ej. 0,12" /></div>
         </div>`));
    }
    if (kaiser.applicable) {
      if (kaiser.ready) {
        const rows = Object.entries(kaiser.byExam).map(([exam, r]) => `
          <tr class="${exam === kaiser.examStatus ? "is-selected" : ""}"><td data-l="Examen clínico">${esc(exam)}</td><td class="num" data-l="Riesgo /1000">${String(r.posterior).replace(".", ",")}</td><td data-l="Conducta">${esc(r.action)}</td><td data-l="Controles">${esc(r.vitals)}</td></tr>`).join("");
        out.push(calcBox(`Calculadora Kaiser de sepsis precoz (≥ 35 sem) · ${esc(kaiser.versionLabel)}`,
          kaiser.severity === "danger" ? "is-danger" : kaiser.severity === "warn" ? "is-warn" : "",
          `<span class="status-pill ${kaiser.severity === "danger" ? "status-danger" : kaiser.severity === "warn" ? "status-warn" : "status-ok"} num">Al nacer ${String(kaiser.riskBirth).replace(".", ",")}/1000${kaiser.posterior !== null ? ` · Posterior ${String(kaiser.posterior).replace(".", ",")}/1000` : ""}</span>`,
          `<div style="font-size:14px;color:var(--navy);font-weight:500">Recomendación: ${esc(kaiser.recommendation)}</div>
           <div class="table-wrap" style="margin-top:8px"><table class="clinical-table kaiser-table stack-table"><thead><tr><th>Examen clínico</th><th>Riesgo /1000</th><th>Conducta</th><th>Controles</th></tr></thead><tbody>${rows}</tbody></table></div>
           <div class="field-hint" style="margin-top:6px">Datos tomados de la ficha: EG ${esc(ENG.fmtGa(p.gaWeeks, p.gaDays))} · T° materna ${esc(a.maternalMaxTemp)} °C · bolsa rota ${esc(a.rpoHours)} h · EGB ${esc(a.gbs)} · ${esc(a.maternalAbx)}. Incidencia ${String(kaiser.incidence).replace(".", ",")}/1.000 (Configuración). Fórmula verificada contra la calculadora oficial con 40 casos.</div>
           <div class="kaiser-official">
             <button class="btn btn-secondary btn-sm" type="button" data-kaiser-verify>Verificar en la calculadora oficial</button>
             <div class="field"><label for="k-off">Resultado oficial registrado (/1000)</label><input class="input num" id="k-off" type="number" step="0.01" data-afield="kaiserOfficial" value="${esc(a.kaiserOfficial || "")}" placeholder="Opcional" /></div>
           </div>`));
      } else {
        out.push(calcBox("Calculadora Kaiser de sepsis precoz (≥ 35 sem)", "", `<span class="status-pill status-warn">No calculable</span>`,
          `<div class="field-hint">Falta: ${kaiser.missing.map(esc).join(", ")}. No se asume ningún valor por defecto.</div>`));
      }
    }
    return out.length ? `<div style="display:grid;gap:12px;margin-top:16px">${out.join("")}</div>` : "";
  }

  // Indicaciones al final del ingreso: un modelo base (UCI / UTI / Básico) y complementos.
  function indicationProfileHtml(p, canEdit) {
    const tpls = (state.indicationTemplates || []).filter((t) => t.active !== false);
    const plan = ENG.resolveIndications(p, state.indicationTemplates);
    const on = canEdit && !p.admissionDraft.validated;
    const addonsChosen = p.admission.indicationAddons || [];
    const baseBtn = (t) => {
      const sel = plan.base && plan.base.id === t.id;
      return `<button class="yn-btn${sel ? " is-on" : ""}" type="button" data-ind-base="${esc(t.id)}" aria-pressed="${sel}" ${on ? "" : "disabled"}>${esc(t.name.replace(/^Modelo /, ""))}</button>${t.confirm ? ` <span class="badge-confirm">A confirmar</span>` : ""}`;
    };
    const addonBtn = (t) => {
      const sel = addonsChosen.includes(t.id);
      return `<button class="yn-btn${sel ? " is-on" : ""}" type="button" data-ind-addon="${esc(t.id)}" aria-pressed="${sel}" ${on ? "" : "disabled"}>+ ${esc(t.name)}</button>${t.confirm ? ` <span class="badge-confirm">A confirmar</span>` : ""}`;
    };
    const addonTpls = tpls.filter((t) => t.kind === "addon");
    const examples = [plan.base, ...addonTpls].filter((t) => t && t.example).map((t) => t.name);
    // «Respiratorio» se elige siempre (docs/13 PED-23). El bloque sale de la modalidad registrada o
    // del selector «Soporte a indicar» (D25), que solo arma el texto: no carga la cronología.
    const respAdd = plan.addons.find((t) => t.requires === "respSupport");
    const blocks = tpls.filter((t) => t.kind === "resp-block");
    const blockName = (b) => b.name.replace(/^Respiratorio · /, "");
    const autoBlock = blocks.find((b) => (b.modalities || []).includes(plan.modality));
    const respPicker = respAdd ? `
        <div class="ind-row" role="group" aria-label="Soporte a indicar">
          <label class="ind-label" for="ind-resp-block">Soporte a indicar</label>
          <select class="select" id="ind-resp-block" data-ind-resp-block ${on ? "" : "disabled"} style="max-width:340px">
            <option value="">${esc(autoBlock ? `Según la modalidad registrada (${blockName(autoBlock)})` : "Sin elegir (queda «_____» para completar)")}</option>
            ${blocks.map((b) => `<option value="${esc(b.id)}" ${p.admission.indicationRespBlock === b.id ? "selected" : ""}>${esc(blockName(b))}${b.confirm ? " · a confirmar" : ""}</option>`).join("")}
          </select>
        </div>` : "";
    const respNote = !respAdd
      ? (plan.respSupport ? "Tiene soporte respiratorio registrado: «Respiratorio» suma el bloque de la modalidad actual." : "«Respiratorio» se puede sumar aunque todavía no haya soporte registrado; el bloque se elige abajo.")
      : respAdd.block
        ? `«Respiratorio» suma el bloque «${blockName(tpls.find((t) => t.id === respAdd.block))}»${respAdd.chosenBlock ? " (elegido acá; la cronología respiratoria no cambia)" : " por la modalidad registrada"}.`
        : "Sin modalidad registrada ni elegida: «Respiratorio» deja la modalidad para completar.";
    return `
      <section class="ind-section" aria-labelledby="ind-title">
        <h3 class="modal-subtitle" id="ind-title">Indicaciones</h3>
        <div class="ind-row" role="group" aria-label="Modelo de indicaciones">
          <span class="ind-label">Modelo</span>
          ${tpls.filter((t) => t.kind === "base" && ENG.modelAllowed(t, p.sector)).map(baseBtn).join("")}
        </div>
        <div class="ind-row" role="group" aria-label="Complementos de indicaciones">
          <span class="ind-label">Sumar</span>
          ${addonTpls.map(addonBtn).join("")}
        </div>${respPicker}
        <p class="field-hint" id="ind-resp-why">${plan.base && plan.fromLevel ? `Modelo propuesto por el nivel actual (${esc(sectorName(p.sector))}); tocá otro para cambiarlo. ` : ""}${esc(respNote)}</p>
        ${examples.length ? `<p class="field-hint"><span class="badge-confirm">A confirmar · texto pendiente del servicio</span> Texto de ejemplo en: ${esc(examples.join(", "))}. Se edita en Configuración.</p>` : ""}
        <span class="field-hint">Arma la sección de indicaciones del borrador (editable): modelo y después los complementos.</span>
      </section>`;
  }

  // ===================== VIEW 3: INGRESO =====================
  function viewIngreso() {
    const p = activePatient();
    if (!p) return `<div class="empty-state"><strong>Sin paciente seleccionado</strong>Creá o elegí un paciente desde el padrón.</div>`;
    const r = activeRole();
    const canEdit = r.permissions.editClinical;
    const dis = canEdit ? "" : "disabled";
    const a = p.admission;
    const kaiser = ENG.calcKaiserFor(p);
    const diffs = ENG.computeDraftDiff(p, "admission");
    const hasPlaceholders = (p.admissionDraft.text || "").includes("_____");
    const admSigned = !!p.admissionDraft.validated;

    // Búsqueda sin distinguir mayúsculas ni tildes («reanimacion» encuentra «Reanimación»).
    const vf = fold(ui.ingresoVarFilter.trim());
    const showBlock = (keywords) => !vf || fold(keywords).includes(vf);

    const dxq = fold(ui.dxSearch.trim());
    const dxMatches = dxq.length > 0
      ? DATA.CIE10_CATALOG.filter((d) =>
          fold(`${d.code} ${d.label} ${d.snomed || ""} ${d.snomedTerm || ""}`).includes(dxq) &&
          !(a.diagnoses || []).includes(d.code)
        ).slice(0, 8)
      : [];

    return `
      <div class="page-header">
        <div>
          <p class="step-lead">Completá lo que sepas. Lo que quede vacío figura como «Sin responder» en el borrador; algunas preguntas aparecen solas según la respuesta anterior.</p>
        </div>
        <div class="page-actions">
          <input class="input" id="ingreso-var-filter" style="width:270px;max-width:100%" type="search" placeholder="Buscar variable (ej. Chagas, reanimación, DNI)" value="${esc(ui.ingresoVarFilter)}" />
        </div>
      </div>

      ${!canEdit ? `<div class="banner banner-info">Tu perfil actual (${esc(r.roleLabel)}) es de solo consulta. Cambiá de perfil en la esquina superior derecha para editar o firmar.</div>` : ""}

      <div class="legend-row" role="note">
        <span><span class="legend-dot is-core" aria-hidden="true"></span>Variable núcleo</span>
        <span><span class="badge-confirm">A confirmar</span> Variable propuesta: preguntar al servicio si la registra hoy</span>
        <span class="field-hint">Los campos vacíos quedan como «Sin responder». Nada se completa por defecto.</span>
      </div>

      ${SCHEMA.ADMISSION_SECTIONS.filter((sec) => showBlock(sectionKeywords(sec))).map((sec) => schemaSectionHtml(sec, p, canEdit, {
        kaiserApplicable: kaiser.applicable,
        forceOpen: !!vf,
        after: sec.after === "growth" ? growthTableHtml(p) : sec.after === "embarazo" ? embarazoReadoutHtml(p) : sec.after === "parto" ? partoReadoutHtml(p) : sec.after === "calculators" ? calculatorsHtml(p) : ""
      })).join("")}

      ${showBlock("diagnosticos cie10 snomed catalogo ingreso") ? `
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Diagnósticos de ingreso (SNOMED CT · CIE-10)</h2>
            <p class="panel-sub">Cada diagnóstico lleva su concepto clínico SNOMED CT (obligatorio) y, si corresponde, su código CIE-10</p>
          </div>
        </div>
        <div class="panel-body">
          <div class="combo-wrap">
            <label for="dx-search-input" class="field-hint" style="display:block;margin-bottom:5px">Buscar por código CIE-10, código SNOMED CT o descripción (ej. P22, 46775006, sepsis, ductus)</label>
            <input class="input" id="dx-search-input" type="search" placeholder="Escribí para buscar en el catálogo..." value="${esc(ui.dxSearch)}" ${dis} />
            ${dxMatches.length ? `
              <div class="combo-menu" role="listbox" aria-label="Resultados del catálogo">
                ${dxMatches.map((d) => `
                  <button class="combo-option" type="button" data-add-dx="${esc(d.code)}">
                    <span class="mono" style="font-weight:600;color:var(--teal-dark)">${esc(d.code)}</span>
                    <span>${esc(d.label)}<span class="field-hint" style="display:block">SNOMED CT ${d.snomed ? `${esc(d.snomed)} · ${esc(d.snomedTerm)}` : "sin equivalente 1:1: se elige a mano"}</span></span>
                  </button>
                `).join("")}
              </div>
            ` : ""}
          </div>
          <div class="dx-list">
            ${(a.diagnoses || []).length ? a.diagnoses.map((code, i) => {
              const d = ENG.dxInfo(p, code);
              const fromCatalog = !d.custom && (DATA.CIE10_CATALOG.find((x) => x.code === code) || {}).snomed;
              return `
              <div class="dx-row${d.snomed ? "" : " is-missing"}">
                <span class="dx-rank">${i === 0 ? "Principal" : i + 1}</span>
                <span class="dx-name">${esc(d.label)}</span>
                <span class="dx-code"><span class="field-hint">SNOMED CT</span> ${fromCatalog || d.custom
                  ? `<span class="mono" title="${esc(d.snomedTerm || d.label)}">${esc(d.snomed)}</span>`
                  : `<input class="input mono dx-sct-input" type="text" inputmode="numeric" placeholder="Obligatorio" aria-label="Código SNOMED CT para ${esc(d.label)}" data-dx-snomed="${esc(code)}" value="${esc(d.snomed)}" ${dis} />`}</span>
                <span class="dx-code"><span class="field-hint">CIE-10</span> <span class="mono">${esc(d.cie || "—")}</span></span>
                ${canEdit ? `<button class="icon-btn" type="button" data-rem-dx="${esc(code)}" aria-label="Quitar ${esc(d.label)}">×</button>` : ""}
              </div>`;
            }).join("") : `<span class="field-hint">Sin diagnósticos seleccionados.</span>`}
          </div>
          ${ENG.dxMissingSnomed(p).length ? `<div class="banner banner-warn" style="margin-top:10px"><div>Falta el código SNOMED CT de ${ENG.dxMissingSnomed(p).length} diagnóstico(s): sin él no se puede validar el ingreso.</div></div>` : ""}
          ${canEdit && !p.admissionDraft.validated ? `
          <details class="dx-custom">
            <summary>¿No está en el catálogo? Agregar un concepto SNOMED CT sin CIE-10</summary>
            <div class="dx-custom-row">
              <div class="field"><label for="dx-sct-code">Código SNOMED CT</label><input class="input mono" id="dx-sct-code" type="text" inputmode="numeric" placeholder="Ej. 46775006" /></div>
              <div class="field"><label for="dx-sct-term">Descripción</label><input class="input" id="dx-sct-term" type="text" placeholder="Ej. Síndrome de dificultad respiratoria neonatal" /></div>
              <button class="btn btn-secondary" type="button" id="btn-add-sct">Agregar diagnóstico</button>
            </div>
          </details>` : ""}
          <p class="field-hint" style="margin:10px 0 0">SNOMED CT es <strong>obligatorio</strong> y CIE-10 es opcional. Códigos del catálogo verificados en la edición internacional 2026-07-01. Producción: edición en español y mapa oficial CIE-10 ↔ SNOMED CT.</p>
        </div>
      </section>
      ` : ""}

      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Generador determinístico de borrador de ingreso y firma médica</h2>
            <p class="panel-sub">Nunca inventa normalidad; conserva ediciones humanas y avisa si cambiás datos estructurados después de generar</p>
          </div>
          <div class="page-actions">
            ${canEdit && !admSigned ? `<button class="btn btn-secondary" type="button" id="btn-gen-adm-draft" ${ui.draftLoading === "admission" ? "disabled" : ""}>${ui.draftLoading === "admission" ? '<span class="spinner" aria-hidden="true"></span>Generando...' : "Generar borrador"}</button>` : ""}
            <button class="btn btn-secondary" type="button" id="btn-preview-adm-pdf" ${ui.draftLoading === "admission" ? "disabled" : ""}>Vista impresión</button>
            <button class="btn btn-secondary" type="button" id="btn-dl-adm" ${ui.draftLoading === "admission" || !p.admissionDraft.text ? "disabled" : ""}>Descargar ingreso</button>
            ${admSigned
              ? amendButtonHtml("admission", r)
              : `<button class="btn btn-primary" type="button" id="btn-sign-adm" ${!r.permissions.signDraft || ui.draftLoading === "admission" ? "disabled" : ""}>Validar ingreso</button>`}
          </div>
        </div>
        <div class="panel-body">
          ${diffs.length ? `
            <div class="banner banner-warn">
              <div>
                <strong>${admSigned ? "El ingreso firmado no refleja los datos actuales de la ficha." : "Borrador desfasado respecto a los datos de la ficha."}</strong>
                Cambió: ${diffs.map((d) => `${esc(d.label)} (${esc(d.prev)} → ${esc(d.curr)})`).join(" · ")}.
                ${admSigned ? "El documento firmado no se modifica: creá una enmienda para incorporar los cambios." : ""}
              </div>
              ${canEdit && !admSigned ? `<button class="btn btn-secondary btn-sm" type="button" id="btn-regen-adm-draft" ${ui.draftLoading === "admission" ? "disabled" : ""}>Regenerar borrador</button>` : ""}
            </div>
          ` : ""}

          ${!r.permissions.signDraft ? `
            <div class="banner banner-info">Tu rol actual (${esc(r.roleLabel)}) puede cargar datos y borradores, pero la firma/validación de ingreso está reservada a Medicina / Jefatura.</div>
          ` : ""}

          ${admSigned ? `
            <div class="banner banner-ok"><div>Ingreso validado por <strong>${esc(p.admissionDraft.validatedBy)}</strong> el <span class="mono">${esc(ENG.fmtDate(p.admissionDraft.validatedAt))}</span>. Documento de solo lectura.</div></div>
          ` : ""}

          ${indicationProfileHtml(p, canEdit)}

          ${draftVersionsHtml("admission", p.admissionDraft)}

          ${hasPlaceholders && !admSigned ? `
            <div class="banner banner-warn"><div>Quedan campos pendientes (<span class="mono">_____</span>) en el examen físico o en las indicaciones. Completalos o borrá las líneas que no correspondan antes de validar el ingreso.</div></div>
          ` : ""}

          <div class="draft-sheet">
            <div class="draft-sheet-head">
              <strong>Documento de ingreso · ${esc(p.fullName)} (${esc(p.id)})</strong>
              <span>${ui.draftLoading === "admission" ? "Consolidando datos..." : p.admissionDraft.validated ? "Firmado" : "Borrador editable"}</span>
            </div>
            ${ui.draftLoading === "admission" ? `
              <div class="skeleton-wrap" aria-live="polite">
                <div style="display:flex;align-items:center;gap:10px;color:var(--teal-dark);font-size:14px;font-weight:600;margin-bottom:6px">
                  <span class="spinner" aria-hidden="true"></span>
                  Consolidando antecedentes maternos, Fenton e Intergrowth, calculadoras y diagnósticos CIE-10 · SNOMED CT...
                </div>
                <div class="skeleton-line" style="width:55%"></div>
                <div class="skeleton-line" style="width:92%"></div>
                <div class="skeleton-line" style="width:84%"></div>
                <div class="skeleton-line" style="width:76%"></div>
                <div class="skeleton-line" style="width:88%"></div>
                <div class="skeleton-line" style="width:62%"></div>
              </div>
            ` : admSigned ? `<div class="docv docv-inline">${DOCV.toHtml(p.admissionDraft.text)}</div>` : `
              <textarea class="draft-textarea" id="adm-draft-text" placeholder="Hacé clic en «Generar borrador» para construir el ingreso a partir de los datos estructurados..." ${dis}>${esc(p.admissionDraft.text || "")}</textarea>
            `}
            <div class="draft-sheet-foot">
              <span>${admSigned ? "Documento firmado: cualquier cambio requiere una enmienda con motivo." : "El texto editado se conserva automáticamente."}</span>
              <span>Validación humana obligatoria (sin IA).</span>
            </div>
          </div>
        </div>
      </section>
      ${sheetPanelHtml(p)}
    `;
  }

  // ===================== CRONOLOGÍAS Y TABLAS SERIADAS (timelines.js) =====================
  // Un solo componente para las 7 cronologías: tabla legible + editor con alta, edición y baja.
  function stripHtml(items) {
    return `<div class="derived-strip">${items.map(([l, v]) => `<div class="derived-item"><span class="derived-label">${esc(l)}</span><span class="derived-val">${esc(v)}</span></div>`).join("")}</div>`;
  }

  function timelineDerivedHtml(kind, p) {
    if (kind === "resp") {
      const r = ENG.deriveRespiratory(p);
      return stripHtml([
        [isActive(p) ? "Soporte actual" : "Soporte al egreso", respCurrent(p) || "Sin registro"],
        ["Oxígeno", `${r.totals.o2} d`], ["CPAP", `${r.totals.cpap} d`], ["VNI", `${r.totals.vni} d`],
        ["VMC", `${r.totals.vmc} d`], ["VAFO", `${r.totals.vafo} d`], ["iNO", `${r.totals.ino} d`], ["Cánula bajo / alto flujo", `${r.totals.cn} / ${r.totals.cnaf} d`],
        ["FiO₂ máx. 24 h", r.maxFio224 ? `${r.maxFio224}%` : "Sin dato"], ["O₂ al día 28", r.o2Day28], ["O₂ a las 36 sem", r.o2At36w],
        ["DBP Jensen (calculada)", r.jensen], ["DBP Bancalari (calculada)", r.bancalari]
      ]);
    }
    if (kind === "nutr") {
      const n = ENG.deriveNutrition(p);
      return stripHtml([
        ["Días de parenteral", `${n.nptDays} d`], ["Inicio enteral", n.enteralStartDay !== null ? `día ${n.enteralStartDay}` : "Sin dato"],
        ["Inició con leche materna", n.startedHumanMilk === null ? "Sin dato" : n.startedHumanMilk ? "Sí" : "No"],
        ["100 cc/kg/día", n.day100cc !== null ? `día ${n.day100cc}` : "Aún no"], ["Fortificación", n.fortificationDay !== null ? `día ${n.fortificationDay}` : "No"],
        ["Probióticos", n.probioticsDay !== null ? `día ${n.probioticsDay}` : "Sin registro"]
      ]);
    }
    if (kind === "cath") {
      const c = ENG.deriveCatheters(p);
      return stripHtml([["Días-catéter", `${c.totalDays} d`], ["CVU", `${c.byType.CVU} d`], ["CAU", `${c.byType.CAU} d`], ["PICC", `${c.byType.PICC} d`], ["CVC", `${c.byType.CVC} d`]]);
    }
    if (kind === "rop") return stripHtml([["Peor resultado", ENG.deriveRopWorst(p).summary]]);
    if (kind === "iaas") {
      const eps = p.hosp.iaasEpisodes || [];
      return stripHtml([["Episodios", String(eps.length)], ["Sepsis tardía", eps.some((e) => e.syndrome === "Sepsis") ? "Sí" : "No"],
        ["Asociadas a catéter", String(eps.filter((e) => e.catheterRelated === "Sí").length)]]);
    }
    if (kind === "tx") return stripHtml([["Transfusiones", String((p.hosp.transfusions || []).length)]]);
    if (kind === "surg") return stripHtml([["Cirugías", String((p.hosp.surgeries || []).length)]]);
    return "";
  }

  function tlSortKey(r) {
    const d = r.day !== undefined ? r.day : r.insertDay;
    return (d === "" || d === undefined ? 1e9 : Number(d)) + (r.time ? Number(r.time.replace(":", "")) / 1e5 : 0);
  }

  function timelineHtml(kind, p) {
    const cfg = TL.TIMELINES[kind];
    const canEdit = activeRole().permissions.editClinical;
    // Los diagnósticos por sistema comparten un registro: cada pestaña ve solo los de su sistema.
    const own = tlRecords(p, cfg);
    const list = [...own].sort((a, b) => tlSortKey(a) - tlSortKey(b));
    const issues = cfg.issues ? cfg.issues(own, p) : [];
    const taken = new Set(own.map((r) => fold(r.dx || "")));
    const suggestions = canEdit && cfg.suggestions ? cfg.suggestions.filter((sg) => !taken.has(fold(sg))) : [];
    const withIssue = new Set(issues.map((i) => i[0]));
    const complete = cfg.coverage && p.hosp[cfg.coverage] === "completa";
    const cov = cfg.coverage ? `
      <div class="coverage-toggle" role="group" aria-label="Cobertura de la cronología">
        <button class="coverage-btn ${!complete ? "active-incomp" : ""}" type="button" data-set-cov="${cfg.coverage}" data-cov-val="incompleta" ${canEdit ? "" : "disabled"}>Incompleta</button>
        <button class="coverage-btn ${complete ? "active-comp" : ""}" type="button" data-set-cov="${cfg.coverage}" data-cov-val="completa" ${canEdit ? "" : "disabled"}>Completa al corte</button>
      </div>` : "";
    return `
      <section class="panel tl-panel" id="tl-${kind}">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${esc(cfg.title)} <span class="tl-count num">${list.length}</span></h2>
            <p class="panel-sub">${esc(cfg.sub)}</p>
          </div>
          <div class="page-actions">
            ${cov}
            ${canEdit ? `<button class="btn btn-primary btn-sm" type="button" data-tl-add="${kind}">${esc(cfg.addLabel)}</button>` : ""}
          </div>
        </div>
        <div class="panel-body">
          ${cfg.coverage && !complete ? `<div class="banner banner-warn"><div>Cronología <strong>incompleta</strong>: no se deduce un «No» que podría ser falso y cuenta como deuda de registro en Estadísticas hasta que confirmes el corte.</div></div>` : ""}
          ${issues.length ? `
            <div class="banner banner-danger tl-issues" role="alert">
              <div><strong>${complete ? "La cronología está marcada completa pero tiene problemas:" : "Revisá estos registros:"}</strong>
                <ul>${issues.map(([id, text]) => `<li>${esc(text)} ${canEdit ? `<button class="link-btn" type="button" data-tl-edit="${kind}" data-tl-id="${esc(id)}">Ir al ${esc(cfg.item)}</button>` : ""}</li>`).join("")}</ul>
              </div>
            </div>` : ""}
          ${cfg.legacyNote && cfg.legacyNote(p) ? `<div class="banner banner-info"><div>${esc(cfg.legacyNote(p))}</div></div>` : ""}
          ${timelineDerivedHtml(kind, p)}
          ${suggestions.length ? `
            <div class="dx-suggest" role="group" aria-label="Sugerencias de diagnóstico">
              <span class="field-hint">Sugerencias (abren el formulario; no se agregan solas):</span>
              ${suggestions.map((sg) => `<button class="chip" type="button" data-tl-add="${kind}" data-tl-preset="${esc(sg)}">${esc(sg)}</button>`).join("")}
            </div>` : ""}
          ${list.length ? `
            <div class="table-wrap">
              <table class="clinical-table tl-table">
                <thead><tr>${cfg.columns.map(([h]) => `<th>${esc(h)}</th>`).join("")}<th><span class="sr-only">Acciones</span></th></tr></thead>
                <tbody>
                  ${list.map((r) => `
                    <tr class="${withIssue.has(r.id) ? "has-issue" : ""}">
                      ${cfg.columns.map(([h, fn], i) => `<td data-l="${esc(h)}"${i === 0 ? ' class="mono"' : ""}>${esc(fn(r, p))}</td>`).join("")}
                      <td class="tl-actions">${canEdit ? `<button class="btn btn-ghost btn-sm" type="button" data-tl-edit="${kind}" data-tl-id="${esc(r.id)}">Editar</button>` : ""}</td>
                    </tr>`).join("")}
                </tbody>
              </table>
            </div>` : `<div class="empty-state"><strong>Sin registros</strong>${canEdit ? `Usá «${esc(cfg.addLabel)}» para cargar el primero.` : ""}</div>`}
        </div>
      </section>`;
  }

  // ---- Editor de un registro (modal). El borrador vive en ui.tlEdit hasta guardar. ----
  function optionTriples(opts) {
    return (opts || []).map((o) => (Array.isArray(o) ? [o[0], o[1], o[2] || ""] : [o, o, ""]));
  }

  function tlRecords(p, cfg) {
    const all = p.hosp[cfg.list] || [];
    return cfg.system ? all.filter((r) => r.system === cfg.system) : all;
  }

  // Qué registro es, en palabras, para la auditoría.
  function tlAuditDetail(cfg, rec) {
    if (cfg.system) return `${cfg.system} · ${rec.dx || "sin diagnóstico"}${rec.cie ? ` (CIE-10 ${rec.cie})` : " (texto libre)"} · día ${rec.day}`;
    const day = rec.day !== undefined ? rec.day : rec.insertDay;
    return `${cfg.item} ${day === "" || day === undefined ? "sin fecha" : `del día ${day}`}${rec.alteration ? ` · ${rec.alteration}` : ""}`;
  }

  function dxHintText(v) {
    if (!String(v || "").trim()) return "Del catálogo toma CIE-10 y SNOMED CT; si no está, se guarda como texto libre.";
    const m = TL.catalogMatch(v);
    return m ? `Del catálogo: CIE-10 ${m.code}${m.snomed ? ` · SNOMED CT ${m.snomed}` : ""}` : "No está en el catálogo: se guarda como texto libre, sin código.";
  }

  // La fecha es obligatoria en registros nuevos; un evento migrado de una pregunta vieja puede
  // seguir sin fecha (D15): no se obliga a inventarla al editarlo.
  const tlRequired = (f, rec) => !!f.required && !(f.legacyOptional && rec.migrated);

  function tlFieldHtml(f, rec) {
    const v = rec[f.key] === undefined || rec[f.key] === null ? "" : rec[f.key];
    const id = `tlf-${f.key}`;
    let control;
    if (f.type === "tiles") {
      // Opciones discontinuadas: solo aparecen si el registro ya las tiene cargadas.
      const tileOpts = (f.options || []).filter((o) => !(Array.isArray(o) && o[3] === "legacy") || String(v) === String(o[0]));
      control = `<div class="tiles" role="radiogroup" aria-labelledby="${id}-lab">${optionTriples(tileOpts).map(([val, code, label]) => `
        <button class="tile${String(v) === String(val) ? " is-on" : ""}" type="button" role="radio" aria-checked="${String(v) === String(val)}" data-tlf-tile="${f.key}" data-val="${esc(val)}">
          <strong>${esc(code)}</strong><span>${esc(label)}</span>
        </button>`).join("")}</div>`;
    } else if (f.type === "dx") {
      // Catálogo como lista desplegable del campo; lo que no coincida queda como texto libre (D10).
      control = `<input class="input" id="${id}" type="text" list="${id}-list" autocomplete="off" data-tlf="${f.key}" value="${esc(v)}" placeholder="Escribí para buscar en el catálogo o cargá texto libre" aria-describedby="${id}-hint" />
        <datalist id="${id}-list">${DATA.CIE10_CATALOG.map((d) => `<option value="${esc(d.label)}" label="${esc(d.code)}"></option>`).join("")}</datalist>
        <span class="field-hint" id="${id}-hint" aria-live="polite">${esc(dxHintText(v))}</span>`;
    } else if (f.type === "select") {
      const opts = optionTriples(f.options);
      if (v !== "" && !opts.some(([val]) => String(val) === String(v))) opts.push([v, `${v} (valor cargado)`, ""]);
      control = `<select class="select" id="${id}" data-tlf="${f.key}"><option value="">Sin consignar</option>${opts.map(([val, lab]) => `<option value="${esc(val)}" ${String(val) === String(v) ? "selected" : ""}>${esc(lab)}</option>`).join("")}</select>`;
    } else {
      const type = ["number", "date", "time"].includes(f.type) ? f.type : "text";
      const attrs = [f.min !== undefined ? `min="${f.min}"` : "", f.max !== undefined ? `max="${f.max}"` : "", f.step ? `step="${f.step}"` : ""].join(" ");
      control = `<input class="input${f.type === "number" ? " num" : ""}" id="${id}" type="${type}" data-tlf="${f.key}" value="${esc(v)}" ${attrs} />`;
    }
    return `<div class="field${f.wide || f.type === "tiles" ? " field-wide" : ""}"><label for="${id}" id="${id}-lab">${esc(f.label)}${tlRequired(f, rec) ? ' <span class="req" aria-label="obligatorio">*</span>' : ""}</label>${control}</div>`;
  }

  function openTimelineEditor(kind, id, preset) {
    const p = activePatient();
    const cfg = TL.TIMELINES[kind];
    const existing = id ? (p.hosp[cfg.list] || []).find((r) => r.id === id) : null;
    const today = p.dischargeDate && p.dischargeDate < ENG.todayFor(p) ? p.dischargeDate : ENG.todayFor(p);
    const fresh = kind === "resp" ? { date: today, precision: "Solo fecha", event: (p.hosp.respEvents || []).length ? "" : "Inicio de soporte" }
      : kind === "cath" ? { insertDate: today } : cfg.system ? { date: today, system: cfg.system, dx: preset || "" } : { date: today };
    ui.tlEdit = { kind, id: existing ? id : null, rec: existing ? JSON.parse(JSON.stringify(existing)) : fresh, confirmDelete: false, error: "" };
    renderTimelineEditor();
  }

  const DELETE_REASONS = ["Error de carga", "Error de tipeo", "Era de otro paciente", "Otro"];

  function renderTimelineEditor(focusId) {
    const { kind, id, rec, confirmDelete, error } = ui.tlEdit;
    const cfg = TL.TIMELINES[kind];
    const fields = cfg.fields.filter((f) => !f.showIf || f.showIf(rec));
    openModal(
      cfg.system ? `${id ? "Editar" : "Agregar"} diagnóstico · ${cfg.system}` : `${id ? "Editar" : "Agregar"} ${cfg.item} · ${cfg.title.split(" · ")[0].toLowerCase()}`,
      `${error ? `<div class="banner banner-danger" role="alert"><div>${esc(error)}</div></div>` : ""}
       <div class="form-grid tl-form">${fields.map((f) => tlFieldHtml(f, rec)).join("")}</div>
       ${confirmDelete ? `<div class="tl-reason"><div class="field"><label for="tl-del-reason">¿Por qué se elimina? <span class="req" aria-label="obligatorio">*</span></label>
         <select class="select" id="tl-del-reason"><option value="">Elegir motivo</option>${DELETE_REASONS.map((x) => `<option>${esc(x)}</option>`).join("")}</select></div>
         <div class="field"><label for="tl-del-note">Detalle</label><input class="input" id="tl-del-note" placeholder="Opcional; obligatorio si el motivo es «Otro»" /></div></div>` : ""}`,
      `${id ? `<button class="btn ${confirmDelete ? "btn-danger" : "btn-ghost"} tl-delete" type="button" id="tl-delete">${confirmDelete ? "Confirmar eliminación" : "Eliminar"}</button>` : ""}
       <button class="btn btn-secondary" type="button" data-close-modal>Cancelar</button>
       <button class="btn btn-primary" type="button" id="tl-save">Guardar</button>`
    );
    const el = focusId && document.getElementById(focusId);
    if (el) el.focus();
  }

  function saveTimelineRecord() {
    const p = activePatient();
    const { kind, id, rec } = ui.tlEdit;
    const cfg = TL.TIMELINES[kind];
    const visible = cfg.fields.filter((f) => !f.showIf || f.showIf(rec));
    visible.filter((f) => typeof rec[f.key] === "string").forEach((f) => { rec[f.key] = rec[f.key].trim(); });
    const missing = visible.filter((f) => tlRequired(f, rec) && (rec[f.key] === "" || rec[f.key] === undefined));
    if (missing.length) {
      ui.tlEdit.error = `Falta completar: ${missing.map((f) => f.label).join(", ")}.`;
      renderTimelineEditor(`tlf-${missing[0].key}`);
      return;
    }
    const invalid = cfg.validate && cfg.validate(rec, p, p.hosp[cfg.list] || []);
    if (invalid) { ui.tlEdit.error = invalid; renderTimelineEditor(); return; }
    // Lo que quedó oculto por una respuesta no se guarda (cero datos huérfanos) y queda en la auditoría.
    const pruned = cfg.fields.filter((f) => f.showIf && !f.showIf(rec) && rec[f.key] !== "" && rec[f.key] !== undefined && rec[f.key] !== null)
      .map((f) => `${f.label} (${rec[f.key]})`);
    cfg.fields.filter((f) => f.showIf && !f.showIf(rec)).forEach((f) => { rec[f.key] = ""; });
    cfg.normalize(rec, p);
    const arr = p.hosp[cfg.list] || (p.hosp[cfg.list] = []);
    if (id) arr[arr.findIndex((r) => r.id === id)] = rec;
    else { rec.id = `${kind}-${Date.now()}`; arr.push(rec); }
    saveState();
    logAudit(`${id ? "Edición" : "Alta"} en ${cfg.title}`, `${p.id} (${p.fullName})`, tlAuditDetail(cfg, rec) + (pruned.length ? ` · Descartado: ${pruned.join("; ")}` : ""));
    pruneAfterTimelineChange(p, cfg);
    ui.tlEdit = null;
    closeModal();
    toast(`${cfg.item.charAt(0).toUpperCase() + cfg.item.slice(1)} guardado; totales recalculados.`);
    render();
  }

  // Preguntas que dependen de una cronología (p. ej. hidrocefalia, con al menos un estudio): si la
  // cronología cambia y la rama se cierra, la respuesta se descarta con auditoría (D20).
  function pruneAfterTimelineChange(p, cfg) {
    const discarded = SCHEMA.discardClosedBranches(p);
    if (discarded.length) {
      saveState();
      logAudit("Descarte de rama por cambio de cronología", `${p.id} (${p.fullName})`, `${cfg.title} · Subcampos descartados: ${discarded.map((d) => `${d.label} (${d.value})`).join("; ")}`);
    }
  }

  function deleteTimelineRecord() {
    if (!ui.tlEdit.confirmDelete) { ui.tlEdit.confirmDelete = true; ui.tlEdit.error = ""; renderTimelineEditor("tl-del-reason"); return; }
    const reason = document.getElementById("tl-del-reason")?.value || "";
    const note = (document.getElementById("tl-del-note")?.value || "").trim();
    if (!reason || (reason === "Otro" && !note)) {
      toast(reason ? "Contá el motivo en el detalle." : "Elegí el motivo para poder eliminar.");
      document.getElementById(reason ? "tl-del-note" : "tl-del-reason")?.focus();
      return;
    }
    const p = activePatient();
    const { kind, id } = ui.tlEdit;
    const cfg = TL.TIMELINES[kind];
    const rec = (p.hosp[cfg.list] || []).find((r) => r.id === id);
    p.hosp[cfg.list] = (p.hosp[cfg.list] || []).filter((r) => r.id !== id);
    saveState();
    logAudit(`Baja en ${cfg.title}`, `${p.id} (${p.fullName})`, `${rec ? tlAuditDetail(cfg, rec) : cfg.item} · eliminado · Motivo: ${reason}${note ? ` (${note})` : ""}`);
    pruneAfterTimelineChange(p, cfg);
    ui.tlEdit = null;
    closeModal();
    toast(`${cfg.item.charAt(0).toUpperCase() + cfg.item.slice(1)} eliminado.`);
    render();
  }

  // ---- Tablas de controles seriados (evaluación nutricional y exámenes quincenales) ----
  function seriesHtml(which, p) {
    const cfg = which === "growth" ? TL.GROWTH : TL.LABS;
    const canEdit = activeRole().permissions.editClinical;
    const data = p.hosp[cfg.store] || {};
    const stay = ENG.getPatientStayDays(p);
    const growth = which === "growth";
    // Los controles de otra fecha se intercalan con los fijos según el día de vida (docs/15 PED-52).
    const free = growth ? (p.hosp.weightControls || []).filter((c) => c.date).map((c) => ({ id: `libre-${c.id}`, free: c, at: TL.dayOf(p, c.date) })) : [];
    const rows = cfg.rows.map((r) => Object.assign({}, r, { t: r.target(p) })).filter((r) => r.t !== null)
      .map((r) => Object.assign(r, { at: growth && (data[r.id] || {}).date ? TL.dayOf(p, data[r.id].date) : r.t })).concat(free);
    if (growth) rows.sort((a, b) => a.at - b.at);
    const vel = growth ? TL.growthVelocities(p, true) : {};
    const calcCells = (v) => ["gkgd", "gweek", "lweek", "hcweek"].map((k) => `<td class="num calc">${v[k] ?? "—"}</td>`).join("");
    const dis = canEdit ? "" : "disabled";
    const outOfWindow = [];
    const body = rows.map((r) => {
      if (r.free) {
        const c = r.free;
        const seen = (v) => (v === "" || v === undefined || v === null ? "—" : Number(v).toLocaleString("es-AR"));
        const shown = { weight: seen(c.weight), length: seen(c.length), hc: seen(c.hc) };
        return `
        <tr class="is-free">
          <th scope="row"><span>Día ${esc(r.at)}</span>${c.note ? `<span class="field-hint free-note">${esc(c.note)}</span>` : ""}</th>
          <td><span class="free-date">${esc(ENG.fmtDate(c.date))}${canEdit ? `<button class="link-btn" type="button" data-tl-edit="weight" data-tl-id="${esc(c.id)}" aria-label="Editar el control del ${esc(ENG.fmtDate(c.date))}">Editar</button>` : ""}</span></td>
          ${cfg.inputs.map(([key]) => `<td class="num">${shown[key] ?? ""}</td>`).join("")}
          ${calcCells(vel[r.id] || {})}
        </tr>`;
      }
      const c = data[r.id] || {};
      const future = r.t > stay && !c.date;
      let warn = "";
      if (cfg.window && c.date) {
        const delta = TL.dayOf(p, c.date) - r.t;
        if (Math.abs(delta) > cfg.window) {
          warn = `Tomado el día ${TL.dayOf(p, c.date)}: fuera de la ventana ± ${cfg.window} días`;
          outOfWindow.push(r.label);
        }
      }
      const v = vel[r.id] || {};
      const cell = (key) => `<td><input class="input input-cell num" type="number" step="any" aria-label="${esc(r.label)} · ${esc(cfg.inputs.find((i) => i[0] === key)[1])}" data-series="${which}" data-row="${r.id}" data-key="${key}" value="${esc(c[key] ?? "")}" ${dis} /></td>`;
      return `
        <tr class="${future ? "is-future" : ""}${warn ? " has-issue" : ""}">
          <th scope="row"><span>${esc(r.label)}</span><span class="field-hint">esperado ${esc(ENG.fmtDate(TL.isoOf(p, r.t)))}</span></th>
          <td><input class="input input-cell" type="date" aria-label="${esc(r.label)} · fecha" data-series="${which}" data-row="${r.id}" data-key="date" value="${esc(c.date || "")}" ${dis} />${warn ? `<span class="cell-warn">${esc(warn)}</span>` : ""}</td>
          ${cfg.inputs.map(([key]) => cell(key)).join("")}
          ${cfg.note ? `<td><input class="input input-cell input-note" type="text" aria-label="${esc(r.label)} · observaciones" data-series="${which}" data-row="${r.id}" data-key="note" value="${esc(c.note || "")}" ${dis} /></td>` : ""}
          ${growth ? calcCells(v) : ""}
        </tr>`;
    }).join("");
    const head = `<tr><th>Control</th><th>Fecha</th>${cfg.inputs.map(([, l, u]) => `<th>${esc(l)}${u ? `<span class="th-unit">${esc(u)}</span>` : ""}</th>`).join("")}${cfg.note ? "<th>Observaciones</th>" : ""}${which === "growth" ? `<th class="calc">Ganancia<span class="th-unit">g/kg/día</span></th><th class="calc">Ganancia<span class="th-unit">g/semana</span></th><th class="calc">Talla<span class="th-unit">cm/semana</span></th><th class="calc">CC<span class="th-unit">cm/semana</span></th>` : ""}</tr>`;
    return `
      <section class="panel" id="series-${which}">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">${which === "growth" ? "Evaluación nutricional seriada" : "Exámenes quincenales del prematuro"}</h2>
            <p class="panel-sub">${which === "growth"
              ? "Los 5 controles fijos y los de cualquier otra fecha, en orden. Los z-score se copian de la calculadora Fenton; las velocidades (columnas sombreadas) se calculan contra el control anterior o el nacimiento"
              : `Cada control tiene su día esperado con margen de ± ${cfg.window} días; fuera de la ventana el dato vale pero no es comparable`}</p>
          </div>
          ${growth && canEdit ? `<button class="btn btn-secondary btn-sm" type="button" data-tl-add="weight">Agregar control con otra fecha</button>` : ""}
        </div>
        <div class="panel-body tight">
          ${outOfWindow.length ? `<div class="banner banner-warn"><div>Fuera de la ventana: ${esc(outOfWindow.join(", "))}.</div></div>` : ""}
          <div class="table-wrap series-wrap"><table class="clinical-table series-table"><thead>${head}</thead><tbody>${body}</tbody></table></div>
        </div>
      </section>`;
  }

  // Panel de una pestaña: cronología o tabla seriada.
  function hospPanelHtml(id, p) {
    if (id === "curves") return growthCurvesHtml(p);
    if (id === "workweight") return workWeightPanelHtml(p);
    return id === "growth" || id === "labs" ? seriesHtml(id, p) : timelineHtml(id, p);
  }

  // Curvas de crecimiento (docs/14 PED-37), debajo de los controles.
  function growthCurvesHtml(p) {
    const charts = Object.keys(GROWTH.METRICS).map((m) => [GROWTH.METRICS[m], GROWTH.chartSvg(p, m)]);
    const hidden = charts.reduce((n, [, c]) => Math.max(n, c.hidden), 0);
    const why = p.sex !== "F" && p.sex !== "M" ? "La referencia necesita sexo femenino o masculino: se muestran solo los controles." : "";
    return `
      <section class="panel" id="growth-curves">
        <div class="panel-head">
          <div><h2 class="panel-title">Curvas de crecimiento</h2>
          <p class="panel-sub">Fenton según EG corregida, 22 a 42 semanas. Cada punto es un control cargado; tocalo para ver el dato</p></div>
          <div class="page-actions"><button class="btn btn-secondary btn-sm" type="button" id="btn-dl-nutrition">Descargar resumen nutricional</button></div>
        </div>
        <div class="panel-body">
          <div class="banner banner-warn"><div><strong>Curvas aproximadas: no usar para decidir.</strong> En el sistema final van los coeficientes oficiales de Fenton.</div></div>
          ${why ? `<p class="field-hint">${esc(why)}</p>` : ""}
          <div class="gc-grid-3">${charts.map(([m, c]) => `<figure class="gc-fig"><figcaption>${esc(m.label)} <span>${esc(m.unit)}</span></figcaption>${c.svg || `<p class="empty-state">Sin controles.</p>`}${c.shown ? "" : `<p class="field-hint">Todavía sin controles de ${esc(m.label.toLowerCase())}.</p>`}</figure>`).join("")}</div>
          <p class="gc-readout" id="gc-readout" aria-live="polite">Líneas finas: P10 y P90.${hidden ? ` ${hidden} control(es) fuera de las 22 a 42 semanas no se dibujan.` : ""}</p>
        </div>
      </section>`;
  }

  // ===================== HOSPITALIZACIÓN Y EPICRISIS (docs/08 §3) =====================
  // Una pestaña por sistema. «panels» son las cronologías del sistema; «panelWhen» la pregunta
  // que las habilita (como en la referencia: con «Sí» aparece el registro de episodios).
  const HE_TABS = [
    { id: "resumen", label: "Resumen" },
    { id: "respiratorio", label: "Respiratorio", panels: [{ id: "resp", before: true }, { id: "dxResp" }] },
    { id: "cardio", label: "Cardiovascular", panels: [{ id: "cardio" }, { id: "dxCardio" }] },
    { id: "infeccioso", label: "Infeccioso", panels: [{ id: "iaas", when: "iaas" }, { id: "dxInfec" }] },
    { id: "nutricion", label: "Nutrición y crecimiento", panels: [{ id: "nutr", before: true }, { id: "growth", when: "growthSeries", or: (p) => (p.hosp.weightControls || []).length > 0, after: "h-growth" }, { id: "curves", after: "h-growth" }, { id: "workweight", after: "h-growth" }] },
    { id: "prematurez", label: "Prematurez y screening", panels: [{ id: "labs", when: "biweeklyLabs", after: "h-prem-labs" }, { id: "rop", when: "ropScreening", after: "h-rop" }] },
    { id: "neuro", label: "Neurológico", panels: [{ id: "neuroimg", after: "h-neuro" }, { id: "dxNeuro" }] },
    { id: "hemato", label: "Hematología", panels: [{ id: "tx", when: "transfusionNeeded", after: "h-transfusion" }] },
    { id: "metabolico", label: "Metabólico", panels: [{ id: "metab" }, { id: "dxMetab" }] },
    { id: "accesos", label: "Accesos vasculares", panels: [{ id: "cath" }] },
    { id: "procedimientos", label: "Procedimientos", panels: [{ id: "surg", when: "surgeryDuring" }] },
    { id: "epicrisis", label: "Epicrisis y egreso" }
  ];

  // Contexto clínico en que una sección o pestaña existe.
  function appliesTo(p, ctx, sec) {
    if (!ctx) return true;
    if (sec && sec.offRoutine) return ENG.sectionApplies(p, ctx, sec);
    const ga = ENG.num(p.gaWeeks);
    const bw = ENG.num(p.birthWeight);
    // DBP: nació antes de las 36 sem y ya llegó (o egresó) a esa edad corregida.
    if (ctx === "lt36") return ga !== null && ga < 36 && (!isActive(p) || ga + ENG.getPatientStayDays(p) / 7 >= 36);
    if (ctx === "preterm") return (ga !== null && ga < 32) || (bw !== null && bw < 1500);
    return true;
  }

  function tabSections(p, tabId) {
    if (tabId === "epicrisis") return SCHEMA.DISCHARGE_SECTIONS;
    return SCHEMA.HOSP_SECTIONS.filter((s) => s.tab === tabId && appliesTo(p, s.applies, s));
  }

  // Cuántas preguntas visibles quedan sin responder en una pestaña.
  // Solo cuentan las variables núcleo (las «A confirmar» son propuestas) y el egreso de un
  // internado todavía no está pendiente.
  function tabProgress(p, tabId) {
    if (tabId === "epicrisis" && isActive(p)) return { total: 0, missing: 0, later: true };
    const fields = tabSections(p, tabId).filter((s) => !(s.dueAtDischarge && isActive(p))).flatMap((s) => s.fields).filter((f) => f.core && SCHEMA.conditionMet(p, f));
    const filled = fields.filter((f) => SCHEMA.readField(p, f) !== "").length;
    return { total: fields.length, missing: fields.length - filled };
  }

  function hePatients() {
    const q = fold(ui.heSearch);
    return state.patients
      .filter((p) => ui.heFilter === "todos" || (ui.heFilter === "activos" ? isActive(p) : !isActive(p)))
      .filter((p) => !q || fold(`${p.fullName} ${p.hc || ""} ${p.id}`).includes(q))
      .sort((a, b) => (isActive(b) - isActive(a)) || String(a.fullName).localeCompare(b.fullName));
  }

  function respCurrent(p) {
    const ev = [...(p.hosp.respEvents || [])].sort((a, b) => a.day - b.day);
    return ev.length ? ev[ev.length - 1].modality : null;
  }

  function viewHE() {
    const list = hePatients();
    let p = activePatient();
    if (p && !list.includes(p) && list.length) { p = list[0]; ui.selectedPatientId = p.id; }
    const r = activeRole();
    const counts = {
      activos: state.patients.filter(isActive).length,
      egresados: state.patients.filter((x) => !isActive(x)).length,
      todos: state.patients.length
    };
    const listHtml = `
      <aside class="he-list" aria-label="Pacientes">
        <div class="he-list-head">
          <input class="input" id="he-search" type="search" placeholder="Buscar por nombre o HC" value="${esc(ui.heSearch)}" aria-label="Buscar paciente" />
          <div class="seg" role="group" aria-label="Filtrar pacientes">
            ${[["activos", "Internados"], ["egresados", "Egresados"], ["todos", "Todos"]].map(([id, lab]) => `
              <button class="seg-btn${ui.heFilter === id ? " is-on" : ""}" type="button" data-he-filter="${id}" aria-pressed="${ui.heFilter === id}"><span>${lab}</span><span class="seg-count num">${counts[id]}</span></button>`).join("")}
          </div>
        </div>
        <div class="he-items">
          ${list.length ? list.map((x) => {
            const dol = dayOfLife(x);
            const pend = HE_TABS.filter((t) => t.id !== "resumen" && appliesTo(x, t.applies)).reduce((a, t) => a + tabProgress(x, t.id).missing, 0);
            return `
            <button class="he-item${p && x.id === p.id ? " is-on" : ""}" type="button" data-he-patient="${esc(x.id)}" ${p && x.id === p.id ? 'aria-current="true"' : ""}>
              <span class="he-item-name">${esc(x.fullName)}</span>
              <span class="he-item-meta">${esc(ENG.fmtGa(x.gaWeeks, x.gaDays))} sem · ${esc(ENG.fmtWeight(x.birthWeight, "—"))}${isActive(x) && dol !== null ? ` · día ${dol}` : ""}</span>
              <span class="he-item-foot">${statusBadge(x.status)}${pend ? `<span class="he-pend">${pend} sin responder</span>` : ""}</span>
            </button>`;
          }).join("") : `<p class="empty-state">Ningún paciente coincide.</p>`}
        </div>
        ${r.permissions.createPatient ? `<button class="btn btn-secondary he-new" type="button" id="btn-new-patient">Nuevo ingreso rápido</button>` : ""}
      </aside>`;

    if (!p) return `<div class="he">${listHtml}<section class="he-main"><div class="empty-state"><strong>Elegí un paciente</strong></div></section></div>`;

    const tab = HE_TABS.find((t) => t.id === ui.heTab) || HE_TABS[0];
    const dol = dayOfLife(p);
    const facts = [
      `${ENG.fmtGa(p.gaWeeks, p.gaDays)} semanas`,
      ENG.fmtWeight(p.birthWeight, "peso sin dato"),
      dol === null ? null : isActive(p) ? `día ${dol} de vida` : `${ENG.getPatientStayDays(p)} días internado`,
      correctedGaFact(p),
      isActive(p) && p.sector ? sectorName(p.sector) : null
    ].filter(Boolean);

    const tabsHtml = HE_TABS.map((t) => {
      const na = !appliesTo(p, t.applies);
      const prog = t.id === "resumen" || na ? null : tabProgress(p, t.id);
      const badge = na ? `<span class="tab-na">no aplica</span>`
        : prog && prog.later ? `<span class="tab-na">al alta</span>`
        : prog && prog.missing ? `<span class="tab-pend num" title="${prog.missing} sin responder">${prog.missing}</span>`
        : prog && prog.total ? `<span class="tab-ok" aria-label="completo">✓</span>` : "";
      return `<button class="he-tab${t.id === tab.id ? " is-on" : ""}${na ? " is-na" : ""}" type="button" role="tab" aria-selected="${t.id === tab.id}" data-he-tab="${t.id}">${esc(t.label)}${badge}</button>`;
    }).join("");

    return `
      <div class="he">
        ${listHtml}
        <section class="he-main">
          <header class="he-head">
            <div class="he-head-id">
              <h1 class="he-title">${esc(p.fullName)}</h1>
              ${statusBadge(p.status)}
              ${isIsolated(p) ? `<span class="iso-badge" title="${esc(p.isolation.reason || "")}">${esc(isolationText(p))}</span>` : ""}
            </div>
            <p class="he-facts">${facts.map(esc).join(" · ")} <span class="mono">${esc(p.hc || p.id)}</span></p>
            <div class="he-head-actions">
              ${arrestButtonHtml(p)}
              ${historyButtonHtml(p)}
              ${r.permissions.editClinical && isActive(p) ? `<button class="btn btn-ghost btn-sm" type="button" data-transfer-patient="${esc(p.id)}">Cambiar nivel de cuidados</button>
              <button class="btn btn-ghost btn-sm" type="button" data-isolation-patient="${esc(p.id)}">${isIsolated(p) ? "Editar aislamiento" : "Indicar aislamiento"}</button>` : ""}
              <button class="btn btn-ghost btn-sm" type="button" data-open-patient="${esc(p.id)}" data-target-route="ingreso">Ficha de ingreso</button>
            </div>
          </header>
          <nav class="he-tabs" role="tablist" aria-label="Sistemas">${tabsHtml}</nav>
          <div class="he-body" role="tabpanel">${heTabHtml(p, tab)}</div>
        </section>
      </div>`;
  }

  function heTabHtml(p, tab) {
    const canEdit = activeRole().permissions.editClinical;
    if (tab.id === "resumen") return heSummaryHtml(p);
    if (tab.id === "epicrisis") return viewEpicrisis();
    if (!appliesTo(p, tab.applies)) {
      return `<div class="empty-state"><strong>No aplica a este paciente</strong>Se registra en menores de 32 semanas o de 1.500 g; nació con ${esc(ENG.fmtGa(p.gaWeeks, p.gaDays))} semanas y ${esc(ENG.fmtWeight(p.birthWeight, "peso sin dato"))}.</div>`;
    }
    // Cada registro aparece cuando la pregunta que lo habilita vale «Sí» (como en la referencia).
    // Va antes de las preguntas (before), después de una sección dada (after) o al final.
    const shown = (tab.panels || []).filter((x) => !x.when || p.hosp[x.when] === "Sí" || (x.or && x.or(p)));
    const inContext = tabSections(p, tab.id);
    // Fuera de su población (p. ej. ROP en un RN de término) se ofrece igual, sin contar como pendiente.
    const sections = SCHEMA.HOSP_SECTIONS.filter((x) => x.tab === tab.id && (x.offRoutine || inContext.includes(x)));
    const off = sections.filter((x) => !inContext.includes(x));
    const offNote = off.length ? `<div class="banner banner-info"><div><strong>${off.map((x) => esc(x.title)).join(" y ")}:</strong> de rutina se piden en menores de 32 semanas o de 1.500 g. Nació con ${esc(ENG.fmtGa(p.gaWeeks, p.gaDays, "EG sin dato"))} y ${esc(ENG.fmtWeight(p.birthWeight, "peso sin dato"))}. Se pueden cargar igual, o dejar sin responder: no cuentan como pendientes.</div></div>` : "";
    const placed = (x) => x.after && sections.some((sec) => sec.id === x.after);
    const panelsAfter = (secId) => shown.filter((x) => x.after === secId).map((x) => hospPanelHtml(x.id, p)).join("");
    const questions = sections.map((sec) => schemaSectionHtml(sec, p, canEdit, { after: sec.id === "h-neuro" ? anticonvulsantNoteHtml(p) : "" }) + panelsAfter(sec.id)).join("");
    const panels = (before) => shown.filter((x) => !!x.before === before && !placed(x)).map((x) => hospPanelHtml(x.id, p)).join("");
    return offNote + panels(true) + questions + panels(false);
  }

  function heSummaryHtml(p) {
    const resp = ENG.deriveRespiratory(p);
    const nutr = ENG.deriveNutrition(p);
    const cath = ENG.deriveCatheters(p);
    const rop = ENG.deriveRopWorst(p);
    const h = p.hosp;
    const val = (v, alt = "sin responder") => (v === "" || v === undefined || v === null ? alt : v);
    const facts = {
      respiratorio: [`Soporte ${isActive(p) ? "actual" : "al egreso"}: ${val(respCurrent(p), "sin registro")}`, `Oxígeno ${resp.totals.o2} d · VMC ${resp.totals.vmc} d`, `DBP (Jensen): ${resp.jensen}`],
      cardio: (() => { const cv = ENG.deriveCardio(p); return [`Ecocardiogramas: ${cv.echoCount || (h.cardio && h.cardio.echo ? `0 (antes: realizado ${h.cardio.echo})` : "0")}`, `Ductus: ${val(cv.dap)}${cv.dap === "Sí" && cv.cyclesKnown ? ` · ${cv.cycles} ciclo(s)` : ""}`]; })(),
      infeccioso: [`Sepsis precoz: ${val(h.earlySepsis)}`, `IAAS: ${(h.iaasEpisodes || []).length} episodio(s)`],
      nutricion: [`Parenteral: ${nutr.nptDays} d`, `100 cc/kg/día: ${nutr.day100cc !== null ? `día ${nutr.day100cc}` : "aún no"}`, `NEC: ${val(h.nec)}`],
      prematurez: [`ROP: ${rop.summary}`, `Quincenales: ${val(h.biweeklyLabs)}`, `Endocrino-metabólica: ${val(p.discharge.screenFei)}`, `EOA: ${val(p.discharge.screenOea)}`],
      neuro: (() => { const ni = ENG.deriveNeuroImaging(p); return [`Neuroimagen: ${ni.count ? `${ni.count} estudio(s)${ni.worstUs ? ` · peor ecografía: ${ni.worstUs}` : ""}` : h.neuro && h.neuro.usDone ? `sin estudios (antes: ecografía realizada ${h.neuro.usDone})` : "sin estudios"}`, ...(ENG.deriveElectro(p).count ? [`Electrofisiología: ${ENG.deriveElectro(p).count} estudio(s) · crisis eléctricas: ${ENG.deriveElectro(p).seizures || "sin informar"}`] : []), `Apneas: ${val(h.neuro && h.neuro.apnea)}`]; })(),
      hemato: [`Grupo RN / madre: ${val(h.rnBloodGroup)} / ${val(h.motherBloodGroup)}`, `Transfusiones: ${(h.transfusions || []).length}`, `Hiperbilirrubinemia: ${val(h.hyperbili)}${h.hyperbili === "Sí" && h.phototherapy === "Sí" ? ` · fototerapia${h.phototherapyType ? " " + h.phototherapyType.toLowerCase() : ""}` : ""}`],
      metabolico: (() => { const m = ENG.deriveMetabolic(p); return [`Eventos: ${m.count}${m.count ? ` (${m.summary})` : ""}`, `Hipoglucemia: ${val(m.hypoEver)}`]; })(),
      accesos: [`${cath.count} catéter(es) · ${cath.totalDays} días-catéter`],
      procedimientos: [`Cirugías: ${(h.surgeries || []).length}`],
      epicrisis: [p.epicrisisDraft.validated ? "Epicrisis firmada" : isActive(p) ? "Se completa al dar el alta" : "Epicrisis sin firmar", p.discharge.condition ? `Condición: ${p.discharge.condition}` : null].filter(Boolean)
    };
    const alerts = [];
    if (!resp.complete && ENG.num(p.gaWeeks) !== null) alerts.push(["Cronología respiratoria abierta", "respiratorio"]);
    if (!isActive(p) && !p.epicrisisDraft.validated) alerts.push(["Epicrisis sin firmar", "epicrisis"]);
    const ld = levelDays(p);
    const careHtml = `
      <section class="care-summary">
        <div class="care-summary-head">
          <strong>Niveles de cuidado</strong>
          <span class="field-hint">${DATA.SECTORS.filter((s) => ld[s.id]).map((s) => `${esc(s.name)} ${ld[s.id]} d`).join(" · ") || "Sin recorrido"}</span>
          ${isIsolated(p) ? `<span class="iso-badge">${esc(isolationText(p))}${p.isolation.reason ? ` · ${esc(p.isolation.reason)}` : ""}</span>` : ""}
        </div>
        ${levelTrailHtml(p)}
      </section>`;
    return `
      ${alerts.length ? `<div class="he-alerts">${alerts.map(([t, id]) => `<button class="he-alert" type="button" data-he-tab="${id}">${esc(t)} <span aria-hidden="true">→</span></button>`).join("")}</div>` : ""}
      ${careHtml}
      <div class="he-cards">
        ${HE_TABS.filter((t) => t.id !== "resumen").map((t) => {
          const na = !appliesTo(p, t.applies);
          const prog = na ? null : tabProgress(p, t.id);
          const st = na ? ["No aplica", "na"] : prog.later ? ["Al alta", "na"] : prog.missing ? [`${prog.missing} sin responder`, "warn"] : ["Completo", "ok"];
          return `
          <button class="he-card${na ? " is-na" : ""}" type="button" data-he-tab="${t.id}">
            <span class="he-card-head"><strong>${esc(t.label)}</strong><span class="status-pill status-${st[1]}">${esc(st[0])}</span></span>
            ${na ? "" : `<span class="he-card-facts">${(facts[t.id] || []).map((x) => `<span>${esc(x)}</span>`).join("")}</span>`}
          </button>`;
        }).join("")}
      </div>`;
  }

  // ===================== LOGIN SIMULADO =====================
  // Una tarjeta por usuario activo y, debajo, qué puede hacer su rol. En producción se entra
  // con usuario y contraseña; acá alcanza con elegir el perfil.
  function permissionSummary(perms) {
    const can = DATA.PERMISSIONS.filter(([k]) => perms[k]);
    const cannot = DATA.PERMISSIONS.filter(([k]) => !perms[k]);
    return { can, cannot };
  }

  function viewLogin() {
    const users = state.users.filter((u) => u.active);
    const order = state.roles.map((r) => r.id);
    users.sort((a, b) => order.indexOf(a.roleId) - order.indexOf(b.roleId));
    return `
      <div class="login">
        <header class="login-head">
          <span class="brand-mark login-mark" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></span>
          <div>
            <h1 class="login-title">NeoSalud · Neonatología</h1>
            <p class="login-sub">${esc(state.institutionName)} · Entorno de demostración con datos ficticios</p>
          </div>
        </header>
        <p class="login-lead">Elegí con qué perfil querés entrar. Debajo de cada uno figura qué puede hacer; los permisos los administra la jefatura del servicio.</p>
        <div class="login-grid">
          ${users.map((u) => {
            const role = roleOf(u.roleId);
            const { can, cannot } = permissionSummary(role.permissions);
            return `
            <article class="login-card">
              <div class="login-card-id">
                <span class="role-avatar" aria-hidden="true">${esc(u.initials)}</span>
                <div>
                  <h2 class="login-name">${esc(u.name)}</h2>
                  <p class="login-role">${esc(role.label)} <span class="mono">${esc(u.matricula)}</span></p>
                </div>
              </div>
              <p class="login-desc">${esc(DATA.ROLE_INFO[role.id] || "")}</p>
              <ul class="perm-list" aria-label="Permisos de ${esc(role.label)}">
                ${can.map(([, l]) => `<li class="perm-yes"><span aria-hidden="true">✓</span>${esc(l)}</li>`).join("")}
                ${cannot.map(([, l]) => `<li class="perm-no"><span aria-hidden="true">—</span>No: ${esc(l.charAt(0).toLowerCase() + l.slice(1))}</li>`).join("")}
              </ul>
              <button class="btn btn-primary login-btn" type="button" data-login-user="${esc(u.id)}">Ingresar como ${esc(u.name.split(" ").slice(0, 2).join(" "))}</button>
            </article>`;
          }).join("")}
        </div>
      </div>`;
  }

  // ===================== ADMINISTRACIÓN =====================
  function viewAdmin() {
    if (!activeRole().permissions.admin) {
      return `<div class="empty-state"><strong>Sin permiso</strong>La administración de usuarios es de la jefatura del servicio.</div>`;
    }
    const tab = ui.adminTab || "usuarios";
    const tabs = [["usuarios", "Usuarios"], ["roles", "Roles y permisos"], ["auditoria", "Auditoría"]];
    let body = "";
    if (tab === "usuarios") {
      const me = activeUser();
      body = `
        <section class="panel">
          <div class="panel-head">
            <div><h2 class="panel-title">Usuarios del servicio</h2><p class="panel-sub">${state.users.filter((u) => u.active).length} activos de ${state.users.length}</p></div>
            <button class="btn btn-primary btn-sm" type="button" data-user-edit="">Nuevo usuario</button>
          </div>
          <div class="panel-body tight"><div class="table-wrap"><table class="clinical-table">
            <thead><tr><th>Usuario</th><th>Matrícula</th><th>Rol</th><th>Estado</th><th><span class="sr-only">Acciones</span></th></tr></thead>
            <tbody>${state.users.map((u) => `
              <tr class="${u.active ? "" : "is-inactive"}">
                <td><strong>${esc(u.name)}</strong>${u.id === me.id ? ' <span class="status-pill status-hosp">sesión actual</span>' : ""}${u.email ? `<div class="field-hint">${esc(u.email)}</div>` : ""}</td>
                <td class="mono">${esc(u.matricula || "—")}</td>
                <td>${esc(roleOf(u.roleId).label)}</td>
                <td>${u.active ? '<span class="status-pill status-ok">Activo</span>' : '<span class="status-pill status-na">Inactivo</span>'}</td>
                <td class="tl-actions">
                  <button class="btn btn-ghost btn-sm" type="button" data-user-edit="${esc(u.id)}">Editar</button>
                  ${u.id === me.id ? "" : `<button class="btn btn-ghost btn-sm" type="button" data-user-toggle="${esc(u.id)}">${u.active ? "Desactivar" : "Reactivar"}</button>`}
                </td>
              </tr>`).join("")}</tbody>
          </table></div></div>
        </section>`;
    } else if (tab === "roles") {
      body = `
        <section class="panel">
          <div class="panel-head"><div><h2 class="panel-title">Roles y permisos</h2><p class="panel-sub">Cada cambio se aplica de inmediato a todos los usuarios del rol y queda en auditoría</p></div></div>
          <div class="panel-body tight"><div class="table-wrap"><table class="clinical-table perm-table">
            <thead><tr><th>Rol</th>${DATA.PERMISSIONS.map(([, l, d]) => `<th title="${esc(d)}">${esc(l)}</th>`).join("")}</tr></thead>
            <tbody>${state.roles.map((r) => `
              <tr>
                <th scope="row"><strong>${esc(r.label)}</strong><span class="field-hint">${state.users.filter((u) => u.roleId === r.id && u.active).length} usuario(s) activo(s)</span></th>
                ${DATA.PERMISSIONS.map(([k, l]) => {
                  // La jefatura no puede quitarse la administración: dejaría el servicio sin quien administre.
                  const locked = r.id === "jefatura" && k === "admin";
                  return `<td><label class="perm-check"><input type="checkbox" data-perm-role="${esc(r.id)}" data-perm-key="${k}" ${r.permissions[k] ? "checked" : ""} ${locked ? "disabled" : ""} /><span class="sr-only">${esc(r.label)}: ${esc(l)}</span>${locked ? '<span class="field-hint">fijo</span>' : ""}</label></td>`;
                }).join("")}
              </tr>`).join("")}</tbody>
          </table></div></div>
        </section>`;
    } else {
      body = auditHtml();
    }
    return `
      <div class="page-header"><div><h1 class="page-title">Administración</h1><p class="page-desc">Usuarios del servicio, qué puede hacer cada rol y registro de todo lo que se hizo.</p></div></div>
      <div class="seg admin-seg" role="tablist" aria-label="Secciones de administración">
        ${tabs.map(([id, l]) => `<button class="seg-btn${tab === id ? " is-on" : ""}" type="button" role="tab" aria-selected="${tab === id}" data-admin-tab="${id}">${l}</button>`).join("")}
      </div>
      ${body}`;
  }

  function auditHtml() {
    return `
      <section class="panel">
        <div class="panel-head"><div>
          <h2 class="panel-title">Bitácora de auditoría (${state.auditLog.length} registros)</h2>
          <p class="panel-sub">Cada alta, cambio clínico, firma, importación o cambio de permisos queda registrado</p>
        </div></div>
        <div class="panel-body tight"><div class="table-wrap"><table class="clinical-table">
          <thead><tr><th>Fecha y hora</th><th>Usuario y rol</th><th>Acción</th><th>Registro</th><th>Detalle</th></tr></thead>
          <tbody>${state.auditLog.map((a) => `
            <tr>
              <td class="mono" style="white-space:nowrap">${esc(ENG.fmtDate(a.ts))}</td>
              <td><strong>${esc(a.user)}</strong><div class="field-hint">${esc(a.role)}</div></td>
              <td>${esc(a.action)}</td>
              <td class="mono">${esc(a.target)}</td>
              <td>${esc(a.detail)}</td>
            </tr>`).join("")}</tbody>
        </table></div></div>
      </section>`;
  }

  function showUserModal(userId) {
    const u = state.users.find((x) => x.id === userId) || { name: "", matricula: "", email: "", roleId: "planta" };
    openModal(
      userId ? `Editar usuario · ${u.name}` : "Nuevo usuario",
      `<div class="form-grid">
        <div class="field"><label for="us-name">Nombre y apellido <span class="req">*</span></label><input class="input" id="us-name" value="${esc(u.name)}" placeholder="Ej. Dr. Martín López" /></div>
        <div class="field"><label for="us-mat">Matrícula</label><input class="input mono" id="us-mat" value="${esc(u.matricula)}" placeholder="Ej. MN 123.456" /></div>
        <div class="field"><label for="us-mail">Correo institucional</label><input class="input" id="us-mail" type="email" value="${esc(u.email || "")}" placeholder="Opcional" /></div>
        <div class="field"><label for="us-role">Rol <span class="req">*</span></label><select class="select" id="us-role">${state.roles.map((r) => `<option value="${esc(r.id)}" ${r.id === u.roleId ? "selected" : ""}>${esc(r.label)}</option>`).join("")}</select></div>
      </div>
      <p class="field-hint" id="us-role-help">${esc(DATA.ROLE_INFO[u.roleId] || "")}</p>`,
      `<button class="btn btn-secondary" type="button" data-close-modal>Cancelar</button>
       <button class="btn btn-primary" type="button" id="us-save" data-user-id="${esc(userId || "")}">${userId ? "Guardar cambios" : "Dar de alta"}</button>`
    );
  }

  function saveUserFromModal(userId) {
    const name = (document.getElementById("us-name").value || "").trim();
    if (!name) { toast("Ingresá el nombre del usuario."); document.getElementById("us-name").focus(); return; }
    const roleId = document.getElementById("us-role").value;
    const data = {
      name,
      matricula: (document.getElementById("us-mat").value || "").trim(),
      email: (document.getElementById("us-mail").value || "").trim(),
      roleId,
      initials: name.replace(/^(Dr\\.?|Dra\\.?|Lic\\.?)\\s+/i, "").split(/\\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("")
    };
    const me = activeUser();
    if (userId) {
      const u = state.users.find((x) => x.id === userId);
      // Nadie puede quitarse a sí mismo la administración desde acá.
      if (u.id === me.id && !roleOf(roleId).permissions.admin) { toast("No podés quitarte la administración a vos mismo."); return; }
      const before = `${u.name} · ${roleOf(u.roleId).label}`;
      Object.assign(u, data);
      logAudit("Edición de usuario", u.name, `${before} → ${u.name} · ${roleOf(u.roleId).label}`);
    } else {
      const u = Object.assign({ id: `u-${Date.now()}`, active: true }, data);
      state.users.push(u);
      logAudit("Alta de usuario", u.name, `Rol: ${roleOf(u.roleId).label}`);
    }
    saveState();
    closeModal();
    toast(userId ? "Usuario actualizado." : `Usuario dado de alta: ${name}.`);
    render();
  }


  // ===================== FIRMA (misma regla en la ficha y en Mi guardia) =====================
  // Cada control: [lo que se verifica, si se cumple, qué decir si no].
  function admissionSignChecks(p) {
    const text = p.admissionDraft.text || "";
    const noSnomed = ENG.dxMissingSnomed(p);
    return [
      ["Borrador de ingreso generado", !!text.trim(), "Generá el borrador de ingreso antes de validar."],
      ["Sin espacios _____ por completar", !!text.trim() && !text.includes("_____"), "Completá los espacios _____ del examen físico y de las indicaciones (o borrá las líneas que no correspondan) antes de validar."],
      ["Borrador al día con los datos", !!text.trim() && !ENG.computeDraftDiff(p, "admission").length, "El borrador quedó desfasado respecto a los datos. Regeneralo antes de firmar."],
      ["Diagnósticos con código SNOMED CT", !noSnomed.length, `Falta el código SNOMED CT de: ${noSnomed.join(", ")}. Es obligatorio para validar.`]
    ];
  }

  function epicrisisSignChecks(p) {
    const text = p.epicrisisDraft.text || "";
    const missing = epicrisisMissingItems(p);
    return [
      ["Epicrisis generada", !!text.trim(), "Generá la epicrisis antes de validarla."],
      ["Ítems obligatorios del egreso", !missing.length, `No se puede validar: falta ${missing.join(", ")}.`],
      ["Epicrisis al día con la ficha", !!text.trim() && !ENG.computeDraftDiff(p, "epicrisis").length, "La epicrisis quedó desfasada tras cambios en la ficha. Regenerala antes de firmar."]
    ];
  }

  function signAdmission(p) {
    const r = activeRole();
    if (!p || !r.permissions.signDraft) return false;
    const fail = admissionSignChecks(p).find((c) => !c[1]);
    if (fail) { toast(fail[2]); return false; }
    p.admissionDraft.validated = true;
    p.admissionDraft.validatedBy = r.name;
    p.admissionDraft.validatedAt = nowStamp();
    if (p.status === "ingreso_incompleto") p.status = "hospitalizado";
    saveState();
    logAudit("Validación de ingreso", `${p.id} (${p.fullName})`, `Firmado por ${r.name} · Estado: ${p.status}`);
    toast("Ingreso validado y firmado.");
    return true;
  }

  function signEpicrisis(p) {
    const r = activeRole();
    if (!p || !r.permissions.signDraft) return false;
    const fail = epicrisisSignChecks(p).find((c) => !c[1]);
    if (fail) { toast(fail[2]); return false; }
    p.epicrisisDraft.validated = true;
    p.epicrisisDraft.validatedBy = r.name;
    p.epicrisisDraft.validatedAt = nowStamp();
    p.dischargeDate = p.discharge.date;
    p.status = p.discharge.condition === "Fallecido" ? "fallecido" : "egresado";
    saveState();
    logAudit("Validación de epicrisis", `${p.id} (${p.fullName})`, `Firmada por ${r.name} · Estado final: ${p.status}`);
    toast("Epicrisis validada y firmada.");
    return true;
  }

  // ===================== INICIO: MI GUARDIA =====================
  function viewInicio() {
    const r = activeRole();
    const today = ENG.REF_DATE;
    const active = state.patients.filter(isActive);
    const totalBeds = Number(state.serviceBeds) || DATA.SERVICE_BEDS;
    const freeBeds = Math.max(0, totalBeds - active.length);
    const overBeds = active.length - totalBeds;
    const unsignedAdm = state.patients.filter((p) => p.status === "ingreso_incompleto" || (isActive(p) && !p.admissionDraft.validated));
    const pendingEpi = state.patients.filter((p) => !isActive(p) && !p.epicrisisDraft.validated);
    const openResp = active.filter((p) => ENG.num(p.gaWeeks) !== null && ENG.num(p.gaWeeks) < 32 && p.hosp.respCoverage !== "completa");
    const tlIssues = active.flatMap((p) => Object.entries(TL.TIMELINES).flatMap(([kind, cfg]) =>
      (cfg.issues ? cfg.issues(p.hosp[cfg.list] || [], p) : []).map(([, text]) => ({ p, kind, text }))));
    const kindTab = { resp: "respiratorio", nutr: "nutricion", iaas: "infeccioso", cath: "accesos", tx: "hemato", rop: "prematurez", weight: "nutricion", surg: "procedimientos" };

    const lastResp = (p) => {
      const l = (p.hosp.respEvents || []).filter((x) => x.modality).sort((a, b) => (a.day - b.day) || String(a.time || "").localeCompare(String(b.time || "")));
      return l.length ? l[l.length - 1].modality : null;
    };
    const onSupport = active.map((p) => [p, lastResp(p)]).filter(([, m]) => m && m !== "AA");
    const supportMix = Object.entries(onSupport.reduce((acc, [, m]) => ({ ...acc, [m]: (acc[m] || 0) + 1 }), {})).map(([m, n]) => `${m} ${n}`).join(", ");
    const missingCount = active.reduce((n, p) => n + coreMissingFields(p).length, 0);
    const withMissing = active.filter((p) => coreMissingFields(p).length);

    const q = fold(ui.unitSearch || "");
    const matches = (p) => !q || fold(`${p.fullName} ${p.id} ${p.hc} ${p.admission.caseNumber || ""} ${p.motherName} ${p.motherDni}`).includes(q);
    const cunaHtml = (p) => {
      const issue = patientIssues(p)[0];
      const dol = dayOfLife(p);
      return `
        <button class="cuna ${issue ? `has-${issue.tone}` : ""} ${matches(p) ? "" : "is-dimmed"}" type="button" data-open-patient="${esc(p.id)}" data-target-route="${defaultStepFor(p)}">
          <span class="cuna-name">${esc(p.fullName)}</span>
          <span class="cuna-facts">${esc(ENG.fmtGa(p.gaWeeks, p.gaDays, "EG s/d"))}${ENG.num(p.gaWeeks) === null ? "" : " sem"}${dol === null ? "" : `, día ${dol}`} · ${esc(ENG.fmtWeight(p.birthWeight, "peso s/d"))}</span>
          ${isIsolated(p) ? `<span class="cuna-iso">${esc(isolationText(p))}</span>` : ""}
          ${issue ? `<span class="cuna-issue tone-${issue.tone}">${esc(issue.text)}</span>` : `<span class="cuna-issue tone-ok">Al día</span>`}
        </button>`;
    };

    // Bandeja: cada pendiente es una tarea concreta. Un bebé puede tener más de una (completar y firmar).
    const items = guardItems({ unsignedAdm, pendingEpi, tlIssues, openResp, active, kindTab });
    const groups = [["firmar", "Firmar"], ["completar", "Completar"], ["revisar", "Revisar"]];
    let sel = items.find((it) => it.key === ui.guardSel);
    // El pendiente de Completar abierto sigue a la vista aunque ya se haya completado: se deja con
    // «Guardar y seguir» (igual que el producto, donde la bandeja se actualiza al guardar).
    const fillDone = !sel && ui.guardFill && ui.guardFill.key === ui.guardSel ? state.patients.find((x) => x.id === ui.guardFill.pid) : null;
    if (fillDone) sel = { key: ui.guardFill.key, kind: "fill", group: "completar", p: fillDone, verb: "Completar", tone: "missing", text: "Ingreso completo" };
    if (!sel && items.length) sel = items[Math.min(ui.guardIdx || 0, items.length - 1)];
    if (sel) { ui.guardSel = sel.key; if (!fillDone) ui.guardIdx = items.indexOf(sel); ui.selectedPatientId = sel.p.id; }

    const kpi = (label, value, note, tone, extra) => `
      <div class="kpi kpi-static${tone ? ` kpi-${tone}` : ""}">
        <span class="kpi-label">${esc(label)}</span>
        <span class="kpi-value num">${value}</span>
        <span class="kpi-note">${esc(note)}</span>${extra || ""}
      </div>`;
    const count = (g) => items.filter((it) => it.group === g).length;

    return `
      <div class="page-header">
        <div>
          <p class="dash-date">${esc((() => { const d = new Date(today + "T12:00:00").toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }); return d.charAt(0).toUpperCase() + d.slice(1); })())}, ${esc(r.name)}</p>
          <h1 class="page-title">Mi guardia</h1>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary" type="button" data-arrest-prenatal>Hoja de paro antes de nacer</button>
          ${r.permissions.createPatient ? `<button class="btn btn-primary" type="button" id="btn-new-patient">Ingreso rápido</button>` : ""}
        </div>
      </div>

      <div class="kpis kpis-4">
        ${kpi("Para resolver", items.length, items.length ? `${count("firmar")} para firmar, ${count("completar")} para completar, ${count("revisar")} para revisar` : "Nada pendiente en tu guardia", items.length ? "action" : "")}
        ${kpi("Ocupación", `${active.length} de ${totalBeds}`, overBeds > 0 ? `Sobreocupación: ${overBeds} más que las cunas` : `${freeBeds} ${freeBeds === 1 ? "cuna libre" : "cunas libres"}`, overBeds > 0 ? "action" : "",
          `<span class="kpi-bar" aria-hidden="true"><i style="width:${Math.min(100, Math.round((100 * active.length) / totalBeds))}%"></i></span>`)}
        ${kpi("Con soporte respiratorio", onSupport.length, onSupport.length ? `${supportMix}, según el último cambio registrado` : "Nadie con soporte registrado")}
        ${kpi("Datos sin responder", missingCount, withMissing.length ? `Datos núcleo del ingreso en ${withMissing.length} ${withMissing.length === 1 ? "bebé" : "bebés"}` : "Ingresos completos", missingCount ? "missing" : "")}
      </div>

      ${decisionIndexHtml()}
      ${quickAccessHtml(active)}

      <div class="guard">
        <section class="panel guard-tray" aria-label="Pendientes de la guardia">
          ${items.length ? groups.map(([g, title]) => {
            const list = items.filter((it) => it.group === g);
            return list.length ? `
              <h2 class="guard-group"><span>${title}</span> <span class="num">${list.length}</span></h2>
              <ul class="guard-list">${list.map((it) => `
                <li><button class="guard-item${sel && it.key === sel.key ? " is-on" : ""}" type="button" data-guard="${esc(it.key)}" ${sel && it.key === sel.key ? 'aria-current="true"' : ""}>
                  <span class="todo-mark tone-${it.tone}" aria-hidden="true"></span>
                  <span class="guard-who"><strong>${esc(it.p.fullName)}</strong><span class="todo-text">${esc(it.text)}</span></span>
                  <span class="guard-chip tone-${it.tone}">${esc(it.verb)}</span>
                </button></li>`).join("")}</ul>` : "";
          }).join("") : `<p class="empty-state guard-empty">No te queda nada pendiente. Lo nuevo aparece acá apenas se cargue.</p>`}
        </section>
        ${guardPanel(sel, items)}
      </div>

      <section class="panel" id="mapa">
        <div class="panel-head">
          <div><h2 class="panel-title">Mapa de cunas por nivel de cuidados</h2><p class="panel-sub">${totalBeds} cunas intercambiables: cada bebé aparece en el nivel que le asignó el médico. Tocá una cuna para abrirlo, o una libre para ingresar a uno nuevo${active.some(isIsolated) ? ` · ${active.filter(isIsolated).length} en aislamiento` : ""}</p></div>
          <input class="input unit-search" id="unit-search" type="search" placeholder="Buscar por nombre, HC o DNI de la madre" value="${esc(ui.unitSearch || "")}" aria-label="Buscar paciente" />
        </div>
        ${overBeds > 0 ? `<div class="banner banner-warn" role="status" style="margin:0 20px 12px"><div><strong>Sobreocupación:</strong> ${active.length} internados para ${totalBeds} cunas. El ingreso no se bloquea; revisá altas o derivaciones.</div></div>` : ""}
        <div class="panel-body unit-map">
          ${DATA.SECTORS.map((sec) => {
            const here = active.filter((p) => p.sector === sec.id);
            return `
              <section class="sector" aria-labelledby="sec-${esc(sec.id)}">
                <h3 class="sector-title" id="sec-${esc(sec.id)}">${esc(sec.name)}${sec.full && sec.full !== sec.name ? ` <span class="sector-desc">${esc(sec.full)}</span>` : ""} <span class="sector-count">${here.length} ${here.length === 1 ? "internado" : "internados"}</span></h3>
                <div class="cuna-grid">
                  ${here.length ? here.map(cunaHtml).join("") : `<p class="empty-state">Nadie en este nivel.</p>`}
                </div>
              </section>`;
          }).join("")}
          <section class="sector" aria-labelledby="sec-libres">
            <h3 class="sector-title" id="sec-libres">Cunas libres <span class="sector-count">${freeBeds} de ${totalBeds}</span></h3>
            <div class="cuna-grid">
              ${freeBeds ? Array.from({ length: freeBeds }, () => r.permissions.createPatient
                ? `<button class="cuna cuna-free" type="button" data-new-patient-sector="">Cuna libre<span>Ingresar y elegir nivel</span></button>`
                : `<div class="cuna cuna-free" aria-label="Cuna libre">Cuna libre</div>`).join("") : `<p class="empty-state">No quedan cunas libres.</p>`}
            </div>
          </section>
          ${active.some((p) => !p.sector) ? `<section class="sector"><h3 class="sector-title">Sin nivel de cuidados asignado</h3><div class="cuna-grid">${active.filter((p) => !p.sector).map(cunaHtml).join("")}</div></section>` : ""}
        </div>
      </section>

      <details class="panel guard-activity">
        <summary class="panel-head"><div><h2 class="panel-title">Actividad reciente</h2><p class="panel-sub">Últimos registros de la bitácora</p></div></summary>
        <div class="panel-body tight">
          ${state.auditLog.length ? `<ul class="activity">${state.auditLog.slice(0, 8).map((a) => `
            <li><span class="activity-time mono">${esc(String(a.ts).slice(11, 16) || "")}</span><span><strong>${esc(a.action)}</strong><span class="todo-text">${esc(a.target)} · ${esc(a.user)}</span></span></li>`).join("")}</ul>`
            : `<p class="empty-state">Todavía no hay actividad en esta sesión.</p>`}
          ${r.permissions.admin ? `<button class="btn btn-ghost btn-sm" type="button" data-admin-go="auditoria">Ver toda la bitácora</button>` : ""}
        </div>
      </details>`;
  }


  // Pendientes de Mi guardia, en el orden en que conviene resolverlos.
  function guardItems({ unsignedAdm, pendingEpi, tlIssues, openResp, active, kindTab }) {
    const out = [];
    for (const p of unsignedAdm) out.push({ key: `adm:${p.id}`, kind: "adm", group: "firmar", p, verb: "Firmar", tone: "action", text: p.status === "ingreso_incompleto" ? "Ingreso incompleto, sin firmar" : "Ingreso sin firmar" });
    for (const p of pendingEpi) out.push({ key: `epi:${p.id}`, kind: "epi", group: "firmar", p, verb: "Firmar", tone: "action", text: "Epicrisis sin firmar" });
    for (const p of active) {
      const n = coreMissingFields(p).length;
      if (n) out.push({ key: `fill:${p.id}`, kind: "fill", group: "completar", p, verb: "Completar", tone: "missing", text: n === 1 ? "Falta 1 dato del ingreso" : `Faltan ${n} datos del ingreso` });
    }
    tlIssues.forEach((i, k) => out.push({ key: `tl:${i.p.id}:${i.kind}:${k}`, kind: "tl", group: "revisar", p: i.p, verb: "Revisar", tone: "danger", text: i.text, tab: kindTab[i.kind] }));
    for (const p of openResp) out.push({ key: `resp:${p.id}`, kind: "resp", group: "revisar", p, verb: "Revisar", tone: "missing", text: "Cronología respiratoria abierta", tab: "respiratorio" });
    return out;
  }

  // Panel de acción: lo justo para resolver el pendiente sin salir del Inicio, con la banda del bebé arriba.
  function guardPanel(it, items) {
    if (!it) return `<section class="panel guard-panel guard-done"><div class="guard-body"><span class="guard-done-mark" aria-hidden="true">✓</span><h2 class="guard-title">Guardia al día</h2><p class="panel-sub">No hay firmas, datos ni cronologías pendientes.</p></div></section>`;
    const p = it.p;
    const r = activeRole();
    const dol = dayOfLife(p);
    const facts = [
      ENG.num(p.gaWeeks) === null ? "EG sin responder" : `EG ${ENG.fmtGa(p.gaWeeks, p.gaDays)}`,
      ENG.fmtWeight(p.birthWeight, "peso sin responder"),
      dol === null ? null : `día ${dol}`,
      isActive(p) ? (p.sector ? sectorName(p.sector) : "sin nivel de cuidados") : (p.dischargeDate ? `egreso ${ENG.fmtDate(p.dischargeDate)}` : null)
    ].filter(Boolean);
    const route = it.kind === "adm" || it.kind === "fill" ? "ingreso" : it.kind === "epi" ? "epicrisis" : "hosp";
    const band = `
      <div class="guard-band">
        <div class="guard-band-id"><h2>${esc(p.fullName)}</h2><p>${facts.map(esc).join(", ")}</p></div>
        ${it.kind === "tl" || it.kind === "resp"
          ? `<button class="btn btn-sm guard-band-btn" type="button" data-he-goto="${esc(p.id)}" data-he-goto-tab="resumen">Abrir ficha</button>`
          : `<button class="btn btn-sm guard-band-btn" type="button" data-open-patient="${esc(p.id)}" data-target-route="${route}">Abrir ficha</button>`}
      </div>`;
    const idx = items.indexOf(it);
    // Fuera de la bandeja (Completar ya resuelto): sigue el que quedó en su lugar.
    const next = idx < 0 ? items[Math.min(ui.guardIdx || 0, items.length - 1)] || null : items[idx + 1] || (idx > 0 ? items[0] : null);
    const foot = `<div class="guard-foot">${next ? `<span>Siguiente: <strong>${esc(next.p.fullName)}</strong>, ${esc(next.text.charAt(0).toLowerCase() + next.text.slice(1))}</span><button class="btn btn-ghost btn-sm" type="button" data-guard="${esc(next.key)}">Saltar</button>` : `<span>Es el último pendiente de tu guardia.</span>`}</div>`;
    let body = "";

    if (it.kind === "adm" || it.kind === "epi") {
      const isAdm = it.kind === "adm";
      const checks = isAdm ? admissionSignChecks(p) : epicrisisSignChecks(p);
      const ready = checks.every((c) => c[1]);
      const missing = isAdm ? coreMissingFields(p).length : 0;
      const canSign = r.permissions.signDraft;
      body = `
        <h2 class="guard-title">Firmar ${isAdm ? "ingreso" : "epicrisis"}</h2>
        <p class="panel-sub">Los mismos controles que en la ficha. Si se cumplen, firmás desde acá.</p>
        <ul class="guard-checks">${checks.map(([label, ok]) => `<li class="${ok ? "is-ok" : "is-todo"}"><span class="guard-check" aria-hidden="true">${ok ? "✓" : "!"}</span>${esc(label)}<span class="sr-only">${ok ? ": cumplido" : ": falta"}</span></li>`).join("")}</ul>
        ${missing ? `<p class="guard-note">Quedan ${missing} ${missing === 1 ? "dato núcleo" : "datos núcleo"} sin responder. No impiden firmar: quedan como «Sin responder», nunca como «No».</p>` : ""}
        ${!canSign ? `<p class="guard-note">${r.permissions.editClinical ? "Tu rol puede cargar datos pero no firmar documentos." : "Tu rol consulta los pendientes: no carga datos ni firma documentos."}</p>` : ""}
        <div class="guard-actions">
          ${canSign && ready ? `<button class="btn btn-primary" type="button" data-guard-sign="${it.kind}" data-guard-patient="${esc(p.id)}">Firmar ${isAdm ? "ingreso" : "epicrisis"}</button>` : ""}
          <button class="btn ${canSign && ready ? "btn-secondary" : "btn-primary"}" type="button" data-open-patient="${esc(p.id)}" data-target-route="${route}">${ready ? `Ver ${isAdm ? "ingreso" : "epicrisis"} completo` : "Abrir la ficha para prepararlo"}</button>
        </div>
        <p class="guard-note">Al firmar, el documento queda validado. Para corregirlo después se crea una enmienda con su motivo.</p>`;
    } else if (it.kind === "fill") {
      const now = coreMissingFields(p);
      // Los que faltaban al abrir siguen a la vista aunque ya se hayan respondido; se suman los que abre una rama.
      if (!ui.guardFill || ui.guardFill.key !== it.key) ui.guardFill = { key: it.key, pid: p.id, keys: now.map((f) => f.key) };
      const keys = [...ui.guardFill.keys, ...now.map((f) => f.key).filter((k) => !ui.guardFill.keys.includes(k))];
      const all = SCHEMA.ADMISSION_SECTIONS.flatMap((sec) => sec.fields);
      const fields = keys.map((k) => all.find((f) => f.key === k)).filter((f) => f && SCHEMA.conditionMet(p, f));
      const canEdit = r.permissions.editClinical;
      const left = now.length;
      const nextName = next ? next.p.fullName.split(" ")[0] : null;
      body = `
        <h2 class="guard-title">Completar ingreso</h2>
        <p class="panel-sub">Solo ${ui.guardFill.keys.length === 1 ? "el dato que falta" : `los ${ui.guardFill.keys.length} datos que faltan`}. Se guarda en la ficha de ${esc(p.fullName.split(" ")[0])} apenas lo cargás; lo que dejes vacío queda «Sin responder».</p>
        <div class="form-grid guard-fields">${fields.map((f) => fieldControlHtml(f, p, canEdit)).join("")}</div>
        <p class="guard-note" role="status">${left ? `${left === 1 ? "Queda 1 dato" : `Quedan ${left} datos`} sin responder.${canEdit ? " Se guarda solo apenas lo cargás." : " Tu rol puede ver la ficha pero no cargar datos."}` : "Ingreso completo: ya no quedan datos núcleo sin responder."}</p>
        ${canEdit ? `<div class="guard-actions"><button class="btn btn-primary" type="button" data-guard-next="${next ? esc(next.key) : ""}">${nextName ? `Guardar y seguir con ${esc(nextName)}` : "Guardar"}</button></div>` : ""}`;
    } else {
      body = `
        <h2 class="guard-title">${it.kind === "resp" ? "Revisar cronología respiratoria" : "Revisar cronología"}</h2>
        <p class="panel-sub">${esc(it.text)}.</p>
        <p class="guard-note">${it.kind === "resp" ? "La cobertura respiratoria todavía no está confirmada. Registrá el último cambio de soporte o confirmá la cobertura para cerrarla." : "Corregí el registro en su cronología: los días, totales y resúmenes se recalculan solos."}</p>
        <div class="guard-actions"><button class="btn btn-primary" type="button" data-he-goto="${esc(p.id)}" data-he-goto-tab="${esc(it.tab)}">Abrir la cronología</button></div>`;
    }
    return `<section class="panel guard-panel" aria-label="Resolver: ${esc(it.text)} de ${esc(p.fullName)}">${band}<div class="guard-body">${body}</div>${foot}</section>`;
  }

  // ===================== RECEPCIONES (PED-06) =====================
  // Libro de recepción de nacimientos: todos los recién nacidos recibidos, se internen o no.
  // Se carga con un formulario corto o transcribiendo a mano la foto de la planilla. Sin lectura
  // automática: en esta etapa no hay IA (docs/14). Las fotos viven solo en la pantalla: no se guardan.
  // Son hasta dos porque el libro y la cartilla ocupan dos hojas (docs/17 PED-64).
  const REC_DESTINATIONS = ["Internación conjunta", "Neonatología", "Derivado a otra institución", "Fallecido en sala de partos"];

  function fromReception(p, key) {
    const link = p && p.admission && p.admission.fromReception;
    if (!link || !(link.keys || []).includes(key)) return null;
    return (state.receptions || []).find((r) => r.id === link.id) || null;
  }

  const REC_PHOTO_ORIGINS = ["Libro de partos", "Carnet perinatal online", "Cartilla de sala de partos"]; // docs/17 PED-64
  const REC_ORIGIN_HINT = {
    "Libro de partos": "Es el más completo. Ocupa dos páginas: sacá una foto de cada una. Al ampliar, buscá el mismo renglón en las dos: pueden estar un poco corridos.",
    "Carnet perinatal online": "Podés cargar una captura de pantalla.",
    "Cartilla de sala de partos": "Son dos hojas: sacá una foto de cada una."
  };
  const REC_PERIODS = [["30", "Últimos 30 días"], ["90", "Últimos 90 días"], ["all", "Todas las cargadas"]];

  // Estado a los 28 días de los nacidos acá (docs/17 PED-66). Sale de lo que la app ya sabe; si no
  // alcanza, se responde a mano. Lo no averiguado queda sin responder.
  function recStatus28(rec) { return INDICATORS.status28(rec, rec.patientId ? INDICATORS.lastEpisode(state.patients, state.patients.find((p) => p.id === rec.patientId)) : null, serviceToday()); }
  function recStatus28Html(rec, canAdd) {
    const s = recStatus28(rec);
    const label = s.state === "pending" ? `Los cumple el ${ENG.fmtDate(s.due)}` : s.state === "alive" ? "Vivo" : s.state === "dead" ? `Falleció${s.age === null ? "" : ` a los ${s.age} ${s.age === 1 ? "día" : "días"}`}` : "Sin responder";
    const manual = canAdd && !s.derived;
    return manual ? `<button class="btn btn-ghost btn-sm" type="button" data-rec-28="${esc(rec.id)}" aria-label="Estado a los 28 días: ${esc(label)}. Cambiar">${esc(label)}</button>` : esc(label);
  }
  function openStatus28Modal(rec) {
    const s = rec.status28 || {};
    ui.rec28 = rec.id;
    openModal("Estado a los 28 días", `
      <p class="field-hint" style="margin:0 0 12px">RN de ${esc(rec.f.motherName || "madre sin consignar")}, del ${esc(ENG.fmtDate(rec.date))}. Se usa para la mortalidad neonatal del hospital. Si no se sabe, dejalo «Sin responder».</p>
      <div class="form-grid">
        <div class="field"><label for="r28-state">¿Cómo está?</label><select class="select" id="r28-state"><option value="">Sin responder</option>${["Vivo", "Fallecido"].map((o) => `<option ${o === s.state ? "selected" : ""}>${o}</option>`).join("")}</select></div>
        <div class="field" id="r28-date-box" ${s.state === "Fallecido" ? "" : "hidden"}><label for="r28-date">Fecha del fallecimiento <span class="req">*</span></label><input class="input" id="r28-date" type="date" min="${esc(rec.date)}" max="${ENG.latestToday()}" value="${esc(s.deathDate || "")}" /></div>
      </div>`,
      `<button class="btn btn-secondary" type="button" data-close-modal>Cancelar</button><button class="btn btn-primary" type="button" id="r28-save">Guardar</button>`);
  }
  function saveStatus28() {
    const rec = (state.receptions || []).find((r) => r.id === ui.rec28);
    if (!rec || !activeRole().permissions.receptions) return;
    const st28 = document.getElementById("r28-state").value;
    const deathDate = st28 === "Fallecido" ? document.getElementById("r28-date").value : "";
    if (st28 === "Fallecido" && !(deathDate >= rec.date && deathDate <= ENG.latestToday())) { toast("Cargá la fecha del fallecimiento, entre el nacimiento y hoy."); return; }
    const before = rec.status28 ? rec.status28.state : "Sin responder";
    if (st28) rec.status28 = Object.assign({ state: st28, by: activeRole().name }, deathDate ? { deathDate } : {});
    else delete rec.status28;
    saveState();
    logAudit("Estado a los 28 días", rec.id, `${before} → ${st28 || "Sin responder"}${deathDate ? ` (${ENG.fmtDate(deathDate)})` : ""}`);
    closeModal();
    render();
  }

  function recFields() {
    return COHORT.REC_PATIENT_KEYS.concat(COHORT.REC_KEYS).map((k) => SCHEMA.FIELD_BY_KEY[k]).filter(Boolean);
  }

  function recVisible(f, vals) {
    const c = f.showIf;
    if (!c) return true;
    const parent = SCHEMA.FIELD_BY_KEY[c.key];
    if (parent && parent.showIf && !recVisible(parent, vals)) return false;
    const v = vals[c.key];
    return c.eq !== undefined ? v === c.eq : c.in ? c.in.includes(v) : true;
  }

  function recDisplay(r, key) {
    const v = r.f[key];
    if (v === "" || v === undefined || v === null) return "—";
    const f = SCHEMA.FIELD_BY_KEY[key];
    return f ? fieldDisplayValue(f, v) : String(v);
  }

  function viewRecepciones() {
    const r = activeRole();
    const canAdd = r.permissions.receptions;
    const clinical = r.permissions.viewClinical;
    const period = ui.recPeriod || "30";
    const since = period === "all" ? "" : daysBefore(serviceToday(), Number(period));
    const all = (state.receptions || []).filter((x) => x.date >= since);
    const q = fold(ui.recSearch || "");
    const dest = ui.recDest || "all";
    const list = all.filter((x) => (dest === "all" || x.destination === dest)
      && (!q || fold(`${x.id} ${x.f.motherName} ${x.f.motherDni} ${x.receivedBy}`).includes(q)))
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
    const n = all.length;
    const pct = (k) => (n ? Math.round((100 * k) / n) : 0);
    const resus = all.filter((x) => x.f.resuscitation === "Sí").length;
    const toNeo = all.filter((x) => x.destination === "Neonatología").length;
    const preterm = all.filter((x) => ENG.num(x.f.gaWeeks) !== null && ENG.num(x.f.gaWeeks) < 37).length;
    const lbw = all.filter((x) => ENG.num(x.f.birthWeight) !== null && ENG.num(x.f.birthWeight) < 2500).length;
    const recKpi = (label, value, note) => `
      <div class="kpi kpi-static"><span class="kpi-label">${esc(label)}</span><span class="kpi-value num">${value}</span><span class="kpi-note">${esc(note)}</span></div>`;
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Recepciones</h1>
          <p class="page-desc">Libro de recepción de nacimientos: todos los recién nacidos recibidos en sala de partos, se internen o no. ${clinical ? "Si se internan, «Internar» abre el ingreso con estos datos ya cargados." : "Si el destino es Neonatología, el equipo de Neonatología lo interna con estos datos, sin volver a cargarlos."}</p>
        </div>
        <div class="page-actions">
          ${canAdd ? `<button class="btn btn-secondary" type="button" data-rec-new="foto">Pasar datos de una foto</button>
          <button class="btn btn-primary" type="button" data-rec-new="formulario">Nueva recepción</button>` : ""}
        </div>
      </div>
      <div class="kpis">
        ${recKpi("Nacimientos recibidos", n, REC_PERIODS.find(([k]) => k === period)[1])}
        ${recKpi("Reanimación", `${pct(resus)} %`, `${resus} de ${n}`)}
        ${recKpi("Internados en Neo", `${pct(toNeo)} %`, `${toNeo} de ${n}`)}
        ${recKpi("Prematuros (< 37 sem)", preterm, `${lbw} con menos de 2.500 g`)}
      </div>
      <section class="panel">
        <div class="panel-head">
          <div><h2 class="panel-title">Nacimientos</h2><p class="panel-sub">${list.length} de ${n} · de lo más reciente a lo más antiguo</p></div>
          <div class="rec-filters">
            <input class="input" id="rec-search" type="search" placeholder="Buscar por madre, DNI o quién recibió" value="${esc(ui.recSearch || "")}" aria-label="Buscar recepción" />
            <select class="select" id="rec-period" aria-label="Período">${REC_PERIODS.map(([k, l]) => `<option value="${k}" ${k === period ? "selected" : ""}>${l}</option>`).join("")}</select>
            <select class="select" id="rec-dest" aria-label="Filtrar por destino">
              <option value="all">Todos los destinos</option>
              ${REC_DESTINATIONS.map((d) => `<option ${d === dest ? "selected" : ""}>${esc(d)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="panel-body tight">
          <div class="table-wrap">
            <table class="clinical-table rec-table">
              <thead><tr><th>Fecha y hora</th><th>Madre</th><th>Sexo</th><th>EG</th><th>Peso</th><th>Apgar</th><th>Reanimación</th><th>Destino</th><th>A los 28 días</th><th>Recibió</th><th><span class="sr-only">Acciones</span></th></tr></thead>
              <tbody>
                ${list.map((x) => {
                  const p = x.patientId ? state.patients.find((pp) => pp.id === x.patientId) : null;
                  const action = !clinical
                    ? (p ? `<span class="status-pill status-hosp">Internado</span>` : x.destination === "Neonatología" ? `<span class="field-hint">A internar</span>` : "")
                    : p
                    ? `<button class="btn btn-ghost btn-sm" type="button" data-open-patient="${esc(p.id)}" data-target-route="ingreso">Ver ingreso</button>`
                    : x.destination === "Neonatología" && canAdmit()
                      ? `<button class="btn btn-secondary btn-sm" type="button" data-rec-admit="${esc(x.id)}">Internar</button>`
                      : "";
                  return `<tr>
                    <td class="mono">${esc(ENG.fmtDate(x.date))} ${esc(x.time || "")}${x.source === "foto" ? `<div class="field-hint" title="Transcripta de la foto">Foto${x.photoOrigin ? `: ${esc(x.photoOrigin.toLowerCase())}${x.photoPages === 2 ? ", dos hojas" : ""}` : ""}</div>` : ""}</td>
                    <td>${esc(x.f.motherName || "—")}</td>
                    <td>${esc(recDisplay(x, "sex"))}</td>
                    <td class="num">${esc(ENG.fmtGa(x.f.gaWeeks, x.f.gaDays, "—"))}</td>
                    <td class="num">${esc(ENG.fmtWeight(x.f.birthWeight, "—"))}</td>
                    <td class="num">${esc(`${x.f.apgar1 === "" ? "—" : x.f.apgar1} / ${x.f.apgar5 === "" ? "—" : x.f.apgar5}`)}</td>
                    <td>${esc(recDisplay(x, "resuscitation"))}</td>
                    <td>${esc(x.destination || "—")}${x.level ? ` · ${esc(sectorName(x.level))}` : ""}</td>
                    <td>${recStatus28Html(x, canAdd)}</td>
                    <td>${esc(x.receivedBy || "—")}${x.loadedBy && x.loadedBy !== x.receivedBy ? `<div class="field-hint">Cargó ${esc(x.loadedBy)}</div>` : ""}</td>
                    <td>${action}</td>
                  </tr>`;
                }).join("") || `<tr><td colspan="11" class="empty-state">No hay recepciones con ese filtro.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </section>`;
  }

  // Planilla de recepción de EJEMPLO (ficticia) para la simulación de la foto.
  function receptionPhotoSvg() {
    const line = (y, label, value) => `<text x="24" y="${y}" class="ph-l">${label}</text><line x1="190" y1="${y + 4}" x2="460" y2="${y + 4}" class="ph-r"/><text x="196" y="${y}" class="ph-h">${value}</text>`;
    return `<svg class="rec-photo" viewBox="0 0 480 560" role="img" aria-label="Foto de ejemplo de una planilla de recepción completada a mano (ficticia)">
      <rect x="6" y="6" width="468" height="548" rx="6" class="ph-bg" transform="rotate(-0.8 240 280)"/>
      <text x="24" y="44" class="ph-t">PLANILLA DE RECEPCIÓN DEL RECIÉN NACIDO</text>
      <text x="24" y="64" class="ph-l">Servicio de Neonatología · EJEMPLO FICTICIO</text>
      ${line(104, "Fecha / hora", "21/11/2026   03:40")}
      ${line(140, "Madre", "Valeria Quiroga")}
      ${line(176, "DNI madre", "38.204.117")}
      ${line(212, "Sexo", "Masc.")}
      ${line(248, "EG (sem+días)", "33+4")}
      ${line(284, "Peso (g)", "1.980")}
      ${line(320, "Tipo de parto", "Cesárea urgencia")}
      ${line(356, "Líquido amniótico", "Claro")}
      ${line(392, "Apgar 1 / 5", "6 / 8")}
      ${line(428, "Reanimación", "Sí · VPPI + CPAP, FiO₂ 40 %")}
      ${line(464, "Destino", "Neo · UTI 1")}
      ${line(500, "Recibió", "Dra. Torres")}
    </svg>`;
  }

  function receptionFormHtml(vals, extra, withPhoto) {
    const fields = recFields().filter((f) => recVisible(f, vals));
    const ctl = (f) => {
      const v = vals[f.key] === undefined ? "" : vals[f.key];
      const id = `rec-${f.key}`;
      if (f.type === "select") {
        return `<div class="field${v === "" ? " is-empty" : ""}"><label for="${id}">${esc(f.label)}</label><select class="select" id="${id}" data-rfield="${f.key}"><option value="">Sin responder</option>${optionPairs(f).map(([val, lab]) => `<option value="${esc(val)}" ${String(val) === String(v) ? "selected" : ""}>${esc(lab)}</option>`).join("")}</select></div>`;
      }
      const type = f.type === "number" ? "number" : "text";
      return `<div class="field${v === "" ? " is-empty" : ""}"><label for="${id}">${esc(f.label)}</label><input class="input${type === "number" ? " num" : ""}" id="${id}" type="${type}" data-rfield="${f.key}" value="${esc(v)}" placeholder="Sin responder" ${f.min !== undefined ? `min="${f.min}"` : ""} ${f.max !== undefined ? `max="${f.max}"` : ""} ${f.step ? `step="${f.step}"` : ""} /></div>`;
    };
    const form = `
      <div class="form-grid">
        <div class="field"><label for="rec-date">Fecha de nacimiento <span class="req">*</span></label><input class="input" id="rec-date" type="date" value="${esc(extra.date || "")}" max="${ENG.latestToday()}" /></div>
        <div class="field"><label for="rec-time">Hora</label><input class="input" id="rec-time" type="time" value="${esc(extra.time || "")}" /></div>
        ${fields.map(ctl).join("")}
        <div class="field"><label for="rec-destination">Destino <span class="req">*</span></label><select class="select" id="rec-destination" data-rextra="destination"><option value="">Sin responder</option>${REC_DESTINATIONS.map((d) => `<option ${d === extra.destination ? "selected" : ""}>${esc(d)}</option>`).join("")}</select></div>
        ${extra.destination === "Neonatología" && canAdmit() ? `<div class="field"><label for="rec-level">Nivel de cuidados</label><select class="select" id="rec-level"><option value="">Sin asignar</option>${DATA.SECTORS.map((s) => `<option value="${esc(s.id)}" ${s.id === extra.level ? "selected" : ""}>${esc(levelOptionLabel(s))}</option>`).join("")}</select>${levelProtocolHint()}</div>` : ""}
        <div class="field"><label for="rec-by">Recibió</label><input class="input" id="rec-by" value="${esc(extra.receivedBy || "")}" /></div>
      </div>`;
    return withPhoto
      ? `<div class="banner banner-warn" style="margin-bottom:12px"><div><strong>La aplicación no lee las fotos.</strong> Sirven para tenerlas al lado mientras pasás los datos al formulario. Quedan solo en esta ventana: no se guardan ni se envían.</div></div>
         <div class="rec-photo-split"><div>
           <div class="field"><label for="rec-origin">¿De dónde son las fotos? <span class="req">*</span></label><select class="select" id="rec-origin" data-rextra="photoOrigin"><option value="">Elegir</option>${REC_PHOTO_ORIGINS.map((o) => `<option ${o === extra.photoOrigin ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>${REC_ORIGIN_HINT[extra.photoOrigin] ? `<span class="field-hint">${REC_ORIGIN_HINT[extra.photoOrigin]}</span>` : ""}</div>
           ${recPhotoHtml()}</div><div>${form}</div></div>`
      : `<p class="field-hint" style="margin:0 0 12px">Lo que no completes queda «Sin responder». ${canAdmit() ? "Con destino Neonatología, «Internar» abre el ingreso con estos datos." : "Con destino Neonatología, lo interna el equipo de Neonatología con estos datos."}</p>${form}`;
  }

  // ui.recPhotos = [hoja 1, hoja 2], cada una { url, zoom } o null.
  const recPhotos = () => ui.recPhotos || (ui.recPhotos = [null, null]);
  function recPhotoHtml() {
    const pages = recPhotos();
    const pick = (label, i, extra) => `<label class="btn btn-secondary btn-sm file-btn">${label}<input type="file" accept="image/*" ${extra} data-rec-photo="${i}" aria-label="${label} de la hoja ${i + 1}" /></label>`;
    const page = (ph, i) => `<div class="rec-page"><h3 class="rec-page-title">Hoja ${i + 1}${i ? ` <span>si la planilla tiene dos</span>` : ""}</h3>
      <div class="rec-photo-actions">${pick(ph ? "Repetir foto" : "Tomar foto", i, 'capture="environment"')}${pick("Elegir imagen", i, "")}
        ${ph ? `<button class="btn btn-ghost btn-sm" type="button" data-rec-zoom="${i}" aria-pressed="${!!ph.zoom}">${ph.zoom ? "Ver entera" : "Ampliar"}</button><button class="btn btn-ghost btn-sm" type="button" data-rec-drop="${i}">Quitar</button>` : ""}</div>
      ${ph ? `<div class="rec-photo-view${ph.zoom ? " is-zoom" : ""}" tabindex="0" aria-label="Foto de la hoja ${i + 1}; ampliada se puede desplazar"><img src="${ph.url}" alt="Foto de la hoja ${i + 1}" /></div>` : ""}</div>`;
    return `${pages.map(page).join("")}${pages.some(Boolean) ? "" : `<p class="field-hint">Ejemplo ficticio:</p>${receptionPhotoSvg()}`}`;
  }
  function dropRecPhoto(i) {
    const pages = recPhotos();
    (i === undefined ? [0, 1] : [i]).forEach((k) => { if (pages[k]) URL.revokeObjectURL(pages[k].url); pages[k] = null; });
  }
  // Redibuja el formulario sin perder lo tipeado.
  function redrawReception() {
    const { vals, extra } = readReceptionForm();
    ui.recDraft.vals = Object.assign(ui.recDraft.vals, vals);
    ui.recDraft.extra = extra;
    document.getElementById("modal-body").innerHTML = receptionFormHtml(ui.recDraft.vals, ui.recDraft.extra, true);
    enhanceSelects(document.getElementById("modal-body"));
  }

  function readReceptionForm() {
    const vals = {};
    document.querySelectorAll("[data-rfield]").forEach((el) => {
      const f = SCHEMA.FIELD_BY_KEY[el.getAttribute("data-rfield")];
      vals[f.key] = f.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value;
    });
    const extra = {
      date: document.getElementById("rec-date")?.value || "",
      time: document.getElementById("rec-time")?.value || "",
      destination: document.getElementById("rec-destination")?.value || "",
      level: document.getElementById("rec-level")?.value || "",
      receivedBy: (document.getElementById("rec-by")?.value || "").trim(),
      photoOrigin: document.getElementById("rec-origin")?.value || ""
    };
    return { vals, extra };
  }

  function openReceptionModal(source, vals, extra) {
    ui.recDraft = { source, vals: vals || {}, extra: extra || { date: ENG.latestToday(), receivedBy: canAdmit() ? activeRole().name : "" } };
    openModal(
      source === "foto" ? "Nueva recepción desde fotos" : "Nueva recepción",
      receptionFormHtml(ui.recDraft.vals, ui.recDraft.extra, source === "foto"),
      `<button class="btn btn-secondary" type="button" data-close-modal>Cancelar</button>
       ${source === "foto" ? `<button class="btn btn-secondary" type="button" id="rec-save-next">Guardar y pasar otro renglón</button>` : ""}
       <button class="btn btn-primary" type="button" id="rec-save">Guardar recepción</button>`
    );
    document.querySelector(".modal-dialog")?.classList.toggle("modal-wide", source === "foto");
  }

  // Al internar se crea el ingreso con lo ya cargado; esos campos quedan «tomados de Recepciones».
  function admitFromReception(rec) {
    const newId = nextCorrelativeId();
    const f = rec.f;
    const p = DATA.createBlankPatient({
      id: newId, fullName: `RN de ${f.motherName || "madre sin consignar"}`, motherName: f.motherName || "", sex: f.sex || "",
      birthDate: rec.date, admitDate: rec.date, sector: rec.level || "", gaWeeks: f.gaWeeks, gaDays: f.gaDays, birthWeight: f.birthWeight
    });
    p.birthTime = rec.time || "";
    p.motherDni = f.motherDni || "";
    const keys = ["birthDate", "birthTime"];
    for (const k of COHORT.REC_PATIENT_KEYS) if (f[k] !== "" && f[k] !== undefined) { p[k] = f[k]; keys.push(k); }
    for (const k of COHORT.REC_KEYS) if (f[k] !== "" && f[k] !== undefined) { p.admission[k] = f[k]; keys.push(k); }
    p.admission.origin = "Intramuros";
    p.admission.originSector = "Sala de partos";
    p.admission.fromReception = { id: rec.id, keys };
    DATA.ensureCareFields(p, ENG.todayFor(p));
    state.patients.unshift(p);
    rec.patientId = newId;
    saveState();
    logAudit("Internación desde Recepciones", `${newId} (${p.fullName})`, `${rec.id} · ${keys.length} datos tomados de la recepción`);
    return p;
  }

  // ===================== INGRESO =====================
  // Ingreso rápido en la misma página (los datos mínimos para abrir la cuna) y las fichas
  // completas por terminar o firmar. El mismo formulario rápido se usa desde Inicio y las cunas.
  function quickAdmissionFields(presetSector) {
    return `
      <div class="form-grid">
        <div class="field"><label for="np-name">Nombre o «RN de …» <span class="req">*</span></label><input class="input" id="np-name" placeholder="Ej. RN de Laura Rojas" /></div>
        <div class="field"><label for="np-sex">Sexo</label><select class="select" id="np-sex"><option value="">Sin consignar</option><option value="F">Femenino</option><option value="M">Masculino</option><option value="I">Indeterminado</option></select></div>
        <div class="field"><label for="np-hc">N° de historia clínica</label><input class="input mono" id="np-hc" placeholder="Opcional" /></div>
        <div class="field"><label for="np-case">N.º de caso</label><input class="input mono" id="np-case" placeholder="Opcional" /><span class="field-hint">El de esta internación</span></div>
        <div class="field"><label for="np-mother">Nombre de la madre</label><input class="input" id="np-mother" placeholder="Opcional" /></div>
        <div class="field"><label for="np-bdate">Fecha de nacimiento</label><input class="input" id="np-bdate" type="date" /></div>
        <div class="field"><label for="np-adate">Fecha de ingreso a la unidad</label><input class="input" id="np-adate" type="date" value="${ENG.latestToday()}" max="${ENG.latestToday()}" /></div>
        <div class="field"><label for="np-sector">Nivel de cuidados</label><select class="select" id="np-sector"><option value="">Sin asignar</option>${DATA.SECTORS.map((s) => `<option value="${esc(s.id)}" ${s.id === presetSector ? "selected" : ""}>${esc(levelOptionLabel(s))}</option>`).join("")}</select>${levelProtocolHint()}</div>
        <div class="field"><label for="np-gaw">EG semanas</label><input class="input num" id="np-gaw" type="number" min="22" max="43" placeholder="Opcional" /></div>
        <div class="field"><label for="np-gad">EG días</label><input class="input num" id="np-gad" type="number" min="0" max="6" placeholder="Opcional" /></div>
        <div class="field"><label for="np-wt">Peso al nacer (g)</label><input class="input num" id="np-wt" type="number" min="350" max="5500" placeholder="Opcional" /></div>
      </div>`;
  }

  function viewIngresos() {
    const r = activeRole();
    const q = fold(ui.ingresoSearch || "");
    const match = (p) => !q || fold(`${p.fullName} ${p.hc || ""} ${p.admission.caseNumber || ""} ${p.id}`).includes(q);
    const pending = state.patients.filter((p) => (p.status === "ingreso_incompleto" || (isActive(p) && !p.admissionDraft.validated)) && match(p));
    const signed = state.patients.filter((p) => isActive(p) && p.admissionDraft.validated && match(p));
    const row = (p, note, tone) => `
      <button class="he-item" type="button" data-open-patient="${esc(p.id)}" data-target-route="ingreso">
        <span class="he-item-name">${esc(p.fullName)}</span>
        <span class="he-item-meta">${esc(ENG.fmtGa(p.gaWeeks, p.gaDays, "EG s/d"))} sem · ${esc(ENG.fmtWeight(p.birthWeight, "peso s/d"))} · ingresó ${esc(ENG.fmtDate(p.admitDate) || "—")}</span>
        <span class="he-item-foot"><span class="status-pill status-${tone}">${esc(note)}</span>${coreMissingFields(p).length ? `<span class="he-pend">${coreMissingFields(p).length} dato(s) del ingreso sin responder</span>` : ""}</span>
      </button>`;
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Ingreso</h1>
          <p class="page-desc">El ingreso rápido abre la cuna con lo mínimo; la ficha completa (antecedentes, parto, reanimación y diagnósticos) se termina después y se firma.</p>
        </div>
        <div class="page-actions"><button class="btn btn-secondary" type="button" data-arrest-prenatal>Hoja de paro antes de nacer</button></div>
      </div>
      <div class="ing-grid">
        ${r.permissions.createPatient ? `
        <section class="panel">
          <div class="panel-head"><div><h2 class="panel-title">Ingreso rápido</h2><p class="panel-sub">Solo el nombre es obligatorio. Lo que no completes queda «Sin responder»: la app nunca inventa datos clínicos</p></div></div>
          <div class="panel-body">
            ${quickAdmissionFields("")}
            <div class="form-actions">
              <button class="btn btn-secondary" type="button" id="confirm-new-patient" data-after="stay">Crear y seguir ingresando</button>
              <button class="btn btn-primary" type="button" id="confirm-new-patient-full">Crear y completar la ficha</button>
            </div>
          </div>
        </section>` : ""}
        <section class="panel">
          <div class="panel-head">
            <div><h2 class="panel-title">Fichas de ingreso</h2><p class="panel-sub">${pending.length} por completar o firmar · ${signed.length} firmadas de internados</p></div>
            <input class="input" id="ingreso-search" type="search" placeholder="Buscar" value="${esc(ui.ingresoSearch || "")}" aria-label="Buscar ficha de ingreso" />
          </div>
          <div class="panel-body he-items ing-list">
            ${pending.length ? `<h3 class="list-group">Por completar o firmar</h3>${pending.map((p) => row(p, p.status === "ingreso_incompleto" ? "Ingreso incompleto" : "Sin firmar", "warn")).join("")}` : ""}
            ${signed.length ? `<h3 class="list-group">Firmadas</h3>${signed.map((p) => row(p, "Firmado", "ok")).join("")}` : ""}
            ${!pending.length && !signed.length ? `<p class="empty-state">Ninguna ficha coincide.</p>` : ""}
          </div>
        </section>
      </div>`;
  }

  // ===================== VIEW 5: EPICRISIS =====================
  // Indicaciones al alta (PED-18 y docs/16 PED-58): un botón abre la hoja con la plantilla del servicio,
  // editable. El texto es el mismo campo «Indicaciones y controles» del egreso que toma la epicrisis;
  // editar la plantilla en Configuración no toca documentos.
  function dischargeTemplate() {
    return (state.indicationTemplates || []).find((t) => t.kind === "discharge" && t.active !== false) || null;
  }
  const dischargeEditable = (p) => activeRole().permissions.editClinical && !p.epicrisisDraft.validated;
  function dischargeTemplateBarHtml(p, canEdit) {
    if (!canEdit) return "";
    const has = !!String(p.discharge.indications || "").trim();
    return `
      <div class="tpl-use-bar" data-panel="discharge-tpl">
        <span>${has ? "Hoja para entregar con estas indicaciones y la medicación." : "Escribilas en el cuadro de arriba o partí de la plantilla del servicio."}</span>
        <button class="btn btn-secondary btn-sm" type="button" data-open-discharge>${has ? "Ver e imprimir" : "Usar plantilla"}</button>
      </div>`;
  }
  // Lo que conviene resolver antes de entregar la hoja. No impide descargarla.
  function dischargeSheetIssues(p) {
    const d = p.discharge;
    const doc = (ENG.dischargeSheet(p) || "").replace(/^Firma y sello.*$/m, "");
    return [
      doc.includes("_____") && "Quedan espacios _____ por completar.",
      !p.epicrisisDraft.validated && !d.requiresMeds && "Medicación al alta: sin responder. No sale en la hoja.",
      !p.epicrisisDraft.validated && d.requiresMeds === "Sí" && !String(d.medications || "").trim() && "Requiere medicación, pero no está escrita. No sale en la hoja.",
      !p.epicrisisDraft.validated && "Sale como borrador hasta validar la epicrisis."
    ].filter(Boolean);
  }
  function refreshDischargeSheet(p) {
    const text = ui.disInd.text;
    // La vista previa usa lo escrito aunque todavía no esté guardado.
    const view = Object.assign({}, p, { discharge: Object.assign({}, p.discharge, { indications: text }) });
    const doc = dischargeDocument(view);
    const issues = dischargeSheetIssues(view);
    document.getElementById("doc-preview").innerHTML = doc.text ? docSheetHtml(p, doc) : `<div class="empty-state"><strong>${dischargeEditable(p) ? "La hoja está vacía" : "Sin indicaciones al alta"}</strong>${dischargeEditable(p) ? "Escribí las indicaciones o usá la plantilla." : "Todavía no hay nada cargado."}</div>`;
    document.getElementById("dis-ind-issues").innerHTML = issues.length ? `<ul>${issues.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
    const status = document.getElementById("dis-ind-state");
    if (status) status.textContent = text === String(p.discharge.indications || "") ? (text ? "Guardado en la ficha." : "") : "Todavía sin guardar en la ficha.";
    ["doc-dl-docx", "doc-dl-pdf"].forEach((id) => { document.getElementById(id).disabled = !doc.text; });
  }
  function openDischargeInstructions() {
    const p = activePatient();
    if (!p || p.discharge.condition === "Fallecido") return;
    const canEdit = dischargeEditable(p);
    const tpl = dischargeTemplate();
    const own = String(p.discharge.indications || "");
    ui.disInd = { text: own.trim() || !canEdit || !tpl ? own : tpl.text };
    ui.docDl = { kind: "discharge" };
    openModal(
      `Indicaciones al alta · ${p.fullName}`,
      `${decisionNote(28)}
      ${canEdit ? `
        <div class="field dis-ind-edit">
          <label class="field-label" for="dis-ind-text">Indicaciones y controles</label>
          <textarea class="textarea" id="dis-ind-text" rows="8">${esc(ui.disInd.text)}</textarea>
          <div class="dis-ind-bar">
            <span class="field-hint" id="dis-ind-state" role="status"></span>
            ${tpl ? `<button class="btn btn-secondary btn-sm" type="button" id="dis-ind-tpl">Usar plantilla</button>` : ""}
          </div>
        </div>` : ""}
      <div class="dis-ind-issues" id="dis-ind-issues"></div>
      <div id="doc-preview" class="docv"></div>`,
      `<button class="btn btn-secondary" type="button" data-close-modal>Cerrar</button>
       ${canEdit ? `<button class="btn btn-secondary" type="button" id="dis-ind-save">Guardar</button>` : ""}
       <button class="btn btn-secondary" type="button" id="doc-dl-docx">${canEdit ? "Guardar y descargar Word" : "Descargar Word (.docx)"}</button>
       <button class="btn btn-primary" type="button" id="doc-dl-pdf">${canEdit ? "Guardar y descargar PDF" : "Descargar PDF"}</button>`
    );
    document.querySelector(".modal-dialog")?.classList.add("modal-wide");
    refreshDischargeSheet(p);
    const ta = document.getElementById("dis-ind-text");
    if (!ta) return;
    ta.oninput = () => { ui.disInd.text = ta.value; refreshDischargeSheet(p); };
    // Como los demás campos: lo escrito se guarda al salir del cuadro, aunque se cierre sin «Guardar».
    ta.onchange = () => { ta.oninput(); saveDischargeInstructions(p); refreshDischargeSheet(p); };
    document.getElementById("dis-ind-save").onclick = () => { saveDischargeInstructions(p); closeModal(); toast("Indicaciones al alta guardadas en la ficha."); };
    const back = document.getElementById("dis-ind-tpl");
    if (back) back.onclick = () => {
      // Con texto propio se pide un segundo clic: la plantilla lo reemplaza completo.
      if (ta.value.trim() && ta.value !== tpl.text && !back.dataset.sure) { back.dataset.sure = "1"; back.textContent = "Reemplazar lo escrito"; return; }
      delete back.dataset.sure;
      back.textContent = "Usar plantilla";
      ta.value = tpl.text;
      ta.oninput();
      ta.focus();
    };
  }
  // Un solo dato: lo escrito en la hoja es «Indicaciones y controles» del egreso.
  function saveDischargeInstructions(p) {
    if (!ui.disInd || !dischargeEditable(p) || ui.disInd.text === String(p.discharge.indications || "")) return;
    const tpl = dischargeTemplate();
    p.discharge.indications = ui.disInd.text;
    saveState();
    logAudit("Indicaciones al alta", `${p.id} (${p.fullName})`, tpl && ui.disInd.text === tpl.text ? `Completadas con la plantilla «${tpl.name}»` : "Texto editado");
    render();
  }

  // Dato único: las pesquisas metabólica y auditivas se cargan en Prematurez y screening; acá se leen.
  function screeningReadoutHtml(p) {
    const d = p.discharge;
    if (d.condition === "Fallecido") return "";
    return `<div class="screen-read">${[["Endocrino-metabólica", "screenFei"], ["Endocrino-metabólica ampliada", "screenFeiExt"], ["EOA", "screenOea"], ["AABR", "screenAbr"]].map(([lab, k]) => `<div><span class="derived-label">${lab}</span><strong>${esc(d[k] || "Sin responder")}</strong>${d[`${k}Date`] ? `<span class="field-hint">${esc(ENG.fmtDate(d[`${k}Date`]))}</span>` : ""}</div>`).join("")}
      <button class="btn btn-ghost btn-sm" type="button" data-he-tab="prematurez">Cargar en Prematurez y screening</button></div>`;
  }

  function viewEpicrisis() {
    const p = activePatient();
    if (!p) return `<div class="empty-state"><strong>Sin paciente seleccionado</strong></div>`;
    const r = activeRole();
    const canEdit = r.permissions.editClinical;
    const dis = canEdit ? "" : "disabled";
    const d = p.discharge;
    const diffs = ENG.computeDraftDiff(p, "epicrisis");
    const epiSigned = !!p.epicrisisDraft.validated;
    const epiMissing = epicrisisMissingItems(p);
    // Lo que falta en Hospitalización no sale en la epicrisis (docs/16 PED-57): se avisa acá, antes de firmar.
    const hospGaps = HE_TABS.filter((t) => !["resumen", "epicrisis"].includes(t.id)).map((t) => [t, tabProgress(p, t.id).missing]).filter(([, n]) => n > 0);
    const noDx = !(p.discharge.diagnoses || []).length && !(p.admission.diagnoses || []).length;
    // Variables núcleo del egreso que siguen sin respuesta, con enlace a cada campo.
    const epiPending = isActive(p) ? [] : SCHEMA.DISCHARGE_SECTIONS.concat(SCHEMA.HOSP_SECTIONS.filter((x) => x.dueAtDischarge)).flatMap((sec) => sec.fields)
      .filter((f) => f.core && SCHEMA.conditionMet(p, f) && SCHEMA.readField(p, f) === "" && !["date", "condition"].includes(f.key));

    return `
      <div class="page-header">
        <div>
          <p class="step-lead">Completá la condición de egreso y generá la epicrisis: se arma sola con lo positivo cargado en la internación. Al firmarla se cierra la internación.</p>
        </div>
        <div class="page-actions">
          ${canEdit && !epiSigned ? `<button class="btn btn-secondary" type="button" id="btn-gen-epi-draft" ${ui.draftLoading === "epicrisis" ? "disabled" : ""}>${ui.draftLoading === "epicrisis" ? '<span class="spinner" aria-hidden="true"></span>Sintetizando...' : "Generar epicrisis"}</button>` : ""}
          ${d.condition === "Fallecido" ? "" : `<button class="btn btn-secondary" type="button" data-open-discharge>Indicaciones al alta</button>`}
          <button class="btn btn-secondary" type="button" id="btn-preview-epi-pdf" ${ui.draftLoading === "epicrisis" ? "disabled" : ""}>Vista impresión</button>
          ${isActive(p) ? `<button class="btn btn-secondary" type="button" id="btn-dl-summary">Descargar resumen de internación</button>` : ""}
          ${epiSigned
            ? amendButtonHtml("epicrisis", r)
            : `<button class="btn btn-primary" type="button" id="btn-sign-epi" ${!r.permissions.signDraft || ui.draftLoading === "epicrisis" ? "disabled" : ""}>Validar epicrisis</button>`}
        </div>
      </div>

      ${SCHEMA.DISCHARGE_SECTIONS.map((sec) => schemaSectionHtml(sec, p, canEdit, sec.id === "d-pesquisas" ? { after: screeningReadoutHtml(p) } : {}) + (sec.id === "d-indicaciones" ? dischargeTemplateBarHtml(p, canEdit && !epiSigned && d.condition !== "Fallecido") : "")).join("")}

      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Borrador de epicrisis por sistemas</h2>
            <p class="panel-sub">Solo lo positivo y los resultados cargados. Lo que no se respondió o es «No» no sale, y un sistema sin nada para contar no aparece.</p>
          </div>
        </div>
        <div class="panel-body">
          ${decisionNote(26, ...(isActive(p) ? [27] : []))}
          ${diffs.length ? `
            <div class="banner banner-warn">
              <div><strong>${epiSigned ? "La epicrisis firmada no refleja los datos actuales:" : "Epicrisis desfasada:"}</strong> cambió ${diffs.map((x) => `${esc(x.label)} (${esc(x.prev)} → ${esc(x.curr)})`).join(" · ")}.${epiSigned ? " El documento firmado no se modifica: creá una enmienda para incorporar los cambios." : ""}</div>
              ${canEdit && !epiSigned ? `<button class="btn btn-secondary btn-sm" type="button" id="btn-regen-epi-draft">Regenerar epicrisis</button>` : ""}
            </div>
          ` : ""}

          ${epiSigned ? `
            <div class="banner banner-ok"><div>Epicrisis validada por <strong>${esc(p.epicrisisDraft.validatedBy)}</strong> el <span class="mono">${esc(ENG.fmtDate(p.epicrisisDraft.validatedAt))}</span>. Documento de solo lectura.</div></div>
          ` : ""}

          ${!epiSigned && (epiMissing.length || epiPending.length || hospGaps.length || noDx) ? `
            <div class="banner banner-warn epi-check">
              <div>
                ${epiMissing.length ? `<p><strong>Para poder firmar falta:</strong> ${epiMissing.map(esc).join(" · ")}.</p>` : ""}
                ${epiPending.length ? `<p><strong>Sin responder</strong> (no impiden firmar, pero quedan como deuda de registro):</p>
                  <ul class="goto-list">${epiPending.map((f) => `<li><button class="link-btn" type="button" ${SCHEMA.DISCHARGE_SECTIONS.some((x) => x.fields.includes(f)) ? `data-goto-field="${esc(f.key)}"` : `data-he-tab="prematurez"`}>${esc(f.label)}</button></li>`).join("")}</ul>` : ""}
                ${hospGaps.length ? `<p><strong>Sin responder en Hospitalización</strong> (no sale en la epicrisis; revisá que no falte cargar algo positivo):</p>
                  <ul class="goto-list" id="epi-hosp-gaps">${hospGaps.map(([t, n]) => `<li><button class="link-btn" type="button" data-he-tab="${t.id}">${esc(t.label)} (${n})</button></li>`).join("")}</ul>` : ""}
                ${noDx ? `<p><strong>Sin diagnósticos:</strong> la epicrisis sale sin el apartado de diagnósticos de egreso.</p>` : ""}
              </div>
            </div>
          ` : ""}

          ${draftVersionsHtml("epicrisis", p.epicrisisDraft)}

          <div class="draft-sheet">
            <div class="draft-sheet-head">
              <strong>Epicrisis neonatal · ${esc(p.fullName)} (${esc(p.id)})</strong>
              <span>${ui.draftLoading === "epicrisis" ? "Sintetizando líneas de tiempo..." : p.epicrisisDraft.validated ? "Firmada" : "Borrador editable"}</span>
            </div>
            ${ui.draftLoading === "epicrisis" ? `
              <div class="skeleton-wrap" aria-live="polite">
                <div style="display:flex;align-items:center;gap:10px;color:var(--teal-dark);font-size:14px;font-weight:600;margin-bottom:6px">
                  <span class="spinner" aria-hidden="true"></span>
                  Integrando líneas de tiempo respiratoria, nutricional, IAAS, catéteres, ROP y cirugías...
                </div>
                <div class="skeleton-line" style="width:60%"></div>
                <div class="skeleton-line" style="width:94%"></div>
                <div class="skeleton-line" style="width:86%"></div>
                <div class="skeleton-line" style="width:82%"></div>
                <div class="skeleton-line" style="width:90%"></div>
                <div class="skeleton-line" style="width:68%"></div>
              </div>
            ` : epiSigned ? `<div class="docv docv-inline">${DOCV.toHtml(p.epicrisisDraft.text)}</div>` : `
              <textarea class="draft-textarea" id="epi-draft-text" placeholder="Hacé clic en «Generar epicrisis» para armar el resumen por sistemas..." ${dis}>${esc(p.epicrisisDraft.text || "")}</textarea>
            `}
            <div class="draft-sheet-foot">
              <span>Generación determinística sin IA.</span>
              <span>Al validar, el paciente pasa a Egresado (o Fallecido).</span>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  // ===================== VIEW 6: IMPORTAR EXCEL / CSV =====================
  // ===================== IMPORTACIÓN SIMULADA DE DOCUMENTOS (PDF / Word) =====================
  // Simula la extracción por reglas de texto fijas (sin IA): cada campo propuesto muestra el
  // fragmento del documento del que sale y el médico lo acepta o rechaza uno por uno.
  const DOC_SAMPLES = [
    {
      id: "derivacion",
      fileName: "Epicrisis_derivacion_Hospital_Zonal.pdf",
      kind: "PDF · 2 páginas",
      targetId: "NEO-2026-000012",
      text: [
        "HOSPITAL ZONAL DE EZEIZA · SERVICIO DE OBSTETRICIA",
        "Resumen de derivación neonatal",
        "",
        "Madre de 27 años, G2 P1 C0 A0. Embarazo gemelar bicorial biamniótico.",
        "Controles prenatales: 6 controles en CAPS. Recibió corticoides antenatales: 2 dosis de betametasona.",
        "Serologías del tercer trimestre: VDRL no reactiva. HIV no reactivo. Chagas no reactivo.",
        "HBsAg no reactivo. Toxoplasmosis IgG reactiva.",
        "Parto: cesárea de urgencia por trabajo de parto prematuro. Presentación cefálica.",
        "Líquido amniótico claro. Apgar 7/9. No requirió reanimación avanzada.",
        "Se deriva en incubadora de transporte para cuidados intensivos neonatales."
      ].join("\n"),
      proposals: [
        { key: "maternalAge", value: 27, match: "Madre de 27 años", rule: "«Madre de N años»" },
        { key: "parityDetail", value: "G2 P1 C0 A0", match: "G2 P1 C0 A0", rule: "Fórmula G P C A" },
        { key: "prenatalCare", value: "Controlado (5 o más controles)", match: "6 controles", rule: "«N controles» con N ≥ 5" },
        { key: "antenatalSteroids", value: "Completo (2 dosis betametasona)", match: "2 dosis de betametasona", rule: "«2 dosis» + corticoide" },
        { key: "vdrl", value: "No reactiva", match: "VDRL no reactiva", rule: "«VDRL (no) reactiva»" },
        { key: "hivSerology", value: "No reactiva", match: "HIV no reactivo", rule: "«HIV (no) reactivo»" },
        { key: "chagas", value: "No reactiva", match: "Chagas no reactivo", rule: "«Chagas (no) reactivo»" },
        { key: "hbsag", value: "No reactiva", match: "HBsAg no reactivo", rule: "«HBsAg (no) reactivo»" },
        { key: "toxo", value: "IgG reactiva (inmune)", match: "Toxoplasmosis IgG reactiva", rule: "«Toxoplasmosis IgG …»" },
        { key: "deliveryType", value: "Cesárea de urgencia", match: "cesárea de urgencia", rule: "Tipo de parto del catálogo" },
        { key: "presentation", value: "Cefálica", match: "Presentación cefálica", rule: "«Presentación …»" },
        { key: "apgar1", value: 7, match: "Apgar 7/9", rule: "«Apgar N/M» → 1 min" },
        { key: "apgar5", value: 9, match: "Apgar 7/9", rule: "«Apgar N/M» → 5 min" }
      ]
    },
    {
      id: "obstetrica",
      fileName: "Nota_obstetrica_sala_de_partos.docx",
      kind: "Word · 1 página",
      targetId: "NEO-2026-000004",
      text: [
        "NOTA DE SALA DE PARTOS",
        "",
        "Paciente de 22 años, primigesta. Edad gestacional por FUM: 35 semanas.",
        "Rotura prematura de membranas de 20 horas de evolución. Temperatura materna máxima 37,4 °C.",
        "Hisopado para estreptococo grupo B: positivo. Recibió ampicilina 6 horas antes del parto.",
        "Parto vaginal espontáneo, presentación cefálica, líquido amniótico meconial.",
        "VDRL no reactiva · HIV no reactivo · Chagas reactivo · HBsAg no reactivo.",
        "Recién nacido vigoroso. Apgar 8/9."
      ].join("\n"),
      proposals: [
        { key: "maternalAge", value: 22, match: "Paciente de 22 años", rule: "«Paciente de N años»" },
        { key: "parity", value: "Primípara", match: "primigesta", rule: "«primigesta» → Primípara" },
        { key: "gaMethod", value: "FUM confiable", match: "Edad gestacional por FUM", rule: "«por FUM»" },
        { key: "obPath", value: ["RPO"], match: "Rotura prematura de membranas", rule: "Mención de RPM → casilla RPO" },
        { key: "rpoHours", value: 20, match: "20 horas de evolución", rule: "«N horas» junto a RPM" },
        { key: "maternalMaxTemp", value: 37.4, match: "Temperatura materna máxima 37,4 °C", rule: "«Temperatura materna máxima N °C»" },
        { key: "gbs", value: "Positivo", match: "estreptococo grupo B: positivo", rule: "«estreptococo grupo B: …»" },
        { key: "maternalAbx", value: "Específico EGB > 2 h", match: "ampicilina 6 horas antes del parto", rule: "Ampicilina (específico EGB) + horas > 2" },
        { key: "deliveryType", value: "Vaginal espontáneo", match: "Parto vaginal espontáneo", rule: "Tipo de parto del catálogo" },
        { key: "presentation", value: "Cefálica", match: "presentación cefálica", rule: "«presentación …»" },
        { key: "amnioticFluid", value: "Meconial", match: "líquido amniótico meconial", rule: "«líquido amniótico …»" },
        { key: "vdrl", value: "No reactiva", match: "VDRL no reactiva", rule: "«VDRL (no) reactiva»" },
        { key: "hivSerology", value: "No reactiva", match: "HIV no reactivo", rule: "«HIV (no) reactivo»" },
        { key: "chagas", value: "Reactiva", match: "Chagas reactivo", rule: "«Chagas (no) reactivo»" },
        { key: "hbsag", value: "No reactiva", match: "HBsAg no reactivo", rule: "«HBsAg (no) reactivo»" },
        { key: "apgar1", value: 8, match: "Apgar 8/9", rule: "«Apgar N/M» → 1 min" },
        { key: "apgar5", value: 9, match: "Apgar 8/9", rule: "«Apgar N/M» → 5 min" }
      ]
    }
  ];

  function startDocImport(sampleId) {
    const sample = DOC_SAMPLES.find((d) => d.id === sampleId);
    if (!sample) return;
    ui.docImport = { sampleId, step: "loading", stepText: "Extrayendo el texto del documento...", pct: 22, decisions: {} };
    render();
    const steps = [
      [450, "Aplicando reglas de reconocimiento de texto (sin IA)...", 58],
      [900, "Comparando cada valor con la ficha actual del paciente...", 90]
    ];
    steps.forEach(([ms, text, pct]) => setTimeout(() => {
      if (!ui.docImport || ui.docImport.step !== "loading") return;
      ui.docImport.stepText = text;
      ui.docImport.pct = pct;
      render();
    }, ms));
    setTimeout(() => {
      if (!ui.docImport) return;
      ui.docImport.step = "review";
      render();
    }, 1350);
  }

  // Resalta en el texto del documento los fragmentos de donde salió cada campo.
  function highlightDocument(text, proposals, focusKey) {
    let html = esc(text);
    const seen = new Set();
    for (const pr of proposals) {
      if (seen.has(pr.match)) continue;
      seen.add(pr.match);
      const m = esc(pr.match);
      const cls = proposals.some((x) => x.match === pr.match && x.key === focusKey) ? "doc-mark is-focus" : "doc-mark";
      html = html.replace(m, `<mark class="${cls}">${m}</mark>`);
    }
    return html;
  }

  function docImportHtml(canImport) {
    const di = ui.docImport;
    if (!di) {
      return `
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Importar datos desde un documento</h2>
              <p class="panel-sub">Epicrisis de derivación, notas de sala de partos o informes en PDF / Word. La app propone campos con reglas de texto fijas (sin IA) y el médico acepta o rechaza cada uno.</p>
            </div>
          </div>
          <div class="panel-body">
            <div class="grid-equal">
              ${DOC_SAMPLES.map((d) => {
                const target = state.patients.find((p) => p.id === d.targetId);
                return `
                  <div class="option-tile">
                    <strong style="display:block;color:var(--navy);margin-bottom:4px">${esc(d.fileName)}</strong>
                    <p class="field-hint" style="margin:0 0 6px">${esc(d.kind)} · ${d.proposals.length} campos reconocibles</p>
                    <p class="field-hint" style="margin:0 0 14px">Paciente: ${target ? `${esc(target.fullName)} (${esc(target.id)})` : "—"}</p>
                    <button class="btn btn-primary btn-sm" type="button" data-doc-sample="${d.id}" ${!canImport || !target ? "disabled" : ""}>Procesar documento de ejemplo</button>
                  </div>`;
              }).join("")}
            </div>
            <p class="field-hint" style="margin:14px 0 0">En la maqueta los documentos son de ejemplo: no se lee ningún archivo de tu equipo.</p>
          </div>
        </section>`;
    }

    const sample = DOC_SAMPLES.find((d) => d.id === di.sampleId);
    if (di.step === "loading") {
      return `
        <section class="loading-card" aria-live="polite">
          <span class="spinner spinner-lg" aria-hidden="true"></span>
          <h2 class="loading-title">Procesando ${esc(sample.fileName)}</h2>
          <p class="loading-step-text">${esc(di.stepText)}</p>
          <div class="progress-track"><div class="progress-fill" style="width:${di.pct}%"></div></div>
        </section>`;
    }

    const p = state.patients.find((x) => x.id === sample.targetId);
    const rows = sample.proposals.map((pr) => {
      const f = SCHEMA.FIELD_BY_KEY[pr.key];
      const current = SCHEMA.readField(p, f);
      const same = Array.isArray(pr.value)
        ? pr.value.every((x) => Array.isArray(current) && current.includes(x))
        : String(current) === String(pr.value);
      // Las casillas se suman a las ya marcadas: no hay conflicto que resolver.
      const conflict = current !== "" && !same && !Array.isArray(pr.value);
      return { pr, f, current, same, conflict, decision: same ? "same" : (di.decisions[pr.key] || "pending") };
    });
    const accepted = rows.filter((r) => r.decision === "accepted").length;
    const pendingSafe = rows.filter((r) => r.decision === "pending" && !r.conflict).length;

    if (di.step === "done") {
      return `
        <section class="panel">
          <div class="panel-body">
            <div class="banner banner-ok"><div><strong>Importación confirmada.</strong> Se incorporaron ${di.appliedCount} campos a la ficha de ${esc(p.fullName)} y quedó registrado en la bitácora de auditoría.</div></div>
            ${di.discarded && di.discarded.length ? `<div class="banner banner-warn" style="margin-top:10px"><div><strong>No se incorporaron:</strong> ${di.discarded.map(esc).join(", ")}. Su pregunta padre en la ficha no los habilita (por ejemplo, horas de bolsa rota requiere RPM = Sí). Revisalo en la ficha si corresponde.</div></div>` : ""}
            <div class="page-actions" style="margin-top:12px">
              <button class="btn btn-primary btn-sm" type="button" data-open-patient="${esc(p.id)}" data-target-route="ingreso">Ver ficha de ingreso</button>
              <button class="btn btn-secondary btn-sm" type="button" id="btn-doc-reset">Procesar otro documento</button>
            </div>
          </div>
        </section>`;
    }

    return `
      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Revisión campo por campo · ${esc(sample.fileName)}</h2>
            <p class="panel-sub">Destino: <strong>${esc(p.fullName)}</strong> (${esc(p.id)}) · identidad verificada por HC + sexo + fecha de nacimiento · ${rows.length} campos reconocidos</p>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary btn-sm" type="button" id="btn-doc-reset">Descartar</button>
            <button class="btn btn-secondary btn-sm" type="button" id="btn-doc-accept-safe" ${!pendingSafe || !canImport ? "disabled" : ""}>Aceptar los ${pendingSafe} sin conflicto</button>
            <button class="btn btn-primary btn-sm" type="button" id="btn-doc-commit" ${!accepted || !canImport ? "disabled" : ""}>Confirmar (${accepted})</button>
          </div>
        </div>
        <div class="panel-body">
          <div class="doc-review">
            <div class="doc-preview" aria-label="Texto del documento">
              <div class="doc-preview-head">${esc(sample.fileName)}</div>
              <pre class="doc-text">${highlightDocument(sample.text, sample.proposals, di.focusKey)}</pre>
            </div>
            <div class="table-wrap">
              <table class="clinical-table">
                <thead><tr><th>Campo</th><th>En la ficha</th><th>Propuesto</th><th>Regla</th><th>Decisión</th></tr></thead>
                <tbody>
                  ${rows.map((r) => `
                    <tr class="${r.conflict ? "row-conflict" : ""}" data-doc-focus="${esc(r.pr.key)}">
                      <td><strong>${esc(r.f.label)}</strong>${r.f.core ? "" : ' <span class="badge-confirm">A confirmar</span>'}</td>
                      <td>${r.current === "" ? '<span class="field-hint">Sin responder</span>' : esc(fieldDisplayValue(r.f, r.current))}</td>
                      <td><strong>${Array.isArray(r.pr.value) ? "Agregar: " : ""}${esc(fieldDisplayValue(r.f, r.pr.value))}</strong>${r.conflict ? '<div class="field-hint" style="color:var(--warn-ink)">Distinto del valor cargado</div>' : ""}</td>
                      <td class="field-hint">${esc(r.pr.rule)}</td>
                      <td style="white-space:nowrap">
                        ${r.decision === "same" ? '<span class="status-pill status-na">Ya coincide</span>' : `
                          <button class="btn btn-sm ${r.decision === "accepted" ? "btn-primary" : "btn-secondary"}" type="button" data-doc-decision="${esc(r.pr.key)}" data-doc-value="accepted" aria-pressed="${r.decision === "accepted"}" ${!canImport ? "disabled" : ""}>Aceptar</button>
                          <button class="btn btn-sm ${r.decision === "rejected" ? "btn-danger" : "btn-ghost"}" type="button" data-doc-decision="${esc(r.pr.key)}" data-doc-value="rejected" aria-pressed="${r.decision === "rejected"}" ${!canImport ? "disabled" : ""}>Rechazar</button>`}
                      </td>
                    </tr>`).join("")}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>`;
  }

  function commitDocImport() {
    const di = ui.docImport;
    const sample = DOC_SAMPLES.find((d) => d.id === di.sampleId);
    const p = state.patients.find((x) => x.id === sample.targetId);
    const applied = [];
    for (const pr of sample.proposals) {
      if (di.decisions[pr.key] !== "accepted") continue;
      const f = SCHEMA.FIELD_BY_KEY[pr.key];
      const before = SCHEMA.readField(p, f);
      // Casillas: se suman a las ya marcadas (y se quita «Sin patología» si estaba).
      const next = Array.isArray(pr.value)
        ? [...new Set([...(Array.isArray(before) ? before : []).filter((x) => x !== f.exclusive), ...pr.value])]
        : pr.value;
      SCHEMA.writeField(p, f, next);
      applied.push(`${f.label}: ${before === "" ? "Sin responder" : fieldDisplayValue(f, before)} → ${fieldDisplayValue(f, next)}`);
    }
    const rejected = sample.proposals.filter((pr) => di.decisions[pr.key] === "rejected").length;
    // Un subcampo aceptado cuya pregunta padre quedó cerrada (p. ej. horas de bolsa rota con RPM = No)
    // no se guarda: se informa en lugar de descartarlo en silencio.
    const proposedKeys = new Set(sample.proposals.map((pr) => pr.key));
    const discarded = SCHEMA.discardClosedBranches(p).filter((d) => proposedKeys.has(d.key));
    saveState();
    const discardedTxt = discarded.length ? ` · No incorporados por rama cerrada: ${discarded.map((d) => d.label).join(", ")}` : "";
    logAudit("Importación desde documento", `${p.id} (${p.fullName})`, `${sample.fileName} · ${applied.length} aceptados, ${rejected} rechazados · ${applied.join("; ")}${discardedTxt}`);
    di.step = "done";
    di.appliedCount = applied.length - discarded.length;
    di.discarded = discarded.map((d) => d.label);
    toast(`${di.appliedCount} campos incorporados a la ficha de ${p.fullName}.`);
    render();
  }

  function viewImportar() {
    const r = activeRole();
    const canImport = r.permissions.importFiles;
    const batch = ui.activeBatch;
    const step = !batch ? 1 : ui.importStep;

    const approvedCount = batch ? batch.rows.filter((x) => x.decision === "approved").length : 0;
    const blockedCount = batch ? batch.rows.filter((x) => x.idCheck.status === "blocked").length : 0;

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Importar planillas y documentos</h1>
          <p class="page-desc">Dos caminos para cargar datos existentes, siempre con revisión humana antes de guardar y sin IA: planillas Excel / CSV o documentos PDF / Word.</p>
        </div>
        ${ui.importMode === "planilla" ? `<div class="page-actions">
          <button class="btn btn-secondary" type="button" id="btn-dl-template">Descargar plantilla CSV</button>
        </div>` : ""}
      </div>

      ${!canImport ? `<div class="banner banner-info">Tu perfil actual (${esc(r.roleLabel)}) no tiene permisos de importación. Cambiá de rol para probar el flujo.</div>` : ""}

      <div class="system-tabs" role="tablist" aria-label="Modalidad de importación">
        <button class="sys-tab ${ui.importMode === "planilla" ? "active" : ""}" type="button" role="tab" aria-selected="${ui.importMode === "planilla"}" data-import-mode="planilla">Planilla Excel / CSV</button>
        <button class="sys-tab ${ui.importMode === "documento" ? "active" : ""}" type="button" role="tab" aria-selected="${ui.importMode === "documento"}" data-import-mode="documento">Documento PDF / Word <span class="badge-confirm">A confirmar</span></button>
      </div>

      ${ui.importMode === "documento" ? docImportHtml(canImport) : `

      <div class="stepper" aria-label="Pasos de importación">
        <div class="step-item ${step === 1 ? "active" : step > 1 ? "done" : ""}"><span class="step-num">1</span>Elegir archivo</div>
        <div class="step-item ${step === 2 ? "active" : step > 2 ? "done" : ""}"><span class="step-num">2</span>Verificar identidad (HC, sexo y fecha de nacimiento)</div>
        <div class="step-item ${step === 3 ? "active" : ""}"><span class="step-num">3</span>Revisar y confirmar</div>
      </div>

      ${ui.importLoading ? `
        <section class="loading-card" aria-live="polite">
          <span class="spinner spinner-lg" aria-hidden="true"></span>
          <h2 class="loading-title">${esc(ui.importLoading.title)}</h2>
          <p class="loading-step-text">${esc(ui.importLoading.stepText)}</p>
          <div class="progress-track"><div class="progress-fill" style="width:${ui.importLoading.pct}%"></div></div>
        </section>
      ` : !batch ? `
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Subir planilla del servicio o cargar lote de ejemplo</h2>
              <p class="panel-sub">Soporta archivos .csv (y .xlsx en servidor) siguiendo la plantilla oficial de NeoSalud</p>
            </div>
          </div>
          <div class="panel-body">
            <div class="grid-equal">
              <div class="dropzone">
                <strong style="display:block;color:var(--navy);margin-bottom:6px">Cargar archivo CSV desde tu equipo</strong>
                <p class="field-hint" style="margin:0 0 14px">Columnas: <span class="mono wrap-any">hc,nombre,madre,sexo,fecha_nacimiento,eg_sem,eg_dias,peso_g,nivel_cuidados</span> (UCI, UTI1, UTI2 o CE)</p>
                <input type="file" id="csv-file-input" accept=".csv,text/csv" ${!canImport ? "disabled" : ""} />
              </div>

              <div class="option-tile">
                <strong style="display:block;color:var(--navy);margin-bottom:6px">Probar con lote realista de demostración</strong>
                <p class="field-hint" style="margin:0 0 14px">Incluye 1 alta nueva válida, 1 actualización verificada por 3-ID y 1 conflicto de sexo bloqueado automáticamente.</p>
                <button class="btn btn-primary" type="button" id="btn-load-sample-batch" ${!canImport ? "disabled" : ""}>Cargar lote de ejemplo (semana 47)</button>
              </div>
            </div>
          </div>
        </section>
      ` : `
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Bandeja de revisión · ${esc(batch.fileName)}</h2>
              <p class="panel-sub">${batch.rows.length} filas detectadas · ${blockedCount} bloqueada(s) por barrera de 3 identificadores · ${approvedCount} aprobada(s)</p>
            </div>
            <div class="page-actions">
              <button class="btn btn-secondary btn-sm" type="button" id="btn-clear-batch">Descartar lote</button>
              <button class="btn btn-primary btn-sm" type="button" id="btn-commit-batch" ${approvedCount === 0 || !canImport ? "disabled" : ""}>Confirmar lote (${approvedCount})</button>
            </div>
          </div>

          <div class="panel-body tight">
            <div class="table-wrap">
              <table class="clinical-table">
                <thead>
                  <tr>
                    <th>Tipo</th>
                    <th>Paciente en archivo</th>
                    <th>Verificación 3-ID (HC · Sexo · F. Nac.)</th>
                    <th>Observaciones / Diff</th>
                    <th>Decisión humana</th>
                  </tr>
                </thead>
                <tbody>
                  ${batch.rows.map((row) => {
                    const isBlocked = row.idCheck.status === "blocked";
                    return `
                      <tr>
                        <td><span class="status-pill ${row.action === "create" ? "status-hosp" : "status-alta"}">${row.action === "create" ? "Nuevo ingreso" : "Actualización"}</span></td>
                        <td>
                          <strong>${esc(row.fullName)}</strong>
                          <div class="field-hint mono">${esc(row.hc)} · ${esc(row.sex)} · ${esc(ENG.fmtDate(row.birthDate))} · ${row.gaWeeks}+${row.gaDays} · ${row.birthWeight} g</div>
                        </td>
                        <td>
                          <div style="display:flex;gap:4px;flex-wrap:wrap">
                            <span class="status-pill ${row.idCheck.hc ? "status-ok" : "status-danger"}">HC ${row.idCheck.hc ? "OK" : "Error"}</span>
                            <span class="status-pill ${row.idCheck.sex ? "status-ok" : "status-danger"}">Sexo ${row.idCheck.sex ? "OK" : "No coincide"}</span>
                            <span class="status-pill ${row.idCheck.birthDate ? "status-ok" : "status-danger"}">F. Nac ${row.idCheck.birthDate ? "OK" : "Error"}</span>
                          </div>
                        </td>
                        <td style="max-width:300px">
                          ${row.warnings.length ? row.warnings.map((w) => `<div style="font-size:14px;color:${isBlocked ? "var(--danger-ink)" : "var(--warn-ink)"}">${esc(w)}</div>`).join("") : `<span class="field-hint">Sin advertencias · listo para aprobar</span>`}
                        </td>
                        <td>
                          ${isBlocked ? `
                            <span class="status-pill status-danger">Bloqueado por 3-ID</span>
                          ` : `
                            <div style="display:flex;gap:6px">
                              <button class="btn btn-sm ${row.decision === "approved" ? "btn-primary" : "btn-secondary"}" type="button" data-batch-row="${esc(row.rowId)}" data-batch-dec="approved">Aprobar</button>
                              <button class="btn btn-sm ${row.decision === "rejected" ? "btn-danger" : "btn-secondary"}" type="button" data-batch-row="${esc(row.rowId)}" data-batch-dec="rejected">Rechazar</button>
                            </div>
                          `}
                        </td>
                      </tr>
                    `;
                  }).join("")}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      `}
      `}
    `;
  }

  // ===================== VIEW 7: ESTADÍSTICAS =====================
  // ===================== ESTADÍSTICAS (análisis detallado, docs/08 §2) =====================
  // Inicio da el pulso del día; acá se analiza una cohorte con filtros y cada número dice sobre
  // cuántos bebés se calcula. Lo que no tiene el dato no se cuenta como sano.
  const STATS_TABS = [
    ["resumen", "Resumen"], ["poblacion", "Población"], ["respiratorio", "Respiratorio"], ["infecciones", "Infecciones"],
    ["nutricion", "Nutrición"], ["por-eg", "Morbilidad por EG"], ["pacientes", "Pacientes"]
  ];

  function statsRange(f) {
    if (f.period === "custom") return { from: f.from || "", to: f.to || "" };
    if (f.period === "30" || f.period === "90") {
      const d = new Date(Date.parse(ENG.REF_DATE) - Number(f.period) * 86400000).toISOString().slice(0, 10);
      return { from: d, to: ENG.REF_DATE };
    }
    return { from: "", to: "" };
  }

  function statsCohort() {
    const f = ui.statsFilters;
    return ENG.filterCohort(state.patients, Object.assign({}, f, statsRange(f)));
  }

  const median = (arr) => {
    const a = arr.filter((x) => x !== null && x !== undefined && !Number.isNaN(x)).sort((x, y) => x - y);
    if (!a.length) return null;
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : Number(((a[m - 1] + a[m]) / 2).toFixed(1));
  };
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const frac = (a, b) => (b ? `${a}/${b} (${Math.round((a / b) * 1000) / 10}%)` : "Sin evaluables");

  function barRowsHtml(items, total, opts) {
    const max = Math.max(1, ...items.map((x) => x[1]));
    return `<div class="bars" role="list">${items.map(([label, n, note]) => `
      <div class="bar-row" role="listitem">
        <span class="bar-label">${esc(label)}</span>
        <span class="bar-track" aria-hidden="true"><span class="bar-fill${opts && opts.tone ? ` is-${opts.tone}` : ""}" style="width:${n ? Math.max(2, (n / max) * 100) : 0}%"></span></span>
        <span class="bar-val num">${n}${total ? ` <span class="bar-pct">${pct(n, total)}</span>` : ""}${note ? ` <span class="bar-pct">${esc(note)}</span>` : ""}</span>
      </div>`).join("")}</div>`;
  }

  // ===================== TABLERO (docs/17 PED-66) =====================
  // Fecha de corte del servicio: la de la demo o, si se cargó algo después, la real.
  function serviceToday() {
    const later = state.patients.some((p) => (p.admitDate || "") > ENG.REF_DATE || (p.dischargeDate || "") > ENG.REF_DATE) || (state.receptions || []).some((r) => r.date > ENG.REF_DATE);
    return later ? ENG.latestToday() : ENG.REF_DATE;
  }
  const daysBefore = (iso, n) => new Date(Date.parse(iso) - n * 86400000).toISOString().slice(0, 10);
  const bedList = () => [...(state.bedHistory || [])].sort((a, b) => String(a.from).localeCompare(String(b.from)));
  function viewTablero() {
    const model = INDICATORS.build({ patients: state.patients, receptions: state.receptions || [], beds: state.bedHistory, today: serviceToday() });
    ui.db = ui.db || {};
    const beds = bedList();
    return DASHBOARD.html({ model, view: ui.db, morbidity: ENG.statisticsFor, bookGap: model.eps.filter((e) => e.inborn && e.first && !e.rec).length,
      bedsNote: beds.length > 1 ? "Con las camas operativas de cada fecha, cargadas en Configuración" : `${beds[0] ? beds[0].beds : 0} camas en todo el período. Si cambiaron, cargalo en Configuración` }) + decisionNote(29, 33);
  }
  // Un solo cartel flotante para los gráficos, con mouse, dedo o teclado.
  function showTip(el, x, y) {
    let box = document.getElementById("db-tip");
    if (!box) { box = document.createElement("div"); box.id = "db-tip"; box.setAttribute("aria-hidden", "true"); document.body.append(box); }
    box.textContent = el.getAttribute("data-tip");
    box.hidden = false;
    const r = el.getBoundingClientRect();
    const cx = x === undefined ? r.left + r.width / 2 : x, cy = y === undefined ? r.top : y;
    box.style.left = `${Math.max(8, Math.min(cx - box.offsetWidth / 2, window.innerWidth - box.offsetWidth - 8))}px`;
    box.style.top = `${Math.max(8, cy - box.offsetHeight - 12)}px`;
  }
  const hideTip = () => { const box = document.getElementById("db-tip"); if (box) box.hidden = true; };
  document.addEventListener("pointermove", (e) => { const el = e.target.closest && e.target.closest("[data-tip]"); if (el) showTip(el, e.clientX, e.clientY); else hideTip(); });
  document.addEventListener("focusin", (e) => { const el = e.target.closest && e.target.closest("[data-tip]"); if (el && el.matches(":focus-visible")) showTip(el); else hideTip(); });
  document.addEventListener("scroll", hideTip, true);

  function statPanel(title, sub, body) {
    return `<section class="panel"><div class="panel-head"><div><h2 class="panel-title">${esc(title)}</h2>${sub ? `<p class="panel-sub">${esc(sub)}</p>` : ""}</div></div><div class="panel-body">${body}</div></section>`;
  }

  function morbidityTableHtml(st) {
    const rows = [
      ["DBP (en < 32 sem)", st.dbp], ["ROP (cualquier estadio, en riesgo)", st.ropAny], ["ROP grave o tratada", st.ropSevere],
      ["HIV (cualquier grado)", st.hivAny], ["HIV grado III–IV", st.hivSevere], ["Enterocolitis necrotizante (NEC)", st.nec],
      ["Ductus arterioso persistente (DAP)", st.dap], ["Sepsis precoz (< 72 h)", st.earlySepsis], ["Sepsis tardía (> 72 h)", st.lateSepsis],
      ["IAAS (cualquier foco)", st.iaas]
    ];
    return `
      <div class="table-wrap"><table class="clinical-table">
        <thead><tr><th>Indicador</th><th>Tasa (casos sobre bebés con el dato)</th><th>Cómo se compone</th></tr></thead>
        <tbody>${rows.map(([label, m]) => {
          const tot = Math.max(1, m.yes + m.no + m.missing + m.na);
          return `<tr>
            <td><strong>${esc(label)}</strong></td>
            <td class="num" style="white-space:nowrap"><strong>${m.denom ? `${m.yes}/${m.denom} (${m.rate}%)` : "Sin evaluables"}</strong></td>
            <td style="min-width:240px">
              <div class="tri-bar" aria-hidden="true">
                <div class="tri-seg-yes" style="width:${(m.yes / tot) * 100}%"></div><div class="tri-seg-no" style="width:${(m.no / tot) * 100}%"></div>
                <div class="tri-seg-miss" style="width:${(m.missing / tot) * 100}%"></div><div class="tri-seg-na" style="width:${(m.na / tot) * 100}%"></div>
              </div>
              <div class="tri-legend num">
                <span><i class="dot tri-seg-yes"></i>Sí: ${m.yes}</span><span><i class="dot tri-seg-no"></i>No: ${m.no}</span>
                ${m.missing ? `<span style="color:var(--warn-ink);font-weight:600"><i class="dot tri-seg-miss"></i>Dato pendiente: ${m.missing}</span>` : ""}
                ${m.na ? `<span><i class="dot tri-seg-na"></i>Fuera de riesgo: ${m.na}</span>` : ""}
              </div>
            </td></tr>`;
        }).join("")}</tbody>
      </table></div>`;
  }

  function statsTabHtml(tab, cohort) {
    const st = ENG.statisticsFor(cohort);
    const n = cohort.length;
    if (!n) return `<div class="empty-state"><strong>Ningún paciente cumple los filtros</strong>Probá ampliar el período o quitar algún filtro.</div>`;
    const ga = (p) => ENG.num(p.gaWeeks);
    const bw = (p) => ENG.num(p.birthWeight);

    if (tab === "resumen") {
      return `
        <section class="ledger-bar">
          <div class="ledger-cell"><div class="ledger-label">Mortalidad (desenlace conocido)</div><div class="ledger-value">${st.mortalityRate !== null ? `${st.mortalityRate}%` : "—"}</div><div class="ledger-sub">${st.deceased} fallecido(s) sobre ${st.knownOutcomeCount} con desenlace · ${st.stillHosp} aún internados aparte</div></div>
          <div class="ledger-cell"><div class="ledger-label">Bacteriemia / 1.000 días-catéter</div><div class="ledger-value is-teal">${st.clabsiRate1000 ?? "—"}</div><div class="ledger-sub">${st.clabsiEvents} evento(s) en ${st.totalCatheterDays} días-catéter</div></div>
          <div class="ledger-cell"><div class="ledger-label">NAV / 1.000 días-ventilador</div><div class="ledger-value is-teal">${st.navRate1000 ?? "—"}</div><div class="ledger-sub">${st.navEvents} evento(s) en ${st.totalVentDays} días de VMC/VAFO</div></div>
          <div class="ledger-cell"><div class="ledger-label">Lactancia exclusiva al alta</div><div class="ledger-value">${pct(st.lmeAtDischarge, st.dischargedAliveCount)}</div><div class="ledger-sub">${st.lmeAtDischarge} de ${st.dischargedAliveCount} egresos vivos · estadía media ${st.avgStay ?? "—"} d</div></div>
        </section>
        ${statPanel("Morbilidades", "Los bebés fuera de riesgo no entran en la cuenta; los que tienen el dato pendiente se informan aparte", morbidityTableHtml(st))}`;
    }

    if (tab === "poblacion") {
      const knownGa = cohort.filter((p) => ga(p) !== null);
      const knownWt = cohort.filter((p) => bw(p) !== null);
      const stays = cohort.filter((p) => !isActive(p)).map((p) => ENG.getPatientStayDays(p));
      const preterm = knownGa.filter((p) => ga(p) < 37).length;
      return `
        <div class="stats-grid">
          ${statPanel("Edad gestacional", `${preterm} nacidos antes de las 37 semanas · EG conocida en ${knownGa.length} de ${n}`,
            barRowsHtml(INDICATORS.GA_GROUPS.map(([id, l]) => [l, knownGa.filter((p) => INDICATORS.inBand(INDICATORS.GA_GROUPS, INDICATORS.gaDaysOf(p)) === id).length]), knownGa.length))}
          ${statPanel("Peso al nacer", `${cohort.filter((p) => INDICATORS.isMicro(INDICATORS.gaDaysOf(p), bw(p)) === true).length} microprematuros (menos de 26 semanas o menos de 750 g) · peso conocido en ${knownWt.length} de ${n}`,
            barRowsHtml(INDICATORS.WT_BANDS.map(([id, l]) => [l, knownWt.filter((p) => INDICATORS.inBand(INDICATORS.WT_BANDS, bw(p)) === id).length]), knownWt.length))}
          ${statPanel("Desenlace", "Estado actual de la cohorte",
            barRowsHtml([["Internados", cohort.filter(isActive).length], ["Egresados vivos", cohort.filter((p) => p.status === "egresado").length], ["Fallecidos", cohort.filter((p) => p.status === "fallecido").length]], n))}
          ${statPanel("Sexo y procedencia", "",
            barRowsHtml([["Femenino", cohort.filter((p) => p.sex === "F").length], ["Masculino", cohort.filter((p) => p.sex === "M").length], ["Sin consignar", cohort.filter((p) => !p.sex || p.sex === "I").length]], n)
            + barRowsHtml([["Intramuros", cohort.filter((p) => p.admission && p.admission.origin === "Intramuros").length], ["Derivados", cohort.filter((p) => p.admission && p.admission.origin === "Derivado de otra institución").length]], n))}
          ${statPanel("Estadía de los egresados", `${stays.length} egreso(s) en la cohorte`, stays.length ? `
            <div class="kv-grid">
              <div><span>Media</span><strong class="num">${(stays.reduce((a, b) => a + b, 0) / stays.length).toFixed(1)} d</strong></div>
              <div><span>Mediana</span><strong class="num">${median(stays)} d</strong></div>
              <div><span>Mínima</span><strong class="num">${Math.min(...stays)} d</strong></div>
              <div><span>Máxima</span><strong class="num">${Math.max(...stays)} d</strong></div>
            </div>` : `<p class="field-hint">Sin egresos en la cohorte.</p>`)}
          ${statPanel("Internados por nivel de cuidados", "Ocupación actual de los internados de la cohorte",
            barRowsHtml(DATA.SECTORS.map((s) => [s.name, cohort.filter((p) => isActive(p) && p.sector === s.id).length]), 0) +
            `<p class="field-hint" style="margin-top:10px">Ocupación del servicio: ${state.patients.filter(isActive).length} internados / ${Number(state.serviceBeds) || DATA.SERVICE_BEDS} cunas (${Math.round((100 * state.patients.filter(isActive).length) / (Number(state.serviceBeds) || DATA.SERVICE_BEDS))} %)</p>`)}
          ${(() => {
            const days = {};
            cohort.forEach((p) => Object.entries(levelDays(p)).forEach(([k, v]) => { days[k] = (days[k] || 0) + v; }));
            const total = Object.values(days).reduce((a, b) => a + b, 0);
            const moves = cohort.flatMap((p) => (p.levelHistory || []).filter((h) => h.from));
            const up = moves.filter((h) => levelMoveKind(h.from, h.level) === "Escalada").length;
            return statPanel("Días de internación por nivel de cuidados", `${total} días-paciente en la cohorte (cantidad de días y porcentaje) · ${moves.length} cambio(s) de nivel, ${up} escalada(s)`,
              barRowsHtml(DATA.SECTORS.map((s) => [s.name, days[s.id] || 0]), total));
          })()}
          ${(() => {
            const iso = cohort.filter((p) => isActive(p) && isIsolated(p));
            return statPanel("Aislamiento en internados", "Transversal: se indica en cualquier nivel de cuidados",
              iso.length ? barRowsHtml(DATA.ISOLATION_TYPES.map((t) => [t, iso.filter((p) => (p.isolation.types || []).includes(t)).length]).filter(([, c]) => c), 0)
                + `<p class="field-hint">${iso.length} de ${cohort.filter(isActive).length} internados · ${DATA.SECTORS.map((s) => [s.name, iso.filter((p) => p.sector === s.id).length]).filter(([, c]) => c).map(([l, c]) => `${c} en ${l}`).join(", ")}</p>`
                : `<p class="field-hint">Ningún internado de la cohorte está en aislamiento.</p>`);
          })()}
        </div>`;
    }

    if (tab === "respiratorio") {
      const resp = cohort.map((p) => ({ p, r: ENG.deriveRespiratory(p) }));
      const withEvents = resp.filter((x) => x.r.eventCount);
      const supports = [["Oxígeno", "o2"], ["CPAP", "cpap"], ["Cánula nasal bajo flujo", "cn"], ["Cánula nasal alto flujo", "cnaf"], ["VNI (NIPPV / BiPAP)", "vni"], ["Ventilación mecánica convencional", "vmc"], ["Alta frecuencia (VAFO)", "vafo"]];
      const surfKnown = cohort.filter((p) => p.hosp.surfactant === "Sí" || p.hosp.surfactant === "No");
      const dbpPop = resp.filter((x) => ga(x.p) !== null && ga(x.p) < 32);
      const jensen = {};
      dbpPop.forEach((x) => { jensen[x.r.jensen] = (jensen[x.r.jensen] || 0) + 1; });
      return `
        <div class="stats-grid">
          ${statPanel("Soporte recibido", `Sobre ${withEvents.length} bebés con cronología respiratoria cargada; días: mediana entre quienes lo recibieron`, `
            <div class="table-wrap"><table class="clinical-table">
              <thead><tr><th>Soporte</th><th>Recibió</th><th>Días acumulados</th><th>Mediana de días</th></tr></thead>
              <tbody>${supports.map(([l, k]) => {
                const got = withEvents.filter((x) => x.r.totals[k] > 0);
                return `<tr><td><strong>${l}</strong></td><td class="num">${frac(got.length, withEvents.length)}</td><td class="num">${got.reduce((a, x) => a + x.r.totals[k], 0)} d</td><td class="num">${got.length ? `${median(got.map((x) => x.r.totals[k]))} d` : "—"}</td></tr>`;
              }).join("")}</tbody>
            </table></div>`)}
          ${statPanel("Surfactante y cronologías", "", `
            <div class="kv-grid">
              <div><span>Recibió surfactante</span><strong class="num">${frac(surfKnown.filter((p) => p.hosp.surfactant === "Sí").length, surfKnown.length)}</strong></div>
              <div><span>Cronología completa al corte</span><strong class="num">${frac(cohort.filter((p) => p.hosp.respCoverage === "completa").length, n)}</strong></div>
              <div><span>FiO₂ máx. 24 h (mediana)</span><strong class="num">${median(resp.map((x) => x.r.maxFio224)) ?? "—"}${median(resp.map((x) => x.r.maxFio224)) ? "%" : ""}</strong></div>
            </div>`)}
          ${statPanel("Clasificación de DBP (Jensen, calculada)", `Menores de 32 semanas: ${dbpPop.length}`,
            dbpPop.length ? barRowsHtml(Object.entries(jensen).sort((a, b) => b[1] - a[1]), dbpPop.length) : `<p class="field-hint">Sin menores de 32 semanas en la cohorte.</p>`)}
        </div>`;
    }

    if (tab === "infecciones") {
      const eps = cohort.flatMap((p) => (p.hosp.iaasEpisodes || []).map((e) => ({ p, e })));
      const count = (fn) => {
        const m = {};
        eps.forEach((x) => { const k = fn(x.e); if (k) m[k] = (m[k] || 0) + 1; });
        return Object.entries(m).sort((a, b) => b[1] - a[1]);
      };
      const earlyGerms = {};
      cohort.forEach((p) => { if (p.hosp.earlySepsisGerm) earlyGerms[p.hosp.earlySepsisGerm] = (earlyGerms[p.hosp.earlySepsisGerm] || 0) + 1; });
      return `
        <div class="stats-grid">
          ${statPanel("Tasas", "Por bebé con el dato y por días de exposición", `
            <div class="kv-grid">
              <div><span>Sepsis precoz</span><strong class="num">${frac(st.earlySepsis.yes, st.earlySepsis.denom)}</strong></div>
              <div><span>Sepsis tardía</span><strong class="num">${frac(st.lateSepsis.yes, st.lateSepsis.denom)}</strong></div>
              <div><span>IAAS (cualquier foco)</span><strong class="num">${frac(st.iaas.yes, st.iaas.denom)}</strong></div>
              <div><span>Bacteriemia / 1.000 días-catéter</span><strong class="num">${st.clabsiRate1000 ?? "—"}</strong></div>
              <div><span>NAV / 1.000 días-ventilador</span><strong class="num">${st.navRate1000 ?? "—"}</strong></div>
              <div><span>Episodios de IAAS</span><strong class="num">${eps.length}</strong></div>
            </div>`)}
          ${statPanel("IAAS por cuadro clínico", `${eps.length} episodio(s)`, eps.length ? barRowsHtml(count((e) => e.syndrome), eps.length) : `<p class="field-hint">Sin episodios en la cohorte.</p>`)}
          ${statPanel("Gérmenes aislados en IAAS", "Lista cerrada compartida con la sepsis precoz", eps.length ? barRowsHtml(count((e) => (e.germ === "Otro (detallar)" ? e.germOther || "Otro" : e.germ)), 0) : `<p class="field-hint">Sin episodios en la cohorte.</p>`)}
          ${statPanel("Gérmenes de la sepsis precoz", "", Object.keys(earlyGerms).length ? barRowsHtml(Object.entries(earlyGerms).sort((a, b) => b[1] - a[1]), 0) : `<p class="field-hint">Sin sepsis precoz con germen aislado.</p>`)}
          ${statPanel("Antibióticos más usados en IAAS", "Antibiótico 1 y 2 de cada episodio", eps.length ? barRowsHtml(Object.entries(eps.flatMap((x) => [x.e.abx1, x.e.abx2]).filter(Boolean).reduce((m, a) => { m[a] = (m[a] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8), 0) : `<p class="field-hint">Sin episodios en la cohorte.</p>`)}
        </div>`;
    }

    if (tab === "nutricion") {
      const nut = cohort.map((p) => ({ p, n: ENG.deriveNutrition(p) }));
      const npt = nut.filter((x) => x.n.nptDays > 0);
      const gains = cohort.map((p) => { const v = TL.growthVelocities(p); return (v.d28 && v.d28.gkgd) ?? null; }).filter((x) => x !== null);
      const alive = cohort.filter((p) => p.status === "egresado");
      const feeding = {};
      alive.forEach((p) => { const f = p.discharge.feeding || "Sin consignar"; feeding[f] = (feeding[f] || 0) + 1; });
      return `
        <div class="stats-grid">
          ${statPanel("Hitos nutricionales", "Medianas en día de vida, entre quienes alcanzaron el hito", `
            <div class="kv-grid">
              <div><span>Recibió parenteral</span><strong class="num">${frac(npt.length, n)}</strong></div>
              <div><span>Días de parenteral (mediana)</span><strong class="num">${npt.length ? `${median(npt.map((x) => x.n.nptDays))} d` : "—"}</strong></div>
              <div><span>Inicio enteral (mediana)</span><strong class="num">${median(nut.map((x) => x.n.enteralStartDay)) ?? "—"}</strong></div>
              <div><span>100 cc/kg/día (mediana)</span><strong class="num">${median(nut.map((x) => x.n.day100cc)) ?? "—"}</strong></div>
              <div><span>Inició con leche materna</span><strong class="num">${frac(nut.filter((x) => x.n.startedHumanMilk === true).length, nut.filter((x) => x.n.startedHumanMilk !== null).length)}</strong></div>
              <div><span>Fortificación</span><strong class="num">${frac(nut.filter((x) => x.n.fortificationDay !== null).length, n)}</strong></div>
            </div>`)}
          ${statPanel("Crecimiento", "Ganancia de peso entre el control de 14 y el de 28 días (método exponencial)", gains.length ? `
            <div class="kv-grid">
              <div><span>Bebés con el dato</span><strong class="num">${gains.length}</strong></div>
              <div><span>Mediana</span><strong class="num">${median(gains)} g/kg/día</strong></div>
              <div><span>Menos de 15 g/kg/día</span><strong class="num">${frac(gains.filter((g) => g < 15).length, gains.length)}</strong></div>
            </div>` : `<p class="field-hint">Sin evaluaciones nutricionales a los 28 días en la cohorte.</p>`)}
          ${statPanel("Alimentación al alta", `${alive.length} egresos vivos`, alive.length ? barRowsHtml(Object.entries(feeding).sort((a, b) => b[1] - a[1]), alive.length) : `<p class="field-hint">Sin egresos vivos en la cohorte.</p>`)}
          ${statPanel("Enterocolitis y perforación", "", `
            <div class="kv-grid">
              <div><span>NEC</span><strong class="num">${frac(st.nec.yes, st.nec.denom)}</strong></div>
              <div><span>NEC con cirugía</span><strong class="num">${cohort.filter((p) => p.hosp.necSurgery === "Sí").length}</strong></div>
              <div><span>Perforación espontánea</span><strong class="num">${frac(cohort.filter((p) => p.hosp.sip === "Sí").length, cohort.filter((p) => p.hosp.sip === "Sí" || p.hosp.sip === "No").length)}</strong></div>
            </div>`)}
        </div>`;
    }

    if (tab === "por-eg") {
      const groups = [["< 28 sem", (g) => g < 28], ["28–31+6", (g) => g >= 28 && g < 32], ["32–36+6", (g) => g >= 32 && g < 37], ["≥ 37 sem", (g) => g >= 37]];
      const cols = [["Mortalidad", (s) => (s.knownOutcomeCount ? `${s.deceased}/${s.knownOutcomeCount} (${s.mortalityRate}%)` : "—")], ["DBP", (s) => frac(s.dbp.yes, s.dbp.denom)],
        ["HIV III–IV", (s) => frac(s.hivSevere.yes, s.hivSevere.denom)], ["NEC", (s) => frac(s.nec.yes, s.nec.denom)], ["ROP grave", (s) => frac(s.ropSevere.yes, s.ropSevere.denom)],
        ["Sepsis tardía", (s) => frac(s.lateSepsis.yes, s.lateSepsis.denom)], ["Estadía media", (s) => (s.avgStay !== null ? `${s.avgStay} d` : "—")]];
      return statPanel("Morbilidad por grupo de edad gestacional", "Cada celda: casos sobre bebés del grupo con el dato. Los grupos sin evaluables muestran «Sin evaluables»", `
        <div class="table-wrap"><table class="clinical-table stats-cross">
          <thead><tr><th>Grupo</th><th>Bebés</th>${cols.map(([l]) => `<th>${l}</th>`).join("")}</tr></thead>
          <tbody>${groups.map(([l, fn]) => {
            const sub = cohort.filter((p) => ga(p) !== null && fn(ga(p)));
            const s = ENG.statisticsFor(sub);
            return `<tr><th scope="row">${l}</th><td class="num">${sub.length}</td>${cols.map(([, f]) => `<td class="num">${sub.length ? f(s) : "—"}</td>`).join("")}</tr>`;
          }).join("")}
          <tr class="row-total"><th scope="row">Total</th><td class="num">${n}</td>${cols.map(([, f]) => `<td class="num">${f(st)}</td>`).join("")}</tr></tbody>
        </table></div>`);
    }

    // Pacientes de la cohorte (lista navegable y descargable)
    return `
      <section class="panel">
        <div class="panel-head">
          <div><h2 class="panel-title">Pacientes de la cohorte</h2><p class="panel-sub">${n} paciente(s). Tocá una fila para abrirlo en Hospitalización y epicrisis</p></div>
          <button class="btn btn-secondary btn-sm" type="button" id="btn-stats-csv">${activeRole().permissions.exportFull ? "Descargar CSV" : "Descargar CSV sin nombres"}</button>
        </div>
        <div class="panel-body tight"><div class="table-wrap"><table class="clinical-table rows-clickable">
          <thead><tr><th>Paciente</th><th>EG</th><th>Peso</th><th>Sexo</th><th>Ingreso</th><th>Días</th><th>Estado</th><th>DBP</th><th>Sepsis tardía</th><th>NEC</th></tr></thead>
          <tbody>${statsPatientRows(cohort).map((r) => `
            <tr data-he-goto="${esc(r.id)}" data-he-goto-tab="resumen" tabindex="0">
              <td><strong>${esc(r.name)}</strong></td><td class="num">${esc(r.ga)}</td><td class="num">${esc(r.weight)}</td><td>${esc(r.sex)}</td>
              <td class="num">${esc(r.admit)}</td><td class="num">${r.days}</td><td>${statusBadge(r.status)}</td><td>${esc(r.dbp)}</td><td>${esc(r.late)}</td><td>${esc(r.nec)}</td>
            </tr>`).join("")}</tbody>
        </table></div></div>
      </section>`;
  }

  function statsPatientRows(cohort) {
    return cohort.map((p) => {
      const r = ENG.deriveRespiratory(p);
      const late = (p.hosp.iaasEpisodes || []).some((e) => e.syndrome === "Sepsis");
      return {
        id: p.id, name: p.fullName, ga: ENG.fmtGa(p.gaWeeks, p.gaDays, "—"), weight: ENG.fmtWeight(p.birthWeight, "—"),
        sex: p.sex === "F" ? "F" : p.sex === "M" ? "M" : "—", admit: ENG.fmtDate(p.admitDate) || "—", days: ENG.getPatientStayDays(p), status: p.status,
        dbp: r.hasDbp === true ? "Sí" : r.hasDbp === false ? "No" : r.hasDbp === "na" ? "No aplica" : "Pendiente",
        late: late ? "Sí" : p.hosp.iaasCoverage === "completa" ? "No" : "Sin confirmar", nec: p.hosp.nec || "Sin dato"
      };
    });
  }

  function viewEstadisticas() {
    const f = ui.statsFilters;
    const tab = ui.statsTab || "resumen";
    const cohort = statsCohort();
    const range = statsRange(f);
    const sel = (id, key, opts) => `<select class="select" id="${id}" data-sfilter="${key}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(f[key]) === String(v) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
    const labels = {
      period: { "30": "Últimos 30 días", "90": "Últimos 90 días", custom: `Ingresos ${range.from ? ENG.fmtDate(range.from) : "…"} – ${range.to ? ENG.fmtDate(range.to) : "…"}` },
      outcome: { internados: "Internados", desenlace: "Con desenlace", egresados: "Egresados vivos", fallecidos: "Fallecidos" },
      sex: { F: "Femenino", M: "Masculino" },
      origin: { Intramuros: "Intramuros", "Derivado de otra institución": "Derivados" },
      gaGroup: { "<28": "< 28 sem", "28-31": "28–31+6 sem", "32-36": "32–36+6 sem", ">=37": "≥ 37 sem" },
      weightGroup: { "<1000": "< 1.000 g", "<1500": "< 1.500 g", "1500-2499": "1.500–2.499 g", ">=2500": "≥ 2.500 g" },
      sector: Object.fromEntries(DATA.SECTORS.map((s) => [s.id, s.name])),
      isolation: { si: "En aislamiento", no: "Sin aislamiento" }
    };
    const chips = Object.keys(labels).filter((k) => f[k] && f[k] !== "all").map((k) => `
      <button class="chip" type="button" data-sfilter-clear="${k}" aria-label="Quitar filtro ${esc(labels[k][f[k]] || f[k])}">${esc(labels[k][f[k]] || f[k])} <span aria-hidden="true">×</span></button>`).join("");
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Estadísticas</h1>
          <p class="page-desc">Análisis de la unidad con filtros. Cada tasa dice sobre cuántos bebés se calcula; un bebé sin el dato no se cuenta como sano, se muestra aparte como pendiente.</p>
        </div>
      </div>
      <section class="panel stats-filters">
        <div class="filter-bar">
          <div class="field"><label for="sf-period">Período de ingreso</label>${sel("sf-period", "period", [["all", "Todo el registro"], ["30", "Últimos 30 días"], ["90", "Últimos 90 días"], ["custom", "Elegir fechas"]])}</div>
          ${f.period === "custom" ? `
            <div class="field"><label for="sf-from">Desde</label><input class="input" type="date" id="sf-from" data-sfilter="from" value="${esc(f.from || "")}" /></div>
            <div class="field"><label for="sf-to">Hasta</label><input class="input" type="date" id="sf-to" data-sfilter="to" value="${esc(f.to || "")}" /></div>` : ""}
          <div class="field"><label for="sf-outcome">Desenlace</label>${sel("sf-outcome", "outcome", [["all", "Todos"], ["internados", "Internados"], ["desenlace", "Con desenlace"], ["egresados", "Egresados vivos"], ["fallecidos", "Fallecidos"]])}</div>
          <div class="field"><label for="sf-ga">Edad gestacional</label>${sel("sf-ga", "gaGroup", [["all", "Todas"], ["<28", "< 28 sem"], ["28-31", "28–31+6 sem"], ["32-36", "32–36+6 sem"], [">=37", "≥ 37 sem"]])}</div>
          <div class="field"><label for="sf-wt">Peso al nacer</label>${sel("sf-wt", "weightGroup", [["all", "Todos"], ["<1000", "< 1.000 g"], ["<1500", "< 1.500 g"], ["1500-2499", "1.500–2.499 g"], [">=2500", "≥ 2.500 g"]])}</div>
          <div class="field"><label for="sf-sector">Nivel de cuidados actual</label>${sel("sf-sector", "sector", [["all", "Todos"], ...DATA.SECTORS.map((s) => [s.id, s.name])])}</div>
          <div class="field"><label for="sf-iso">Aislamiento actual</label>${sel("sf-iso", "isolation", [["all", "Todos"], ["si", "En aislamiento"], ["no", "Sin aislamiento"]])}</div>
          <div class="field"><label for="sf-sex">Sexo</label>${sel("sf-sex", "sex", [["all", "Todos"], ["F", "Femenino"], ["M", "Masculino"]])}</div>
          <div class="field"><label for="sf-origin">Procedencia</label>${sel("sf-origin", "origin", [["all", "Todas"], ["Intramuros", "Intramuros"], ["Derivado de otra institución", "Derivados"]])}</div>
        </div>
        <div class="stats-cohort">
          <span>Cohorte: <strong class="num">${cohort.length}</strong> de ${state.patients.length} pacientes</span>
          ${chips}
          ${chips ? `<button class="link-btn" type="button" id="btn-stats-clear">Quitar todos los filtros</button>` : ""}
        </div>
      </section>
      <div class="seg stats-seg" role="tablist" aria-label="Secciones de estadísticas">
        ${STATS_TABS.map(([id, l]) => `<button class="seg-btn${tab === id ? " is-on" : ""}" type="button" role="tab" aria-selected="${tab === id}" data-stats-tab="${id}">${l}</button>`).join("")}
      </div>
      ${statsTabHtml(tab, cohort)}`;
  }

  // Diccionario de datos: variables del esquema + variables derivadas por el motor.
  function dictionaryRows() {
    const modules = [["Ingreso", SCHEMA.ADMISSION_SECTIONS], ["Hospitalización", SCHEMA.HOSP_SECTIONS], ["Egreso", SCHEMA.DISCHARGE_SECTIONS]];
    const rows = [];
    for (const [module, sections] of modules) {
      for (const sec of sections) {
        for (const f of sec.fields) {
          const domain = f.type === "checkgroup" ? f.options.join(" | ") : f.type === "select"
            ? [...optionPairs(f).map(([, lab]) => lab), ...Object.values(f.legacy || {})].join(" | ")
            : f.type === "number" ? [f.min !== undefined ? `mín ${f.min}` : "", f.max !== undefined ? `máx ${f.max}` : ""].filter(Boolean).join(" · ") || "Numérico"
              : f.type === "date" ? "dd/mm/aaaa" : "Texto libre";
          const condOf = (c) => c.timeline ? "hay al menos una ecografía, RMN o TAC" : c.anyOf ? c.anyOf.map(condOf).join(" o ")
            : `«${(SCHEMA.FIELD_BY_KEY[c.key] || {}).label || c.key}» ${c.notEq ? "≠ " + c.notEq : c.has ? "incluye " + c.has : "= " + (c.eq || (c.in || []).join(" / "))}`;
          const cond = f.showIf ? ` · Solo si ${condOf(f.showIf)}` : "";
          rows.push({ key: f.key, label: f.label, module: `${module} · ${sec.title}`, type: f.type, domain: domain + cond + (f.formerLabel ? ` · Antes: «${f.formerLabel}»` : ""), status: f.core ? "Núcleo" : "A confirmar" });
        }
      }
    }
    // Las derivadas salen del motor: las mismas columnas que la base maestra.
    const derived = ENG.buildExportTable([]).derived.map((d) => [d.key, d.label, d.rule]).concat([
      ["crib2_puntaje", "Score CRIB II", "Derivada si EG de 22 a 32 sem; requiere temperatura y exceso de base (gases)"],
      ["neocosur_mortalidad / neocosur_hic", "Scores Neocosur (muerte · HIC grave)", "Se calculan en neocosur.org con los datos de la ficha (500–1.500 g · 500–1.249 g) y se registra el resultado"],
      ["kaiser_riesgo_posterior", "Kaiser 2024: riesgo de sepsis precoz", "Derivada si EG ≥ 35 sem; usa la incidencia local institucional"]
    ]);
    for (const [key, label, domain] of derived) rows.push({ key, label, module: "Derivadas (no se cargan)", type: "derivada", domain, status: "Derivada" });
    return rows;
  }

  // Variables núcleo visibles (rama abierta) que siguen sin responder en el ingreso.
  function coreMissingFields(p) {
    return SCHEMA.ADMISSION_SECTIONS.flatMap((sec) => sec.fields)
      .filter((f) => f.core && SCHEMA.conditionMet(p, f) && !f.onlyWhen && SCHEMA.readField(p, f) === "");
  }

  // ===================== VIEW 8: EXPORTACIÓN =====================
  function viewExportacion() {
    const r = activeRole();
    const st = ENG.computeStatistics(state.patients, {});
    const sheet = ui.exportPreviewSheet;

    const debtRows = [];
    for (const p of state.patients) {
      if (p.status === "ingreso_incompleto") debtRows.push([p.id, p.fullName, "Ingreso sin validar", "Completar y firmar nota de ingreso"]);
      if (ENG.num(p.gaWeeks) !== null && ENG.num(p.gaWeeks) < 32 && p.hosp.respCoverage !== "completa") debtRows.push([p.id, p.fullName, "Cronología respiratoria abierta", "Confirmar cobertura al corte clínico"]);
      if (ENG.computeDraftDiff(p, "admission").length) debtRows.push([p.id, p.fullName, "Borrador de ingreso desfasado", "Regenerar borrador tras edición"]);
      const coreMissing = coreMissingFields(p);
      if (coreMissing.length) debtRows.push([p.id, p.fullName, `${coreMissing.length} variables núcleo sin responder`, coreMissing.slice(0, 4).map((f) => f.label).join(", ") + (coreMissing.length > 4 ? "…" : "")]);
    }

    let previewHtml = "";
    if (sheet === "metadatos") {
      previewHtml = `
        <table class="clinical-table">
          <thead><tr><th>Campo</th><th>Valor</th></tr></thead>
          <tbody>
            <tr><td>Institución</td><td>${esc(state.institutionName)}</td></tr>
            <tr><td>Fecha de exportación</td><td class="mono">${ENG.fmtDate(nowStamp())}</td></tr>
            <tr><td>Usuario exportador</td><td>${esc(r.name)} (${esc(r.roleLabel)})</td></tr>
            <tr><td>Versión de diccionario</td><td class="mono">neosalud-dict-v2.0 (maqueta)</td></tr>
            <tr><td>Pacientes incluidos</td><td class="num">${state.patients.length}</td></tr>
            <tr><td>Lectura de valores</td><td>Ver hoja 3 «Cómo leer los valores».</td></tr>
          </tbody>
        </table>
      `;
    } else if (sheet === "base") {
      const table = ENG.buildExportTable(state.patients);
      const pick = ["id", "nombre", "eg_semanas_dias", "peso_nacer_g", "nivel_actual", "dias_uci", "dias_uti1", "dias_uti2", "dias_ce", "aislamiento_tipos", "dias_vm", "dias_cpap", "dias_o2", "dbp_jensen", "dias_cvu", "dias_cau", "dias_picc", "dias_cvc", "dias_antibioticos", "nec", "rop_peor_estadio", "cardio.chd", "estadia_dias", "estado"];
      const idx = pick.map((k) => table.headers.findIndex((h) => h[0] === k)).filter((i) => i >= 0);
      previewHtml = `
        <p class="field-hint" style="margin:0 0 10px">${table.headers.length} columnas por paciente: todas las variables del esquema más ${table.derived.length} derivadas. Acá se ven ${idx.length}; la descarga trae todas. Vacío = sin responder · NA = no aplica · SD = sin dato.</p>
        <div class="table-wrap">
        <table class="clinical-table">
          <thead><tr>${idx.map((i) => `<th title="${esc(table.headers[i][0])}">${esc(table.headers[i][1])}</th>`).join("")}</tr></thead>
          <tbody>
            ${table.rows.map((r) => `<tr>${idx.map((i) => `<td class="${typeof r[i] === "number" ? "num" : ""}">${esc(String(r[i]))}</td>`).join("")}</tr>`).join("")}
          </tbody>
        </table>
        </div>
      `;
    } else if (sheet === "como-leer") {
      previewHtml = `
        <table class="clinical-table">
          <thead><tr><th>Valor en la celda</th><th>Qué significa</th><th>Cómo tratarlo en el análisis</th></tr></thead>
          <tbody>
            <tr><td class="mono">Sí / No</td><td>Dato registrado por el equipo</td><td>Entra al numerador (Sí) y al denominador (Sí + No).</td></tr>
            <tr><td class="mono">NA</td><td>No aplica: el paciente nunca estuvo en riesgo (p. ej. ROP en un RN de término)</td><td>Sale del numerador y del denominador.</td></tr>
            <tr><td class="mono">SD</td><td>Sin dato: estaba en riesgo y no se consignó</td><td>Deuda de registro. No se cuenta como «No»: se informa aparte.</td></tr>
            <tr><td class="mono">(vacío)</td><td>Variable sin responder en la ficha</td><td>Nunca se interpreta como normal.</td></tr>
            <tr><td class="mono">Derivada</td><td>Calculada por la app (Fenton, DBP, días-catéter, etc.)</td><td>No se edita a mano: se corrige el dato de origen.</td></tr>
          </tbody>
        </table>
      `;
    } else if (sheet === "diccionario") {
      const dictRows = dictionaryRows();
      previewHtml = `
        <p class="field-hint" style="margin:0 0 10px">${dictRows.length} variables: ${dictRows.filter((d) => d.status === "Núcleo").length} núcleo y ${dictRows.filter((d) => d.status === "A confirmar").length} a confirmar con el servicio.</p>
        <table class="clinical-table">
          <thead><tr><th>Variable</th><th>Etiqueta</th><th>Módulo</th><th>Tipo</th><th>Valores permitidos / regla</th><th>Estado</th></tr></thead>
          <tbody>
            ${dictRows.map((d) => `<tr><td class="mono">${esc(d.key)}</td><td>${esc(d.label)}</td><td>${esc(d.module)}</td><td>${esc(d.type)}</td><td>${esc(d.domain)}</td><td>${d.status === "A confirmar" ? '<span class="badge-confirm">A confirmar</span>' : esc(d.status)}</td></tr>`).join("")}
          </tbody>
        </table>
      `;
    } else if (sheet === "tasas") {
      const rates = [
        ["DBP (< 32 sem)", st.dbp], ["ROP cualquier estadio", st.ropAny], ["ROP grave o tratada", st.ropSevere],
        ["HIV cualquier grado", st.hivAny], ["HIV grado III–IV", st.hivSevere], ["NEC", st.nec], ["DAP", st.dap],
        ["Sepsis precoz", st.earlySepsis], ["Sepsis tardía", st.lateSepsis], ["IAAS", st.iaas]
      ];
      previewHtml = `
        <table class="clinical-table">
          <thead><tr><th>Morbilidad</th><th>Numerador</th><th>Denominador</th><th>Tasa</th><th>NA (fuera de riesgo)</th><th>SD (deuda)</th></tr></thead>
          <tbody>
            ${rates.map(([name, t]) => `<tr><td>${esc(name)}</td><td class="num">${t.yes}</td><td class="num">${t.denom}</td><td class="num">${t.rate === null ? "—" : String(t.rate).replace(".", ",") + " %"}</td><td class="num">${t.na}</td><td class="num">${t.missing}</td></tr>`).join("")}
          </tbody>
        </table>
      `;
    } else if (sheet === "resumen") {
      previewHtml = `
        <table class="clinical-table">
          <thead><tr><th>Indicador</th><th>Resultado</th><th>Detalle</th></tr></thead>
          <tbody>
            <tr><td>Mortalidad (desenlace conocido)</td><td class="num">${st.mortalityRate ?? "—"}%</td><td>${st.deceased}/${st.knownOutcomeCount} (${st.stillHosp} aún internados)</td></tr>
            <tr><td>DBP (&lt; 32 sem)</td><td class="num">${st.dbp.rate ?? "—"}%</td><td>${st.dbp.yes}/${st.dbp.denom} · ${st.dbp.missing} sin dato · ${st.dbp.na} fuera de riesgo</td></tr>
            <tr><td>Bacteriemia / 1.000 días-catéter</td><td class="num">${st.clabsiRate1000 ?? "—"}</td><td>${st.clabsiEvents} en ${st.totalCatheterDays} días-catéter</td></tr>
          </tbody>
        </table>
      `;
    } else {
      previewHtml = `
        <table class="clinical-table">
          <thead><tr><th>ID</th><th>Paciente</th><th>Inconsistencia / Deuda</th><th>Acción sugerida</th></tr></thead>
          <tbody>
            ${debtRows.length ? debtRows.map(([id, name, issue, act]) => `<tr><td class="mono">${esc(id)}</td><td>${esc(name)}</td><td style="color:var(--warn-ink)">${esc(issue)}</td><td>${esc(act)}</td></tr>`).join("") : `<tr><td colspan="4" class="empty-state">Sin errores ni deuda de registro.</td></tr>`}
          </tbody>
        </table>
      `;
    }

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Exportación y diccionario de datos</h1>
          <p class="page-desc">Generación directa desde los datos consolidados. Incluye opción pseudonimizada sin nombres ni DNI para reportes externos o investigación.</p>
        </div>
      </div>

      <section class="panel">
        <div class="panel-head"><h2 class="panel-title">Descargas disponibles</h2></div>
        <div class="panel-body">
          <div class="grid-equal">
            <div class="option-tile">
              <strong>Base maestra (CSV compatible Excel)</strong>
              <p class="field-hint" style="margin:4px 0 14px">Una fila por paciente con todas las variables cargadas y las derivadas: días por nivel, por soporte respiratorio, por catéter y de antibióticos, DBP, NEC, ROP, cardiopatía.</p>
              <button class="btn btn-primary btn-sm" type="button" id="btn-exp-master" ${!r.permissions.exportFull || ui.exportLoading ? "disabled" : ""}>${ui.exportLoading === "master" ? '<span class="spinner" aria-hidden="true"></span>Preparando...' : "Descargar base maestra"}</button>
              ${!r.permissions.exportFull ? `<span class="field-hint" style="margin-left:8px">Requiere rol Planta o Jefatura</span>` : ""}
            </div>
            <div class="option-tile">
              <strong>CSV pseudonimizado (sin datos filiatorios)</strong>
              <p class="field-hint" style="margin:4px 0 14px">Las mismas variables clínicas sin nombres, HC, DNI ni hora de nacimiento; fechas a año y mes. Apto para redes neonatales, Dirección y estadística.</p>
              <button class="btn btn-secondary btn-sm" type="button" id="btn-exp-anon" ${ui.exportLoading ? "disabled" : ""}>${ui.exportLoading === "anon" ? '<span class="spinner" aria-hidden="true"></span>Preparando...' : "Descargar CSV pseudonimizado"}</button>
            </div>
            <div class="option-tile">
              <strong>JSON completo del servicio</strong>
              <p class="field-hint" style="margin:4px 0 14px">Incluye pacientes, líneas de tiempo y borradores estructurados.</p>
              <button class="btn btn-secondary btn-sm" type="button" id="btn-exp-json" ${!r.permissions.exportFull || ui.exportLoading ? "disabled" : ""}>${ui.exportLoading === "json" ? '<span class="spinner" aria-hidden="true"></span>Preparando...' : "Descargar JSON"}</button>
            </div>
            <div class="option-tile">
              <strong>Diccionario de datos versionado (.csv)</strong>
              <p class="field-hint" style="margin:4px 0 14px">Todas las variables con dominio, módulo y estado núcleo / a confirmar. Sirve para revisar con el servicio qué se registra.</p>
              <button class="btn btn-secondary btn-sm" type="button" id="btn-exp-dict" ${ui.exportLoading ? "disabled" : ""}>${ui.exportLoading === "dict" ? '<span class="spinner" aria-hidden="true"></span>Preparando...' : "Descargar diccionario"}</button>
            </div>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Vista previa de las 7 hojas del Excel Maestro</h2>
            <p class="panel-sub">En la versión productiva estas 7 pestañas se empaquetan en un único archivo .xlsx</p>
          </div>
        </div>
        <div class="panel-body">
          <div class="system-tabs">
            ${[
              ["metadatos", "1. Metadatos"],
              ["base", "2. Base maestra"],
              ["como-leer", "3. Cómo leer los valores"],
              ["diccionario", "4. Diccionario de datos"],
              ["resumen", "5. Resumen estadístico"],
              ["tasas", "6. Tasas de morbilidad"],
              ["errores", `7. Errores y deuda de registro (${debtRows.length})`]
            ].map(([k, lbl]) => `<button class="sys-tab ${sheet === k ? "active" : ""}" type="button" data-exp-sheet="${k}">${esc(lbl)}</button>`).join("")}
          </div>
          <div class="table-wrap">${previewHtml}</div>
        </div>
      </section>
    `;
  }

  // ===================== VIEW 9: ADMIN Y AUDITORÍA =====================
  function viewConfiguracion() {
    const canAdmin = activeRole().permissions.admin;
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Configuración</h1>
          <p class="page-desc">Tu perfil profesional, los datos de la institución, niveles de cuidado y cunas, catálogos y respaldo. Los usuarios y permisos están en Administración.</p>
        </div>
      </div>

      <div class="grid-equal">
        <section class="panel">
          <div class="panel-head"><div><h2 class="panel-title">Mi perfil profesional</h2><p class="panel-sub">Con este nombre y matrícula se firman los ingresos y las epicrisis</p></div></div>
          <div class="panel-body">
            <div class="form-grid">
              <div class="field"><label for="me-name">Nombre y apellido</label><input class="input" id="me-name" value="${esc(activeUser().name)}" /></div>
              <div class="field"><label for="me-mat">Matrícula</label><input class="input mono" id="me-mat" value="${esc(activeUser().matricula || "")}" /></div>
              <div class="field"><label>Rol</label><p class="derived-val">${esc(activeRole().roleLabel)}</p><span class="field-hint">El rol y los permisos los asigna la jefatura en Administración</span></div>
            </div>
            <div class="form-actions"><button class="btn btn-primary btn-sm" type="button" id="btn-save-me">Guardar mi perfil</button></div>
          </div>
        </section>
        <section class="panel">
          <div class="panel-head"><div><h2 class="panel-title">Respaldo</h2><p class="panel-sub">Copia de todo lo cargado en esta maqueta (pacientes, usuarios y auditoría)</p></div></div>
          <div class="panel-body">
            <p class="field-hint" style="margin-top:0">En el sistema real el respaldo es automático y cifrado en el servidor; acá se descarga un archivo para guardar o mostrar.</p>
            <button class="btn btn-secondary" type="button" id="btn-backup">Descargar copia de seguridad</button>
          </div>
        </section>
      </div>

      <div class="grid-equal">
        <section class="panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Datos institucionales</h2>
              <p class="panel-sub">Aparecen en los PDF y alimentan las calculadoras</p>
            </div>
          </div>
          <div class="panel-body">
            <div class="form-grid">
              <div class="field field-wide">
                <label for="inst-name">Nombre de la institución y servicio</label>
                <input class="input" id="inst-name" data-inst="institutionName" value="${esc(state.institutionName)}" ${canAdmin ? "" : "disabled"} />
              </div>
              <div class="field">
                <label for="inst-timeout">Cierre de sesión por inactividad (min)</label>
                <input class="input num" id="inst-timeout" type="number" min="5" max="120" data-inst="sessionTimeoutMin" value="${esc(state.sessionTimeoutMin)}" ${canAdmin ? "" : "disabled"} />
              </div>
              <div class="field">
                <label for="inst-eos">Incidencia local de sepsis precoz (/ 1.000 NV) <span class="badge-confirm">A confirmar</span></label>
                <select class="select num" id="inst-eos" data-inst="eosIncidence" ${canAdmin ? "" : "disabled"}>
                  ${Object.keys(ENG.KAISER_MODELS[state.kaiserVersion || "2024"].intercepts).map(Number).sort((x, y) => x - y)
                    .map((v) => `<option value="${v}" ${Number(state.eosIncidence) === v ? "selected" : ""}>${String(v).replace(".", ",")}</option>`).join("")}
                </select>
                <span class="field-hint">Solo los valores que acepta la calculadora oficial</span>
              </div>
              <div class="field">
                <label for="inst-kaiser-version">Versión de la calculadora Kaiser</label>
                <select class="select" id="inst-kaiser-version" ${canAdmin ? "" : "disabled"}>
                  ${Object.entries(ENG.KAISER_MODELS).map(([k, m]) => `<option value="${k}" ${state.kaiserVersion === k ? "selected" : ""}>${esc(m.label)}</option>`).join("")}
                </select>
                <span class="field-hint">2024 si hay tamizaje universal de EGB (Argentina, Ley 26.369)</span>
              </div>
              <div class="field field-wide">
                <label>Logo para el membrete de los PDF</label>
                <div class="logo-slot">${logoHtml() || `<span class="field-hint">Sin logo: los documentos salen solo con el nombre.</span>`}
                  ${canAdmin ? `<label class="btn btn-secondary btn-sm file-btn">${state.institutionLogo ? "Cambiar" : "Subir logo"}<input type="file" accept="image/png,image/jpeg,image/webp" id="inst-logo" /></label>${state.institutionLogo ? `<button class="btn btn-ghost btn-sm" type="button" id="inst-logo-rm">Quitar</button>` : ""}` : ""}</div>
              </div>
            </div>
            ${canAdmin ? "" : `<p class="field-hint" style="margin:12px 0 0">Solo Jefatura puede modificar estos parámetros.</p>`}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Niveles de cuidado y camas</h2>
              <p class="panel-sub">Las camas son del servicio e intercambiables; el nivel lo elige el médico. El aislamiento es aparte y puede indicarse en cualquier nivel</p>
            </div>
          </div>
          <div class="panel-body">
            <div class="form-grid">
              <div class="field">
                <label for="inst-beds">Camas operativas</label>
                <input class="input num" id="inst-beds" type="number" min="0" max="80" value="${esc(state.serviceBeds)}" ${canAdmin ? "" : "disabled"} />
                <span class="field-hint">Las que se pueden usar de verdad, con personal y equipo. ${state.patients.filter(isActive).length} internados hoy</span>
              </div>
              <div class="field">
                <label for="inst-beds-from">Vigentes desde</label>
                <input class="input" id="inst-beds-from" type="date" max="${serviceToday()}" value="${serviceToday()}" ${canAdmin ? "" : "disabled"} />
                <span class="field-hint">Para un mes pasado, poné su primer día</span>
              </div>
              <div class="field"><span class="field-label-blank" aria-hidden="true">&nbsp;</span><button class="btn btn-secondary" type="button" id="inst-beds-save" ${canAdmin ? "" : "disabled"}>Guardar camas</button></div>
              <div class="field field-wide">
                <p class="beds-title">Camas operativas por fecha <span>(el tablero calcula la ocupación con esto)</span></p>
                <ul class="beds-list">${bedList().map((b, i, all) => `<li><strong class="num">${esc(b.beds)}</strong> ${Number(b.beds) === 1 ? "cama" : "camas"} ${b.from ? `desde el ${esc(ENG.fmtDate(b.from))}` : all.length > 1 ? "al principio" : "en todo el período"}${canAdmin && b.from ? ` <button class="link-btn" type="button" data-beds-rm="${esc(b.from)}">Quitar</button>` : ""}</li>`).join("")}</ul>
              </div>
              <div class="field field-wide">
                <label for="inst-protocol">Enlace al protocolo de categorización (opcional)</label>
                <input class="input" id="inst-protocol" type="url" data-inst="levelProtocol" value="${esc(state.levelProtocol || "")}" placeholder="https://…" ${canAdmin ? "" : "disabled"} />
                <span class="field-hint">Si se carga, «Ver protocolo» ofrece además abrir el documento completo</span>
              </div>
            </div>
            <div class="table-wrap" style="margin-top:14px">
              <table class="clinical-table">
                <thead><tr><th>Nivel de cuidados</th><th>Internados</th><th>En aislamiento</th></tr></thead>
                <tbody>
                  ${DATA.SECTORS.map((sec) => {
                    const occ = state.patients.filter((p) => p.sector === sec.id && (p.status === "hospitalizado" || p.status === "ingreso_incompleto")).length;
                    const iso = state.patients.filter((p) => p.sector === sec.id && isActive(p) && isIsolated(p)).length;
                    return `<tr><td><strong>${esc(sec.name)}</strong>${sec.full && sec.full !== sec.name ? `<div class="field-hint">${esc(sec.full)}</div>` : ""}</td><td class="num">${occ}</td><td class="num">${iso}</td></tr>`;
                  }).join("")}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Catálogos cerrados</h2>
            <p class="panel-sub">Listas que se eligen en lugar de escribir texto libre</p>
          </div>
        </div>
        <div class="panel-body">
          <div class="derived-strip">
            <div class="derived-item"><span class="derived-label">Diagnósticos CIE-10 · SNOMED CT</span><span class="derived-val">${DATA.CIE10_CATALOG.length} en la maqueta</span><span class="field-hint">${DATA.CIE10_CATALOG.filter((d) => d.snomed).length} con SNOMED CT verificado. Producción: catálogo completo</span></div>
            <div class="derived-item"><span class="derived-label">Microorganismos</span><span class="derived-val">${DATA.MICROORGANISMS.length}</span></div>
            <div class="derived-item"><span class="derived-label">Antibióticos</span><span class="derived-val">${DATA.ANTIBIOTICS.length}</span></div>
            <div class="derived-item"><span class="derived-label">Modalidades respiratorias</span><span class="derived-val">${DATA.RESP_MODALITIES.length}</span></div>
            <div class="derived-item"><span class="derived-label">Variables de la ficha</span><span class="derived-val">${Object.keys(SCHEMA.FIELD_BY_KEY).length}</span><span class="field-hint">Ver diccionario en Exportación</span></div>
            <div class="derived-item"><span class="derived-label">Vademécum, vías y dieta</span><span class="derived-val">${state.catalogs.meds.filter((m) => m.active).length} medicamentos</span><button class="link-btn" type="button" data-nav="vademecum">Abrir y actualizar</button></div>
          </div>
          <div class="grid-equal" style="margin-top:16px">
            ${["Obra social", "Prepaga"].map((kind) => `
              <div class="field">
                <label for="fin-${kind === "Prepaga" ? "pre" : "os"}">Financiadores · ${kind} <span class="badge-confirm">lista de ejemplo</span></label>
                <textarea class="textarea" id="fin-${kind === "Prepaga" ? "pre" : "os"}" rows="6" data-fin="${kind}" ${canAdmin ? "" : "disabled"}>${esc(((state.financiers || {})[kind] || []).join("\n"))}</textarea>
                <span class="field-hint">Uno por línea. Aparecen como sugerencias en Ingreso → Financiador</span>
              </div>`).join("")}
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Plantillas de indicaciones</h2>
            <p class="panel-sub">Al final del ingreso se elige un modelo (UCI, UTI, Básico o Ictericia) y se suman complementos. Llenan la sección 6 del borrador (editable). «Indicaciones al alta» precarga las indicaciones del egreso. Una indicación por línea; las plantillas nuevas son complementos</p>
          </div>
          ${canAdmin ? `<button class="btn btn-secondary btn-sm" type="button" id="btn-add-tpl">Agregar complemento</button>` : ""}
        </div>
        <div class="panel-body">
          <div class="banner banner-info"><div>Modelos UCI, UTI y Básico y bloques respiratorios con el texto del servicio (10/12/2026). «_____» es un dato a completar en el borrador; una línea que termina en «:» es un encabezado de bloque. Los marcados «ejemplo» siguen pendientes del servicio.</div></div>
          <div class="tpl-list">
            ${(state.indicationTemplates || []).map((t) => `
              <div class="tpl-card${t.active === false ? " is-off" : ""}">
                <div class="tpl-head">
                  <input class="input" aria-label="Nombre de la plantilla" data-tpl="${esc(t.id)}:name" value="${esc(t.name)}" ${canAdmin ? "" : "disabled"} />
                  <span class="tpl-kind">${t.kind === "base" ? `Modelo · ${esc((t.levels || []).map(sectorName).join(", ") || "se elige a mano")}` : t.kind === "resp-block" ? `Bloque de «Respiratorio» · ${esc((t.modalities || []).join(", "))}` : t.kind === "discharge" ? "Indicaciones al alta · precarga el egreso" : t.requires === "respSupport" ? "Complemento · suma el bloque de la modalidad actual o el elegido" : "Complemento"}</span>
                  ${t.example ? `<span class="badge-confirm">ejemplo</span>` : t.confirm ? `<span class="badge-confirm">A confirmar</span>` : ""}
                  <label class="tpl-active"><input type="checkbox" data-tpl="${esc(t.id)}:active" ${t.active === false ? "" : "checked"} ${canAdmin ? "" : "disabled"} /> Activa</label>
                </div>
                <textarea class="textarea" rows="5" aria-label="Indicaciones de ${esc(t.name)}" data-tpl="${esc(t.id)}:text" ${canAdmin ? "" : "disabled"}>${esc(t.text)}</textarea>
              </div>`).join("")}
          </div>
          ${canAdmin ? "" : `<p class="field-hint" style="margin:12px 0 0">Solo Jefatura puede editar las plantillas.</p>`}
        </div>
      </section>
    `;
  }

  // ===================== HOJA DE PARO (docs/14 PED-33) =====================
  function arrestButtonHtml(p) {
    return isActive(p) ? `<button class="btn btn-ghost btn-sm" type="button" data-arrest="${esc(p.id)}">Hoja de paro</button>` : "";
  }

  // opt = { grams, date, source, kind, needsDefinition } (ARREST.workingWeight) o el peso fetal estimado.
  // Pensada para el papel: una A4, arriba quién es y con qué peso, después lo que se usa primero.
  function arrestSheetHtml(p, opt) {
    const sh = ARREST.arrestSheet(opt.grams);
    if (!sh) return `<div class="banner banner-warn"><div>El peso registrado (${esc(ENG.fmtWeight(opt.grams))}) está fuera del rango posible. Corregilo en la ficha: con ese dato no se calcula ninguna dosis.</div></div>`;
    const f = ARREST.fmtAmount;
    const cm = ARREST.fmtCm;
    // El mismo «hoy» que el resto de la ficha (los pacientes demo están al 22/11/2026).
    const today = opt.estimated ? opt.date : ENG.todayFor(p);
    const age = ARREST.weightAgeDays(opt.date, today);
    const until = new Date(`${today}T12:00:00`);
    until.setDate(until.getDate() + ARREST.VALID_DAYS);
    const untilIso = `${until.getFullYear()}-${String(until.getMonth() + 1).padStart(2, "0")}-${String(until.getDate()).padStart(2, "0")}`;
    const by = Object.fromEntries(sh.boluses.map((x) => [x.id, x]));
    const mm = sh.tube.diameterMm.toFixed(1).replace(".", ",");
    const quick = [
      ["Adrenalina EV", `${f(by.adreEv.ml)} mL`], ["Adrenalina ET", `${f(by.adreEt.ml)} mL`],
      ["Expansor (SF)", `${f(by.fisiologico.ml)} mL`], ["Cardioversión", `${f(sh.cardioversion.firstJ)} J`],
      ["Tubo (TET)", `${mm} mm`], ["Distancia TET", `${cm(sh.tube.depthCm)} cm`]
    ];
    const dol = opt.estimated ? null : dayOfLife(p);
    const facts = [
      ["Paciente", p.fullName], ["HC", opt.estimated ? "Todavía no nació" : p.hc || "Sin responder"],
      ["EG al nacer", ENG.fmtGa(p.gaWeeks, p.gaDays)], ["Edad", dol === null ? "—" : `Día ${dol} de vida`],
      ["Emitida", ENG.fmtDate(today)], ["Actualizar", `${ENG.fmtDate(untilIso)} o si cambia el peso`]
    ];
    const bolusRows = (group, title) => `
      <tr class="arrest-group"><th colspan="6" scope="colgroup">${title}</th></tr>
      ${sh.boluses.filter((b) => b.group === group).map((b) => `<tr><th scope="row">${esc(b.name)}</th><td>${esc(b.presentation)}</td><td>${esc(b.route)}</td><td>${esc(b.doseText)}</td><td>${esc(b.prep)}</td><td class="arrest-out num">${f(b.ml)} mL</td></tr>`).join("")}`;
    const warnings = [
      opt.estimated ? "<strong>Peso fetal estimado, no medido.</strong> Al nacer: pesar, internar y volver a imprimir la hoja." : "",
      opt.needsDefinition ? `<strong>Peso de trabajo sin definir.</strong> ${dol !== null && dol > ARREST.BIRTH_WEIGHT_DAYS ? "Desde el día 8 lo define un médico; mientras tanto se usa el último peso registrado." : "Falta el peso o la fecha de nacimiento; se usa el último peso registrado."}` : "",
      !opt.estimated && (age === null || (age > ARREST.VALID_DAYS && !(opt.kind === "nacimiento" && !opt.needsDefinition))) ? `<strong>${age === null ? "Peso sin fecha." : `Peso de hace ${age} días.`}</strong> Pesar y actualizar antes de usar la hoja.` : ""
    ].filter(Boolean);
    const band = `<p class="arrest-draft"><strong>Maqueta en validación: no usar en pacientes.</strong></p>`;
    return `
      <div class="arrest-sheet">
        <div class="arrest-top">
          <div class="arrest-brand">${logoHtml()}</div>
          <div class="arrest-title"><h3>Hoja de paro</h3><span>${esc(state.institutionName)}</span></div>
          <div class="arrest-kg"><span>${opt.estimated ? "Peso fetal estimado" : "Peso de trabajo"}</span><strong class="num">${esc(ENG.fmtWeight(opt.grams))}</strong></div>
        </div>
        ${band}
        <dl class="arrest-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
        ${opt.estimated ? "" : `<p class="arrest-src">Peso: ${esc(workWeightText(opt))}</p>`}
        ${warnings.map((w) => `<p class="arrest-old">${w}</p>`).join("")}
        <dl class="arrest-quick">${quick.map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${v}</dd></div>`).join("")}</dl>
        <div class="table-wrap"><table class="arrest-table is-bolus">
          <colgroup><col style="width:18.5%"><col style="width:15.5%"><col style="width:11%"><col style="width:20%"><col style="width:23.5%"><col style="width:11.5%"></colgroup>
          <thead><tr><th>Fármaco</th><th>Presentación</th><th>Vía</th><th>Dosis</th><th>Preparación</th><th class="arrest-out">Administrar</th></tr></thead>
          <tbody>${bolusRows("reanimacion", "Reanimación")}${bolusRows("intubacion", "Intubación y afines")}</tbody>
        </table></div>
        <div class="table-wrap"><table class="arrest-table">
          <colgroup><col style="width:14%"><col style="width:24.5%"><col style="width:23.5%"><col style="width:10%"><col style="width:12%"><col style="width:16%"></colgroup>
          <thead>
            <tr class="arrest-group"><th colspan="6">Infusiones continuas · ${ARREST.INFUSION_VOLUME} mL de volumen final con la droga incluida, en SG 5 % o SF</th></tr>
            <tr><th>Droga</th><th>Ampolla</th><th>Dosis (${"µg/kg/min"})</th><th>Cantidad</th><th class="arrest-out">Extraer</th><th>A 1 mL/h pasan</th></tr>
          </thead>
          <tbody>${sh.infusions.map((i) => `<tr><th scope="row">${esc(i.name)}</th><td>${esc(i.presentation)}</td><td>${esc(i.range)}${i.rateUnit === "µg/kg/min" ? "" : ` ${esc(i.rateUnit)}`}${i.usual ? ` · habitual ${esc(i.usual)}` : ""}</td><td class="num">${f(i.amount)} ${esc(i.unit)}</td><td class="arrest-out num">${f(i.ml)} mL</td><td>${esc(String(i.rate).replace(".", ","))} ${esc(i.rateUnit)}</td></tr>`).join("")}</tbody>
        </table></div>
        <div class="arrest-cols">
          <div class="table-wrap"><table class="arrest-table is-small">
            <thead><tr class="arrest-group"><th colspan="2">Procedimientos</th></tr></thead>
            <tbody>
              <tr><th scope="row">Tubo endotraqueal</th><td class="arrest-out">${mm} mm · ${cm(sh.tube.depthCm)} cm</td></tr>
              <tr><th scope="row">Catéter umbilical arterial (alto)</th><td class="arrest-out">${cm(sh.catheters.arterialCm)} cm</td></tr>
              <tr><th scope="row">Catéter umbilical venoso</th><td class="arrest-out">${cm(sh.catheters.venousCm)} cm</td></tr>
              <tr><th scope="row">Cardioversión sincronizada</th><td class="arrest-out">${f(sh.cardioversion.firstJ)} J · después ${f(sh.cardioversion.nextJ)} J</td></tr>
            </tbody>
          </table></div>
          <div class="table-wrap"><table class="arrest-table is-small">
            <thead><tr class="arrest-group"><th colspan="3">Surfactante</th></tr><tr><th>Producto</th><th class="arrest-out">1.ª dosis</th><th class="arrest-out">Siguientes</th></tr></thead>
            <tbody>${sh.surfactant.map((x) => `<tr><th scope="row">${esc(x.name)} ${esc(x.conc)}<span>Frasco de ${esc(x.vials)}</span></th><td class="arrest-out num">${f(x.firstMl)} mL</td><td class="arrest-out num">${f(x.nextMl)} mL</td></tr>`).join("")}</tbody>
          </table></div>
        </div>
        <p class="arrest-foot">Fórmulas del servicio, revisión del ${esc(ENG.fmtDate(ARREST.REVISION))}. Los volúmenes ya están calculados para este peso: no usar en otro paciente.</p>
        ${band}
      </div>`;
  }

  // La hoja usa siempre el peso de trabajo (docs/15 PED-47): para cambiarlo se lo define, no se elige acá.
  function openArrestSheet(pid) {
    const p = state.patients.find((x) => x.id === pid);
    if (!p) return;
    const w = ARREST.workingWeight(p, ENG.todayFor(p));
    ui.arrest = { pid };
    const body = w
      ? `${workWeightFormHtml(p, w)}${weightUpdateHtml(p, false)}${arrestSheetHtml(p, w)}`
      : `<div class="empty-state"><strong>Falta el peso</strong>Sin un peso registrado no se calcula ninguna dosis. Cargalo acá abajo o en la ficha.</div>${weightUpdateHtml(p, true)}`;
    openModal(`Hoja de paro · ${p.fullName}`, body,
      `<button class="btn btn-secondary" type="button" data-close-modal>Cerrar</button>${w && ARREST.usableWeight(w.grams) ? `<button class="btn btn-primary" type="button" id="arrest-print">Imprimir</button>` : ""}`);
    document.querySelector(".modal-dialog")?.classList.add("modal-wide");
    const pr = document.getElementById("arrest-print");
    if (pr) pr.onclick = () => printArrest(`${p.id} (${p.fullName})`, w);
    const up = document.getElementById("arrest-weight-save");
    if (up) up.onclick = () => {
      const date = document.getElementById("arrest-new-date").value;
      const raw = document.getElementById("arrest-new-g").value.trim();
      const error = !date ? "Falta la fecha." : raw === "" ? "Falta el peso." : addWeightControl(p, { date, weight: Number(raw) }, "desde la hoja de paro");
      if (error) { document.getElementById("arrest-new-error").textContent = error; return; }
      render();
      openArrestSheet(pid);
      toast(ARREST.workingWeight(p, ENG.todayFor(p)).needsDefinition ? "Peso guardado; la hoja se recalculó." : "Peso guardado. La hoja sigue con el peso de trabajo.");
    };
  }

  const measuresText = (c) => [["weight", "peso", "g"], ["length", "talla", "cm"], ["hc", "CC", "cm"]].filter(([k]) => c[k] !== "" && c[k] !== undefined && c[k] !== null).map(([k, l, u]) => `${l} ${Number(c[k]).toLocaleString("es-AR")} ${u}`).join(", ");
  // Control de peso, talla o CC con fecha libre (docs/14 PED-36). Devuelve el error o null si lo guardó.
  function addWeightControl(p, values, from) {
    const cfg = TL.TIMELINES.weight;
    const list = p.hosp.weightControls || (p.hosp.weightControls = []);
    const rec = Object.assign({ id: `weight-${Date.now()}`, date: "", weight: "", length: "", hc: "", note: "" }, values);
    const error = cfg.validate(rec, p, list);
    if (error) return error;
    cfg.normalize(rec, p);
    list.push(rec);
    saveState();
    logAudit(`Alta en ${cfg.title}`, `${p.id} (${p.fullName})`, `${ENG.fmtDate(rec.date)}: ${measuresText(rec)}${from ? ` · ${from}` : ""}`);
    return null;
  }

  // ===================== PESO DE TRABAJO (docs/15 PED-47) =====================
  function workWeightText(w) {
    if (!w) return "Sin ningún peso registrado.";
    const from = w.kind === "definido" ? `${w.basis}. ${w.source} el ${ENG.fmtDate(w.date)}${w.reason ? `. Motivo: ${w.reason}` : ""}` : `${w.kind === "nacimiento" ? "Peso al nacer" : "Último peso real"}${w.date ? `, ${ENG.fmtDate(w.date)}` : ""}`;
    return `${from}.`;
  }
  // Lo define quien puede firmar (médicos). Las opciones son los pesos ya cargados u otro valor con motivo.
  function workWeightFormHtml(p, w) {
    if (!activeRole().permissions.signDraft || !isActive(p)) return "";
    const today = ENG.todayFor(p);
    const opts = ARREST.weightOptions(p, today);
    const open = w && w.needsDefinition && w.day !== null && w.day > ARREST.BIRTH_WEIGHT_DAYS;
    return `<details class="arrest-update ww-form" data-ww="${esc(p.id)}"${open ? " open" : ""}><summary>Definir el peso de trabajo</summary>
      <div class="arrest-update-row">
        <div class="field"><label for="ww-pick">Peso</label><select class="select" id="ww-pick">${opts.map((o) => `<option value="${esc(o.id)}">${esc(ENG.fmtWeight(o.grams))} · ${o.id === "nacimiento" ? "peso al nacer" : "peso real"}${o.date ? `, ${esc(ENG.fmtDate(o.date))}` : ""}</option>`).join("")}<option value="otro">Otro valor</option></select></div>
        <div class="field" id="ww-other-wrap" ${opts.length ? "hidden" : ""}><label for="ww-other">Otro valor (g)</label><input class="input num" id="ww-other" type="number" inputmode="numeric" min="300" max="10000" /></div>
        <div class="field ww-reason"><label for="ww-reason">Motivo</label><input class="input" id="ww-reason" placeholder="Ej. edema significativo" /></div>
        <button class="btn btn-secondary" type="button" data-ww-save>Definir</button>
      </div>
      <p class="field-hint">El motivo es obligatorio si no es ${w && w.day !== null && w.day <= ARREST.BIRTH_WEIGHT_DAYS ? "el peso al nacer" : "el último peso real"}. Queda en el historial con tu nombre.</p>
      <p class="field-error" id="ww-error" role="alert"></p></details>`;
  }
  function saveWorkWeight(box) {
    const p = state.patients.find((x) => x.id === box.getAttribute("data-ww"));
    const r = activeRole();
    if (!p || !r.permissions.signDraft) return;
    const today = ENG.todayFor(p);
    const opts = ARREST.weightOptions(p, today);
    const pick = box.querySelector("#ww-pick").value;
    const chosen = opts.find((o) => o.id === pick);
    const raw = box.querySelector("#ww-other").value.trim();
    const grams = chosen ? chosen.grams : raw === "" ? null : Number(raw);
    const reason = box.querySelector("#ww-reason").value.trim();
    const day = ARREST.weightAgeDays(p.birthDate, today);
    const usual = day !== null && day <= ARREST.BIRTH_WEIGHT_DAYS ? "nacimiento" : (opts[0] || {}).id;
    const error = grams === null ? "Falta el peso." : !ARREST.usableWeight(grams) ? "Revisá el peso: va en gramos, entre 300 y 10.000." : pick !== usual && !reason ? "Falta el motivo." : "";
    if (error) { box.querySelector("#ww-error").textContent = error; return; }
    const basis = !chosen ? "Otro valor" : chosen.id === "nacimiento" ? "Peso al nacer" : `Peso real del ${ENG.fmtDate(chosen.date)}`;
    (p.hosp.workWeights || (p.hosp.workWeights = [])).push({ id: `ww-${Date.now()}`, date: today, grams, basis, reason, by: r.name });
    saveState();
    logAudit("Peso de trabajo", `${p.id} (${p.fullName})`, `${ENG.fmtWeight(grams)} · ${basis}${reason ? ` · Motivo: ${reason}` : ""}`);
    const inSheet = !!box.closest(".modal-dialog");
    render();
    if (inSheet) openArrestSheet(p.id);
    toast("Peso de trabajo definido.");
  }
  function workWeightPanelHtml(p) {
    const w = ARREST.workingWeight(p, ENG.todayFor(p));
    const list = [...((p.hosp || {}).workWeights || [])].reverse();
    return `
      <section class="panel" id="work-weight">
        <div class="panel-head"><div><h2 class="panel-title">Peso de trabajo</h2>
          <p class="panel-sub">Con este peso se calculan la hoja de paro y las indicaciones. La primera semana es el peso al nacer; desde el día 8 lo define un médico</p></div></div>
        <div class="panel-body">
          <p class="ww-now"><strong class="num">${w ? esc(ENG.fmtWeight(w.grams)) : "Sin responder"}</strong> <span>${esc(workWeightText(w))}</span></p>
          ${w && w.needsDefinition ? `<div class="banner banner-warn"><div><strong>Falta definirlo.</strong> Mientras tanto se usa el último peso registrado.</div></div>` : ""}
          ${workWeightFormHtml(p, w)}
          ${list.length ? `<details class="arrest-update"><summary>Historial (${list.length})</summary><ul class="ww-list">${list.map((x) => `<li><span class="mono">${esc(ENG.fmtDate(x.date))}</span> <strong>${esc(ENG.fmtWeight(x.grams))}</strong> · ${esc(x.basis)}${x.reason ? ` · ${esc(x.reason)}` : ""} · ${esc(x.by)}</li>`).join("")}</ul></details>` : ""}
        </div>
      </section>`;
  }

  function printArrest(target, opt) {
    logAudit("Impresión de la hoja de paro", target, `Peso ${ENG.fmtWeight(opt.grams)} · ${opt.basis || opt.source}${opt.date ? ` ${ENG.fmtDate(opt.date)}` : ""}`);
    document.body.classList.add("printing-doc", "printing-arrest");
    window.print();
    document.body.classList.remove("printing-doc", "printing-arrest");
  }

  // Cargar un peso real sin salir de la hoja (docs/14 PED-36): crea un control con fecha.
  function weightUpdateHtml(p, open) {
    if (!activeRole().permissions.editClinical) return "";
    const today = ENG.todayFor(p);
    return `<details class="arrest-update"${open ? " open" : ""}><summary>Cargar un peso real</summary>
      <div class="arrest-update-row">
        <div class="field"><label for="arrest-new-date">Fecha</label><input class="input" id="arrest-new-date" type="date" value="${today}" min="${esc(p.birthDate || "")}" max="${today}" /></div>
        <div class="field"><label for="arrest-new-g">Peso (g)</label><input class="input num" id="arrest-new-g" type="number" inputmode="numeric" min="300" max="10000" /></div>
        <button class="btn btn-secondary" type="button" id="arrest-weight-save">Guardar peso</button>
      </div><p class="field-error" id="arrest-new-error" role="alert"></p></details>`;
  }

  // Hoja de paro antes de nacer (docs/14 PED-35). No crea paciente ni guarda el peso: es una cuenta.
  function openPrenatalArrest(d) {
    const v = d || { name: "", grams: "", gaW: "", gaD: "" };
    const grams = v.grams === "" ? null : Number(v.grams);
    const opt = { grams, date: ENG.latestToday(), source: "peso fetal estimado", estimated: true };
    const ready = !!v.name && ARREST.usableWeight(grams);
    openModal("Hoja de paro antes de nacer", `
      <div class="arrest-pick arrest-prenatal">
        <div class="field"><label for="pre-name">Nombre o «RN de …» <span class="req">*</span></label><input class="input" id="pre-name" value="${esc(v.name)}" placeholder="Ej. RN de Laura Rojas" /></div>
        <div class="field"><label for="pre-g">Peso fetal estimado (g) <span class="req">*</span></label><input class="input num" id="pre-g" type="number" inputmode="numeric" min="300" max="10000" value="${esc(v.grams)}" /></div>
        <div class="field"><label for="pre-w">EG semanas</label><input class="input num" id="pre-w" type="number" min="22" max="43" value="${esc(v.gaW)}" placeholder="Opcional" /></div>
        <div class="field"><label for="pre-d">EG días</label><input class="input num" id="pre-d" type="number" min="0" max="6" value="${esc(v.gaD)}" placeholder="Opcional" /></div>
        <button class="btn btn-secondary" type="button" id="pre-calc">Calcular</button>
        <p class="field-hint">No crea el paciente ni guarda este peso en la ficha.</p>
        ${v.error ? `<p class="field-error" role="alert">${esc(v.error)}</p>` : ""}
      </div>
      ${ready ? arrestSheetHtml({ fullName: v.name, gaWeeks: v.gaW, gaDays: v.gaD, hosp: {} }, opt) : ""}`,
    `<button class="btn btn-secondary" type="button" data-close-modal>Cerrar</button>${ready ? `<button class="btn btn-primary" type="button" id="arrest-print">Imprimir</button>` : ""}`);
    document.querySelector(".modal-dialog")?.classList.add("modal-wide");
    const get = (id) => document.getElementById(id).value.trim();
    document.getElementById("pre-calc").onclick = () => {
      const n = { name: get("pre-name"), grams: get("pre-g"), gaW: get("pre-w"), gaD: get("pre-d") };
      n.error = !n.name ? "Falta el nombre." : !n.grams ? "Falta el peso fetal estimado." : !ARREST.usableWeight(Number(n.grams)) ? "Revisá el peso: va en gramos, entre 300 y 10.000." : "";
      openPrenatalArrest(n);
    };
    const pr = document.getElementById("arrest-print");
    if (pr) pr.onclick = () => printArrest(`Antes de nacer · ${v.name}`, opt);
  }

  // ===================== RESUMEN RÁPIDO E HISTORIAL (docs/14 PED-44 y PED-45) =====================
  function quickAccessHtml(active) {
    if (!active.length) return "";
    const open = ui.quickOpen === undefined ? window.matchMedia("(max-width: 820px)").matches : ui.quickOpen;
    return `<details class="panel quick" id="quick-access" ${open ? "open" : ""}>
      <summary class="panel-head"><div><h2 class="panel-title">Resumen de cada bebé</h2><p class="panel-sub">Vista de solo lectura para consultar rápido, también desde el celular</p></div></summary>
      <ul class="quick-list">${active.map((p) => `<li>
        <button class="quick-main" type="button" data-quick="${esc(p.id)}"><strong>${esc(p.fullName)}</strong><span>${esc([p.sector ? sectorName(p.sector) : "Sin nivel", dayOfLife(p) === null ? "" : `día ${dayOfLife(p)}`, respCurrent(p) || ""].filter(Boolean).join(" · "))}</span></button>
        <button class="btn btn-ghost btn-sm" type="button" data-arrest="${esc(p.id)}" aria-label="Hoja de paro de ${esc(p.fullName)}">Hoja de paro</button></li>`).join("")}</ul>
    </details>`;
  }

  function openQuickSummary(pid) {
    const p = state.patients.find((x) => x.id === pid);
    if (!p) return;
    const h = p.hosp;
    const today = ENG.todayFor(p);
    const last = (list) => [...(list || [])].sort((a, b) => a.day - b.day).pop();
    const w = ARREST.weightOptions(p, today)[0];
    const ww = ARREST.workingWeight(p, today);
    const resp = last(h.respEvents);
    const nutr = last(h.nutrEvents);
    const lines = (h.catheters || []).filter((c) => !c.removeDate);
    const iaas = last(h.iaasEpisodes);
    const dx = (p.admission.diagnoses || []).map((c) => ENG.dxInfo(p, c).label);
    const sys = ENG.systemDiagnoses(p, []).flatMap((g) => g.items.map((x) => x.dx)).filter(Boolean);
    const ga = ENG.correctedGa(p);
    const since = (e) => (e ? ` (desde el ${ENG.fmtDate(e.date)})` : "");
    const rows = [
      ["Nivel de cuidados", p.sector ? sectorName(p.sector) : "Sin asignar"],
      ["Edad", [dayOfLife(p) === null ? "" : `Día ${dayOfLife(p)} de vida`, ga ? `EG corregida ${ENG.fmtCorrectedGa(ga)}` : ""].filter(Boolean).join(" · ") || "Sin responder"],
      ["Al nacer", `${ENG.fmtGa(p.gaWeeks, p.gaDays)} semanas · ${ENG.fmtWeight(p.birthWeight)}`],
      ["Último peso", w ? `${ENG.fmtWeight(w.grams)}${w.date ? ` (${ENG.fmtDate(w.date)})` : ""}` : "Sin responder"],
      ["Peso de trabajo", ww ? `${ENG.fmtWeight(ww.grams)}${ww.needsDefinition ? " · falta definirlo" : ""}` : "Sin responder"],
      ["Respiratorio", resp ? `${resp.modality}${resp.fio2 ? `, FiO₂ ${resp.fio2} %` : ""}${since(resp)}` : "Sin registros"],
      ["Alimentación", nutr ? `${[nutr.route, nutr.event, nutr.ccKg ? `${nutr.ccKg} cc/kg/día` : ""].filter(Boolean).join(" · ")}${since(nutr)}` : "Sin registros"],
      ["Accesos sin retiro", lines.length ? lines.map((c) => `${c.type} desde el ${ENG.fmtDate(c.insertDate)}`).join("; ") : (h.catheters || []).length ? "Todos retirados" : "Sin registros"],
      ["Última infección", iaas ? `${iaas.syndrome}${iaas.germ ? ` · ${iaas.germ}` : ""} (${ENG.fmtDate(iaas.date)})` : "Sin registros"],
      ["Aislamiento", isIsolated(p) ? isolationText(p) : "Sin indicación registrada"],
      ["Diagnósticos", [...new Set([...dx, ...sys])].join("; ") || "Sin registros"]
    ];
    openModal(`Resumen · ${p.fullName}`, `
      <p class="field-hint" style="margin:0 0 10px">Solo lectura. Muestra lo último cargado al ${esc(ENG.fmtDate(today))}.</p>
      <dl class="quick-dl">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`,
    `<button class="btn btn-secondary" type="button" data-close-modal>Cerrar</button>
     ${isActive(p) ? `<button class="btn btn-secondary" type="button" data-arrest="${esc(p.id)}">Hoja de paro</button>` : ""}
     <button class="btn btn-primary" type="button" data-quick-full="${esc(p.id)}">Resumen completo</button>`);
  }

  function historyButtonHtml(p) {
    return `<button class="btn btn-ghost btn-sm" type="button" data-history="${esc(p.id)}">Historial</button>`;
  }
  function openHistory(pid) {
    const p = state.patients.find((x) => x.id === pid);
    if (!p) return;
    const list = state.auditLog.filter((a) => String(a.target).split(" ")[0] === pid);
    openModal(`Historial de cambios · ${p.fullName}`, list.length
      ? `<p class="field-hint" style="margin:0 0 10px">${list.length} ${list.length === 1 ? "cambio" : "cambios"}, del más nuevo al más viejo. No se puede editar.</p>
         <ol class="hist">${list.map((a) => `<li><span class="mono">${esc(ENG.fmtDate(a.ts))}</span><div><strong>${esc(a.action)}</strong><p>${esc(a.detail)}</p><span class="field-hint">${esc(a.user)} · ${esc(a.role)}</span></div></li>`).join("")}</ol>`
      : `<div class="empty-state"><strong>Sin cambios registrados</strong>Desde ahora, cada carga, corrección, baja o firma aparece acá.</div>`);
    document.querySelector(".modal-dialog")?.classList.add("modal-wide");
  }

  // Logo del membrete: lo sube el servicio en Configuración.
  function logoHtml() {
    const l = state.institutionLogo;
    return l ? `<img class="inst-logo" src="${esc(l.src)}" alt="Logo de ${esc(state.institutionName)}" />` : "";
  }
  function pngBytes(src) {
    const bin = atob(src.split(",")[1]);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  }
  // Se reduce y pasa a PNG para que sirva igual en pantalla, PDF y Word.
  function readLogo(file) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 200 / img.naturalHeight, 600 / img.naturalWidth);
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      state.institutionLogo = { src: c.toDataURL("image/png"), width: c.width, height: c.height };
      logAudit("Logo institucional actualizado", "Membrete", `${c.width} × ${c.height} px`);
      toast("Logo guardado: aparece en los documentos y en la hoja de paro.");
      render();
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast("No se pudo leer esa imagen. Probá con PNG o JPG."); };
    img.src = url;
  }

  // ===================== VADEMÉCUM (docs/14 PED-34) =====================
  function vmFiltered() {
    const { kind, text, show } = ui.vm;
    const list = state.catalogs[kind];
    const rep = show === "repetidos" ? CATALOGS.repeatedIds(kind, list) : null;
    const words = fold(text).split(/\s+/).filter(Boolean);
    return list.filter((x) => {
      if (show === "activos" && !x.active) return false;
      if (show === "inactivos" && x.active) return false;
      if (show === "neo" && !(x.active && x.neo)) return false;
      if (rep && !rep.has(x.id)) return false;
      const hay = fold(CATALOGS.KINDS[kind].cols.map(([k]) => x[k]).join(" "));
      return words.every((w) => hay.includes(w));
    });
  }

  function vmTableHtml() {
    const { kind, limit } = ui.vm;
    const cfg = CATALOGS.KINDS[kind];
    const canAdmin = activeRole().permissions.admin;
    const rows = vmFiltered();
    if (!rows.length) return `<p class="empty-state"><strong>Nada coincide con la búsqueda</strong>Probá con otra palabra o cambiá el filtro.</p>`;
    return `
      <div class="table-wrap"><table class="clinical-table">
        <thead><tr>${cfg.cols.map(([, l]) => `<th>${esc(l)}</th>`).join("")}${kind === "meds" ? "<th>Neonatología</th>" : ""}<th>Estado</th>${canAdmin ? '<th><span class="sr-only">Acciones</span></th>' : ""}</tr></thead>
        <tbody>${rows.slice(0, limit).map((x) => {
          const name = x[cfg.cols[0][0]];
          return `<tr class="${x.active ? "" : "is-inactive"}">
            ${cfg.cols.map(([k], i) => `<td>${i ? esc(x[k] || "—") : `<strong>${esc(x[k])}</strong>`}</td>`).join("")}
            ${kind === "meds" ? `<td><input type="checkbox" data-vm-neo="${esc(x.id)}" aria-label="${esc(name)}: usar en Neonatología" ${x.neo ? "checked" : ""} ${canAdmin && x.active ? "" : "disabled"} /></td>` : ""}
            <td><span class="status-pill ${x.active ? "status-ok" : "status-na"}">${x.active ? "Activo" : "Inactivo"}</span></td>
            ${canAdmin ? `<td class="tl-actions"><button class="btn btn-ghost btn-sm" type="button" data-vm-edit="${esc(x.id)}" aria-label="Editar ${esc(name)}">Editar</button> <button class="btn btn-ghost btn-sm" type="button" data-vm-toggle="${esc(x.id)}" aria-label="${x.active ? "Desactivar" : "Reactivar"} ${esc(name)}">${x.active ? "Desactivar" : "Reactivar"}</button></td>` : ""}
          </tr>`;
        }).join("")}</tbody></table></div>
      <div class="vm-foot"><span class="field-hint" role="status">${Math.min(limit, rows.length)} de ${rows.length}</span>${rows.length > limit ? `<button class="btn btn-secondary btn-sm" type="button" id="vm-more">Mostrar más</button>` : ""}</div>`;
  }

  function viewVademecum() {
    const { kind, text, show } = ui.vm;
    const canAdmin = activeRole().permissions.admin;
    const cfg = CATALOGS.KINDS[kind];
    const filters = [["activos", "Activos"]].concat(kind === "meds" ? [["neo", "Neonatología"]] : [], [["inactivos", "Inactivos"], ["repetidos", "Repetidos"], ["todos", "Todos"]]);
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Vademécum</h1>
          <p class="page-desc">Medicamentos, vías y productos de dieta que se van a poder elegir en las indicaciones. Marcá los que se usan en Neonatología para trabajar con una lista corta.</p>
        </div>
        ${canAdmin ? `<div class="vm-actions"><button class="btn btn-secondary" type="button" id="vm-import">Actualizar desde una lista</button><button class="btn btn-primary" type="button" id="vm-add">Agregar ${esc(cfg.one)}</button></div>` : ""}
      </div>
      <div class="banner banner-warn"><div><strong>Lista provisoria.</strong> Es la del recetario general del hospital, con los nombres como figuran ahí. Falta que el servicio o farmacia la revise.${canAdmin ? "" : " Solo Jefatura puede modificarla."}</div></div>
      <section class="panel">
        <div class="filter-bar">
          <div class="seg vm-seg" role="group" aria-label="Catálogo">
            ${Object.entries(CATALOGS.KINDS).map(([id, k]) => `<button class="seg-btn${id === kind ? " is-on" : ""}" type="button" data-vm-kind="${id}" aria-pressed="${id === kind}"><span>${esc(k.label)}</span><span class="seg-count num">${state.catalogs[id].filter((x) => x.active).length}</span></button>`).join("")}
          </div>
          <div class="field vm-search"><label for="vm-text">Buscar</label><input class="input" id="vm-text" type="search" value="${esc(text)}" placeholder="${kind === "meds" ? "Genérico, marca o presentación" : "Nombre"}" /></div>
          <div class="field vm-show"><label for="vm-show">Mostrar</label><select class="select" id="vm-show">${filters.map(([v, l]) => `<option value="${v}" ${v === show ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        </div>
        <div id="vm-table">${vmTableHtml()}</div>
      </section>`;
  }

  function openVmEditor(id) {
    const { kind } = ui.vm;
    const cfg = CATALOGS.KINDS[kind];
    const it = id ? state.catalogs[kind].find((x) => x.id === id) : null;
    openModal(it ? `Editar ${cfg.one}` : `Agregar ${cfg.one}`,
      `<div class="form-grid">${cfg.cols.map(([k, l], i) => `<div class="field field-wide"><label for="vm-f-${k}">${esc(l)}${i ? "" : ' <span class="req">*</span>'}</label><input class="input" id="vm-f-${k}" value="${esc(it ? it[k] : "")}" /></div>`).join("")}</div><p class="field-error" id="vm-error" role="alert"></p>`,
      `<button class="btn btn-secondary" type="button" data-close-modal>Cancelar</button><button class="btn btn-primary" type="button" id="vm-save">Guardar</button>`);
    document.getElementById(`vm-f-${cfg.cols[0][0]}`).focus();
    document.getElementById("vm-save").onclick = () => {
      const list = state.catalogs[kind];
      const vals = {};
      cfg.cols.forEach(([k]) => { vals[k] = CATALOGS.clean(document.getElementById(`vm-f-${k}`).value); });
      const text = cfg.cols.map(([k]) => vals[k]).filter(Boolean).join(" · ");
      const err = !vals[cfg.cols[0][0]] ? `Completá «${cfg.cols[0][1]}».`
        : list.some((x) => x.id !== id && CATALOGS.keyOf(kind, x) === CATALOGS.keyOf(kind, vals)) ? "Ya hay uno igual en la lista. Si está inactivo, reactivalo." : "";
      if (err) { document.getElementById("vm-error").textContent = err; return; }
      const before = it ? cfg.cols.map(([k]) => it[k]).filter(Boolean).join(" · ") : "";
      if (it) Object.assign(it, vals);
      else list.push(Object.assign({ id: CATALOGS.nextId(kind, list), active: true }, kind === "meds" ? { neo: false } : {}, vals));
      logAudit(`${cfg.label}: ${it ? "edición" : "alta"}`, "Vademécum", it ? `${before} → ${text}` : text);
      closeModal();
      toast(it ? "Cambio guardado." : `Se agregó ${vals[cfg.cols[0][0]]}.`);
      render();
    };
  }

  function openVmImport() {
    const { kind } = ui.vm;
    const cfg = CATALOGS.KINDS[kind];
    openModal(`Actualizar ${cfg.label.toLowerCase()} desde una lista`,
      `<p class="field-hint">Copiá las filas de Excel y pegalas acá, en este orden: ${esc(cfg.cols.map(([, l]) => l.toLowerCase()).join(", "))}. Antes de guardar vas a ver qué cambia.</p>
       <div class="field"><label for="vm-paste">Filas de la lista nueva</label><textarea class="textarea" id="vm-paste" rows="8"></textarea></div><div id="vm-diff" role="status"></div>`,
      `<button class="btn btn-secondary" type="button" data-close-modal>Cancelar</button><button class="btn btn-secondary" type="button" id="vm-compare">Comparar</button><button class="btn btn-primary" type="button" id="vm-apply" disabled>Aplicar cambios</button>`);
    document.querySelector(".modal-dialog")?.classList.add("modal-wide");
    const paste = document.getElementById("vm-paste");
    const apply = document.getElementById("vm-apply");
    const box = document.getElementById("vm-diff");
    const nameOf = (x) => esc(cfg.cols.map(([k]) => x[k]).filter(Boolean).join(" · "));
    const names = (title, items) => items.length ? `<details class="vm-details"><summary>${title}: ${items.length}</summary><ul>${items.slice(0, 200).map((x) => `<li>${nameOf(x)}</li>`).join("")}${items.length > 200 ? `<li>… y ${items.length - 200} más</li>` : ""}</ul></details>` : `<p>${title}: 0</p>`;
    let d = null;
    // Si se cambia el texto después de comparar, hay que volver a comparar.
    paste.oninput = () => { d = null; apply.disabled = true; box.innerHTML = ""; };
    document.getElementById("vm-compare").onclick = () => {
      const { rows, skipped } = CATALOGS.parseRows(kind, paste.value);
      if (!rows.length) { box.innerHTML = `<div class="banner banner-warn"><div>No hay filas para comparar. Pegá la lista con el nombre en la primera columna.</div></div>`; return; }
      d = CATALOGS.diff(kind, state.catalogs[kind], rows);
      box.innerHTML = `
        <p><strong>${rows.length} filas leídas.</strong> Sin cambios: ${d.same}.${d.repeated ? ` Repetidas en la lista: ${d.repeated}.` : ""}${skipped ? ` Sin nombre, no se cargan: ${skipped}.` : ""}</p>
        ${names("Nuevos, se agregan", d.added)}
        ${names("Ya no figuran en la lista nueva", d.missing)}
        ${d.missing.length ? `<label class="vm-check"><input type="checkbox" id="vm-off" /> Desactivar los que ya no figuran</label>` : ""}
        ${names("Inactivos que vuelven a figurar", d.returning)}
        ${d.returning.length ? `<label class="vm-check"><input type="checkbox" id="vm-on" /> Reactivar los que vuelven a figurar</label>` : ""}
        <p class="field-hint">Si a un nombre le corrigieron una letra, aparece como nuevo y el anterior como «ya no figura». Nada se borra.</p>`;
      const refresh = () => { apply.disabled = !(d.added.length || document.getElementById("vm-off")?.checked || document.getElementById("vm-on")?.checked); };
      box.querySelectorAll("input").forEach((el) => { el.onchange = refresh; });
      refresh();
    };
    apply.onclick = () => {
      if (!d) return;
      const off = !!document.getElementById("vm-off")?.checked;
      const on = !!document.getElementById("vm-on")?.checked;
      state.catalogs[kind] = CATALOGS.applyDiff(kind, state.catalogs[kind], d, { deactivateMissing: off, reactivate: on });
      const msg = `${d.added.length} agregados, ${off ? d.missing.length : 0} desactivados, ${on ? d.returning.length : 0} reactivados`;
      logAudit(`${cfg.label}: actualización desde una lista`, "Vademécum", msg);
      closeModal();
      toast(`Lista actualizada: ${msg}.`);
      render();
    };
  }

  function bindVademecum() {
    const text = document.getElementById("vm-text");
    if (!text) return;
    const refresh = () => { document.getElementById("vm-table").innerHTML = vmTableHtml(); bindRows(); };
    const bindRows = () => {
      const find = (id) => state.catalogs[ui.vm.kind].find((x) => x.id === id);
      const nameOf = (x) => x[CATALOGS.KINDS[ui.vm.kind].cols[0][0]];
      const table = document.getElementById("vm-table");
      table.querySelectorAll("[data-vm-neo]").forEach((el) => { el.onchange = () => {
        const x = find(el.getAttribute("data-vm-neo"));
        x.neo = el.checked;
        logAudit("Medicamentos: lista de Neonatología", "Vademécum", `${nameOf(x)}: ${x.neo ? "agregado" : "quitado"}`);
        saveState();
      }; });
      table.querySelectorAll("[data-vm-edit]").forEach((el) => { el.onclick = () => openVmEditor(el.getAttribute("data-vm-edit")); });
      table.querySelectorAll("[data-vm-toggle]").forEach((el) => { el.onclick = () => {
        const x = find(el.getAttribute("data-vm-toggle"));
        x.active = !x.active;
        logAudit(`${CATALOGS.KINDS[ui.vm.kind].label}: ${x.active ? "reactivación" : "baja"}`, "Vademécum", nameOf(x));
        saveState();
        toast(`${nameOf(x)}: ${x.active ? "activo" : "inactivo"}.`);
        render();
      }; });
      const more = document.getElementById("vm-more");
      if (more) more.onclick = () => { ui.vm.limit += 100; refresh(); };
    };
    text.oninput = () => { ui.vm.text = text.value; ui.vm.limit = 50; refresh(); };
    document.getElementById("vm-show").onchange = (e) => { ui.vm.show = e.target.value; ui.vm.limit = 50; refresh(); };
    document.querySelectorAll("[data-vm-kind]").forEach((el) => { el.onclick = () => { ui.vm = { kind: el.getAttribute("data-vm-kind"), text: "", show: "activos", limit: 50 }; render(); }; });
    const add = document.getElementById("vm-add");
    if (add) add.onclick = () => openVmEditor(null);
    const imp = document.getElementById("vm-import");
    if (imp) imp.onclick = openVmImport;
    bindRows();
  }

  // ===================== MAIN RENDER =====================
  function render() {
    ddClose(false);
    ENG.setInstitution({ eosIncidence: state.eosIncidence, kaiserVersion: state.kaiserVersion || "2024" });
    // Sin sesión se muestra solo la pantalla de perfiles (sin barra lateral ni superior).
    const login = !hasSession();
    document.body.classList.toggle("is-login", login);
    if (login) {
      document.getElementById("patient-strip").hidden = true;
      document.getElementById("main").innerHTML = viewLogin();
      return;
    }
    if (!activeRole().permissions.viewClinical && !canSee(navSection(ui.route))) ui.route = "recepciones";
    renderNav();
    renderTopbar();
    renderPatientStrip();

    const views = {
      unidad: viewInicio,
      inicio: viewInicio,
      pacientes: viewInicio,
      ingreso: viewIngreso,
      ingresos: viewIngresos,
      recepciones: viewRecepciones,
      he: viewHE,
      admin: viewAdmin,
      importar: viewImportar,
      tablero: viewTablero,
      estadisticas: viewEstadisticas,
      exportacion: viewExportacion,
      configuracion: viewConfiguracion,
      vademecum: viewVademecum
    };

    document.getElementById("main").innerHTML = (views[ui.route] || viewInicio)();
    bindViewEvents();
    bindVademecum();
    enhanceSelects(document);
  }

  // ===================== DESPLEGABLE PROPIO =====================
  // Mejora progresiva sobre los <select class="select">: el <select> sigue siendo la fuente de verdad
  // (valor, deshabilitado y evento change), así que los guardados no cambian. Se ve y se maneja igual en toda la maqueta:
  // botón + lista, buscador con más de 6 opciones, flechas, Inicio/Fin, Enter, Esc y búsqueda por inicial.
  let ddOpen = null;
  let ddSeq = 0;

  function ddLabelFor(sel) {
    if (!sel.id) return null;
    const lab = document.querySelector(`label[for="${CSS.escape(sel.id)}"]`);
    if (!lab) return null;
    if (!lab.id) lab.id = `${sel.id}-lab`;
    // Tocar el rótulo enfoca el botón, no el <select> oculto.
    lab.addEventListener("click", (e) => { e.preventDefault(); sel._ddBtn?.focus(); });
    return lab.id;
  }

  function ddSync(sel) {
    const btn = sel._ddBtn;
    if (!btn) return;
    const opt = sel.options[sel.selectedIndex];
    const text = opt ? opt.textContent : "";
    btn.querySelector(".dd-value").textContent = text || "Sin responder";
    btn.classList.toggle("is-empty", !sel.value);
    btn.disabled = sel.disabled;
  }

  function enhanceSelects(root) {
    (root || document).querySelectorAll("select.select:not([data-dd])").forEach((sel) => {
      sel.setAttribute("data-dd", "1");
      const n = ++ddSeq;
      const wrap = document.createElement("div");
      wrap.className = `dd${sel.classList.contains("yn-other") ? " dd-compact" : ""}${sel.classList.contains("is-on") ? " is-on" : ""}`;
      if (sel.style.cssText) wrap.style.cssText = sel.style.cssText;
      sel.parentNode.insertBefore(wrap, sel);
      wrap.appendChild(sel);
      sel.classList.add("dd-native");
      sel.tabIndex = -1;
      sel.setAttribute("aria-hidden", "true");

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `dd-btn${sel.classList.contains("num") ? " num" : ""}`;
      btn.id = `dd-${n}`;
      btn.setAttribute("aria-haspopup", "listbox");
      btn.setAttribute("aria-expanded", "false");
      const labId = ddLabelFor(sel);
      if (labId) btn.setAttribute("aria-labelledby", `${labId} ${btn.id}`);
      else if (sel.getAttribute("aria-label")) btn.setAttribute("aria-label", sel.getAttribute("aria-label"));
      btn.innerHTML = `<span class="dd-value"></span><svg class="dd-caret" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
      wrap.appendChild(btn);
      sel._ddBtn = btn;
      ddSync(sel);

      // Si algo devuelve el foco al <select> (re-render), pasa al botón.
      sel.focus = (opts) => btn.focus(opts);
      sel.addEventListener("focus", () => btn.focus());
      sel.addEventListener("change", () => ddSync(sel));
      btn.addEventListener("click", () => (ddOpen && ddOpen.sel === sel ? ddClose(true) : ddOpenMenu(sel)));
      btn.addEventListener("keydown", (e) => ddKey(e, sel));
    });
  }

  function ddOptions(sel) {
    return [...sel.options].map((o, i) => ({ i, value: o.value, text: o.textContent, disabled: o.disabled }));
  }

  function ddOpenMenu(sel) {
    if (sel.disabled) return;
    ddClose(false);
    const btn = sel._ddBtn;
    const all = ddOptions(sel);
    const menu = document.createElement("div");
    menu.className = "dd-menu";
    const listId = `${btn.id}-list`;
    const searchable = all.length > 6;
    menu.innerHTML = `${searchable ? `<div class="dd-search"><input class="input" type="text" placeholder="Buscar…" aria-label="Buscar opción" aria-controls="${listId}" autocomplete="off" /></div>` : ""}
      <ul class="dd-list" role="listbox" id="${listId}" ${btn.getAttribute("aria-labelledby") ? `aria-labelledby="${btn.getAttribute("aria-labelledby").split(" ")[0]}"` : ""}></ul>`;
    document.body.appendChild(menu);
    ddOpen = { sel, menu, all, shown: all, hl: Math.max(0, sel.selectedIndex) };
    btn.setAttribute("aria-expanded", "true");
    btn.setAttribute("aria-controls", listId);
    ddRenderList();
    ddPlace();
    const q = menu.querySelector(".dd-search input");
    if (q) {
      q.addEventListener("input", () => {
        const t = fold(q.value);
        // «Sin responder» (valor vacío) queda siempre a mano, aunque no coincida con la búsqueda.
        ddOpen.shown = ddOpen.all.filter((o) => o.value === "" || fold(o.text).includes(t));
        ddOpen.hl = 0;
        ddRenderList();
      });
      q.addEventListener("keydown", (e) => ddKey(e, sel));
      q.focus();
    }
    menu.addEventListener("mousedown", (e) => e.preventDefault());
    menu.addEventListener("click", (e) => {
      const li = e.target.closest("[data-dd-i]");
      if (li && !li.hasAttribute("aria-disabled")) ddChoose(Number(li.getAttribute("data-dd-i")));
    });
  }

  function ddRenderList() {
    const { sel, menu, shown } = ddOpen;
    const btn = sel._ddBtn;
    const list = menu.querySelector(".dd-list");
    list.innerHTML = shown.length ? shown.map((o, k) => `
      <li role="option" id="${btn.id}-o${o.i}" data-dd-i="${o.i}" class="dd-opt${k === ddOpen.hl ? " is-hl" : ""}${o.value === "" ? " is-blank" : ""}"
        aria-selected="${o.i === sel.selectedIndex}" ${o.disabled ? 'aria-disabled="true"' : ""}>
        <span>${esc(o.text)}</span>
        <svg class="dd-check" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg>
      </li>`).join("") : `<li class="dd-none" role="presentation">Sin coincidencias</li>`;
    const cur = shown[ddOpen.hl];
    const owner = menu.querySelector(".dd-search input") || btn;
    if (cur) {
      owner.setAttribute("aria-activedescendant", `${btn.id}-o${cur.i}`);
      list.querySelector(".is-hl")?.scrollIntoView({ block: "nearest" });
    } else owner.removeAttribute("aria-activedescendant");
  }

  // Fijo a la ventana: no lo recortan paneles ni modales con overflow. Se abre hacia arriba si abajo no entra.
  function ddPlace() {
    if (!ddOpen) return;
    const r = ddOpen.sel._ddBtn.getBoundingClientRect();
    const m = ddOpen.menu;
    m.style.minWidth = `${Math.max(r.width, 200)}px`;
    m.style.left = `${Math.min(r.left, window.innerWidth - Math.max(r.width, 200) - 8)}px`;
    const below = window.innerHeight - r.bottom - 8;
    const h = Math.min(m.scrollHeight, 320);
    if (below < h && r.top > below) { m.style.top = ""; m.style.bottom = `${window.innerHeight - r.top + 6}px`; }
    else { m.style.bottom = ""; m.style.top = `${r.bottom + 6}px`; }
  }

  function ddClose(focusBtn) {
    if (!ddOpen) return;
    const { sel, menu } = ddOpen;
    menu.remove();
    sel._ddBtn.setAttribute("aria-expanded", "false");
    sel._ddBtn.removeAttribute("aria-activedescendant");
    ddOpen = null;
    if (focusBtn) sel._ddBtn.focus();
  }

  function ddChoose(i) {
    const { sel } = ddOpen;
    ddClose(true);
    if (sel.selectedIndex === i) return;
    sel.selectedIndex = i;
    ddSync(sel);
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function ddKey(e, sel) {
    const open = ddOpen && ddOpen.sel === sel;
    const k = e.key;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(k)) { e.preventDefault(); ddOpenMenu(sel); }
      else if (k.length === 1 && /\S/.test(k)) {
        // Búsqueda por inicial con el menú cerrado, como el <select> nativo.
        const opts = ddOptions(sel);
        const from = sel.selectedIndex + 1;
        const hit = [...opts.slice(from), ...opts.slice(0, from)].find((o) => fold(o.text).startsWith(fold(k)));
        if (hit) { sel.selectedIndex = hit.i; ddSync(sel); sel.dispatchEvent(new Event("change", { bubbles: true })); }
      }
      return;
    }
    const n = ddOpen.shown.length;
    if (k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); if (n) { ddOpen.hl = (ddOpen.hl + (k === "ArrowDown" ? 1 : n - 1)) % n; ddRenderList(); } }
    else if (k === "Home" || k === "End") { if (e.target.tagName === "INPUT") return; e.preventDefault(); ddOpen.hl = k === "Home" ? 0 : n - 1; ddRenderList(); }
    else if (k === "Enter") { e.preventDefault(); const o = ddOpen.shown[ddOpen.hl]; if (o && !o.disabled) ddChoose(o.i); }
    else if (k === "Escape") { e.preventDefault(); e.stopPropagation(); ddClose(true); }
    else if (k === "Tab") ddClose(false);
  }

  document.addEventListener("mousedown", (e) => { if (ddOpen && !e.target.closest(".dd-menu") && !ddOpen.sel._ddBtn.contains(e.target)) ddClose(false); });
  window.addEventListener("resize", () => ddClose(false));
  document.addEventListener("scroll", (e) => { if (ddOpen && !ddOpen.menu.contains(e.target)) ddPlace(); }, true);

  // ===================== MODALS & ACTIONS =====================
  function showGuideModal() {
    openModal(
      "Guion de la reunión con el servicio",
      `<p class="field-hint" style="margin:0 0 12px">Objetivo: salir con respuestas a cuatro preguntas. ¿Falta alguna variable? ¿Sobra alguna? ¿El borrador se redactaría distinto? ¿Las tasas son las que informan a Jefatura?</p>
      <ol class="guide-steps">
        <li><strong>Inicio (2 min).</strong> Las 12 cunas del servicio, los internados por nivel y las cunas libres. <em>Thiago Fernández</em>: aislamiento protector; combiná dos precauciones en otro bebé.
          <span class="guide-ask">Preguntar: ¿cuál es el enlace al protocolo de niveles (Configuración)?</span></li>
        <li><strong>Recepciones (2 min).</strong> El libro de nacimientos: entrá como <em>Dra. Julia Ferreyra</em> (Obstetricia), cargá una recepción y después internala como Jefatura; los datos pasan a la ficha sin volver a cargarse.
          <span class="guide-ask">Preguntar: ¿la carga Obstetricia desde el celular o se pasa de una foto?</span></li>
        <li><strong>Ficha de ingreso (3 min).</strong> <em>Mateo Cabrera</em> (Kaiser) y <em>Alma Ríos</em> (CRIB II). En <em>Agustina Medina</em>, generá el borrador y editá la <strong>hoja de indicaciones</strong>: usá una dosis propuesta, marcá un horario y descargala.
          <span class="guide-ask">Preguntar: recorrer las etiquetas <span class="badge-confirm">A confirmar</span>, ¿cuáles registran hoy? ¿La hoja de indicaciones quedó como la que usan?</span></li>
        <li><strong>Hospitalización y epicrisis (3 min).</strong> <em>Alma Ríos</em>: recorrido UCI → UTI 1 → UTI 2 → CE, línea respiratoria, quincenales y ROP; generá la epicrisis. <em>Emma Acosta</em>, cinco días por ictericia: epicrisis corta e <em>Indicaciones al alta</em>. <em>Emilia Flores</em>: sepsis tardía por KPC. <em>Julieta Herrera</em>: sífilis. <em>Agustina Medina</em>: hipotermia terapéutica (ingreso pendiente).
          <span class="guide-ask">Preguntar: ¿la redacción y el orden son los que usan? ¿Sobra o falta algo en la epicrisis de Emma?</span></li>
        <li><strong>Tablero, Estadísticas y exportación (3 min).</strong> Las 12 tarjetas del Tablero, mes a mes; tasas con denominador. Descargá la base maestra: todas las variables más los días por nivel, modalidad respiratoria y catéter.
          <span class="guide-ask">Preguntar: ¿son las tasas que informan? ¿Falta alguna columna?</span></li>
        <li><strong>Cierre (2 min).</strong> Volvé a las cuatro preguntas y anotá las respuestas. El diccionario CSV (Exportación) sirve como planilla de relevamiento.</li>
      </ol>`
    );
  }

  function showNewPatientModal(presetSector) {
    openModal(
      "Ingreso rápido",
      `<p class="field-hint" style="margin-bottom:12px">Solo el nombre es obligatorio. Lo que no completes queda «Sin responder» y se carga después en la ficha de ingreso: la app nunca rellena datos clínicos por su cuenta.</p>
      ${quickAdmissionFields(presetSector)}`,
      `<button class="btn btn-secondary" type="button" data-close-modal>Cancelar</button>
       <button class="btn btn-primary" type="button" id="confirm-new-patient-full">Crear y completar la ficha</button>`
    );
  }

  function nextCorrelativeId() {
    const num = state.patients.length + 1;
    return `NEO-2026-${String(num).padStart(6, "0")}`;
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // PED-19 y PED-20 (D12, D13): descarga de un documento en PDF o Word desde el mismo texto. En la
  // maqueta el PDF es la impresión del navegador (en el producto lo genera Gotenberg). Cada descarga
  // queda en la auditoría; no cambia el estado del paciente ni los borradores.
  const slug = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
  function admissionDocument(p) {
    const draft = p.admissionDraft || {};
    const signed = !!draft.validated;
    return {
      title: signed ? "Ingreso médico" : "Ingreso médico · borrador",
      text: signed ? draft.text : `BORRADOR · SIN VALIDAR\n${draft.text}`,
      file: `Ingreso_${slug(p.id)}${signed ? "" : "_borrador"}`,
      audit: "Descarga del ingreso médico",
      detail: signed ? "Ingreso firmado" : "Borrador sin validar"
    };
  }
  function summaryDocument(p, cutDate) {
    return {
      title: "Resumen de internación",
      text: ENG.generateInternmentSummary(p, cutDate),
      file: `Resumen_internacion_${slug(p.id)}_${cutDate}`,
      audit: "Emisión de resumen de internación",
      detail: `Fecha de corte ${ENG.fmtDate(cutDate)}`
    };
  }
  // Hoja de indicaciones (docs/15 PED-51 y docs/17 PED-59): la sección 6 del ingreso en la hoja del
  // servicio, con lo que el médico haya editado.
  function indicationsDocument(p) {
    const signed = !!(p.admissionDraft || {}).validated;
    const sh = sheetOf(p);
    const info = indicationsInfo(p);
    return {
      title: "Hoja de indicaciones",
      text: sh ? SHEET.toText(info, sh.blocks) : "",
      file: `Indicaciones_${slug(p.id)}${signed ? "" : "_borrador"}`,
      audit: "Descarga de la hoja de indicaciones",
      detail: `${signed ? "Del ingreso firmado" : "Del borrador del ingreso, sin validar"}${sh && sh.saved ? ` · editada por ${sh.saved.editedBy}` : ", sin editar"}`,
      grid: XLSX.indicationsGrid(info)
    };
  }
  // Hoja para la familia (docs/16 PED-58).
  function dischargeDocument(p) {
    const signed = !!(p.epicrisisDraft || {}).validated;
    return {
      title: "Indicaciones al alta",
      text: ENG.dischargeSheet(p) || "",
      file: `Indicaciones_alta_${slug(p.id)}${signed ? "" : "_borrador"}`,
      audit: "Descarga de las indicaciones al alta",
      detail: signed ? "De la epicrisis firmada" : "Borrador sin validar"
    };
  }
  // Datos de la hoja: del ingreso (firmado o borrador) y de la ficha. Lo que falta queda en blanco en
  // el papel, para completar a mano. «Obra social» y peso no se cargan acá: se leen.
  function indicationsInfo(p) {
    const dr = p.admissionDraft || {};
    const today = ENG.todayFor(p);
    const w = ARREST.workingWeight(p, today);
    const sh = sheetOf(p);
    const weightNote = !w ? "" : w.kind === "nacimiento" && !w.needsDefinition ? "Peso: al nacer"
      : w.kind === "definido" ? `Peso de trabajo definido el ${ENG.fmtDate(w.date)}`
        : `Peso: ${w.kind === "nacimiento" ? "al nacer" : `real del ${ENG.fmtDate(w.date)}`}, sin definir el de trabajo`;
    return {
      name: p.fullName, caseNo: (p.admission || {}).caseNumber || "", coverage: (p.admission || {}).coverageName || (p.admission || {}).coverage || "",
      birth: p.birthDate || "", sex: p.sex === "F" || p.sex === "M" ? p.sex : "", weightG: w ? w.grams : null,
      date: today, dateAuto: today === ENG.localIsoToday(), level: p.sector ? sectorName(p.sector) : "",
      note: [dr.validated ? `Del ingreso firmado el ${ENG.fmtDate(dr.validatedAt)} por ${dr.validatedBy}` : "BORRADOR · SIN VALIDAR", sh && sh.saved ? `Editada el ${sh.saved.editedAt} por ${sh.saved.editedBy}` : "", weightNote].filter(Boolean).join(" · "),
      diagnoses: ENG.admissionDiagnoses(dr.text), blocks: sh ? sh.blocks : SHEET.fromSection([])
    };
  }
  const logoPng = () => { const l = state.institutionLogo; return l ? { bytes: pngBytes(l.src), width: l.width, height: l.height } : null; };
  function nutritionDocument(p) {
    const today = ENG.todayFor(p);
    return {
      title: "Resumen nutricional", text: GROWTH.nutritionSummary(p, today), file: `Resumen_nutricional_${slug(p.id)}_${today}`,
      audit: "Emisión de resumen nutricional", detail: `Al ${ENG.fmtDate(today)}`, charts: true
    };
  }
  // Hoja con membrete: la misma en la vista previa, la impresión y el PDF.
  function docSheetHtml(p, doc) {
    if (doc.grid) return XLSX.gridHtml(doc.grid, logoHtml());
    const charts = doc.charts ? `<h3>CURVAS DE CRECIMIENTO</h3><p class="docv-flag">Curvas aproximadas: no usar para decidir.</p><div class="gc-grid-3">${Object.keys(GROWTH.METRICS).map((m) => { const c = GROWTH.chartSvg(p, m); return c.shown ? `<figure class="gc-fig"><figcaption>${esc(GROWTH.METRICS[m].label)} <span>${esc(GROWTH.METRICS[m].unit)}</span></figcaption>${c.svg}</figure>` : ""; }).join("")}</div>` : "";
    return `<div class="docv-head">${logoHtml()}<span>${esc(state.institutionName)}</span></div>${DOCV.toHtml(doc.text)}${charts}`;
  }
  const docFor = (kind, p, cutDate) =>
    kind === "nutrition" ? nutritionDocument(p) : kind === "summary" ? summaryDocument(p, cutDate) : kind === "indications" ? indicationsDocument(p) : kind === "discharge" ? dischargeDocument(p) : admissionDocument(p);
  function openDocumentDownload(kind) {
    const p = activePatient();
    if (!p) return;
    const today = ENG.todayFor(p);
    ui.docDl = { kind, cutDate: today };
    const cutHtml = kind === "summary" ? `
      <div class="field" style="max-width:240px;margin-bottom:12px">
        <label class="field-label" for="doc-cut">Fecha de corte</label>
        <input class="input" type="date" id="doc-cut" value="${today}" min="${esc(p.admitDate || p.birthDate || "")}" max="${today}" />
        <p class="field-hint">Hoy por defecto. Solo cuentan los registros hasta esa fecha.</p>
      </div>` : "";
    const doc = docFor(kind, p, today);
    openModal(
      kind === "indications" ? `${doc.title} · ${p.fullName}` : `Descargar · ${doc.title}`,
      kind === "indications" ? `<div id="sheet-editor">${sheetEditorHtml(p)}</div><div id="doc-preview" class="docv docv-form sheet-print"></div>`
        : `${cutHtml}<div id="doc-preview" class="docv">${docSheetHtml(p, doc)}</div>`,
      `<button class="btn btn-secondary" type="button" data-close-modal>Cerrar</button>
       <button class="btn btn-secondary" type="button" id="doc-dl-docx">Descargar Word (.docx)</button>
       ${kind === "indications"
    ? `<button class="btn btn-secondary" type="button" id="doc-dl-xlsx">Descargar Excel (.xlsx)</button><button class="btn btn-primary" type="button" id="doc-dl-pdf">Descargar PDF</button>`
    : `<button class="btn btn-primary" type="button" id="doc-dl-pdf">Descargar PDF</button>`}`
    );
    document.querySelector(".modal-dialog")?.classList.add("modal-wide");
    if (kind === "indications") { document.querySelector(".modal-dialog")?.classList.add("modal-sheet"); fitSheetAreas(); }
    const cut = document.getElementById("doc-cut");
    if (cut) cut.onchange = () => {
      const v = cut.value;
      const ok = v && v <= today && (!cut.min || v >= cut.min);
      if (!ok) { toast("La fecha de corte va desde el ingreso hasta hoy."); cut.value = ui.docDl.cutDate; return; }
      ui.docDl.cutDate = v;
      document.getElementById("doc-preview").innerHTML = docSheetHtml(p, summaryDocument(p, v));
    };
  }
  function downloadDocument(format) {
    const p = activePatient();
    if (!p || !ui.docDl) return;
    if (ui.docDl.kind === "discharge") { saveDischargeInstructions(p); refreshDischargeSheet(p); }
    const doc = docFor(ui.docDl.kind, p, ui.docDl.cutDate);
    logAudit(doc.audit, `${p.id} (${p.fullName})`, `${doc.detail} · ${{ docx: "Word (.docx)", xlsx: "Excel (.xlsx)" }[format] || "PDF"}`);
    saveState();
    if (format === "xlsx") {
      downloadFile(`${doc.file}.xlsx`, indicationsWorkbook(p), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      toast(`Descargado ${doc.file}.xlsx`);
    } else if (format === "docx") {
      const bytes = window.NEOSALUD_DOCX.textToDocx(doc.text, doc.title, { institution: state.institutionName, logo: logoPng() });
      downloadFile(`${doc.file}.docx`, bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      toast(`Descargado ${doc.file}.docx`);
    } else {
      // Solo se imprime el documento, completo (sin el recorte de la vista previa).
      const cls = doc.grid ? ["printing-doc", "printing-form"] : ["printing-doc"];
      if (doc.grid) {
        document.getElementById("doc-preview").innerHTML = docSheetHtml(p, doc);
        fitFormToPage(document.querySelector("#doc-preview .ind-form"));
      }
      document.body.classList.add(...cls);
      window.print();
      document.body.classList.remove(...cls);
    }
  }

  // La hoja entra en una A4 apaisada: si hay muchas indicaciones se achica, hasta un mínimo legible;
  // más que eso, sigue en otra hoja con el encabezado repetido.
  function fitFormToPage(table) {
    const PAGE = { width: 1026, height: 714 }; // A4 apaisada menos los márgenes de «hoja-ind», en px
    const box = document.createElement("div");
    box.className = "docv docv-form";
    box.style.cssText = `position:absolute;left:-9999px;top:0;width:${PAGE.width}px;max-height:none;padding:0;border:0;overflow:visible`;
    const copy = table.cloneNode(true);
    copy.style.minWidth = "0";
    box.append(copy);
    document.body.append(box);
    let k = 0.94;
    copy.style.setProperty("--k", `${k}px`);
    while (copy.offsetHeight > PAGE.height && k > 0.66) { k -= 0.02; copy.style.setProperty("--k", `${k}px`); }
    box.remove();
    table.style.setProperty("--k-print", `${k.toFixed(2)}px`);
  }

  // Excel de la hoja (docs/15 PED-51). La lista del vademécum son los marcados «Neonatología»; si
  // todavía no hay ninguno, todos los activos.
  function indicationsWorkbook(p) {
    const on = (kind) => state.catalogs[kind].filter((x) => x.active);
    const meds = on("meds").some((m) => m.neo) ? on("meds").filter((m) => m.neo) : on("meds");
    return XLSX.indicationsWorkbook(indicationsInfo(p), { meds, routes: on("routes"), diet: on("diet").map((d) => d.name) }, logoPng());
  }

  // ===================== HOJA DE INDICACIONES EDITABLE (docs/17 PED-59) =====================
  // La hoja guardada o, mientras nadie la edite, la que sale de la sección 6 del ingreso. El texto del
  // ingreso no cambia al editarla. Sin ingreso con indicaciones y sin hoja guardada: null.
  function sheetOf(p) {
    const section = ENG.indicationsSection((p.admissionDraft || {}).text);
    const source = section ? section.join("\n") : "";
    const saved = p.indicationSheet || null;
    if (saved) return { blocks: saved.blocks, saved, stale: !!source && saved.source !== source, source };
    return section ? { blocks: SHEET.fromSection(section), saved: null, stale: false, source } : null;
  }
  const canEditSheet = (p) => activeRole().permissions.signDraft && isActive(p);
  const sheetWeight = (p) => ARREST.workingWeight(p, ENG.todayFor(p));
  const SHEET_KEYS = { name: "medicación", detail: "dosis / detalle", route: "vía", every: "cada (h)", obs: "observaciones", text: "indicación" };
  const sheetRowName = (block, i) => {
    const r = block.rows[i];
    return r.kind === "fen" ? r.label.replace(/:$/, "") : `${{ meds: "Medicación", care: "Cuidados", resp: "Respiratorio", exams: "Exámenes" }[block.id] || block.title} ${i + 1}`;
  };

  // Único lugar donde se escribe la hoja. change(blocks) devuelve qué cambió, para la auditoría; null = nada.
  function editSheet(p, change) {
    const sh = sheetOf(p);
    if (!sh || !canEditSheet(p)) return false;
    const blocks = JSON.parse(JSON.stringify(sh.blocks));
    const detail = change(blocks);
    if (!detail) return false;
    p.indicationSheet = { blocks, source: sh.saved ? sh.saved.source : sh.source, editedAt: `${ENG.fmtDate(ENG.localIsoToday())} ${nowStamp().slice(-5)}`, editedBy: activeRole().name };
    saveState();
    logAudit("Edición de la hoja de indicaciones", `${p.id} (${p.fullName})`, detail);
    ui.sheetDirty = true;
    return true;
  }
  const sheetRef = (key) => { const [block, row, field] = key.split("."); return { block, row: Number(row), field }; };
  function setSheetCell(p, key, value, w) {
    const { block, row, field } = sheetRef(key);
    return editSheet(p, (blocks) => {
      const b = blocks.find((x) => x.id === block);
      const r = b && b.rows[row];
      if (!r) return null;
      const before = r[field] || "";
      const after = String(value).trim();
      if (before === after) return null;
      r[field] = after;
      if (field === "detail" || field === "text") { if (w) r.w = w; else delete r.w; }
      return `${sheetRowName(b, row)} · ${SHEET_KEYS[field]}: ${before || "vacío"} → ${after || "vacío"}`;
    });
  }

  function sheetCellHtml(blocks) {
    const w = ui.sheetGrams;
    const routes = state.catalogs.routes.filter((r) => r.active).map((r) => r.abbr || r.name);
    return (ref, e, value, x) => {
      const block = blocks.find((b) => b.id === ref.block);
      if (e === "section") return `<span class="sheet-sec">${esc(value)}${ref.block === "fen" ? "" : `<button class="sheet-add" type="button" data-sh-add="${ref.block}">Agregar renglón</button>`}</span>`;
      if (!e) return null;
      const r = block.rows[ref.row];
      const at = `${ref.block}.${ref.row}`;
      const label = `${sheetRowName(block, ref.row)}: ${SHEET_KEYS[e] || ""}`;
      if (e === "n") return `<span class="sheet-n">${esc(value)}<button class="sheet-rm" type="button" data-sh-rm="${at}" aria-label="Quitar ${esc(sheetRowName(block, ref.row))}">×</button></span>`;
      if (e === "hour") {
        const on = (r.hours || []).includes(x.h);
        const stop = (r.hours || []).length ? x.h === r.hours[0] : x.h === XLSX.HOURS[0];
        return `<button class="sheet-hour" type="button" role="checkbox" aria-checked="${on}" tabindex="${stop ? 0 : -1}" data-sh-hour="${at}.${x.h}" aria-label="${esc(sheetRowName(block, ref.row))} a las ${x.h} h">${on ? "X" : ""}</button>`;
      }
      if (e === "route") {
        const opts = r.route && !routes.includes(r.route) ? [r.route, ...routes] : routes;
        return `<select class="sheet-in" data-sh="${at}.route" aria-label="${esc(label)}"><option value=""></option>${opts.map((o) => `<option ${o === r.route ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
      }
      if (e === "every") return `<input class="sheet-in" data-sh="${at}.every" value="${esc(r.every)}" aria-label="${esc(label)}" autocomplete="off" />`;
      const prop = e === "detail" ? SHEET.doseProposal(r.detail, w, r.every) : null;
      return `<textarea class="sheet-in" rows="1" data-sh="${at}.${e}" aria-label="${esc(label)}"${e === "name" ? ' data-sh-med autocomplete="off"' : ""}>${esc(r[e])}</textarea>${prop ? `<button class="sheet-use" type="button" data-sh-use="${at}">Usar ${esc(prop.items.map((i) => i.to).join(" y "))}</button>` : ""}`;
    };
  }

  function sheetAlertsHtml(p, sh, w) {
    const edit = canEditSheet(p);
    const todo = SHEET.pending(sh.blocks, w ? w.grams : null);
    const list = (names) => esc(names.join(", "));
    const out = [];
    if (sh.stale) out.push(`<div class="banner banner-warn"><div><strong>Cambiaron las indicaciones del ingreso después de editar esta hoja.</strong> La hoja sigue como la editaste.</div></div>`);
    if (todo.otherWeight.length) out.push(`<div class="banner banner-warn"><div><strong>Cambió el peso de trabajo.</strong> Se calcularon con otro peso: ${list(todo.otherWeight)}. Revisá esas dosis.</div></div>`);
    const missing = [
      !w ? "el peso, para calcular las dosis" : w.needsDefinition ? "definir el peso de trabajo" : "",
      !(p.admission || {}).caseNumber ? "el N.º de caso (se carga en «Identificación y nacimiento»)" : "",
      todo.generic.length ? `decir qué medicación y qué dosis en ${list(todo.generic.map((n) => `«${n}»`))}` : "",
      todo.perKg.length ? `la dosis final de ${list(todo.perKg)}` : "",
      todo.noRoute.length ? `la vía de ${list(todo.noRoute)}` : "",
      todo.blanks ? `completar ${todo.blanks} «_____»` : ""
    ].filter(Boolean);
    out.push(missing.length
      ? `<div class="sheet-todo"><strong>${edit ? "Antes de descargar, falta:" : "En esta hoja falta:"}</strong><ul>${missing.map((m) => `<li>${m}</li>`).join("")}</ul></div>`
      : `<p class="sheet-todo is-ok"><strong>Completa:</strong> todas las medicaciones tienen vía y dosis final.</p>`);
    return out.join("");
  }

  // PHP: de ml/kg/día a ml/h, con la concentración que se prepara. Escribe en PHP1 o PHP2 solo si se toca.
  function sheetPhpHtml(sh, w) {
    const php = (sh.blocks.find((b) => b.id === "fen") || { rows: [] }).rows.filter((r) => /^PHP/.test(r.label));
    if (!php.length) return "";
    const d = ui.sheetPhp || (ui.sheetPhp = Object.assign({ dxPct: "", bagMl: "" }, SHEET.phpFrom(php.map((r) => r.text).join("\n"))));
    const inp = (k, lab, unit, step) => `<div class="field"><label for="php-${k}">${lab}</label><div class="sheet-unit"><input class="input num" id="php-${k}" type="number" inputmode="decimal" min="0" step="${step}" data-php="${k}" value="${esc(d[k])}" /><span>${unit}</span></div></div>`;
    return `<details class="sheet-php"${ui.sheetPhpOpen ? " open" : ""}><summary>Calcular el PHP con el peso</summary>
      <div class="sheet-php-row">
        ${inp("mlKgDay", "Aporte", "ml/kg/día", "any")}${inp("dxPct", "Dextrosa", "%", "any")}${inp("bagMl", "Preparar", "ml", "any")}
        <button class="btn btn-secondary btn-sm" type="button" data-php-to="PHP1:">Pasar a PHP1</button><button class="btn btn-secondary btn-sm" type="button" data-php-to="PHP2:">Pasar a PHP2</button>
      </div><p class="field-hint" id="php-out" role="status">${sheetPhpOut(d, w)}</p></details>`;
  }
  const phpInput = (d, w) => ({ mlKgDay: d.mlKgDay, dxPct: d.dxPct, bagMl: d.bagMl, weightG: w ? w.grams : null });
  function sheetPhpOut(d, w) {
    if (!w) return "Falta el peso.";
    const text = SHEET.phpText(phpInput(d, w));
    const need = SHEET.dxFor(d.glucose, d.mlKgDay);
    const target = need ? ` Para los ${esc(SHEET.fmtDose(Number(d.glucose)))} mg/kg/min del ingreso haría falta dextrosa al ${esc(SHEET.fmtDose(Number(need.toFixed(1))))} %.` : "";
    if (!text) return `Completá el aporte y la concentración.${target}`;
    const r = SHEET.php(phpInput(d, w));
    const short = Number(d.bagMl) > 0 && Number(d.bagMl) < r.mlDay ? ` <strong>Los ${esc(ARREST.fmtAmount(Number(d.bagMl)))} ml no alcanzan para 24 h.</strong>` : "";
    return `${esc(text)}${short}${target}`;
  }

  function sheetEditorHtml(p) {
    const sh = sheetOf(p);
    if (!sh) return `<div class="empty-state"><strong>Falta el ingreso</strong>La hoja se arma con la sección «6. INDICACIONES» del ingreso.</div>`;
    const w = sheetWeight(p);
    const edit = canEditSheet(p);
    ui.sheetGrams = w ? w.grams : null;
    const grid = XLSX.indicationsGrid(indicationsInfo(p));
    const intro = edit
      ? `Se edita acá, sobre la misma hoja. Donde haya una dosis por kilo (por ejemplo «50 mg/kg»), la app propone la dosis final con ${w ? `el peso de trabajo, <strong>${esc(ENG.fmtWeight(w.grams))}</strong>` : "el peso"}; vos decidís si la usás. Se guarda sola y el texto del ingreso no cambia.`
      : isActive(p) ? `Con tu rol (${esc(activeRole().roleLabel)}) podés ver y descargar la hoja. La edita un médico que firma.` : "El paciente ya egresó: la hoja se puede ver y descargar, no editar.";
    return `
      <p class="sheet-intro">${intro}</p>
      ${sheetAlertsHtml(p, sh, w)}
      ${edit ? sheetPhpHtml(sh, w) : ""}
      <div class="sheet-wrap docv-form${edit ? " is-edit" : ""}" tabindex="-1">${XLSX.gridHtml(grid, logoHtml(), edit ? sheetCellHtml(sh.blocks) : null)}</div>
      ${edit && sh.saved ? `<p class="sheet-foot">Editada el ${esc(sh.saved.editedAt)} por ${esc(sh.saved.editedBy)}.
        ${ui.sheetReset ? `<strong>Se pierde lo editado.</strong> <button class="btn btn-danger btn-sm" type="button" data-sh-reset="yes">Sí, volver a traer</button> <button class="btn btn-secondary btn-sm" type="button" data-sh-reset="no">No</button>` : `<button class="link-btn" type="button" data-sh-reset="ask">Volver a traer las indicaciones del ingreso</button>`}</p>` : ""}`;
  }
  // Cada celda crece con su texto.
  function fitSheetAreas(one) {
    (one ? [one] : document.querySelectorAll("#sheet-editor textarea")).forEach((t) => { t.style.height = "auto"; t.style.height = `${t.scrollHeight}px`; });
  }
  // Redibuja sin perder el lugar ni el foco.
  function redrawSheet(focus) {
    const p = activePatient();
    const box = document.getElementById("sheet-editor");
    if (!p || !box) return;
    const wrap = box.querySelector(".sheet-wrap");
    const pos = wrap ? [wrap.scrollLeft, wrap.scrollTop] : [0, 0];
    const body = document.getElementById("modal-body");
    const top = body.scrollTop;
    const el = document.activeElement;
    const attr = ["data-sh", "data-sh-hour", "data-php"].find((a) => el && el.hasAttribute && el.hasAttribute(a));
    const sel = focus || (attr ? `[${attr}="${el.getAttribute(attr)}"]` : null);
    const caret = !focus && el && el.tagName === "TEXTAREA" ? [el.selectionStart, el.selectionEnd] : null;
    box.innerHTML = sheetEditorHtml(p);
    fitSheetAreas();
    const next = box.querySelector(".sheet-wrap");
    if (next) { next.scrollLeft = pos[0]; next.scrollTop = pos[1]; }
    body.scrollTop = top;
    const again = sel && box.querySelector(sel);
    if (again) { again.focus({ preventScroll: !focus }); if (caret) again.setSelectionRange(caret[0], caret[1]); }
  }
  // Al salir de una celda tocando otra, se espera a que termine el toque: si no, el redibujo se lo come.
  let pointerIsDown = false;
  document.addEventListener("pointerdown", () => { pointerIsDown = true; }, true);
  ["pointerup", "pointercancel"].forEach((t) => document.addEventListener(t, () => { pointerIsDown = false; }, true));
  function afterPointer(fn) {
    if (pointerIsDown) document.addEventListener("pointerup", () => setTimeout(fn, 0), { once: true });
    else setTimeout(fn, 0);
  }

  // Sugerencias del vademécum al escribir la medicación: se puede elegir o seguir escribiendo.
  function closeSuggest() { document.getElementById("sheet-suggest")?.remove(); }
  function openSuggest(input) {
    closeSuggest();
    const q = fold(input.value.trim());
    if (q.length < 3) return;
    const on = state.catalogs.meds.filter((m) => m.active);
    const hits = on.filter((m) => fold(`${m.generic} ${m.brand}`).includes(q)).sort((a, b) => Number(!!b.neo) - Number(!!a.neo) || Number(fold(b.generic).startsWith(q)) - Number(fold(a.generic).startsWith(q))).slice(0, 7);
    if (!hits.length || (hits.length === 1 && hits[0].generic === input.value)) return;
    const box = document.createElement("div");
    box.id = "sheet-suggest";
    box.setAttribute("role", "listbox");
    box.setAttribute("aria-label", "Vademécum");
    box.innerHTML = hits.map((m, i) => `<button type="button" role="option" aria-selected="false" data-suggest="${i}" tabindex="-1">${esc(m.generic)}${m.brand ? `<span>${esc(m.brand)}</span>` : ""}</button>`).join("");
    const at = input.getBoundingClientRect();
    const below = window.innerHeight - at.bottom > 260;
    box.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - 348))}px`;
    box.style[below ? "top" : "bottom"] = `${below ? at.bottom + 2 : window.innerHeight - at.top + 2}px`;
    document.body.append(box);
    box._pick = (i) => { input.value = hits[i].generic; closeSuggest(); fitSheetAreas(input); input.dispatchEvent(new Event("change", { bubbles: true })); input.focus(); };
    box.querySelectorAll("button").forEach((b) => { b.onpointerdown = (ev) => { ev.preventDefault(); box._pick(Number(b.dataset.suggest)); }; });
  }

  document.addEventListener("input", (e) => {
    const php = e.target.closest && e.target.closest("[data-php]");
    if (php) {
      ui.sheetPhp[php.getAttribute("data-php")] = php.value === "" ? "" : Number(php.value);
      document.getElementById("php-out").innerHTML = sheetPhpOut(ui.sheetPhp, sheetWeight(activePatient()));
      return;
    }
    const t = e.target.closest && e.target.closest("textarea[data-sh]");
    if (!t) return;
    fitSheetAreas(t);
    if (t.hasAttribute("data-sh-med")) openSuggest(t);
  });
  document.addEventListener("change", (e) => {
    const t = e.target.closest && e.target.closest("[data-sh]");
    const p = activePatient();
    if (t && p && setSheetCell(p, t.getAttribute("data-sh"), t.value)) afterPointer(() => redrawSheet());
  });
  document.addEventListener("focusout", (e) => { if (e.target.hasAttribute && e.target.hasAttribute("data-sh-med")) setTimeout(closeSuggest, 0); });
  document.addEventListener("toggle", (e) => { if (e.target.classList && e.target.classList.contains("sheet-php")) ui.sheetPhpOpen = e.target.open; }, true);
  document.addEventListener("keydown", (e) => {
    const hour = e.target.closest && e.target.closest("[data-sh-hour]");
    if (hour && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      const all = [...hour.closest("tr").querySelectorAll("[data-sh-hour]")];
      const to = all[all.indexOf(hour) + (e.key === "ArrowRight" ? 1 : -1)];
      if (to) to.focus();
      return;
    }
    const box = document.getElementById("sheet-suggest");
    if (!box || !(e.target.hasAttribute && e.target.hasAttribute("data-sh-med"))) return;
    const opts = [...box.querySelectorAll("button")];
    const cur = opts.findIndex((b) => b.getAttribute("aria-selected") === "true");
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = (cur + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length;
      opts.forEach((b, i) => b.setAttribute("aria-selected", String(i === next)));
    } else if (e.key === "Enter" && cur >= 0) { e.preventDefault(); box._pick(cur); }
    else if (e.key === "Escape") { e.stopImmediatePropagation(); closeSuggest(); }
  }, true);
  function sheetClick(t) {
    const p = activePatient();
    const hit = (a) => { const el = t.closest(`[${a}]`); return el ? el.getAttribute(a) : null; };
    if (!p) return false;
    const hour = hit("data-sh-hour");
    if (hour) {
      const [block, row, h] = hour.split(".");
      const at = Number(h);
      if (editSheet(p, (blocks) => {
        const b = blocks.find((x) => x.id === block);
        const r = b.rows[Number(row)];
        const had = r.hours || [];
        const list = had.includes(at) ? had.filter((x) => x !== at) : had.length ? [...had, at] : SHEET.hoursFrom(at, r.every);
        r.hours = XLSX.HOURS.filter((x) => list.includes(x));
        return `${sheetRowName(b, Number(row))} · horarios: ${had.join(", ") || "vacío"} → ${r.hours.join(", ") || "vacío"}`;
      })) redrawSheet(`[data-sh-hour="${hour}"]`);
      return true;
    }
    const use = hit("data-sh-use");
    if (use) {
      const { block, row } = sheetRef(use);
      const r = sheetOf(p).blocks.find((b) => b.id === block).rows[row];
      const prop = SHEET.doseProposal(r.detail, ui.sheetGrams, r.every);
      if (prop && setSheetCell(p, `${use}.detail`, prop.text, ui.sheetGrams)) redrawSheet(`[data-sh="${use}.detail"]`);
      return true;
    }
    const add = hit("data-sh-add");
    if (add) {
      let at = 0;
      if (editSheet(p, (blocks) => {
        const b = blocks.find((x) => x.id === add);
        at = b.rows.push(SHEET.blankRow(add === "meds" ? "med" : "line")) - 1;
        return `Renglón agregado en «${b.title}»`;
      })) redrawSheet(`[data-sh="${add}.${at}.${add === "meds" ? "name" : "text"}"]`);
      return true;
    }
    const rm = hit("data-sh-rm");
    if (rm) {
      const { block, row } = sheetRef(rm);
      if (editSheet(p, (blocks) => {
        const b = blocks.find((x) => x.id === block);
        const [gone] = b.rows.splice(row, 1);
        return `Renglón quitado de «${b.title}»: ${[gone.name, gone.detail, gone.text].filter(Boolean).join(" · ") || "vacío"}`;
      })) redrawSheet(`[data-sh-rm="${rm}"]`);
      return true;
    }
    const to = hit("data-php-to");
    if (to) {
      const w = sheetWeight(p);
      const text = SHEET.phpText(phpInput(ui.sheetPhp, w));
      if (!text) { toast(w ? "Completá el aporte y la concentración." : "Falta el peso."); return true; }
      const rows = sheetOf(p).blocks.find((b) => b.id === "fen").rows;
      const i = rows.findIndex((r) => r.label === to);
      if (setSheetCell(p, `fen.${i}.text`, text, w.grams)) redrawSheet(`[data-sh="fen.${i}.text"]`);
      return true;
    }
    const reset = hit("data-sh-reset");
    if (reset) {
      ui.sheetReset = reset === "ask";
      if (reset === "yes") {
        logAudit("Hoja de indicaciones: se volvió a traer del ingreso", `${p.id} (${p.fullName})`, `Se descartó lo editado el ${p.indicationSheet.editedAt} por ${p.indicationSheet.editedBy}`);
        delete p.indicationSheet;
        ui.sheetPhp = null;
        ui.sheetDirty = true;
        saveState();
      }
      redrawSheet();
      return true;
    }
    return false;
  }

  // Paso propio del ingreso, después del documento.
  function sheetPanelHtml(p) {
    const sh = sheetOf(p);
    const ready = sh && ui.draftLoading !== "admission";
    return `
      <section class="panel" id="ind-sheet">
        <div class="panel-head">
          <div><h2 class="panel-title">Hoja de indicaciones</h2>
            <p class="panel-sub">Para enfermería y farmacia: dosis final, vía y horarios. Se arma con las indicaciones del ingreso, se edita y se descarga; el texto del ingreso no cambia</p></div>
          <div class="page-actions"><button class="btn btn-primary" type="button" id="btn-dl-ind" ${ready ? "" : "disabled"}>${canEditSheet(p) ? "Editar y descargar la hoja" : "Ver y descargar la hoja"}</button></div>
        </div>
        <div class="panel-body">${!ready ? `<p class="field-hint" style="margin:0">Primero generá el borrador del ingreso: la hoja sale de su sección «6. INDICACIONES».</p>`
          : `<p class="field-hint" style="margin:0 0 10px">${sh.saved ? `Editada el ${esc(sh.saved.editedAt)} por ${esc(sh.saved.editedBy)}.` : "Todavía no se editó: tiene las indicaciones tal como están en el ingreso."}</p>${sheetAlertsHtml(p, sh, sheetWeight(p))}`}</div>
      </section>`;
  }

  function showPrintPreviewModal(title, text) {
    openModal(
      title,
      text ? `<div class="docv">${docSheetHtml(activePatient(), { text })}</div>` : `<div class="empty-state"><strong>Todavía no hay documento</strong>Generá primero el borrador.</div>`,
      `<button class="btn btn-secondary" type="button" data-close-modal>Cerrar</button>
       ${text ? `<button class="btn btn-primary" type="button" id="doc-print">Imprimir / Guardar PDF</button>` : ""}`
    );
    document.querySelector(".modal-dialog")?.classList.add("modal-wide");
    const b = document.getElementById("doc-print");
    if (b) b.onclick = () => { document.body.classList.add("printing-doc"); window.print(); document.body.classList.remove("printing-doc"); };
  }

  // ===================== DOCUMENTOS FIRMADOS: ENMIENDAS Y REGENERACIÓN =====================
  const DRAFT_KINDS = {
    admission: { key: "admissionDraft", label: "ingreso", title: "Nota de ingreso" },
    epicrisis: { key: "epicrisisDraft", label: "epicrisis", title: "Epicrisis neonatal" }
  };

  function amendButtonHtml(kind, r) {
    if (!r.permissions.signDraft) return `<span class="status-pill status-na">Firmado · solo lectura</span>`;
    return `<button class="btn btn-primary" type="button" data-amend="${kind}">Crear enmienda</button>`;
  }

  function draftVersionsHtml(kind, draft) {
    const versions = draft.versions || [];
    if (!versions.length) return "";
    return `
      <div class="banner banner-info">
        <div>
          <strong>Versiones firmadas anteriores (${versions.length}).</strong>
          ${versions.map((v, i) => `
            <div style="margin-top:6px">
              <span class="mono">v${i + 1}</span> · firmada por ${esc(v.validatedBy)} el <span class="mono">${esc(ENG.fmtDate(v.validatedAt))}</span>
              · enmendada por ${esc(v.amendedBy)} el <span class="mono">${esc(ENG.fmtDate(v.amendedAt))}</span> · Motivo: ${esc(v.reason)}
              <button class="btn btn-ghost btn-sm" type="button" data-view-version="${kind}:${i}">Ver</button>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function epicrisisMissingItems(p) {
    const missing = [];
    if (!p.discharge.date) missing.push("fecha de egreso");
    if (!p.discharge.condition) missing.push("condición al egreso");
    if ((p.epicrisisDraft.text || "").includes("_____")) missing.push("completar los espacios _____ del texto");
    return missing;
  }

  // Hay ediciones manuales si el texto actual difiere del último texto que armó el sistema.
  // Estados guardados antes de este cambio no tienen generatedText: se tratan como editados por seguridad.
  function hasManualEdits(draft) {
    const text = (draft.text || "").trim();
    if (!text) return false;
    return draft.generatedText === undefined || text !== String(draft.generatedText).trim();
  }

  function openAmendModal(kind) {
    const cfg = DRAFT_KINDS[kind];
    openModal(
      `Crear enmienda · ${cfg.title}`,
      `<p class="field-hint" style="margin-bottom:12px">La versión firmada actual se conserva íntegra con su firma. El documento vuelve a borrador editable y requiere una nueva validación médica.</p>
       <div class="field">
         <label for="amend-reason">Motivo de la enmienda (obligatorio)</label>
         <textarea class="input" id="amend-reason" rows="3" placeholder="Ej. Corrección de peso al nacer informado por enfermería"></textarea>
       </div>`,
      `<button class="btn btn-secondary" type="button" data-close-modal>Cancelar</button>
       <button class="btn btn-primary" type="button" data-confirm-amend="${kind}">Crear enmienda</button>`
    );
    document.getElementById("amend-reason")?.focus();
  }

  function confirmAmend(kind) {
    const cfg = DRAFT_KINDS[kind];
    const p = activePatient();
    const r = activeRole();
    if (!p || !r.permissions.signDraft) return;
    const draft = p[cfg.key];
    if (!draft.validated) { closeModal(); return; }
    const reason = (document.getElementById("amend-reason")?.value || "").trim();
    if (!reason) { toast("Indicá el motivo de la enmienda."); return; }
    draft.versions = [...(draft.versions || []), {
      text: draft.text,
      validatedBy: draft.validatedBy,
      validatedAt: draft.validatedAt,
      amendedBy: r.name,
      amendedAt: nowStamp(),
      reason
    }];
    draft.validated = false;
    draft.validatedBy = "";
    draft.validatedAt = "";
    draft.generatedText = draft.text;
    saveState();
    logAudit(`Enmienda de ${cfg.label}`, `${p.id} (${p.fullName})`, `Motivo: ${reason} · Versión firmada v${draft.versions.length} conservada`);
    closeModal();
    toast(`Enmienda abierta. La versión firmada quedó guardada como v${draft.versions.length}.`);
    render();
  }

  function viewDraftVersion(spec) {
    const [kind, idx] = spec.split(":");
    const cfg = DRAFT_KINDS[kind];
    const v = (activePatient()?.[cfg.key].versions || [])[Number(idx)];
    if (!v) return;
    showPrintPreviewModal(`${cfg.title} · v${Number(idx) + 1} (firmada por ${v.validatedBy})`, v.text);
  }

  // Pide confirmación antes de reemplazar ediciones manuales; los campos «_____» ya completados se conservan.
  function requestRegenerate(kind, run) {
    const cfg = DRAFT_KINDS[kind];
    const p = activePatient();
    if (!p || ui.draftLoading) return;
    const draft = p[cfg.key];
    if (draft.validated) { toast("El documento está firmado. Creá una enmienda para modificarlo."); return; }
    if (!hasManualEdits(draft)) { run(); return; }
    ui.pendingRegen = run;
    openModal(
      `Regenerar ${cfg.label}`,
      `<p>El texto tiene ediciones manuales. Al regenerar:</p>
       <ul style="margin:8px 0 0 18px;line-height:1.6">
         <li>Se conservan las líneas con espacios <span class="mono">_____</span> que ya completaste (por ejemplo, el examen físico).</li>
         <li>Cualquier otra edición manual se reemplaza por el texto que arma el sistema.</li>
       </ul>`,
      `<button class="btn btn-secondary" type="button" data-close-modal>Cancelar</button>
       <button class="btn btn-primary" type="button" id="confirm-regen">Regenerar igual</button>`
    );
  }

  // ===================== EVENT BINDING =====================
  // Cero datos huérfanos: si la respuesta cerró una rama condicional, se descartan
  // todos sus subcampos con valor y el descarte queda en la bitácora de auditoría.
  function closeOrphanBranches(p, key, val) {
    const discarded = SCHEMA.discardClosedBranches(p);
    if (!discarded.length) return;
    const parent = SCHEMA.FIELD_BY_KEY[key];
    const branchName = parent ? parent.label : key;
    const detail = discarded.map((d) => `${d.label}: ${d.value}`).join(", ");
    logAudit(`Descarte de rama «${branchName}»`, `${p.id} (${p.fullName})`, `Respuesta cambiada a «${val === "" ? "Sin responder" : val}» · Subcampos descartados: ${detail}`);
    toast(`Rama «${branchName}» cerrada: ${discarded.length} subcampo(s) descartado(s) y registrado(s) en auditoría.`);
  }

  function bindViewEvents() {
    const main = document.getElementById("main");

    // Patient switcher in strip
    const ps = document.getElementById("patient-switcher");
    if (ps) {
      ps.onchange = () => {
        ui.selectedPatientId = ps.value;
        ui.dxSearch = "";
        render();
      };
    }

    // Tablas de controles seriados: se guarda al salir de cada celda.
    main.querySelectorAll("[data-series]").forEach((el) => {
      el.onchange = () => {
        const p = activePatient();
        const store = el.getAttribute("data-series") === "growth" ? TL.GROWTH.store : TL.LABS.store;
        const row = el.getAttribute("data-row");
        const key = el.getAttribute("data-key");
        const bag = p.hosp[store] || (p.hosp[store] = {});
        const rec = bag[row] || (bag[row] = {});
        const before = rec[key];
        rec[key] = el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value;
        saveState();
        const seen = (v) => (v === undefined || v === null || v === "" ? "Sin responder" : key === "date" ? ENG.fmtDate(v) : v);
        logAudit(el.getAttribute("data-series") === "growth" ? "Edición de evaluación seriada" : "Edición de exámenes quincenales", `${p.id} (${p.fullName})`, `${el.getAttribute("aria-label")}: ${seen(before)} → ${seen(rec[key])}`);
        // Se redibuja cuando el foco ya pasó a la celda siguiente (Tab sigue avanzando).
        setTimeout(() => {
          const a = document.activeElement;
          const sel = a && a.dataset && a.dataset.series ? `[data-series="${a.dataset.series}"][data-row="${a.dataset.row}"][data-key="${a.dataset.key}"]` : null;
          const scroll = document.querySelector(`#series-${el.getAttribute("data-series")} .series-wrap`);
          const left = scroll ? scroll.scrollLeft : 0;
          render();
          const wrap = document.querySelector(`#series-${el.getAttribute("data-series")} .series-wrap`);
          if (wrap) wrap.scrollLeft = left;
          const again = sel && document.querySelector(sel);
          if (again) again.focus({ preventScroll: true });
        }, 0);
      };
    });

    const saveMe = document.getElementById("btn-save-me");
    if (saveMe) saveMe.onclick = () => {
      const u = activeUser();
      const name = (document.getElementById("me-name").value || "").trim();
      if (!name) { toast("El nombre no puede quedar vacío."); return; }
      const before = `${u.name} · ${u.matricula}`;
      u.name = name;
      u.matricula = (document.getElementById("me-mat").value || "").trim();
      saveState();
      logAudit("Edición de perfil propio", u.name, `${before} → ${u.name} · ${u.matricula}`);
      toast("Perfil guardado: así vas a figurar en las firmas.");
      render();
    };
    const backup = document.getElementById("btn-backup");
    if (backup) backup.onclick = () => {
      downloadFile(`neosalud_respaldo_${ENG.REF_DATE}.json`, JSON.stringify(state, null, 2), "application/json");
      logAudit("Respaldo descargado", "Base de la maqueta", `${state.patients.length} pacientes · ${state.users.length} usuarios`);
      toast("Copia de seguridad descargada.");
    };

    const ingSearch = document.getElementById("ingreso-search");
    if (ingSearch) {
      ingSearch.oninput = () => {
        ui.ingresoSearch = ingSearch.value;
        render();
        const again = document.getElementById("ingreso-search");
        if (again) { again.focus(); again.setSelectionRange(ui.ingresoSearch.length, ui.ingresoSearch.length); }
      };
    }

    // Hospitalización y epicrisis: búsqueda en la lista de pacientes
    const heSearch = document.getElementById("he-search");
    if (heSearch) {
      heSearch.oninput = () => {
        ui.heSearch = heSearch.value;
        render();
        const again = document.getElementById("he-search");
        if (again) { again.focus(); again.setSelectionRange(ui.heSearch.length, ui.heSearch.length); }
      };
    }

    // Unidad: resaltar los bebés con datos por completar
    const btnMissing = document.getElementById("btn-unit-missing");
    if (btnMissing) btnMissing.onclick = () => { ui.unitFilter = ui.unitFilter === "missing" ? "" : "missing"; render(); };

    // Búsqueda en Unidad
    const recSearch = document.getElementById("rec-search");
    if (recSearch) {
      recSearch.oninput = () => {
        ui.recSearch = recSearch.value;
        render();
        const again = document.getElementById("rec-search");
        if (again) { again.focus(); again.setSelectionRange(ui.recSearch.length, ui.recSearch.length); }
      };
    }
    const recDest = document.getElementById("rec-dest");
    if (recDest) recDest.onchange = () => { ui.recDest = recDest.value; render(); };
    const recPeriod = document.getElementById("rec-period");
    if (recPeriod) recPeriod.onchange = () => { ui.recPeriod = recPeriod.value; render(); };

    const unitSearch = document.getElementById("unit-search");
    if (unitSearch) {
      unitSearch.oninput = () => {
        ui.unitSearch = unitSearch.value;
        render();
        const again = document.getElementById("unit-search");
        if (again) { again.focus(); again.setSelectionRange(ui.unitSearch.length, ui.unitSearch.length); }
      };
    }
    main.querySelectorAll("tr[data-open-patient]").forEach((tr) => {
      tr.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); tr.click(); } };
    });

    // New patient triggers
    const btnNew = document.getElementById("btn-new-patient");
    if (btnNew) btnNew.onclick = () => showNewPatientModal();

    // Patient filters
    ["pf-text", "pf-status", "pf-sector", "pf-ga"].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const map = { "pf-text": "text", "pf-status": "status", "pf-sector": "sector", "pf-ga": "gaGroup" };
      el.oninput = () => {
        ui.patientFilters[map[id]] = el.value;
        render();
        const refocused = document.getElementById(id);
        if (refocused && id === "pf-text") { refocused.focus(); refocused.setSelectionRange(el.value.length, el.value.length); }
      };
    });

    // Ingreso variable filter
    const ivf = document.getElementById("ingreso-var-filter");
    if (ivf) {
      ivf.oninput = () => {
        ui.ingresoVarFilter = ivf.value;
        render();
        const f = document.getElementById("ingreso-var-filter");
        if (f) { f.focus(); f.setSelectionRange(ivf.value.length, ivf.value.length); }
      };
    }

    // Ingreso structured fields (patient-level and admission-level)
    main.querySelectorAll("[data-pfield], [data-afield], [data-dfield], [data-sfield]").forEach((el) => {
      el.onchange = () => {
        const p = activePatient();
        if (!p) return;
        const pf = el.getAttribute("data-pfield");
        const af = el.getAttribute("data-afield");
        const df = el.getAttribute("data-dfield");
        const sf = el.getAttribute("data-sfield");
        const val = el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value;

        if (sf) {
          const field = SCHEMA.FIELD_BY_KEY[sf];
          SCHEMA.writeField(p, field, val);
          if (field.scope === "d" && sf === "date") p.dischargeDate = val;
        } else if (pf) {
          p[pf] = val;
        } else if (af) {
          p.admission[af] = val;
        } else if (df) {
          p.discharge[df] = val;
          if (df === "date") p.dischargeDate = val;
        }

        if (sf || pf || af) closeOrphanBranches(p, sf || pf || af, val);

        const focusId = el.id;
        saveState();
        render();
        // Al re-renderizar se conserva el foco en el mismo campo (navegación con teclado).
        const again = focusId && document.getElementById(focusId);
        if (again) again.focus();
      };
    });

    // Secciones colapsables de la ficha: se recuerda cuáles cerró el usuario.
    main.querySelectorAll("details.form-section").forEach((d) => {
      d.addEventListener("toggle", () => { ui.collapsedSections[d.dataset.section] = !d.open; });
    });

    const logoIn = document.getElementById("inst-logo");
    if (logoIn) logoIn.onchange = () => { if (logoIn.files[0]) readLogo(logoIn.files[0]); };
    const qa = document.getElementById("quick-access");
    if (qa) qa.addEventListener("toggle", () => { ui.quickOpen = qa.open; });

    // Parámetros institucionales (Administración)
    main.querySelectorAll("[data-inst]").forEach((el) => {
      el.onchange = () => {
        const key = el.getAttribute("data-inst");
        const before = state[key];
        state[key] = el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value.trim();
        saveState();
        logAudit("Cambio de parámetro institucional", key, `${before} → ${state[key]}`);
        toast("Parámetro institucional actualizado.");
        render();
      };
    });

    // CIE-10 search
    const dxs = document.getElementById("dx-search-input");
    if (dxs) {
      dxs.oninput = () => {
        ui.dxSearch = dxs.value;
        render();
        const el = document.getElementById("dx-search-input");
        if (el) { el.focus(); el.setSelectionRange(ui.dxSearch.length, ui.dxSearch.length); }
      };
    }

    // SNOMED CT elegido a mano para diagnósticos sin equivalente 1:1.
    main.querySelectorAll("[data-dx-snomed]").forEach((el) => {
      el.onchange = () => {
        const p = activePatient();
        const code = el.getAttribute("data-dx-snomed");
        p.admission.dxSnomed = p.admission.dxSnomed || {};
        const v = el.value.trim();
        if (v && !/^\d{6,18}$/.test(v)) { toast("El código SNOMED CT es numérico (6 a 18 dígitos)."); el.value = p.admission.dxSnomed[code] || ""; return; }
        p.admission.dxSnomed[code] = v;
        saveState();
        logAudit("SNOMED CT asignado a diagnóstico", `${p.id} (${p.fullName})`, `${code} → ${v || "sin asignar"}`);
        render();
      };
    });

    // Configuración: financiadores y plantillas de indicaciones (jefatura).
    main.querySelectorAll("[data-fin]").forEach((el) => {
      el.onchange = () => {
        const kind = el.getAttribute("data-fin");
        state.financiers[kind] = el.value.split("\n").map((x) => x.trim()).filter(Boolean);
        saveState();
        logAudit("Catálogo de financiadores", kind, `${state.financiers[kind].length} ítems`);
        toast(`Lista de ${kind.toLowerCase()} actualizada.`);
      };
    });
    main.querySelectorAll("[data-tpl]").forEach((el) => {
      el.onchange = () => {
        const [id, prop] = el.getAttribute("data-tpl").split(":");
        const tpl = state.indicationTemplates.find((t) => t.id === id);
        if (!tpl) return;
        tpl[prop] = prop === "active" ? el.checked : el.value;
        if (prop !== "active") tpl.example = false;
        saveState();
        logAudit("Edición de plantilla de indicaciones", tpl.name, prop === "active" ? (el.checked ? "Activada" : "Desactivada") : `Cambio de ${prop === "name" ? "nombre" : "texto"}`);
        if (prop !== "text") render();
      };
    });
    const kv = document.getElementById("inst-kaiser-version");
    if (kv) {
      kv.onchange = () => {
        const before = state.kaiserVersion;
        state.kaiserVersion = kv.value;
        saveState();
        logAudit("Cambio de parámetro institucional", "kaiserVersion", `${before} → ${kv.value}`);
        toast("Versión de la calculadora Kaiser actualizada.");
        render();
      };
    }

    // Draft text edits
    const admTa = document.getElementById("adm-draft-text");
    if (admTa) {
      admTa.oninput = () => {
        const p = activePatient();
        if (!p || p.admissionDraft.validated) return;
        p.admissionDraft.text = admTa.value;
        saveState();
      };
    }

    const epiTa = document.getElementById("epi-draft-text");
    if (epiTa) {
      epiTa.oninput = () => {
        const p = activePatient();
        if (!p || p.epicrisisDraft.validated) return;
        p.epicrisisDraft.text = epiTa.value;
        saveState();
      };
    }

    // Generate / Sign Admission Draft (with mocked consolidation loading state)
    const genAdm = () => {
      const p = activePatient();
      if (!p || ui.draftLoading) return;
      ui.draftLoading = "admission";
      render();
      setTimeout(() => {
        const merged = ENG.carryOverCompletedFields(p.admissionDraft.text, ENG.generateAdmissionDraft(p, state.indicationTemplates));
        p.admissionDraft.text = merged;
        p.admissionDraft.generatedText = merged;
        p.admissionDraft.snapshot = ENG.admissionSnapshot(p);
        p.admissionDraft.validated = false;
        ui.draftLoading = null;
        saveState();
        logAudit("Generación de borrador de ingreso", `${p.id} (${p.fullName})`, "Generado de forma determinística desde ficha estructurada");
        toast("Borrador de ingreso generado.");
        render();
      }, 650);
    };
    const bGenAdm = document.getElementById("btn-gen-adm-draft");
    if (bGenAdm) bGenAdm.onclick = () => requestRegenerate("admission", genAdm);
    const bRegenAdm = document.getElementById("btn-regen-adm-draft");
    if (bRegenAdm) bRegenAdm.onclick = () => requestRegenerate("admission", genAdm);

    const bPrevAdm = document.getElementById("btn-preview-adm-pdf");
    if (bPrevAdm) bPrevAdm.onclick = () => showPrintPreviewModal("Vista previa PDF · Nota de ingreso", activePatient()?.admissionDraft.text);

    const bDlAdm = document.getElementById("btn-dl-adm");
    if (bDlAdm) bDlAdm.onclick = () => openDocumentDownload("admission");
    const bDlInd = document.getElementById("btn-dl-ind");
    if (bDlInd) bDlInd.onclick = () => openDocumentDownload("indications");
    const bDlSum = document.getElementById("btn-dl-summary");
    if (bDlSum) bDlSum.onclick = () => openDocumentDownload("summary");

    const bSignAdm = document.getElementById("btn-sign-adm");
    if (bSignAdm) {
      bSignAdm.onclick = () => { if (signAdmission(activePatient())) render(); };
    }

    // Generate / Sign Epicrisis Draft (with mocked synthesis loading state)
    const genEpi = () => {
      const p = activePatient();
      if (!p || ui.draftLoading) return;
      ui.draftLoading = "epicrisis";
      render();
      setTimeout(() => {
        const merged = ENG.carryOverCompletedFields(p.epicrisisDraft.text, ENG.generateEpicrisisDraft(p));
        p.epicrisisDraft.text = merged;
        p.epicrisisDraft.generatedText = merged;
        p.epicrisisDraft.snapshot = ENG.epicrisisSnapshot(p);
        p.epicrisisDraft.validated = false;
        ui.draftLoading = null;
        saveState();
        logAudit("Generación de borrador de epicrisis", `${p.id} (${p.fullName})`, "Sintetizada desde líneas de tiempo por sistema");
        toast("Borrador de epicrisis generado.");
        render();
      }, 700);
    };
    const bGenEpi = document.getElementById("btn-gen-epi-draft");
    if (bGenEpi) bGenEpi.onclick = () => requestRegenerate("epicrisis", genEpi);
    const bRegenEpi = document.getElementById("btn-regen-epi-draft");
    if (bRegenEpi) bRegenEpi.onclick = () => requestRegenerate("epicrisis", genEpi);

    const bPrevEpi = document.getElementById("btn-preview-epi-pdf");
    if (bPrevEpi) bPrevEpi.onclick = () => showPrintPreviewModal("Vista previa PDF · Epicrisis neonatal", activePatient()?.epicrisisDraft.text);

    const bSignEpi = document.getElementById("btn-sign-epi");
    if (bSignEpi) {
      bSignEpi.onclick = () => { if (signEpicrisis(activePatient())) render(); };
    }

    // Import controls
    const bDlTpl = document.getElementById("btn-dl-template");
    if (bDlTpl) {
      bDlTpl.onclick = () => {
        const csv = "hc,nombre,madre,sexo,fecha_nacimiento,eg_sem,eg_dias,peso_g,nivel_cuidados\nHC-91501,Clara Navarro,Paula Navarro,F,2026-11-20,37,2,2980,UTI2\n";
        downloadFile("plantilla_neosalud_v1.csv", csv, "text/csv;charset=utf-8");
        toast("Plantilla CSV oficial descargada.");
      };
    }

    const bSample = document.getElementById("btn-load-sample-batch");
    if (bSample) {
      bSample.onclick = () => {
        const sample = JSON.parse(JSON.stringify(state.sampleImportBatches.censoSemanal));
        runImportLoader(sample.fileName, () => {
          ui.activeBatch = sample;
          ui.importStep = 3;
          render();
          toast("Lote de ejemplo validado con barrera de 3 identificadores.");
        });
      };
    }

    const csvInput = document.getElementById("csv-file-input");
    if (csvInput) {
      csvInput.onchange = () => {
        const file = csvInput.files && csvInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const lines = String(reader.result || "").trim().split(/\r?\n/);
          const rows = [];
          for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(",").map((x) => x.trim());
            if (cols.length < 8) continue;
            const [hc, fullName, motherName, sex, birthDate, gaW, gaD, wt, sector] = cols;
            const existing = state.patients.find((pt) => pt.hc === hc);
            const sexMatch = existing ? existing.sex === sex : true;
            const birthMatch = existing ? existing.birthDate === birthDate : true;
            const blocked = existing && (!sexMatch || !birthMatch);
            rows.push({
              rowId: "csv-" + i,
              action: existing ? "update" : "create",
              targetId: existing ? existing.id : null,
              hc, fullName, motherName, sex, birthDate,
              gaWeeks: Number(gaW) || 37,
              gaDays: Number(gaD) || 0,
              birthWeight: Number(wt) || 3000,
              sector: normalizeLevel(sector) || "UTI2",
              idCheck: { hc: true, sex: sexMatch, birthDate: birthMatch, status: blocked ? "blocked" : existing ? "verified" : "new" },
              warnings: blocked ? ["BLOQUEO 3-ID: Los identificadores no coinciden con la ficha existente."] : [],
              decision: blocked ? "rejected" : "pending"
            });
          }
          if (!rows.length) {
            toast("No se encontraron filas válidas en el archivo CSV.");
            return;
          }
          runImportLoader(file.name, () => {
            ui.activeBatch = { fileName: file.name, uploadedAt: nowStamp(), rows };
            ui.importStep = 3;
            render();
            toast(`Archivo ${file.name} analizado (${rows.length} filas).`);
          });
        };
        reader.readAsText(file);
      };
    }

    const bClearBatch = document.getElementById("btn-clear-batch");
    if (bClearBatch) {
      bClearBatch.onclick = () => { ui.activeBatch = null; ui.importStep = 1; render(); };
    }

    const bCommitBatch = document.getElementById("btn-commit-batch");
    if (bCommitBatch) {
      bCommitBatch.onclick = () => {
        if (!ui.activeBatch || ui.importLoading) return;
        const batchSnapshot = ui.activeBatch;
        ui.importLoading = {
          title: "Aplicando lote aprobado",
          stepText: "Impactando registros verificados y registrando bitácora de auditoría...",
          pct: 82
        };
        render();
        setTimeout(() => {
          let created = 0, updated = 0;
          for (const row of batchSnapshot.rows) {
            if (row.decision !== "approved" || row.idCheck.status === "blocked") continue;
            if (row.action === "create") {
              const newId = nextCorrelativeId();
              state.patients.unshift(DATA.createBlankPatient({
                id: newId, hc: row.hc, fullName: row.fullName, motherName: row.motherName,
                sex: row.sex, birthDate: row.birthDate, admitDate: row.birthDate, sector: row.sector,
                gaWeeks: row.gaWeeks, gaDays: row.gaDays, birthWeight: row.birthWeight
              }));
              created++;
            } else if (row.targetId) {
              const target = state.patients.find((p) => p.id === row.targetId);
              if (target) {
                if (row.tempC) target.admission.tempC = row.tempC;
                if (row.maternalAge) target.admission.maternalAge = row.maternalAge;
                updated++;
              }
            }
          }
          logAudit("Importación Excel/CSV confirmada", batchSnapshot.fileName, `${created} paciente(s) creado(s), ${updated} actualizado(s) tras revisión humana`);
          ui.importLoading = null;
          ui.activeBatch = null;
          ui.importStep = 1;
          saveState();
          toast(`Importación aplicada: ${created} alta(s) y ${updated} actualización(es).`);
          navigate("pacientes");
        }, 650);
      };
    }

    // Filtros de Estadísticas (selectores y fechas)
    main.querySelectorAll("[data-sfilter]").forEach((el) => {
      el.onchange = () => {
        ui.statsFilters[el.getAttribute("data-sfilter")] = el.value;
        const id = el.id;
        render();
        const again = document.getElementById(id);
        if (again) again.focus();
      };
    });
    const csvBtn = document.getElementById("btn-stats-csv");
    if (csvBtn) csvBtn.onclick = () => {
      // Sin permiso de exportación completa, la cohorte sale sin nombre ni identificador.
      const full = activeRole().permissions.exportFull;
      const rows = statsPatientRows(statsCohort()).map((r, i) => (full ? r : Object.assign({}, r, { id: `P-${String(i + 1).padStart(3, "0")}`, name: "" })));
      const head = ["id", "paciente", "eg", "peso", "sexo", "ingreso", "dias_internacion", "estado", "dbp", "sepsis_tardia", "nec"];
      const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
      const csv = [head.join(","), ...rows.map((r) => [r.id, r.name, r.ga, r.weight, r.sex, r.admit, r.days, r.status, r.dbp, r.late, r.nec].map(q).join(","))].join(String.fromCharCode(10));
      downloadFile(`neosalud_cohorte_${ENG.REF_DATE}.csv`, String.fromCharCode(0xfeff) + csv, "text/csv;charset=utf-8");
      logAudit("Descarga de cohorte (Estadísticas)", `${rows.length} pacientes`, full ? "CSV con identificación" : "CSV sin identificación");
      toast(`CSV descargado con ${rows.length} paciente(s)${full ? "" : ", sin nombres (tu rol no exporta datos identificados)"}.`);
    };
    main.querySelectorAll("tr[data-he-goto]").forEach((tr) => {
      tr.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); tr.click(); } };
    });

    // Export downloads (with brief mocked preparation spinner)
    function runExportWithSpinner(key, fn) {
      if (ui.exportLoading) return;
      ui.exportLoading = key;
      render();
      setTimeout(() => {
        ui.exportLoading = null;
        fn();
        render();
      }, 480);
    }

    const bExpMaster = document.getElementById("btn-exp-master");
    if (bExpMaster) {
      bExpMaster.onclick = () => runExportWithSpinner("master", () => {
        const table = ENG.buildExportTable(state.patients);
        downloadFile(`neosalud_base_maestra_${ENG.REF_DATE}.csv`, ENG.toCsv(table), "text/csv;charset=utf-8");
        logAudit("Exportación Base Maestra", "CSV institucional", `${state.patients.length} registros · ${table.headers.length} columnas`);
        toast(`Base maestra descargada: ${table.headers.length} columnas.`);
      });
    }

    const bExpAnon = document.getElementById("btn-exp-anon");
    if (bExpAnon) {
      bExpAnon.onclick = () => runExportWithSpinner("anon", () => {
        const table = ENG.buildExportTable(state.patients, { anon: true });
        downloadFile(`neosalud_pseudonimizado_${ENG.REF_DATE}.csv`, ENG.toCsv(table), "text/csv;charset=utf-8");
        logAudit("Exportación pseudonimizada", "CSV sin datos filiatorios", `${state.patients.length} registros · ${table.headers.length} columnas`);
        toast(`CSV pseudonimizado descargado: ${table.headers.length} columnas.`);
      });
    }

    const bExpJson = document.getElementById("btn-exp-json");
    if (bExpJson) {
      bExpJson.onclick = () => runExportWithSpinner("json", () => {
        downloadFile(`neosalud_completo_${ENG.REF_DATE}.json`, JSON.stringify(state.patients, null, 2), "application/json");
        logAudit("Exportación JSON completo", "Dataset clínico", `${state.patients.length} pacientes`);
        toast("JSON completo descargado.");
      });
    }

    const bExpDict = document.getElementById("btn-exp-dict");
    if (bExpDict) {
      bExpDict.onclick = () => runExportWithSpinner("dict", () => {
        const rows = dictionaryRows();
        const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
        const csv = ["variable;etiqueta;modulo;tipo;valores_o_regla;estado"]
          .concat(rows.map((d) => [d.key, d.label, d.module, d.type, d.domain, d.status].map(q).join(";")))
          .join("\n");
        downloadFile("diccionario_datos_neosalud_v2.csv", "\ufeff" + csv, "text/csv;charset=utf-8");
        toast("Diccionario de datos descargado.");
      });
    }
  }

  // Global delegated clicks (nav, modals, patient buttons, tabs)
  document.addEventListener("click", (e) => {
    const t = e.target;

    if (t.id === "inst-beds-save" || t.closest("[data-beds-rm]")) {
      if (!activeRole().permissions.admin) return;
      const rm = t.closest("[data-beds-rm]");
      if (rm) state.bedHistory = state.bedHistory.filter((b) => b.from !== rm.getAttribute("data-beds-rm"));
      else {
        const beds = document.getElementById("inst-beds").value;
        const from = document.getElementById("inst-beds-from").value;
        if (beds === "" || !Number.isInteger(Number(beds)) || Number(beds) < 0) { toast("Poné cuántas camas, en números enteros."); return; }
        if (!from || from > serviceToday()) { toast("Elegí desde qué fecha, hasta hoy."); return; }
        state.bedHistory = state.bedHistory.filter((b) => b.from !== from).concat({ from, beds: Number(beds) });
      }
      const before = state.serviceBeds;
      state.serviceBeds = bedList().pop().beds;
      saveState();
      logAudit("Camas operativas", rm ? `Se quitó el cambio del ${ENG.fmtDate(rm.getAttribute("data-beds-rm"))}` : `${document.getElementById("inst-beds").value} desde el ${ENG.fmtDate(document.getElementById("inst-beds-from").value)}`, `Vigentes hoy: ${before} → ${state.serviceBeds}`);
      toast("Camas operativas actualizadas.");
      render();
      return;
    }
    const dbCard = t.closest("[data-db-card]");
    if (dbCard) { ui.db.card = dbCard.getAttribute("data-db-card"); render(); document.querySelector(`[data-db-card="${ui.db.card}"]`)?.focus({ preventScroll: true }); return; }
    if (t.closest("[data-db-clear]")) { Object.assign(ui.db, { origin: "all", ga: "all", weight: "all" }); render(); return; }
    const recNew = t.closest("[data-rec-new]");
    if (recNew) { if (activeRole().permissions.receptions) openReceptionModal(recNew.getAttribute("data-rec-new")); return; }
    const recZoom = t.closest("[data-rec-zoom]");
    if (recZoom && ui.recDraft) { const ph = recPhotos()[recZoom.getAttribute("data-rec-zoom")]; if (ph) ph.zoom = !ph.zoom; redrawReception(); return; }
    const recDrop = t.closest("[data-rec-drop]");
    if (recDrop && ui.recDraft) { dropRecPhoto(Number(recDrop.getAttribute("data-rec-drop"))); redrawReception(); return; }
    const rec28 = t.closest("[data-rec-28]");
    if (rec28) { const r = (state.receptions || []).find((x) => x.id === rec28.getAttribute("data-rec-28")); if (r && activeRole().permissions.receptions) openStatus28Modal(r); return; }
    if (t.id === "r28-save") { saveStatus28(); return; }
    if (t.id === "rec-save" || t.id === "rec-save-next") {
      const { vals, extra } = readReceptionForm();
      if (!activeRole().permissions.receptions) return;
      // Sin foto elegida es una carga común, aunque se haya abierto desde el botón de la foto.
      const fromPhoto = !!(ui.recDraft && ui.recDraft.source === "foto" && recPhotos().some(Boolean));
      if (!recFields().some((f) => vals[f.key] !== "" && vals[f.key] !== undefined && recVisible(f, vals))) {
        toast(fromPhoto ? "Las fotos no cargan los datos: pasá al menos la madre o un dato del bebé." : "Cargá al menos la madre o un dato del bebé.");
        return;
      }
      if (fromPhoto && !extra.photoOrigin) { toast("Elegí de dónde son las fotos."); return; }
      if (!extra.date) { toast("La fecha de nacimiento es obligatoria."); return; }
      if (!extra.destination) { toast("Elegí el destino del recién nacido."); return; }
      // Cero datos huérfanos: lo que quedó en una rama cerrada no se guarda.
      for (const f of recFields()) if (!recVisible(f, vals)) delete vals[f.key];
      const num = (state.receptions || []).length + 1;
      const rec = { id: `REC-2026-${String(num).padStart(4, "0")}`, date: extra.date, time: extra.time, f: vals, destination: extra.destination,
        level: extra.destination === "Neonatología" ? extra.level : "", patientId: "", receivedBy: extra.receivedBy, loadedBy: activeRole().name, source: fromPhoto ? "foto" : "formulario", photoOrigin: fromPhoto ? extra.photoOrigin : "", photoPages: fromPhoto ? recPhotos().filter(Boolean).length : 0 };
      state.receptions = [rec].concat(state.receptions || []);
      saveState();
      logAudit("Alta de recepción", rec.id, `${rec.destination}${rec.source === "foto" ? ` · transcripta de ${rec.photoPages === 2 ? "dos fotos" : "una foto"} (${rec.photoOrigin.toLowerCase()})` : ""}`);
      // «Otro renglón»: el libro trae varios nacimientos por hoja; se conservan las fotos.
      const keep = t.id === "rec-save-next" ? recPhotos().slice() : null;
      if (keep) ui.recPhotos = null;
      closeModal();
      ui.recDraft = null;
      toast(`Recepción ${rec.id} guardada.`);
      render();
      if (keep) {
        ui.recPhotos = keep;
        openReceptionModal("foto", {}, { date: extra.date, receivedBy: extra.receivedBy, photoOrigin: extra.photoOrigin });
      }
      return;
    }
    const recAdmit = t.closest("[data-rec-admit]");
    if (recAdmit) {
      if (!canAdmit()) return;
      const rec = (state.receptions || []).find((x) => x.id === recAdmit.getAttribute("data-rec-admit"));
      if (!rec || rec.patientId) return;
      const p = admitFromReception(rec);
      toast(`${p.fullName} internado (${p.id}) con los datos de la recepción.`);
      navigate("ingreso", p.id);
      return;
    }

    const freeCuna = t.closest("[data-new-patient-sector]");
    if (freeCuna) { showNewPatientModal(freeCuna.getAttribute("data-new-patient-sector")); return; }

    const importMode = t.closest("[data-import-mode]");
    if (importMode) { ui.importMode = importMode.getAttribute("data-import-mode"); render(); return; }

    const docSample = t.closest("[data-doc-sample]");
    if (docSample) { startDocImport(docSample.getAttribute("data-doc-sample")); return; }

    const docDecision = t.closest("[data-doc-decision]");
    if (docDecision && ui.docImport) {
      const key = docDecision.getAttribute("data-doc-decision");
      const val = docDecision.getAttribute("data-doc-value");
      ui.docImport.decisions[key] = ui.docImport.decisions[key] === val ? "pending" : val;
      ui.docImport.focusKey = key;
      render();
      return;
    }

    const docFocus = t.closest("[data-doc-focus]");
    if (docFocus && ui.docImport) { ui.docImport.focusKey = docFocus.getAttribute("data-doc-focus"); render(); return; }

    if (t.id === "btn-doc-reset") { ui.docImport = null; render(); return; }
    if (t.id === "btn-doc-commit" && ui.docImport) { commitDocImport(); return; }
    if (t.id === "btn-doc-accept-safe" && ui.docImport) {
      const sample = DOC_SAMPLES.find((d) => d.id === ui.docImport.sampleId);
      const p = state.patients.find((x) => x.id === sample.targetId);
      for (const pr of sample.proposals) {
        const cur = SCHEMA.readField(p, SCHEMA.FIELD_BY_KEY[pr.key]);
        if (cur === "" && !ui.docImport.decisions[pr.key]) ui.docImport.decisions[pr.key] = "accepted";
      }
      render();
      return;
    }

    // Cronologías: alta, edición y baja
    const tlAdd = t.closest("[data-tl-add]");
    if (tlAdd) { openTimelineEditor(tlAdd.getAttribute("data-tl-add"), null, tlAdd.getAttribute("data-tl-preset") || ""); return; }
    const tlEdit = t.closest("[data-tl-edit]");
    if (tlEdit) { openTimelineEditor(tlEdit.getAttribute("data-tl-edit"), tlEdit.getAttribute("data-tl-id")); return; }
    const tile = t.closest("[data-tlf-tile]");
    if (tile && ui.tlEdit) {
      const key = tile.getAttribute("data-tlf-tile");
      ui.tlEdit.rec[key] = tile.getAttribute("data-val");
      ui.tlEdit.error = "";
      renderTimelineEditor();
      const again = document.querySelector(`[data-tlf-tile="${key}"][data-val="${tile.getAttribute("data-val")}"]`);
      if (again) again.focus();
      return;
    }
    if (t.closest("#tl-save") && ui.tlEdit) { saveTimelineRecord(); return; }
    if (t.closest("#tl-delete") && ui.tlEdit) { deleteTimelineRecord(); return; }

    // Lista de faltantes de la epicrisis: lleva al campo.
    const goto = t.closest("[data-goto-field]");
    if (goto) {
      const el = document.getElementById(`fx-${goto.getAttribute("data-goto-field")}`)
        || document.querySelector(`[data-yn="${goto.getAttribute("data-goto-field")}"]`);
      if (el) {
        const det = el.closest("details");
        if (det) det.open = true;
        el.scrollIntoView({ block: "center" });
        el.focus({ preventScroll: true });
      }
      return;
    }

    // Estadísticas: secciones y filtros
    const statsTab = t.closest("[data-stats-tab]");
    if (statsTab) { ui.statsTab = statsTab.getAttribute("data-stats-tab"); render(); return; }
    const chip = t.closest("[data-sfilter-clear]");
    if (chip) { ui.statsFilters[chip.getAttribute("data-sfilter-clear")] = "all"; render(); return; }
    if (t.closest("#btn-stats-clear")) {
      ui.statsFilters = { period: "all", from: "", to: "", outcome: "all", sector: "all", isolation: "all", gaGroup: "all", weightGroup: "all", sex: "all", origin: "all" };
      render();
      return;
    }

    const hePt = t.closest("[data-he-patient]");
    if (hePt) { ui.selectedPatientId = hePt.getAttribute("data-he-patient"); ui.dxSearch = ""; render(); return; }

    const heTab = t.closest("[data-he-tab]");
    if (heTab) {
      ui.heTab = heTab.getAttribute("data-he-tab");
      render();
      const on = document.querySelector(`.he-tab[data-he-tab="${ui.heTab}"]`);
      if (on) { on.focus({ preventScroll: true }); on.scrollIntoView({ block: "nearest", inline: "nearest" }); }
      return;
    }

    const heFilter = t.closest("[data-he-filter]");
    if (heFilter) { ui.heFilter = heFilter.getAttribute("data-he-filter"); render(); return; }

    // Patologías obstétricas (casillas). «Sin patología» es excluyente; marcar «Portadora de EGB»
    // deja EGB = Positivo en serologías (el dato se carga una sola vez).
    const chk = t.closest("[data-check]");
    if (chk && !chk.disabled) {
      const p = activePatient();
      const key = chk.getAttribute("data-check");
      const item = chk.getAttribute("data-check-val");
      const field = SCHEMA.FIELD_BY_KEY[key];
      const cur = SCHEMA.readField(p, field);
      let list = Array.isArray(cur) ? [...cur] : [];
      if (chk.checked) {
        list = item === field.exclusive ? [item] : list.filter((x) => x !== field.exclusive).concat(item);
      } else {
        list = list.filter((x) => x !== item);
      }
      list.sort((x, y) => field.options.indexOf(x) - field.options.indexOf(y));
      SCHEMA.writeField(p, field, list);
      if (item === "Portadora de estreptococo grupo B" && chk.checked && p.admission.gbs !== "Positivo") {
        const prev = p.admission.gbs || "Sin responder";
        p.admission.gbs = "Positivo";
        logAudit("EGB desde patologías obstétricas", `${p.id} (${p.fullName})`, `EGB: ${prev} → Positivo`);
        toast("EGB quedó en «Positivo» en Serologías y tamizajes.");
      }
      closeOrphanBranches(p, key, list.join(", "));
      saveState();
      render();
      const again = document.querySelector(`[data-check="${key}"][data-check-val="${CSS.escape(item)}"]`);
      if (again) again.focus({ preventScroll: true });
      return;
    }

    if (t.closest("[data-kaiser-verify]")) {
      const p = activePatient();
      const summary = ENG.kaiserOfficialSummary(p);
      openModal("Verificar en la calculadora oficial de Kaiser",
        `<p style="margin-top:0">La calculadora oficial no recibe datos precargados. Copiá estos valores, cargalos en la página y, si querés, registrá el resultado oficial al lado del calculado.</p>
         <pre class="doc-text" id="kaiser-summary">${esc(summary)}</pre>
         <p class="field-hint">Las etiquetas están en inglés, igual que en la página oficial.</p>`,
        `<button class="btn btn-secondary" type="button" data-close-modal>Cerrar</button>
         <button class="btn btn-secondary" type="button" id="btn-copy-kaiser">Copiar valores</button>
         <a class="btn btn-primary" href="https://neonatalsepsiscalculator.kaiserpermanente.org/" target="_blank" rel="noopener noreferrer">Abrir calculadora oficial</a>`);
      return;
    }
    const neoBtn = t.closest("[data-neocosur-verify]");
    if (neoBtn) {
      const p = activePatient();
      const n = ENG.calcNeocosur(p, neoBtn.getAttribute("data-neocosur-verify"));
      const txt = n.inputs.map((r) => `${r.label}: ${r.value || "Sin responder"}`).join("\n");
      openModal(`${n.title}`,
        `<p style="margin-top:0">Cargá estos valores en la página oficial de Neocosur, tocá «Realizar cálculo» y registrá el score obtenido en la ficha.</p>
         <pre class="doc-text" id="kaiser-summary">${esc(txt)}</pre>
         ${n.missing.length ? `<p class="field-hint">Falta: ${esc(n.missing.join(", "))}.</p>` : ""}
         <p class="field-hint">${esc(n.ref)}</p>`,
        `<button class="btn btn-secondary" type="button" data-close-modal>Cerrar</button>
         <button class="btn btn-secondary" type="button" id="btn-copy-kaiser">Copiar valores</button>
         <a class="btn btn-primary" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">Abrir neocosur.org</a>`);
      return;
    }

    if (t.closest("#btn-add-sct")) {
      const p = activePatient();
      const code = (document.getElementById("dx-sct-code")?.value || "").trim();
      const term = (document.getElementById("dx-sct-term")?.value || "").trim();
      if (!/^\d{6,18}$/.test(code)) { toast("El código SNOMED CT es numérico (6 a 18 dígitos)."); return; }
      if (!term) { toast("Escribí la descripción del diagnóstico."); return; }
      const key = `SCT:${code}`;
      p.admission.dxCustom = p.admission.dxCustom || {};
      p.admission.dxCustom[key] = { term };
      if (!p.admission.diagnoses.includes(key)) p.admission.diagnoses.push(key);
      saveState();
      logAudit("Diagnóstico SNOMED CT sin CIE-10", `${p.id} (${p.fullName})`, `${code} · ${term}`);
      render();
      return;
    }

    if (t.closest("#btn-copy-kaiser")) {
      const txt = document.getElementById("kaiser-summary")?.textContent || "";
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast("Valores copiados."), () => toast("No se pudo copiar: seleccioná el texto."));
      return;
    }

    const indBase = t.closest("[data-ind-base]");
    const indAddon = t.closest("[data-ind-addon]");
    if (indBase || indAddon) {
      const p = activePatient();
      if (!p || p.admissionDraft.validated) return;
      const tname = (id) => (state.indicationTemplates.find((x) => x.id === id) || { name: "—" }).name;
      if (indBase) {
        const id = indBase.getAttribute("data-ind-base");
        const prev = ENG.resolveIndications(p, state.indicationTemplates).base;
        if (prev && prev.id === id && p.admission.indicationProfile === id) return;
        p.admission.indicationProfile = id;
        logAudit("Modelo de indicaciones", `${p.id} (${p.fullName})`, `${prev ? prev.name : "Sin modelo"} → ${tname(id)}`);
      } else {
        const id = indAddon.getAttribute("data-ind-addon");
        const list = p.admission.indicationAddons || (p.admission.indicationAddons = []);
        const has = list.includes(id);
        p.admission.indicationAddons = has ? list.filter((x) => x !== id) : list.concat(id);
        // Sin «Respiratorio», el bloque elegido para él no tiene sentido (docs/13 D25).
        const tpl = state.indicationTemplates.find((x) => x.id === id);
        if (has && tpl && tpl.requires === "respSupport") p.admission.indicationRespBlock = "";
        logAudit(has ? "Complemento de indicaciones quitado" : "Complemento de indicaciones sumado", `${p.id} (${p.fullName})`, tname(id));
      }
      saveState();
      toast(p.admissionDraft.text ? "Indicaciones cambiadas: regenerá el borrador para aplicarlas." : "Se aplica al generar el borrador.");
      render();
      return;
    }

    if (t.closest("[data-open-discharge]")) { openDischargeInstructions(); return; }

    if (t.closest("#btn-add-tpl")) {
      state.indicationTemplates.push({ id: `tpl-${Date.now()}`, kind: "addon", name: "Nuevo complemento", text: "", active: true });
      saveState();
      logAudit("Alta de plantilla de indicaciones", "Configuración", "Nueva plantilla");
      render();
      return;
    }

    // Sí / No: un clic responde; volver a tocar la misma respuesta la borra.
    const ynBtn = t.closest("[data-yn]");
    if (ynBtn && !ynBtn.disabled) {
      const p = activePatient();
      const key = ynBtn.getAttribute("data-yn");
      const field = SCHEMA.FIELD_BY_KEY[key];
      const val = SCHEMA.readField(p, field) === ynBtn.getAttribute("data-yn-val") ? "" : ynBtn.getAttribute("data-yn-val");
      SCHEMA.writeField(p, field, val);
      closeOrphanBranches(p, key, val);
      saveState();
      render();
      const again = document.querySelector(`[data-yn="${key}"][data-yn-val="${ynBtn.getAttribute("data-yn-val")}"]`);
      if (again) again.focus({ preventScroll: true });
      return;
    }

    const guardBtn = t.closest("[data-guard]");
    if (guardBtn) {
      ui.guardSel = guardBtn.getAttribute("data-guard");
      ui.guardFill = null;
      render();
      document.querySelector(`[data-guard="${CSS.escape(ui.guardSel)}"]`)?.focus({ preventScroll: true });
      return;
    }

    const guardNext = t.closest("[data-guard-next]");
    if (guardNext) {
      ui.guardFill = null;
      ui.guardSel = guardNext.getAttribute("data-guard-next") || null;
      render();
      document.querySelector(".guard-item.is-on")?.focus({ preventScroll: true });
      return;
    }

    const guardSign = t.closest("[data-guard-sign]");
    if (guardSign) {
      const p = state.patients.find((x) => x.id === guardSign.getAttribute("data-guard-patient"));
      const ok = guardSign.getAttribute("data-guard-sign") === "adm" ? signAdmission(p) : signEpicrisis(p);
      if (ok) { ui.guardSel = null; render(); document.querySelector(".guard-item.is-on")?.focus({ preventScroll: true }); }
      return;
    }

    const navBtn = t.closest("[data-nav]");
    if (navBtn) {
      navigate(navBtn.getAttribute("data-nav"));
      return;
    }

    const openPt = t.closest("[data-open-patient]");
    if (openPt) {
      navigate(openPt.getAttribute("data-target-route") || "ingreso", openPt.getAttribute("data-open-patient"));
      return;
    }

    const wwSave = t.closest("[data-ww-save]");
    if (wwSave) { saveWorkWeight(wwSave.closest("[data-ww]")); return; }
    const arrestBtn = t.closest("[data-arrest]");
    if (arrestBtn) { openArrestSheet(arrestBtn.getAttribute("data-arrest")); return; }

    if (t.closest("[data-arrest-prenatal]")) { openPrenatalArrest(); return; }
    const quick = t.closest("[data-quick]");
    if (quick) { openQuickSummary(quick.getAttribute("data-quick")); return; }
    const quickFull = t.closest("[data-quick-full]");
    if (quickFull) { ui.selectedPatientId = quickFull.getAttribute("data-quick-full"); openDocumentDownload("summary"); return; }
    const hist = t.closest("[data-history]");
    if (hist) { openHistory(hist.getAttribute("data-history")); return; }
    if (t.id === "btn-dl-nutrition") { openDocumentDownload("nutrition"); return; }
    if (t.id === "inst-logo-rm") {
      state.institutionLogo = null;
      logAudit("Logo institucional quitado", "Membrete", "");
      render();
      return;
    }
    const gcPt = t.closest("[data-gc-tip]");
    if (gcPt) { const out = gcPt.closest(".panel, .docv")?.querySelector(".gc-readout"); if (out) out.textContent = gcPt.getAttribute("data-gc-tip"); return; }

    const transferBtn = t.closest("[data-transfer-patient]");
    if (transferBtn) {
      const pid = transferBtn.getAttribute("data-transfer-patient");
      const p = state.patients.find((x) => x.id === pid);
      if (!p) return;
      openModal(
        `Cambio de nivel de cuidados · ${p.fullName}`,
        `<p class="field-hint" style="margin:0 0 12px">Hoy está en <strong>${esc(p.sector ? sectorName(p.sector) : "sin nivel asignado")}</strong>. El cambio queda en el recorrido del paciente con fecha y motivo. Lo decide el médico ${levelProtocolHint(true)}</p>${levelProtocolDetails()}
        <div class="form-grid">
          <div class="field"><label for="tr-sec">Nuevo nivel de cuidados</label><select class="select" id="tr-sec">${DATA.SECTORS.map((s) => `<option value="${esc(s.id)}" ${s.id === p.sector ? "selected" : ""}>${esc(levelOptionLabel(s))}${s.id === p.sector ? " (actual)" : ""}</option>`).join("")}</select></div>
          <div class="field"><label for="tr-date">Fecha del cambio</label><input class="input" id="tr-date" type="date" value="${ENG.todayFor(p)}" min="${esc(((p.levelHistory || []).slice(-1)[0] || {}).date || p.admitDate || "")}" max="${ENG.todayFor(p)}" /></div>
        </div>
        <div class="field"><label for="tr-reason">Motivo <span class="req">*</span></label><textarea class="input" id="tr-reason" rows="2" placeholder="Ej. Sin soporte respiratorio hace 48 h, alimentación enteral completa"></textarea></div>
        <h3 class="modal-subtitle">Recorrido hasta ahora</h3>
        ${levelTrailHtml(p)}`,
        `<button class="btn btn-secondary" type="button" data-close-modal>Cancelar</button>
         <button class="btn btn-primary" type="button" data-confirm-transfer="${esc(p.id)}">Registrar cambio</button>`
      );
      return;
    }

    const isoBtn = t.closest("[data-isolation-patient]");
    if (isoBtn) {
      const p = state.patients.find((x) => x.id === isoBtn.getAttribute("data-isolation-patient"));
      if (!p) return;
      const iso = p.isolation || {};
      openModal(
        `Aislamiento · ${p.fullName}`,
        `<p class="field-hint" style="margin:0 0 12px">Es una indicación del paciente, no un sector: el bebé sigue en ${esc(p.sector ? sectorName(p.sector) : "su nivel")}. Se pueden combinar precauciones.</p>
        <label class="check-line"><input type="checkbox" id="iso-active" ${iso.active ? "checked" : ""} /> En aislamiento</label>
        <div class="form-grid">
          <fieldset class="field iso-types"><legend>Precauciones</legend>${DATA.ISOLATION_TYPES.map((x) => `<label class="check-line"><input type="checkbox" name="iso-type" value="${esc(x)}" ${(iso.types || []).includes(x) ? "checked" : ""} /> ${esc(x)}${DATA.ISOLATION_HINTS[x] ? ` <span class="field-hint">· ${esc(DATA.ISOLATION_HINTS[x])}</span>` : ""}</label>`).join("")}</fieldset>
          <div class="field"><label for="iso-since">Desde</label><input class="input" id="iso-since" type="date" value="${esc(iso.since || ENG.todayFor(p))}" max="${ENG.todayFor(p)}" /></div>
        </div>
        <div class="field"><label for="iso-reason">Motivo o germen</label><input class="input" id="iso-reason" value="${esc(iso.reason || "")}" placeholder="Ej. Hisopado de vigilancia positivo para KPC" /></div>`,
        `<button class="btn btn-secondary" type="button" data-close-modal>Cancelar</button>
         <button class="btn btn-primary" type="button" data-confirm-isolation="${esc(p.id)}">Guardar</button>`
      );
      return;
    }

    const confirmIso = t.closest("[data-confirm-isolation]");
    if (confirmIso) {
      const p = state.patients.find((x) => x.id === confirmIso.getAttribute("data-confirm-isolation"));
      if (!p) return;
      const before = isIsolated(p) ? isolationText(p) : "Sin aislamiento";
      const active = !!document.getElementById("iso-active")?.checked;
      const types = Array.from(document.querySelectorAll('input[name="iso-type"]:checked')).map((x) => x.value);
      if (active && !types.length) { toast("Marcá al menos una precaución."); return; }
      p.isolation = active
        ? { active: true, types, reason: (document.getElementById("iso-reason")?.value || "").trim(), since: document.getElementById("iso-since")?.value || ENG.todayFor(p) }
        : { active: false, types: [], reason: "", since: "" };
      saveState();
      logAudit(active ? "Indicación de aislamiento" : "Suspensión de aislamiento", `${p.id} (${p.fullName})`, `${before} → ${active ? `${isolationText(p)}${p.isolation.reason ? ` · ${p.isolation.reason}` : ""}` : "Sin aislamiento"}`);
      toast(active ? `${isolationText(p)} registrado.` : "Aislamiento suspendido.");
      closeModal();
      render();
      return;
    }

    const confirmTr = t.closest("[data-confirm-transfer]");
    if (confirmTr) {
      const pid = confirmTr.getAttribute("data-confirm-transfer");
      const p = state.patients.find((x) => x.id === pid);
      const nextSec = document.getElementById("tr-sec")?.value;
      const reasonEl = document.getElementById("tr-reason");
      const reason = (reasonEl?.value || "").trim();
      const date = document.getElementById("tr-date")?.value || ENG.todayFor(p);
      if (p && nextSec && nextSec !== p.sector) {
        if (!reason) {
          reasonEl.setAttribute("aria-invalid", "true");
          reasonEl.focus();
          toast("Escribí el motivo del cambio de nivel.");
          return;
        }
        const prev = p.sector;
        const kind = levelMoveKind(prev, nextSec);
        p.levelHistory = p.levelHistory || [];
        p.levelHistory.push(Object.assign({ date, level: nextSec, reason }, prev ? { from: prev } : {}));
        p.levelHistory.sort((a, b) => a.date.localeCompare(b.date));
        p.sector = nextSec;
        // «Ictericia» vale solo en cuidados básicos (docs/15 PED-50): al pasar a UCI o UTI se suelta.
        const model = state.indicationTemplates.find((x) => x.id === p.admission.indicationProfile);
        if (model && !p.admissionDraft.validated && !ENG.modelAllowed(model, nextSec)) {
          p.admission.indicationProfile = "";
          logAudit("Modelo de indicaciones", `${p.id} (${p.fullName})`, `${model.name} → el del nivel: no corresponde a ${sectorName(nextSec)}`);
        }
        saveState();
        logAudit("Cambio de nivel de cuidados", `${p.id} (${p.fullName})`, `${kind}: ${prev ? sectorName(prev) : "sin nivel"} → ${sectorName(nextSec)} · ${reason}`);
        toast(`${kind}: ${prev ? sectorName(prev) : "sin nivel"} → ${sectorName(nextSec)}.`);
      }
      closeModal();
      render();
      return;
    }

    const addDx = t.closest("[data-add-dx]");
    if (addDx) {
      const p = activePatient();
      const code = addDx.getAttribute("data-add-dx");
      if (p && !p.admission.diagnoses.includes(code)) {
        p.admission.diagnoses.push(code);
        ui.dxSearch = "";
        saveState();
        render();
      }
      return;
    }

    const remDx = t.closest("[data-rem-dx]");
    if (remDx) {
      const p = activePatient();
      const code = remDx.getAttribute("data-rem-dx");
      if (p) {
        p.admission.diagnoses = p.admission.diagnoses.filter((c) => c !== code);
        saveState();
        render();
      }
      return;
    }


    const covBtn = t.closest("[data-set-cov]");
    if (covBtn) {
      const p = activePatient();
      const field = covBtn.getAttribute("data-set-cov");
      const val = covBtn.getAttribute("data-cov-val");
      if (p) {
        p.hosp[field] = val;
        saveState();
        logAudit("Cambio de cobertura de cronología", `${p.id} (${p.fullName})`, `${field} = ${val}`);
        toast(`Cobertura marcada como: ${val}.`);
        render();
      }
      return;
    }

    const batchDec = t.closest("[data-batch-row]");
    if (batchDec && ui.activeBatch) {
      const rid = batchDec.getAttribute("data-batch-row");
      const dec = batchDec.getAttribute("data-batch-dec");
      const row = ui.activeBatch.rows.find((x) => x.rowId === rid);
      if (row && row.idCheck.status !== "blocked") {
        row.decision = dec;
        render();
      }
      return;
    }

    const expSheet = t.closest("[data-exp-sheet]");
    if (expSheet) {
      ui.exportPreviewSheet = expSheet.getAttribute("data-exp-sheet");
      render();
      return;
    }

    // Login simulado
    const loginBtn = t.closest("[data-login-user]");
    if (loginBtn) {
      state.activeUserId = loginBtn.getAttribute("data-login-user");
      setSession(true);
      saveState();
      logAudit("Inicio de sesión", activeRole().name, activeRole().roleLabel);
      ui.route = "unidad";
      render();
      toast(`Ingresaste como ${activeRole().name} (${activeRole().roleLabel}).`);
      return;
    }

    // Administración
    const adminTab = t.closest("[data-admin-tab]");
    if (adminTab) { ui.adminTab = adminTab.getAttribute("data-admin-tab"); render(); return; }
    const adminGo = t.closest("[data-admin-go]");
    if (adminGo) { ui.adminTab = adminGo.getAttribute("data-admin-go"); navigate("admin"); return; }
    const userEdit = t.closest("[data-user-edit]");
    if (userEdit) { showUserModal(userEdit.getAttribute("data-user-edit") || null); return; }
    if (t.closest("#us-save")) { saveUserFromModal(t.closest("#us-save").getAttribute("data-user-id") || null); return; }
    const userToggle = t.closest("[data-user-toggle]");
    if (userToggle) {
      const u = state.users.find((x) => x.id === userToggle.getAttribute("data-user-toggle"));
      const admins = state.users.filter((x) => x.active && roleOf(x.roleId).permissions.admin);
      if (u.active && roleOf(u.roleId).permissions.admin && admins.length <= 1) { toast("Es el único usuario que administra: no se puede desactivar."); return; }
      u.active = !u.active;
      saveState();
      logAudit(u.active ? "Reactivación de usuario" : "Baja de usuario", u.name, roleOf(u.roleId).label);
      toast(u.active ? `${u.name} vuelve a estar activo.` : `${u.name} quedó inactivo: ya no puede ingresar.`);
      render();
      return;
    }

    // Accesos del tablero de Inicio
    const scrollTo = t.closest("[data-scroll-to]");
    if (scrollTo) { const el = document.getElementById(scrollTo.getAttribute("data-scroll-to")); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    const heFilterGo = t.closest("[data-he-filter-go]");
    if (heFilterGo) { ui.heFilter = heFilterGo.getAttribute("data-he-filter-go"); ui.heTab = "resumen"; navigate("he"); return; }
    const heGoto = t.closest("[data-he-goto]");
    if (heGoto) {
      ui.selectedPatientId = heGoto.getAttribute("data-he-goto");
      ui.heTab = heGoto.getAttribute("data-he-goto-tab");
      // Un egresado no está en la lista de internados: se abre con el filtro que lo incluye.
      const target = state.patients.find((x) => x.id === ui.selectedPatientId);
      ui.heFilter = target && isActive(target) ? "activos" : "todos";
      navigate("he");
      return;
    }


    if (t.closest("[data-close-modal]") || t.closest("#modal-close") || t.id === "modal-backdrop") {
      closeModal();
      return;
    }

    const amendBtn = t.closest("[data-amend]");
    if (amendBtn) { openAmendModal(amendBtn.getAttribute("data-amend")); return; }

    const confirmAmendBtn = t.closest("[data-confirm-amend]");
    if (confirmAmendBtn) { confirmAmend(confirmAmendBtn.getAttribute("data-confirm-amend")); return; }

    const viewVersionBtn = t.closest("[data-view-version]");
    if (viewVersionBtn) { viewDraftVersion(viewVersionBtn.getAttribute("data-view-version")); return; }

    if (sheetClick(t)) return;
    if (["doc-dl-docx", "doc-dl-pdf", "doc-dl-xlsx"].includes(t.id)) { downloadDocument(t.id.replace("doc-dl-", "")); return; }

    if (t.id === "confirm-regen") {
      const run = ui.pendingRegen;
      ui.pendingRegen = null;
      closeModal();
      if (run) run();
      return;
    }

    // Modal confirm handlers
    if (t.id === "confirm-new-patient" || t.id === "confirm-new-patient-full") {
      const fullName = document.getElementById("np-name")?.value.trim();
      if (!fullName) { toast("Ingresá un nombre para el recién nacido."); return; }
      const newId = nextCorrelativeId();
      const optNum = (id) => { const raw = (document.getElementById(id)?.value || "").trim(); return raw === "" ? "" : Number(raw); };
      const newPt = DATA.createBlankPatient({
        id: newId,
        fullName,
        hc: (document.getElementById("np-hc")?.value || "").trim(),
        motherName: (document.getElementById("np-mother")?.value || "").trim(),
        sex: document.getElementById("np-sex")?.value || "",
        birthDate: document.getElementById("np-bdate")?.value || "",
        admitDate: document.getElementById("np-adate")?.value || "",
        sector: document.getElementById("np-sector")?.value || "",
        gaWeeks: optNum("np-gaw"),
        gaDays: optNum("np-gad"),
        birthWeight: optNum("np-wt")
      });
      newPt.admission.caseNumber = (document.getElementById("np-case")?.value || "").trim();
      state.patients.unshift(newPt);
      saveState();
      logAudit("Alta rápida de paciente", `${newId} (${fullName})`, `Nivel ${newPt.sector ? sectorName(newPt.sector) : "sin asignar"} · Estado: ingreso_incompleto`);
      closeModal();
      if (t.id === "confirm-new-patient") {
        toast(`${fullName} ingresado (${newId}). Podés seguir con el próximo.`);
        render();
        document.getElementById("np-name")?.focus();
        return;
      }
      toast(`Paciente ${newId} creado en Ingreso incompleto.`);
      navigate("ingreso", newId);
      return;
    }

  });

  // Administración: permisos por rol (se aplican al instante) y ayuda del rol en el alta de usuario.
  document.addEventListener("change", (e) => {
    const ph = e.target.closest && e.target.closest("[data-rec-photo]");
    if (ph && ui.recDraft) {
      const file = ph.files && ph.files[0];
      if (!file) return;
      if (!/^image\//.test(file.type)) { toast("Elegí una imagen."); return; }
      const at = Number(ph.getAttribute("data-rec-photo"));
      dropRecPhoto(at);
      recPhotos()[at] = { url: URL.createObjectURL(file), zoom: false };
      redrawReception();
      return;
    }
    const db = e.target.closest && e.target.closest("[data-db]");
    if (db) { ui.db[db.getAttribute("data-db")] = db.value; render(); const again = document.getElementById(db.id); (again?._ddBtn || again)?.focus({ preventScroll: true }); return; }
    if (e.target.id === "r28-state") { document.getElementById("r28-date-box").hidden = e.target.value !== "Fallecido"; return; }
    const rf = e.target.closest && e.target.closest("[data-rfield], [data-rextra]");
    if (rf && ui.recDraft) {
      const { vals, extra } = readReceptionForm();
      ui.recDraft.vals = Object.assign(ui.recDraft.vals, vals);
      ui.recDraft.extra = extra;
      const body = document.querySelector(".modal-body");
      const key = rf.getAttribute("data-rfield") || rf.getAttribute("data-rextra");
      const opensBranch = key === "destination" || key === "photoOrigin" || recFields().some((f) => f.showIf && f.showIf.key === key);
      if (body && opensBranch) {
        body.innerHTML = receptionFormHtml(ui.recDraft.vals, ui.recDraft.extra, ui.recDraft.source === "foto");
        enhanceSelects(body);
        const again = document.getElementById(rf.id);
        (again?._ddBtn || again)?.focus();
      }
      return;
    }
    const cb = e.target.closest && e.target.closest("[data-perm-role]");
    if (cb) {
      const role = roleOf(cb.getAttribute("data-perm-role"));
      const key = cb.getAttribute("data-perm-key");
      if (role.id === "jefatura" && key === "admin") return;
      role.permissions[key] = cb.checked;
      saveState();
      const label = DATA.PERMISSIONS.find((x) => x[0] === key)[1];
      logAudit("Cambio de permisos", role.label, `${label}: ${cb.checked ? "habilitado" : "quitado"}`);
      toast(`${role.label}: «${label}» ${cb.checked ? "habilitado" : "quitado"}.`);
      render();
      const again = document.querySelector(`[data-perm-role="${role.id}"][data-perm-key="${key}"]`);
      if (again) again.focus();
      return;
    }
    if (e.target.id === "us-role") {
      const help = document.getElementById("us-role-help");
      if (help) help.textContent = DATA.ROLE_INFO[e.target.value] || "";
    }
  });

  // Campos del editor de cronologías: los desplegables pueden abrir o cerrar otros campos.
  // Bloque de «Respiratorio» elegido a mano (docs/13 D25): es parte de la indicación, no de la ficha.
  document.addEventListener("change", (e) => {
    if (e.target.id === "ww-pick") {
      const other = e.target.value === "otro";
      document.getElementById("ww-other-wrap").hidden = !other;
      if (other) document.getElementById("ww-other").focus();
      return;
    }
    const sel = e.target.closest && e.target.closest("[data-ind-resp-block]");
    if (!sel) return;
    const p = activePatient();
    if (!p || p.admissionDraft.validated) return;
    const prev = p.admission.indicationRespBlock || "";
    if (prev === sel.value) return;
    const tname = (id) => (id ? (state.indicationTemplates.find((x) => x.id === id) || { name: id }).name : "Sin elegir (según la modalidad registrada)");
    p.admission.indicationRespBlock = sel.value;
    logAudit("Bloque respiratorio de las indicaciones", `${p.id} (${p.fullName})`, `${tname(prev)} → ${tname(sel.value)}`);
    saveState();
    toast(p.admissionDraft.text ? "Indicaciones cambiadas: regenerá el borrador para aplicarlas." : "Se aplica al generar el borrador.");
    render();
  });

  document.addEventListener("change", (e) => {
    const f = e.target.closest && e.target.closest("[data-tlf]");
    if (!f || !ui.tlEdit) return;
    const field = TL.TIMELINES[ui.tlEdit.kind].fields.find((x) => x.key === f.getAttribute("data-tlf"));
    ui.tlEdit.rec[field.key] = field.type === "number" ? (f.value === "" ? "" : Number(f.value)) : f.value;
    ui.tlEdit.error = "";
    if (field.type === "select" || field.type === "date") renderTimelineEditor(f.id);
  });
  document.addEventListener("input", (e) => {
    const f = e.target.closest && e.target.closest("[data-tlf]");
    if (!f || !ui.tlEdit || f.tagName === "SELECT") return;
    const field = TL.TIMELINES[ui.tlEdit.kind].fields.find((x) => x.key === f.getAttribute("data-tlf"));
    ui.tlEdit.rec[field.key] = field.type === "number" ? (f.value === "" ? "" : Number(f.value)) : f.value;
    // El aviso de catálogo / texto libre se actualiza en el lugar: redibujar el modal al salir del
    // campo se comería el primer clic en «Guardar».
    if (field.type === "dx") {
      const hint = document.getElementById(`${f.id}-hint`);
      if (hint) hint.textContent = dxHintText(f.value);
    }
  });

  // Static shell buttons
  document.getElementById("brand-btn").onclick = () => navigate("inicio");
  // El botón del perfil cierra la sesión simulada y vuelve a la pantalla de perfiles.
  document.getElementById("role-trigger").onclick = () => {
    logAudit("Cierre de sesión", activeRole().name, activeRole().roleLabel);
    setSession(false);
    closeModal();
    closeDrawer();
    render();
    window.scrollTo({ top: 0 });
  };
  document.getElementById("open-guide-btn").onclick = showGuideModal;
  document.getElementById("open-rail-btn").onclick = openDrawer;
  document.getElementById("close-rail-btn").onclick = closeDrawer;
  document.getElementById("drawer-scrim").onclick = closeDrawer;
  document.getElementById("reset-demo-btn").onclick = () => {
    state = prepareState(DATA.createSeedState());
    hydrateInitialDrafts();
    ui.selectedPatientId = state.patients[0].id;
    ui.activeBatch = null;
    ui.importStep = 1;
    saveState();
    toast(`Maqueta reiniciada: ${state.patients.length} pacientes ficticios.`);
    navigate("inicio");
  };

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal();
      closeDrawer();
    }
  });

  // Seed pre-generated drafts for Alma Rios so Epicrisis/Ingreso look rich out of the box
  function hydrateInitialDrafts() {
    let changed = false;
    for (const p of state.patients) {
      if (p.admissionDraft.validated && !p.admissionDraft.text) {
        p.admissionDraft.text = ENG.generateAdmissionDraft(p, state.indicationTemplates);
        p.admissionDraft.generatedText = p.admissionDraft.text;
        p.admissionDraft.snapshot = ENG.admissionSnapshot(p);
        changed = true;
      }
      if (p.epicrisisDraft.validated && !p.epicrisisDraft.text) {
        p.epicrisisDraft.text = ENG.generateEpicrisisDraft(p);
        p.epicrisisDraft.generatedText = p.epicrisisDraft.text;
        p.epicrisisDraft.snapshot = ENG.epicrisisSnapshot(p);
        changed = true;
      }
    }
    if (window.NEOSALUD_COHORT.demoIndications(state.patients)) changed = true;
    if (changed) saveState();
  }
  hydrateInitialDrafts();

  render();
})();
