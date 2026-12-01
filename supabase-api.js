// ============================================================================
// CONECTOR SUPABASE + GOOGLE OAUTH + IMPORTADOR JSON (supabase-api.js)
// E.E.S.T. N° 2 "Pbro. Dr. Manuel de San Ginés" — San Fernando
// Reemplaza transparentemente el backend de Apps Script por PostgreSQL/Supabase
// ============================================================================

const SUPABASE_URL = "https://mhfmvswpaxgewmuukjdk.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ORAHpoqf7Q738j-rA0qOlg_H2_DqXTf";
const APP_REDIRECT_URL = "https://eest2intranet-byte.github.io/gestioneest2/";
const ADMIN_SEED_EMAIL = "eest2intranet@gmail.com";
const GOOGLE_CLIENT_ID = "1032031313044-m186ldtisukoabir5auocb7dtbailr8s.apps.googleusercontent.com";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const SB_MESES = [
  "Marzo", "Abril", "Mayo", "Junio", "Julio",
  "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];
const SB_MESES_COLS = [
  "marzo", "abril", "mayo", "junio", "julio",
  "agosto", "septiembre", "octubre", "noviembre", "diciembre"
];
const SB_SUB_COLS = ["val1", "cal1", "val2", "cal2", "int1", "int_dic", "int_feb", "final"];
const SB_ROLES_ACCESO_TOTAL = ["ADMIN", "DIRECTIVO", "SECRETARIA", "JEFE_PR", "EOE"];

// Mapas en memoria del curso activo para traducir filaHoja <-> UUID de Postgres
let sbContexto = {
  cicloActual: "2026",
  estadoCicloActual: "ACTIVO",
  cursoId: null,
  cursoNombre: "",
  perfil: null,
  filaAEstId: {},      // { 3: "uuid-est", ... }
  estIdAFila: {},      // { "uuid-est": 3, ... }
  estIdObj: {},        // { "uuid-est": row }
  materias: []         // [{ id, indice, nombre, columnaInicio, anchoCols, ... }]
};

function sbNorm(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();
}

function sbLimpiarDni(s) {
  return String(s || "").replace(/\D+/g, "").trim();
}

function sbClaveMat(s) {
  return sbNorm(String(s || "").replace(/^Materia\s*\d+\s*:\s*/i, "").replace(/^Taller\s*:\s*/i, ""))
    .replace(/[^A-Z0-9]/g, "");
}

function sbEsSubTallerCB(nom) {
  const n = String(nom || "").toLowerCase();
  return n.includes("procedimientos t") || n.includes("lenguajes tecnol") || n.includes("lenguaje tecnol") || n.includes("sistemas tecnol");
}

function sbEsResumenTallerCB(nom) {
  const n = String(nom || "").toLowerCase();
  return n === "taller" || n.includes("taller (calif") || n.includes("taller (promedio") || n.includes("taller general");
}

function sbEsCursoCB(nom) {
  return /^(1|2|3)(ro|do|er|°|\b|_)/i.test(String(nom || "").trim().toLowerCase());
}

function sbInferirMetaDefault(nom) {
  const m = String(nom || "").trim().match(/^([1-7])/);
  const anio = m ? parseInt(m[1], 10) : 0;
  const esCB = anio >= 1 && anio <= 3;
  return {
    curso: String(nom || "").trim(),
    ciclo: esCB ? "CICLO_BASICO" : (anio >= 4 ? "CICLO_SUPERIOR" : "SIN_CLASIFICAR"),
    anio: anio,
    modalidad: esCB ? "CICLO_BASICO" : "SIN_CLASIFICAR",
    grupoTaller1: "",
    grupoTaller2: ""
  };
}

// Coincidencia inteligente Apellido + Inicial (no excluyente)
const SB_PREPS = { DE: true, DEL: true, LA: true, LAS: true, LOS: true, DI: true, DA: true, SAN: true, VAN: true, VON: true };
const SB_NOISE = { PROF: true, PROFA: true, SUPL: true, SUPLENTE: true, TIT: true, TITULAR: true, PROV: true, PROVISIONAL: true, ING: true, LIC: true, DR: true, DRA: true, SR: true, SRA: true, PR: true, PRECEPTOR: true, PRECEPTORA: true };

function sbExtraerIdentidad(nombreCompleto) {
  const raw = sbNorm(nombreCompleto);
  if (!raw) return null;
  let apToks = [], nomToks = [];
  if (raw.includes(",")) {
    const p = raw.split(",");
    apToks = p[0].replace(/[^A-Z0-9\s]/g, " ").split(/\s+/).filter(t => t && !SB_NOISE[t]);
    nomToks = p.slice(1).join(" ").replace(/[^A-Z0-9\s]/g, " ").split(/\s+/).filter(t => t && !SB_NOISE[t]);
  } else {
    const toks = raw.replace(/[^A-Z0-9\s]/g, " ").split(/\s+/).filter(t => t && !SB_NOISE[t]);
    if (!toks.length) return null;
    let i = 0;
    while (i < toks.length && SB_PREPS[toks[i]]) { apToks.push(toks[i]); i++; }
    if (i < toks.length) { apToks.push(toks[i]); i++; }
    nomToks = toks.slice(i);
  }
  const apCore = apToks.length ? apToks[apToks.length - 1] : "";
  const apFull = apToks.join(" ");
  const nomIniciales = nomToks.filter(t => t.length >= 1).map(t => t.charAt(0));
  // Si viene sin coma en formato Google "NOMBRE1 [NOMBRE2] APELLIDO" (ej. ESTEBAN DARIO NAVARRO),
  // también probar el último token como apellido y el primero como nombre principal.
  let sinComaAlt = null;
  if (!raw.includes(",") && nomToks.length >= 1) {
    const ultimo = nomToks[nomToks.length - 1];
    if (ultimo && ultimo.length >= 3) {
      sinComaAlt = { ap: ultimo, nom: [apToks[0], ...nomToks.slice(0, -1)], ini: [apToks[0].charAt(0)] };
    }
  }
  return { apCore, apFull, nomToks, nomIniciales, sinComaAlt };
}

function sbCoincideSeg(seg, apCore, apFull, nomToks, nomIniciales) {
  if (!apCore || apCore.length < 3) return false;
  const toks = seg.replace(/[^A-Z0-9\s]/g, " ").split(/\s+/).filter(t => t && !SB_NOISE[t]);
  if (!toks.length) return false;
  const apWords = apFull.split(" ").filter(Boolean);
  let matchIdx = -1, apLen = 1;
  if (apWords.length > 1) {
    for (let i = 0; i <= toks.length - apWords.length; i++) {
      if (apWords.every((w, j) => toks[i + j] === w)) { matchIdx = i; apLen = apWords.length; break; }
    }
  }
  if (matchIdx === -1) {
    matchIdx = toks.indexOf(apCore);
    if (matchIdx === -1) return false;
    apLen = 1;
  }
  const resto = toks.filter((t, idx) => !(idx >= matchIdx && idx < matchIdx + apLen) && !SB_PREPS[t]);
  if (!resto.length || !nomIniciales || !nomIniciales.length) return true;
  return resto.some(rt => {
    if (rt.length === 1) return nomIniciales.includes(rt);
    return (nomToks || []).some(nt => nt === rt || nt.startsWith(rt) || rt.startsWith(nt));
  });
}

function sbCoincidePersonaCelda(nombreUsuario, celdaHorario) {
  const ident = sbExtraerIdentidad(nombreUsuario);
  if (!ident) return false;
  let s = sbNorm(celdaHorario);
  if (!s || /^[_\-.\s]+$/.test(s)) return false;
  s = s.replace(/\(\s*(?:GR\.?|GRUPO)?\s*[A-Z0-9]{1,2}\s*\)/g, " ");
  const segs = s.split(/[\/;|]/).map(x => x.trim()).filter(Boolean);
  return segs.some(seg =>
    sbCoincideSeg(seg, ident.apCore, ident.apFull, ident.nomToks, ident.nomIniciales) ||
    (ident.sinComaAlt && sbCoincideSeg(seg, ident.sinComaAlt.ap, ident.sinComaAlt.ap, ident.sinComaAlt.nom, ident.sinComaAlt.ini))
  );
}

// ============================================================================
// GOOGLE OAUTH + ONBOARDING (PERSONAL @abc.gob.ar Y FAMILIAS CON DOBLE CANDADO)
// ============================================================================

let _gisInicializado = false;

function volverABienvenidaGoogle() {
  const stepG = document.getElementById("loginStepGoogleConfirm");
  const stepW = document.getElementById("loginStepWelcome");
  const errG = document.getElementById("googleStepError");
  if (errG) errG.style.display = "none";
  if (stepG) stepG.style.display = "none";
  if (stepW) stepW.style.display = "block";
}

async function iniciarLoginConGoogleOAuthFallback() {
  const modo = localStorage.getItem("eest2_login_intent") || "PERSONAL";
  localStorage.setItem("eest2_login_intent", modo);
  const { error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: APP_REDIRECT_URL,
      queryParams: {
        prompt: "select_account"
      }
    }
  });
  if (error) {
    mostrarPantallaLogin("Error al iniciar con Google: " + error.message);
  }
}

async function sbManejarGoogleIdToken(response) {
  const cont = document.getElementById("googleBtnRenderContainer");
  const errG = document.getElementById("googleStepError");
  if (errG) errG.style.display = "none";
  if (!response || !response.credential) {
    if (errG) {
      errG.textContent = "No se recibió la credencial de Google. Intentá nuevamente.";
      errG.style.display = "block";
    }
    return;
  }

  try {
    if (cont) {
      cont.innerHTML = `<div style="font-size:12.5px; font-weight:700; color:var(--primary); padding:10px;">⏳ Verificando cuenta de Google...</div>`;
    }
    const { error } = await sb.auth.signInWithIdToken({
      provider: "google",
      token: response.credential
    });
    if (error) throw error;

    const stepG = document.getElementById("loginStepGoogleConfirm");
    if (stepG) stepG.style.display = "none";
    sbVerificandoSesion = false;
    await sbVerificarSesionInicial();
  } catch (err) {
    if (errG) {
      errG.textContent = "No se pudo validar el ingreso con Google: " + (err.message || err);
      errG.style.display = "block";
    }
    renderizarBotonOficialGoogle();
  }
}

function renderizarBotonOficialGoogle() {
  const cont = document.getElementById("googleBtnRenderContainer");
  if (!cont) return;

  if (!window.google || !window.google.accounts || !window.google.accounts.id) {
    cont.innerHTML = `<div style="font-size:12px; color:#64748b;">Cargando botón oficial de Google...</div>`;
    return false;
  }

  if (!_gisInicializado) {
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: sbManejarGoogleIdToken,
      ux_mode: "popup",
      auto_select: false,
      use_fedcm_for_prompt: false,
      context: "signin"
    });
    _gisInicializado = true;
  }

  cont.innerHTML = "";
  const esOscuro = document.documentElement.getAttribute("data-theme") === "dark";
  const ancho = Math.min(320, Math.max(240, (cont.clientWidth || 300) - 8));
  window.google.accounts.id.renderButton(cont, {
    type: "standard",
    theme: esOscuro ? "filled_black" : "outline",
    size: "large",
    text: "continue_with",
    shape: "pill",
    locale: "es",
    width: ancho
  });
  return true;
}

function sbEsIOS() {
  const ua = navigator.userAgent || "";
  return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function sbEsIOSStandalone() {
  return sbEsIOS() && (window.navigator.standalone === true || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches));
}

async function iniciarLoginConGoogle(modo) {
  localStorage.setItem("eest2_login_intent", modo);

  // En iPhone/iPad instalado en Pantalla de Inicio (WebKit standalone), los popups de GIS se bloquean:
  // usar OAuth redirect directo garantiza inicio de sesión 100% funcional en iOS.
  if (sbEsIOSStandalone()) {
    return iniciarLoginConGoogleOAuthFallback();
  }

  const stepW = document.getElementById("loginStepWelcome");
  const stepG = document.getElementById("loginStepGoogleConfirm");
  const pill = document.getElementById("googleStepModePill");
  const hint = document.getElementById("googleStepHintBox");
  const errG = document.getElementById("googleStepError");

  if (!stepG) {
    return iniciarLoginConGoogleOAuthFallback();
  }

  if (errG) errG.style.display = "none";
  if (stepW) stepW.style.display = "none";
  stepG.style.display = "block";

  if (modo === "FAMILIA") {
    if (pill) {
      pill.textContent = "👨‍👩‍👧 Portal de Familias";
      pill.className = "login-mode-pill mode-familia";
    }
    if (hint) {
      hint.innerHTML = "Tocá el botón de Google y elegí tu <b>correo personal (ej. Gmail)</b> para acceder al legajo de tu hijo/a.";
      hint.style.background = "#f0fdf4";
      hint.style.borderColor = "#86efac";
      hint.style.color = "#166534";
    }
  } else {
    if (pill) {
      pill.textContent = "🏫 Personal de la Escuela";
      pill.className = "login-mode-pill mode-personal";
    }
    if (hint) {
      hint.innerHTML = "Tocá el botón de Google y elegí tu <b>cuenta institucional @abc.gob.ar</b> para ingresar.";
      hint.style.background = "#eff6ff";
      hint.style.borderColor = "#bfdbfe";
      hint.style.color = "#1e3a8a";
    }
  }

  if (!renderizarBotonOficialGoogle()) {
    let intentos = 0;
    const t = setInterval(() => {
      intentos++;
      if (renderizarBotonOficialGoogle()) {
        clearInterval(t);
      } else if (intentos >= 15) {
        clearInterval(t);
        iniciarLoginConGoogleOAuthFallback();
      }
    }, 200);
  }
}

let sbVerificandoSesion = false;

async function sbVerificarSesionInicial() {
  if (sbVerificandoSesion) return;
  sbVerificandoSesion = true;
  try {
    const { data: { session }, error } = await sb.auth.getSession();
    if (error || !session) {
      ocultarPantallaCargaInicial();
      mostrarPantallaLogin("");
      return;
    }

    // Limpiar hash/parámetros de OAuth en la URL para evitar re-disparos
    if (window.location.hash.includes("access_token") || window.location.search.includes("code=")) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    const user = session.user;
    const email = String(user.email || "").toLowerCase().trim();
    const intent = localStorage.getItem("eest2_login_intent") || "";
    const esAbc = /^[a-z0-9._%+-]+@abc\.gob\.ar$/i.test(email);
    const esAdminSeed = (email === ADMIN_SEED_EMAIL);

    // Buscar perfil existente
    const { data: perfil, error: errPerfil } = await sb
      .from("perfiles_usuarios")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (errPerfil) {
      ocultarPantallaCargaInicial();
      mostrarPantallaLogin("Error al leer tu perfil de usuario: " + errPerfil.message);
      return;
    }

    if (perfil) {
      if (!perfil.activo) {
        try {
    if (window.google && window.google.accounts && window.google.accounts.id) {
      window.google.accounts.id.disableAutoSelect();
    }
  } catch (e) {}
  await sb.auth.signOut();
        ocultarPantallaCargaInicial();
        mostrarPantallaLogin("Tu cuenta se encuentra deshabilitada. Consultá con el Equipo Directivo.");
        return;
      }

      // Si una cuenta personal @abc.gob.ar intenta entrar por la puerta de Familias (sin ser familia), avisar
      if (intent === "FAMILIA" && esAbc && perfil.rol !== "FAMILIA") {
        await sb.auth.signOut();
        localStorage.removeItem("eest2_login_intent");
        ocultarPantallaCargaInicial();
        mostrarPantallaLogin("Las cuentas @abc.gob.ar son exclusivas de Personal Escolar. Para el Portal de Familias ingresá con un correo personal.");
        return;
      }

      sbContexto.perfil = perfil;
      sesionAuth.usuario = perfil.email;
      sesionAuth.token = session.access_token;

      if (perfil.rol === "FAMILIA") {
        try { await sb.rpc("sincronizar_datos_familia_login"); } catch (e) {}
      }

      // Cerrar todas las pantallas de login/onboarding y entrar a la interfaz
      const onbP = document.getElementById("loginStepOnboardPersonal");
      const onbF = document.getElementById("loginStepOnboardFamilia");
      const stepG = document.getElementById("loginStepGoogleConfirm");
      if (onbP) onbP.style.display = "none";
      if (onbF) onbF.style.display = "none";
      if (stepG) stepG.style.display = "none";
      document.getElementById("loginOverlayScreen").classList.remove("open");
      ocultarPantallaCargaInicial();

      const ultimoCurso = localStorage.getItem("eest2_ultimo_curso") || "";
      await cargarDatosDesdeSheet(ultimoCurso, false);
      return;
    }

    // Usuario autenticado con Google pero SIN perfil todavía
    // Si es @abc.gob.ar, verificar primero si Dirección/Secretaría ya lo cargó en nomina_personal
    if (esAbc) {
      try {
        const { data: resNom } = await sb.rpc("activar_desde_nomina_si_existe");
        if (resNom && resNom.encontrado) {
          mostrarToast(`✅ Bienvenido/a ${resNom.nombre}. Cuenta activada desde la nómina escolar.`, 4000);
          sbVerificandoSesion = false;
          return await sbVerificarSesionInicial();
        }
      } catch (e) {}
    }

    ocultarPantallaCargaInicial();
    if (intent === "PERSONAL" && !esAbc && !esAdminSeed) {
      await sb.auth.signOut();
      mostrarPantallaLogin(`El correo "${email}" no pertenece a @abc.gob.ar. Para ingresar como Personal Escolar debés usar tu cuenta institucional @abc.gob.ar.`);
      return;
    }
    if (intent === "FAMILIA" && esAbc) {
      await sb.auth.signOut();
      mostrarPantallaLogin("El Portal de Familias no admite cuentas @abc.gob.ar. Ingresá con tu correo personal (ej. Gmail).");
      return;
    }

    document.getElementById("loginOverlayScreen").classList.add("open");
    document.getElementById("loginStepWelcome").style.display = "none";
    const sf = document.getElementById("loginStepForm");
    if (sf) sf.style.display = "none";

    if (esAbc || esAdminSeed) {
      mostrarOnboardingPersonalGoogle(email, user.user_metadata || {}, esAdminSeed);
    } else {
      mostrarOnboardingFamiliaGoogle(email, user.user_metadata?.full_name || "");
    }
  } finally {
    sbVerificandoSesion = false;
  }
}

function sbExtraerApellidoYPrimerNombreGoogle(meta) {
  if (!meta) return { apellido: "", nombre: "" };
  const fam = String(meta.family_name || "").trim().toUpperCase();
  const giv = String(meta.given_name || "").trim().toUpperCase();
  if (fam && giv) {
    return { apellido: fam, nombre: giv.split(/\s+/)[0] || "" };
  }
  const full = String(meta.full_name || meta.name || "").trim().toUpperCase();
  if (!full) return { apellido: "", nombre: "" };
  if (full.includes(",")) {
    const p = full.split(",");
    return { apellido: p[0].trim(), nombre: (p[1] || "").trim().split(/\s+/)[0] || "" };
  }
  const toks = full.split(/\s+/).filter(Boolean);
  if (toks.length === 1) return { apellido: toks[0], nombre: "" };
  return { apellido: toks[toks.length - 1], nombre: toks[0] };
}

function mostrarOnboardingPersonalGoogle(email, userMeta, esAdminSeed) {
  const box = document.getElementById("loginStepOnboardPersonal");
  const boxFam = document.getElementById("loginStepOnboardFamilia");
  if (boxFam) boxFam.style.display = "none";
  if (!box) return;
  box.style.display = "block";
  document.getElementById("onbPerEmail").textContent = email;
  const parsed = sbExtraerApellidoYPrimerNombreGoogle(userMeta);
  const inpAp = document.getElementById("onbPerApellido");
  const inpNom = document.getElementById("onbPerNombre");
  if (inpAp) inpAp.value = parsed.apellido;
  if (inpNom) inpNom.value = parsed.nombre;
  const grpCod1 = document.getElementById("onbPerCod1");
  if (grpCod1) {
    grpCod1.placeholder = esAdminSeed ? "(Opcional para Admin inicial)" : "Ej: DOC-EEST2 o PR-EEST2";
  }
  document.getElementById("onbPerError").style.display = "none";
}

function mostrarOnboardingFamiliaGoogle(email, nombreSugerido) {
  const box = document.getElementById("loginStepOnboardFamilia");
  const boxPer = document.getElementById("loginStepOnboardPersonal");
  if (boxPer) boxPer.style.display = "none";
  if (!box) return;
  box.style.display = "block";
  document.getElementById("onbFamEmail").textContent = email;
  document.getElementById("onbFamAdulto").value = String(nombreSugerido || "").toUpperCase();
  document.getElementById("onbFamError").style.display = "none";
}

async function confirmarOnboardingPersonalGoogle() {
  const errEl = document.getElementById("onbPerError");
  errEl.style.display = "none";
  const dni = document.getElementById("onbPerDni").value.trim();
  const apVal = (document.getElementById("onbPerApellido")?.value || "").trim().toUpperCase();
  const nomVal = (document.getElementById("onbPerNombre")?.value || "").trim().toUpperCase().split(/\s+/)[0] || "";
  const nombre = apVal ? (nomVal ? `${apVal}, ${nomVal}` : apVal) : nomVal;
  const cod1 = document.getElementById("onbPerCod1").value.trim();
  const cod2 = document.getElementById("onbPerCod2").value.trim();

  const btn = document.getElementById("btnConfirmarOnbPer");
  try {
    btn.disabled = true;
    btn.textContent = "⏳ Activando cuenta...";
    const { data, error } = await sb.rpc("registrar_personal_abc", {
      p_dni: dni,
      p_nombre: nombre,
      p_codigo_1: cod1,
      p_codigo_2: cod2
    });
    if (error) throw error;
    localStorage.setItem("eest2_login_intent", "PERSONAL");
    mostrarToast("✅ Cuenta institucional activada. Ingresando...");
    sbVerificandoSesion = false;
    await sbVerificarSesionInicial();
  } catch (err) {
    errEl.textContent = err.message || "Error al activar cuenta.";
    errEl.style.display = "block";
  } finally {
    btn.disabled = false;
    btn.textContent = "✅ Activar mi Cuenta Institucional";
  }
}

async function confirmarOnboardingFamiliaGoogle() {
  const errEl = document.getElementById("onbFamError");
  errEl.style.display = "none";
  const dni = document.getElementById("onbFamDni").value.trim();
  const apellido = document.getElementById("onbFamApellido").value.trim();
  const adulto = document.getElementById("onbFamAdulto").value.trim();
  const tel = document.getElementById("onbFamTel").value.trim();

  const btn = document.getElementById("btnConfirmarOnbFam");
  try {
    btn.disabled = true;
    btn.textContent = "⏳ Verificando estudiante...";
    const { data, error } = await sb.rpc("vincular_estudiante_familia", {
      p_dni_estudiante: dni,
      p_apellido_estudiante: apellido,
      p_adulto_responsable: adulto,
      p_telefono: tel
    });
    if (error) throw error;
    localStorage.setItem("eest2_login_intent", "FAMILIA");
    mostrarToast(`✅ Vinculado a ${data.nombre} (${data.curso}). Ingresando...`, 4000);
    sbVerificandoSesion = false;
    await sbVerificarSesionInicial();
  } catch (err) {
    errEl.textContent = err.message || "No se pudo vincular el estudiante.";
    errEl.style.display = "block";
  } finally {
    btn.disabled = false;
    btn.textContent = "✅ Vincular e Ingresar al Portal";
  }
}

async function vincularOtroHijoFamiliaPrompt() {
  const dni = prompt("Ingresá el DNI del otro estudiante (sin puntos):");
  if (!dni) return;
  const apellido = prompt("Ingresá el Apellido del estudiante (doble verificación):");
  if (!apellido) return;
  try {
    mostrarToast("⏳ Verificando y vinculando...");
    const { data, error } = await sb.rpc("vincular_estudiante_familia", {
      p_dni_estudiante: dni,
      p_apellido_estudiante: apellido,
      p_adulto_responsable: "",
      p_telefono: ""
    });
    if (error) throw error;
    mostrarToast(`✅ Vinculado a ${data.nombre} (${data.curso})`, 4000);
    await cargarDatosDesdeSheet(data.curso, false);
  } catch (err) {
    mostrarToast("⚠️ " + err.message, 4500);
  }
}

async function cancelarOnboardingGoogle() {
  await sb.auth.signOut();
  localStorage.removeItem("eest2_login_intent");
  document.getElementById("loginStepOnboardPersonal").style.display = "none";
  document.getElementById("loginStepOnboardFamilia").style.display = "none";
  mostrarPantallaLogin("");
}

// Sobrescribir cierre de sesión para usar Supabase Auth
window.cerrarSesionActual = async function() {
  if (!confirm("¿Querés cerrar tu sesión actual?")) return;
  if (typeof resetearEstadoGuiaSesion === "function") resetearEstadoGuiaSesion();
  try {
    if (window.google && window.google.accounts && window.google.accounts.id) {
      window.google.accounts.id.disableAutoSelect();
    }
  } catch (e) {}
  await sb.auth.signOut();
  sbContexto.perfil = null;
  sesionAuth = { usuario: "", token: "" };
  localStorage.removeItem("eest2_login_intent");
  ["contenedorFichaAlumno", "contenedorVistaHome", "listaAsistenciaContainer", "contenedorTarjetasMateria", "contenedorTablaCompleta"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = "";
  });
  mostrarPantallaLogin("");
};

// ============================================================================
// CARGA DE DATOS DEL CURSO (EQUIVALENTE EXACTO A obtenerDatosCurso DE GS)
// ============================================================================

async function sbRegistrarAuditoria(accion, curso, detalle) {
  try {
    const p = sbContexto.perfil;
    await sb.from("auditoria").insert({
      user_id: p?.id || null,
      usuario: p?.dni || p?.email || "",
      rol: p?.rol || "",
      accion: accion,
      ciclo: sbContexto.cicloActual || "",
      curso: curso || "",
      detalle: String(detalle || "").slice(0, 200)
    });
  } catch (e) {}
}

function sbRolesDePerfil(p) {
  if (!p) return [];
  const arr = [String(p.rol || "").toUpperCase()];
  if (p.rol_secundario && p.rol_secundario !== p.rol) arr.push(String(p.rol_secundario).toUpperCase());
  return arr;
}

async function sbObtenerDatosCurso(nombreCursoReq, cicloReq) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error("Sesión expirada. Volvé a ingresar.");

  const { data: perfil, error: errP } = await sb
    .from("perfiles_usuarios")
    .select("*")
    .eq("id", session.user.id)
    .single();
  if (errP || !perfil) throw new Error("Perfil no encontrado.");
  sbContexto.perfil = perfil;

  const roles = sbRolesDePerfil(perfil);
  const esFam = perfil.rol === "FAMILIA";
  const esAdmin = roles.includes("ADMIN") || roles.includes("DIRECTIVO");
  const tieneTotal = roles.some(r => SB_ROLES_ACCESO_TOTAL.includes(r)) || (perfil.cursos_permitidos || []).includes("TODOS");

  // 1. Ciclos lectivos
  const { data: ciclos } = await sb.from("ciclos_lectivos").select("*").order("ciclo", { ascending: true });
  const ciclosLista = (ciclos || []).map(c => ({
    ciclo: c.ciclo,
    etiqueta: c.etiqueta,
    estado: c.estado,
    fechaCreacion: c.fecha_creacion ? new Date(c.fecha_creacion).toLocaleDateString("es-AR") : ""
  }));

  let cicloElegido = ciclosLista.find(c => c.ciclo === String(cicloReq || ""))
    || ciclosLista.find(c => c.estado === "ACTIVO")
    || ciclosLista[ciclosLista.length - 1]
    || { ciclo: "2026", estado: "ACTIVO" };

  sbContexto.cicloActual = cicloElegido.ciclo;
  sbContexto.estadoCicloActual = cicloElegido.estado;

  // 2. Cursos del ciclo (columnas mínimas para FAMILIA)
  const colsCursos = esFam
    ? "id,ciclo,nombre,ciclo_nivel,anio,modalidad,es_ciclo_basico"
    : "*";
  const { data: todosCursosRows } = await sb
    .from("cursos")
    .select(colsCursos)
    .eq("ciclo", cicloElegido.ciclo)
    .order("nombre", { ascending: true });

  const todosCursos = todosCursosRows || [];
  // Todo el personal puede consultar todos los cursos de la escuela (editando solo en sus cursos/materias asignadas).
  // Las familias solo ven los cursos de sus hijos vinculados (filtrado por RLS).
  const cursosVisiblesRows = todosCursos;

  const cursosNombres = cursosVisiblesRows.map(c => c.nombre);
  const cursosTotalesNombres = todosCursos.map(c => c.nombre);
  const metadatosCursos = {};
  todosCursos.forEach(c => {
    metadatosCursos[c.nombre] = {
      curso: c.nombre,
      ciclo: c.ciclo_nivel || "SIN_CLASIFICAR",
      anio: c.anio || 0,
      modalidad: c.modalidad || "SIN_CLASIFICAR",
      grupoTaller1: c.grupo_taller_1 || "",
      grupoTaller2: c.grupo_taller_2 || ""
    };
  });

  // Usuarios y códigos solo para Admin/Directivo
  let usuariosSistema = [];
  let codigosAcceso = [];
  if (esAdmin) {
    const [resU, resC] = await Promise.all([
      sb.from("perfiles_usuarios").select("*").order("nombre", { ascending: true }),
      sb.from("codigos_acceso").select("*").order("rol", { ascending: true })
    ]);
    usuariosSistema = (resU.data || []).map(u => ({
      id: u.id,
      usuario: u.dni || u.email,
      claveEncriptada: true,
      nombre: u.nombre,
      rol: u.rol,
      rolSecundario: u.rol_secundario || "",
      emailAbc: u.email,
      cursosPermitidos: (u.cursos_permitidos || []).join(", "),
      materiasDocente: u.materias_docente || [],
      activo: u.activo
    }));
    codigosAcceso = resC.data || [];
  }

  const infoUsuarioActual = {
    id: perfil.id,
    usuario: perfil.dni || perfil.email,
    nombre: perfil.nombre,
    rol: perfil.rol,
    rolSecundario: perfil.rol_secundario || "",
    roles: roles,
    emailAbc: perfil.email,
    accesoTotal: tieneTotal,
    cursosPermitidos: perfil.cursos_permitidos || [],
    areasPreceptor: perfil.areas_preceptor || {},
    materiasDocente: perfil.materias_docente || [],
    dniEstudiante: esFam ? perfil.dni : "",
    alumnoAsignado: ""
  };

  if (cursosVisiblesRows.length === 0) {
    sbContexto.cursoId = null;
    sbContexto.cursoNombre = "";
    return {
      cicloActual: cicloElegido.ciclo,
      estadoCicloActual: cicloElegido.estado,
      ciclosLectivos: ciclosLista,
      cursoActual: "",
      cursos: [],
      cursosTotales: cursosTotalesNombres,
      metadatosCursos,
      usuarioActual: infoUsuarioActual,
      usuariosSistema,
      codigosAcceso,
      esCicloBasico: false,
      materias: [],
      estudiantes: [],
      columnasInasistencias: null,
      historialAsistencias: [],
      horarioParte: { preceptores: {}, bloques: [] },
      notificacionesCurso: [],
      actasCurso: [],
      pendientesCurso: []
    };
  }

  const cursoObj = cursosVisiblesRows.find(c => c.nombre === nombreCursoReq) || cursosVisiblesRows[0];
  sbContexto.cursoId = cursoObj.id;
  sbContexto.cursoNombre = cursoObj.nombre;

  // 3. Cargar en paralelo todas las tablas del curso elegido (velocidad < 150ms!)
  //    Para FAMILIA, los partes se consultan vía RPC sanitizado en el servidor (cero datos de terceros).
  const colsHorarios = esFam
    ? "id,dia,horario,turno,grupo,materia,modalidad,es_taller,orden_bloque"
    : "id,dia,horario,turno,grupo,materia,profesor,modalidad,es_taller,orden_bloque";
  const colsEstudiantes = esFam
    ? "id,orden,nombre,grupo,estado,dni,domicilio,adulto_responsable,email_familia,telefono_familia,telefono_familia_2,datos_familia_verificados,datos_familia_verificados_en"
    : "*";

  const [resMats, resEsts, resHors, resPartes, resNotifs, resActas] = await Promise.all([
    sb.from("materias").select("id,indice,nombre,es_sub_taller_cb,es_resumen_taller_cb").eq("curso_id", cursoObj.id).order("indice", { ascending: true }),
    sb.from("estudiantes").select(colsEstudiantes).eq("curso_id", cursoObj.id).order("orden", { ascending: true }),
    sb.from("horarios_parte").select(colsHorarios).eq("curso_id", cursoObj.id).order("orden_bloque", { ascending: true }),
    esFam
      ? sb.rpc("obtener_partes_familia_seguro", { p_curso_id: cursoObj.id }).then(r => ({ data: Array.isArray(r.data) ? r.data : [] }))
      : sb.from("asistencias_partes").select("*").eq("curso_id", cursoObj.id).order("created_at", { ascending: false }).limit(220),
    sb.from("notificaciones").select("id,created_at,orden_alumno,nombre_alumno,dni_alumno,tipo,asunto,mensaje,fecha_citacion,hora_citacion,estado_lectura,fecha_lectura,emitido_por").eq("curso_id", cursoObj.id).order("created_at", { ascending: false }).limit(150),
    esFam ? Promise.resolve({ data: [] }) : sb.from("actas").select("*").eq("curso_id", cursoObj.id).order("created_at", { ascending: false }).limit(100)
  ]);

  const matsRows = resMats.data || [];
  const estsRows = resEsts.data || [];
  const estIds = estsRows.map(e => e.id);

  // Calificaciones, Asistencia mensual y Materias pendientes filtradas SOLO para los estudiantes cargados
  let calsRows = [];
  let asistMensRows = [];
  let pendRows = [];
  if (estIds.length > 0) {
    const dnisCurso = [...new Set(estsRows.map(e => sbLimpiarDni(e.dni)).filter(Boolean))];
    const nomsCurso = [...new Set(estsRows.map(e => String(e.nombre || "").trim()).filter(Boolean))];
    const pendPromise = (dnisCurso.length > 0 || nomsCurso.length > 0)
      ? (() => {
          const filtros = [];
          if (dnisCurso.length > 0) filtros.push(`dni_alumno.in.(${dnisCurso.map(d => `"${d}"`).join(",")})`);
          if (nomsCurso.length > 0) filtros.push(`nombre_alumno.in.(${nomsCurso.map(n => `"${n.replace(/"/g, "")}"`).join(",")})`);
          return sb.from("materias_pendientes")
            .select("id,dni_alumno,nombre_alumno,curso_actual,anio_origen,materia,area,condicion,estado,nota_acreditacion,instancia_fecha,observaciones,cargado_por")
            .or(filtros.join(","))
            .order("created_at", { ascending: false });
        })()
      : Promise.resolve({ data: [] });

    const [rC, rAM, rP] = await Promise.all([
      sb.from("calificaciones").select("estudiante_id,materia_id,val1,cal1,val2,cal2,int1,int_dic,int_feb,final").in("estudiante_id", estIds),
      sb.from("asistencias_mensual").select("estudiante_id,marzo,abril,mayo,junio,julio,agosto,septiembre,octubre,noviembre,diciembre").in("estudiante_id", estIds),
      pendPromise
    ]);
    calsRows = rC.data || [];
    asistMensRows = rAM.data || [];
    pendRows = rP.data || [];
  }

  // Armar estructura de materias (8 columnas virtuales por materia)
  const matIdAIndice = {};
  const materias = matsRows.map((m, idx) => {
    const indice = (m.indice !== undefined && m.indice !== null) ? m.indice : idx;
    matIdAIndice[m.id] = indice;
    return {
      id: m.id,
      indice: indice,
      nombre: m.nombre,
      columnaInicio: 5 + idx * 8,
      anchoCols: 8,
      esSubTallerCB: Boolean(m.es_sub_taller_cb || sbEsSubTallerCB(m.nombre)),
      esResumenTallerCB: Boolean(m.es_resumen_taller_cb || sbEsResumenTallerCB(m.nombre))
    };
  });
  sbContexto.materias = materias;

  // Mapear calificaciones por estudiante_id -> indiceMateria
  const mapaCals = {};
  calsRows.forEach(c => {
    const idxM = matIdAIndice[c.materia_id];
    if (idxM === undefined) return;
    if (!mapaCals[c.estudiante_id]) mapaCals[c.estudiante_id] = {};
    mapaCals[c.estudiante_id][idxM] = {
      val1: c.val1 || "",
      cal1: c.cal1 || "",
      val2: c.val2 || "",
      cal2: c.cal2 || "",
      int1: c.int1 || "",
      intDic: c.int_dic || "",
      intFeb: c.int_feb || "",
      final: c.final || ""
    };
  });

  const mapaAsistMens = {};
  asistMensRows.forEach(am => { mapaAsistMens[am.estudiante_id] = am; });

  sbContexto.filaAEstId = {};
  sbContexto.estIdAFila = {};
  sbContexto.estIdObj = {};

  const estudiantes = estsRows.map((e, idx) => {
    const filaHoja = idx + 3;
    sbContexto.filaAEstId[filaHoja] = e.id;
    sbContexto.estIdAFila[e.id] = filaHoja;
    sbContexto.estIdObj[e.id] = e;

    const notas = {};
    materias.forEach(m => {
      notas[m.indice] = (mapaCals[e.id] && mapaCals[e.id][m.indice]) || {
        val1: "", cal1: "", val2: "", cal2: "", int1: "", intDic: "", intFeb: "", final: ""
      };
    });

    const am = mapaAsistMens[e.id] || {};
    const mesesObj = {};
    let suma = 0;
    SB_MESES.forEach((mesNom, mIdx) => {
      const v = Number(am[SB_MESES_COLS[mIdx]] || 0);
      mesesObj[mesNom] = Math.round(v * 100) / 100;
      suma += v;
    });

    return {
      _uuid: e.id,
      filaHoja: filaHoja,
      orden: e.orden,
      nombre: e.nombre,
      grupo: e.grupo || "SIN ASIGNAR",
      estado: e.estado || "Activo",
      tipoMovimiento: e.tipo_movimiento || "ACTIVO",
      motivoMovimiento: e.motivo_movimiento || "",
      fechaMovimiento: e.fecha_movimiento || "",
      cursoDestino: e.curso_destino || "",
      fechaIngreso: e.fecha_ingreso || "",
      fechaNacimiento: e.fecha_nacimiento || "",
      nacionalidad: e.nacionalidad || "",
      numeroLegajo: e.numero_legajo || "",
      tipoDocumento: e.tipo_documento || "DNI",
      domicilio: e.domicilio || "",
      dni: e.dni || "",
      adultoResponsable: e.adulto_responsable || "",
      emailFamilia: e.email_familia || "",
      telefonoFamilia: e.telefono_familia || "",
      telefonoFamilia2: e.telefono_familia_2 || "",
      datosFamiliaVerificados: Boolean(e.datos_familia_verificados),
      datosFamiliaVerificadosEn: e.datos_familia_verificados_en ? new Date(e.datos_familia_verificados_en).toLocaleDateString("es-AR") : "",
      notas: notas,
      inasistencias: { meses: mesesObj, total: Math.round(suma * 100) / 100 }
    };
  });

  const colIniInas = 5 + materias.length * 8;
  const columnasInasistencias = {};
  SB_MESES.forEach((m, i) => { columnasInasistencias[m] = colIniInas + i; });
  columnasInasistencias.Total = colIniInas + 10;

  const historialAsistencias = (resPartes.data || []).map((p, idx) => ({
    id: p.id,
    filaHistorial: idx + 2,
    timestamp: p.created_at ? new Date(p.created_at).toLocaleString("es-AR") : "",
    fecha: p.fecha,
    mes: p.mes,
    curso: cursoObj.nombre,
    turnoGrupo: p.turno_grupo,
    preceptor: p.preceptor,
    matricula: p.matricula,
    presentes: p.presentes,
    ausentes: p.ausentes,
    tardes: p.tardes,
    nominaAusentes: p.nomina_ausentes,
    nominaTardes: p.observaciones ? `${p.nomina_tardes} | Obs: ${p.observaciones}` : p.nomina_tardes,
    valorAusencia: Number(p.valor_ausencia || 0.5),
    estadoDia: p.estado_dia || "NORMAL",
    materiasSinProfesor: p.materias_sin_profesor || []
  }));

  const horarioParte = {
    preceptores: {
      tm: cursoObj.preceptor_tm || "___________",
      tt: cursoObj.preceptor_tt || "___________",
      tv: cursoObj.preceptor_tv || "___________"
    },
    bloques: (resHors.data || []).map((b, idx) => ({
      id: b.id,
      filaConfig: idx + 2,
      dia: b.dia,
      horario: b.horario,
      turno: b.turno,
      grupo: b.grupo,
      materia: b.materia,
      profesor: b.profesor,
      modalidad: b.modalidad,
      esTaller: Boolean(b.es_taller || b.modalidad === "TALLER")
    }))
  };

  const notificacionesCurso = (resNotifs.data || []).map(n => ({
    id: n.id,
    fechaHora: n.created_at ? new Date(n.created_at).toLocaleString("es-AR") : "",
    curso: cursoObj.nombre,
    ordenAlumno: n.orden_alumno || "",
    nombreAlumno: n.nombre_alumno || "",
    dniAlumno: n.dni_alumno || "",
    tipo: n.tipo || "COMUNICADO",
    asunto: n.asunto || "",
    mensaje: n.mensaje || "",
    fechaCitacion: n.fecha_citacion || "",
    horaCitacion: n.hora_citacion || "",
    emailDestino: n.email_destino || "",
    emailEnviado: "PORTAL_APP",
    estadoLectura: n.estado_lectura || "PENDIENTE",
    fechaLectura: n.fecha_lectura ? new Date(n.fecha_lectura).toLocaleString("es-AR") : "",
    emitidoPor: n.emitido_por || ""
  }));

  const actasCurso = (resActas.data || []).map(a => ({
    id: a.id,
    reservada: Boolean(a.reservada),
    fecha: a.fecha,
    hora: a.hora || "",
    curso: cursoObj.nombre,
    ordenAlumno: a.orden_alumno || "",
    nombreAlumno: a.nombre_alumno || "",
    dniAlumno: a.dni_alumno || "",
    tipoActa: a.tipo_acta || "",
    escalon: a.escalon || "",
    totalFaltas: a.total_faltas || "0",
    adultoResponsable: a.adulto_responsable || "",
    autoridades: a.autoridades || "",
    cuerpoTexto: a.cuerpo_texto || "",
    labradaPor: a.labrada_por || ""
  }));

  // Filtrar materias pendientes para los alumnos presentes en este curso
  const dnisSet = new Set(estudiantes.map(e => sbLimpiarDni(e.dni)).filter(Boolean));
  const nomsSet = new Set(estudiantes.map(e => sbNorm(e.nombre)).filter(Boolean));
  const pendientesCurso = (pendRows || []).filter(p => {
    const dp = sbLimpiarDni(p.dni_alumno);
    return (dp && dnisSet.has(dp)) || nomsSet.has(sbNorm(p.nombre_alumno));
  }).map(p => ({
    id: p.id,
    dniAlumno: p.dni_alumno || "",
    nombreAlumno: p.nombre_alumno || "",
    cursoActual: p.curso_actual || "",
    anioOrigen: p.anio_origen || "",
    materia: p.materia || "",
    area: p.area || "TEORIA",
    condicion: p.condicion || "COMISION_EVALUADORA",
    estado: p.estado || "PENDIENTE",
    notaAcreditacion: p.nota_acreditacion || "",
    instanciaFecha: p.instancia_fecha || "",
    observaciones: p.observaciones || "",
    cargadoPor: p.cargado_por || ""
  }));

  return {
    cicloActual: cicloElegido.ciclo,
    estadoCicloActual: cicloElegido.estado,
    ciclosLectivos: ciclosLista,
    cursoActual: cursoObj.nombre,
    cursos: cursosNombres,
    cursosTotales: cursosTotalesNombres,
    metadatosCursos,
    usuarioActual: infoUsuarioActual,
    usuariosSistema,
    codigosAcceso,
    esCicloBasico: Boolean(cursoObj.es_ciclo_basico || sbEsCursoCB(cursoObj.nombre)),
    materias,
    estudiantes,
    columnasInasistencias,
    historialAsistencias,
    horarioParte,
    notificacionesCurso,
    actasCurso,
    pendientesCurso
  };
}

// ============================================================================
// DESPACHADOR DE TODAS LAS ACCIONES (INTERCEPTA fetch(scriptUrl))
// ============================================================================

async function sbAplicarCambioCelda(filaHoja, colHoja, valor) {
  const estId = sbContexto.filaAEstId[Number(filaHoja)];
  if (!estId) return;
  const nc = Number(colHoja);

  if (nc >= 1 && nc <= 4) {
    const campo = nc === 1 ? "orden" : (nc === 2 ? "nombre" : (nc === 3 ? "grupo" : "estado"));
    if (campo === "nombre" && String(valor || "").trim() === "") {
      await sb.from("estudiantes").delete().eq("id", estId);
      return;
    }
    const upd = {};
    upd[campo] = nc === 1 ? (parseInt(valor, 10) || 1) : String(valor || "");
    await sb.from("estudiantes").update(upd).eq("id", estId);
    return;
  }

  // Nota de materia
  const mat = sbContexto.materias.find(m => nc >= m.columnaInicio && nc < m.columnaInicio + 8);
  if (!mat) return;
  const offset = nc - mat.columnaInicio;
  const colNombre = SB_SUB_COLS[offset];
  if (!colNombre || colNombre === "final") return;

  const { data: exist } = await sb
    .from("calificaciones")
    .select("*")
    .eq("estudiante_id", estId)
    .eq("materia_id", mat.id)
    .maybeSingle();

  const row = {
    estudiante_id: estId,
    materia_id: mat.id,
    val1: exist?.val1 || "",
    cal1: exist?.cal1 || "",
    val2: exist?.val2 || "",
    cal2: exist?.cal2 || "",
    int1: exist?.int1 || "",
    int_dic: exist?.int_dic || "",
    int_feb: exist?.int_feb || ""
  };
  row[colNombre] = String(valor || "");

  if (typeof calcularCalificacionFinalMateria === "function") {
    row.final = calcularCalificacionFinalMateria({
      val1: row.val1, cal1: row.cal1, val2: row.val2, cal2: row.cal2,
      int1: row.int1, intDic: row.int_dic, intFeb: row.int_feb
    });
  }

  await sb.from("calificaciones").upsert(row, { onConflict: "estudiante_id,materia_id" });

  // Si se editó uno de los 3 módulos de Taller Ciclo Básico, recalcular y guardar TALLER (General)
  if (mat.esSubTallerCB) {
    await sbRecalcularResumenTallerCBEnDB(estId);
  }
}

async function sbRecalcularResumenTallerCBEnDB(estId) {
  const modulosSub = (sbContexto.materias || []).filter(m => m.esSubTallerCB).slice(0, 3);
  const matResumen = (sbContexto.materias || []).find(m => m.esResumenTallerCB);
  if (modulosSub.length !== 3 || !matResumen) return;
  if (
    typeof calcularResumenSubModulosTallerCB !== "function" ||
    typeof calcularResumenIntensificacionTallerCB !== "function" ||
    typeof calcularCalificacionFinalMateria !== "function"
  ) return;

  const subIds = modulosSub.map(m => m.id);
  const { data: rowsSub } = await sb
    .from("calificaciones")
    .select("*")
    .eq("estudiante_id", estId)
    .in("materia_id", subIds);

  const porId = {};
  (rowsSub || []).forEach(r => { porId[r.materia_id] = r; });

  const listaNotasSub = modulosSub.map(m => {
    const r = porId[m.id] || {};
    return {
      val1: r.val1 || "", cal1: r.cal1 || "", val2: r.val2 || "", cal2: r.cal2 || "",
      int1: r.int1 || "", intDic: r.int_dic || "", intFeb: r.int_feb || "", final: r.final || ""
    };
  });

  const val1 = calcularResumenSubModulosTallerCB(listaNotasSub.map(n => n.val1), true, 7);
  const val2 = calcularResumenSubModulosTallerCB(listaNotasSub.map(n => n.val2), true, 7);
  const cal1 = calcularResumenSubModulosTallerCB(listaNotasSub.map(n => n.cal1), false, 7);
  const cal2 = calcularResumenSubModulosTallerCB(listaNotasSub.map(n => n.cal2), false, 7);

  let int1 = "";
  if (listaNotasSub.some(n => String(n.int1 || "").trim() !== "")) {
    const calsInt1 = listaNotasSub.map(n => {
      const vInt = String(n.int1 || "").trim();
      if (vInt !== "") return vInt;
      const nC1 = parsearNotaNumerica(n.cal1);
      return (!isNaN(nC1) && nC1 >= 7) ? String(n.cal1) : "";
    });
    int1 = calcularResumenSubModulosTallerCB(calsInt1, false, 7);
  }

  const intDic = calcularResumenIntensificacionTallerCB(listaNotasSub, "DICIEMBRE");
  const intFeb = calcularResumenIntensificacionTallerCB(listaNotasSub, "FEBRERO");
  const finalRes = calcularCalificacionFinalMateria({ val1, cal1, val2, cal2, int1, intDic, intFeb });

  await sb.from("calificaciones").upsert({
    estudiante_id: estId,
    materia_id: matResumen.id,
    val1, cal1, val2, cal2, int1,
    int_dic: intDic,
    int_feb: intFeb,
    final: finalRes
  }, { onConflict: "estudiante_id,materia_id" });
}

async function sbLeerNotasPorFilas(filasArr) {
  const estIds = filasArr.map(f => sbContexto.filaAEstId[Number(f)]).filter(Boolean);
  if (!estIds.length) return {};
  const { data: cals } = await sb.from("calificaciones").select("*").in("estudiante_id", estIds);
  const matIdAIdx = {};
  sbContexto.materias.forEach(m => { matIdAIdx[m.id] = m.indice; });

  const out = {};
  filasArr.forEach(f => {
    const nf = Number(f);
    out[nf] = {};
    sbContexto.materias.forEach(m => {
      out[nf][m.indice] = { val1: "", cal1: "", val2: "", cal2: "", int1: "", intDic: "", intFeb: "", final: "" };
    });
  });

  (cals || []).forEach(c => {
    const nf = sbContexto.estIdAFila[c.estudiante_id];
    const idxM = matIdAIdx[c.materia_id];
    if (nf && idxM !== undefined) {
      out[nf][idxM] = {
        val1: c.val1 || "", cal1: c.cal1 || "", val2: c.val2 || "", cal2: c.cal2 || "",
        int1: c.int1 || "", intDic: c.int_dic || "", intFeb: c.int_feb || "", final: c.final || ""
      };
    }
  });
  return out;
}

async function sbAutoDetectarCoincidencias(nombreUsuario, roles) {
  const { data: cursos } = await sb.from("cursos").select("*").eq("ciclo", sbContexto.cicloActual);
  const { data: horarios } = await sb.from("horarios_parte").select("*");
  const mapaCursos = {};
  (cursos || []).forEach(c => { mapaCursos[c.id] = c; });

  const cursosPreceptor = [];
  const materiasDocente = [];
  const vistos = new Set();

  if (roles.includes("PRECEPTOR")) {
    (cursos || []).forEach(c => {
      if (
        sbCoincidePersonaCelda(nombreUsuario, c.preceptor_tm) ||
        sbCoincidePersonaCelda(nombreUsuario, c.preceptor_tt) ||
        sbCoincidePersonaCelda(nombreUsuario, c.preceptor_tv)
      ) {
        if (!cursosPreceptor.includes(c.nombre)) cursosPreceptor.push(c.nombre);
      }
    });
  }

  if (roles.includes("DOCENTE")) {
    (horarios || []).forEach(h => {
      const c = mapaCursos[h.curso_id];
      if (!c || !h.materia || !h.profesor) return;
      if (sbCoincidePersonaCelda(nombreUsuario, h.profesor)) {
        const k = c.nombre.toLowerCase() + "::" + sbClaveMat(h.materia);
        if (!vistos.has(k)) {
          vistos.add(k);
          materiasDocente.push({ curso: c.nombre, materia: h.materia, profesorHorario: h.profesor });
        }
      }
    });
  }
  return { cursosPreceptor, materiasDocente };
}

async function manejarAccionSupabase(payload) {
  const accion = payload.accion;
  const cursoNom = payload.curso || sbContexto.cursoNombre || "";

  // Bloqueo estricto por rol: cuentas FAMILIA solo pueden ejecutar sus acciones permitidas
  if (sbContexto.perfil && String(sbContexto.perfil.rol || "").toUpperCase() === "FAMILIA") {
    const permitidasFamilia = ["obtenerDatos", "confirmarLecturaNotificacion", "actualizarDatosContactoFamilia", "actualizarMiNombreVisible"];
    if (!permitidasFamilia.includes(accion)) {
      throw new Error("Acción no permitida para cuentas del Portal de Familias.");
    }
  }

  if (accion === "obtenerDatos") {
    const data = await sbObtenerDatosCurso(payload.curso || "", payload.ciclo || "");
    return { ok: true, data };
  }

  if (accion === "actualizarCelda") {
    await sbAplicarCambioCelda(payload.filaHoja, payload.columnaHoja, payload.valor);
    const notasPorFila = Number(payload.columnaHoja) >= 5 ? await sbLeerNotasPorFilas([payload.filaHoja]) : {};
    return { ok: true, resultado: { fila: payload.filaHoja, columna: payload.columnaHoja, valor: payload.valor, notasActualizadasFila: notasPorFila[Number(payload.filaHoja)] || null } };
  }

  if (accion === "recalcularNotasCurso") {
    const cursoId = sbContexto.cursoId;
    if (!cursoId) throw new Error("No hay un curso seleccionado.");
    if (
      typeof calcularCalificacionFinalMateria !== "function" ||
      typeof calcularResumenSubModulosTallerCB !== "function" ||
      typeof calcularResumenIntensificacionTallerCB !== "function"
    ) {
      throw new Error("Funciones de cálculo no disponibles.");
    }

    const estIds = Object.keys(sbContexto.estIdObj || {});
    if (estIds.length === 0) {
      return { ok: true, resultado: { actualizadas: 0, tallerRecalculados: 0 }, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
    }

    const { data: calsAll, error: errCals } = await sb
      .from("calificaciones")
      .select("*")
      .in("estudiante_id", estIds);
    if (errCals) throw errCals;

    // Mapear calificaciones actuales por estudiante_id -> materia_id
    const mapaActual = {};
    (calsAll || []).forEach(c => {
      if (!mapaActual[c.estudiante_id]) mapaActual[c.estudiante_id] = {};
      mapaActual[c.estudiante_id][c.materia_id] = c;
    });

    const modulosSub = (sbContexto.materias || []).filter(m => m.esSubTallerCB).slice(0, 3);
    const matResumen = (sbContexto.materias || []).find(m => m.esResumenTallerCB);
    const tieneTallerCB = (modulosSub.length === 3 && Boolean(matResumen));

    const upserts = [];
    let tallerRecalculados = 0;

    estIds.forEach(estId => {
      const calsEst = mapaActual[estId] || {};

      // 1) Recalcular Calif. Final de cada materia individual (excluyendo Taller General que se calcula aparte)
      (sbContexto.materias || []).forEach(m => {
        if (tieneTallerCB && m.id === matResumen.id) return;
        const r = calsEst[m.id];
        if (!r) return;

        const nuevoFinal = calcularCalificacionFinalMateria({
          val1: r.val1 || "", cal1: r.cal1 || "", val2: r.val2 || "", cal2: r.cal2 || "",
          int1: r.int1 || "", intDic: r.int_dic || "", intFeb: r.int_feb || ""
        });
        if (String(r.final || "") !== String(nuevoFinal || "")) {
          upserts.push({
            estudiante_id: estId,
            materia_id: m.id,
            val1: r.val1 || "",
            cal1: r.cal1 || "",
            val2: r.val2 || "",
            cal2: r.cal2 || "",
            int1: r.int1 || "",
            int_dic: r.int_dic || "",
            int_feb: r.int_feb || "",
            final: nuevoFinal
          });
        }
      });

      // 2) Recalcular TALLER (Calificación General) completo desde los 3 sub-módulos
      if (tieneTallerCB) {
        const listaNotasSub = modulosSub.map(m => {
          const r = calsEst[m.id] || {};
          return {
            val1: r.val1 || "", cal1: r.cal1 || "", val2: r.val2 || "", cal2: r.cal2 || "",
            int1: r.int1 || "", intDic: r.int_dic || "", intFeb: r.int_feb || "", final: r.final || ""
          };
        });

        const val1 = calcularResumenSubModulosTallerCB(listaNotasSub.map(n => n.val1), true, 7);
        const val2 = calcularResumenSubModulosTallerCB(listaNotasSub.map(n => n.val2), true, 7);
        const cal1 = calcularResumenSubModulosTallerCB(listaNotasSub.map(n => n.cal1), false, 7);
        const cal2 = calcularResumenSubModulosTallerCB(listaNotasSub.map(n => n.cal2), false, 7);

        let int1 = "";
        if (listaNotasSub.some(n => String(n.int1 || "").trim() !== "")) {
          const calsInt1 = listaNotasSub.map(n => {
            const vInt = String(n.int1 || "").trim();
            if (vInt !== "") return vInt;
            const nC1 = parsearNotaNumerica(n.cal1);
            return (!isNaN(nC1) && nC1 >= 7) ? String(n.cal1) : "";
          });
          int1 = calcularResumenSubModulosTallerCB(calsInt1, false, 7);
        }

        const intDic = calcularResumenIntensificacionTallerCB(listaNotasSub, "DICIEMBRE");
        const intFeb = calcularResumenIntensificacionTallerCB(listaNotasSub, "FEBRERO");
        const finalRes = calcularCalificacionFinalMateria({ val1, cal1, val2, cal2, int1, intDic, intFeb });

        const prevRes = calsEst[matResumen.id] || {};
        const tieneAlgunValor = Boolean(val1 || cal1 || val2 || cal2 || int1 || intDic || intFeb || finalRes);
        const cambioRes = (
          String(prevRes.val1 || "") !== val1 ||
          String(prevRes.cal1 || "") !== cal1 ||
          String(prevRes.val2 || "") !== val2 ||
          String(prevRes.cal2 || "") !== cal2 ||
          String(prevRes.int1 || "") !== int1 ||
          String(prevRes.int_dic || "") !== intDic ||
          String(prevRes.int_feb || "") !== intFeb ||
          String(prevRes.final || "") !== finalRes
        );

        if (cambioRes && (tieneAlgunValor || Boolean(prevRes.id))) {
          tallerRecalculados++;
          upserts.push({
            estudiante_id: estId,
            materia_id: matResumen.id,
            val1, cal1, val2, cal2, int1,
            int_dic: intDic,
            int_feb: intFeb,
            final: finalRes
          });
        }
      }
    });

    if (upserts.length > 0) {
      const { error: errUp } = await sb.from("calificaciones").upsert(upserts, { onConflict: "estudiante_id,materia_id" });
      if (errUp) throw errUp;
      await sbRegistrarAuditoria("RECALCULAR_NOTAS", cursoNom, `${upserts.length} calif. actualizadas (${tallerRecalculados} Taller Gral.)`);
    }

    return {
      ok: true,
      resultado: { actualizadas: upserts.length, tallerRecalculados },
      data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual)
    };
  }

  if (accion === "actualizarCeldasLote") {
    const cambios = payload.cambios || [];
    const filasT = new Set();
    for (const c of cambios) {
      await sbAplicarCambioCelda(c.filaHoja || c.fila, c.columnaHoja || c.columna, c.valor);
      if (Number(c.columnaHoja || c.columna) >= 5) filasT.add(Number(c.filaHoja || c.fila));
    }
    const notasPorFila = filasT.size ? await sbLeerNotasPorFilas(Array.from(filasT)) : {};
    return { ok: true, resultado: { actualizadas: cambios.length, notasPorFila } };
  }

  if (accion === "registrarAsistencia") {
    const cursoId = sbContexto.cursoId;
    const rolesPRChk = sbRolesDePerfil(sbContexto.perfil);
    if (rolesPRChk.includes("PRECEPTOR") && !rolesPRChk.some(r => ["ADMIN", "DIRECTIVO", "JEFE_PR"].includes(r))) {
      const areasMap = sbContexto.perfil?.areas_preceptor || {};
      const kArea = Object.keys(areasMap).find(k => k.toLowerCase() === String(cursoNom).toLowerCase());
      const areaGuardada = kArea ? String(areasMap[kArea] || "").toUpperCase() : "";
      const tLow = String(payload.turnoGrupo || "").toLowerCase();
      const esTalTurno = tLow.includes("taller") || tLow.includes("grupo ") || tLow.includes("gr.");
      if (areaGuardada === "TALLER" && !esTalTurno) {
        throw new Error(`Bloqueado: en ${cursoNom.replace(/_/g, " ")} estás configurado como Solo Taller y no podés guardar asistencia en Teoría.`);
      }
      if (areaGuardada === "TEORIA" && esTalTurno) {
        throw new Error(`Bloqueado: en ${cursoNom.replace(/_/g, " ")} estás configurado como Solo Teoría y no podés guardar asistencia en Taller.`);
      }
    }
    const estadoDia = String(payload.estadoDia || "NORMAL").toUpperCase();
    const modDia = payload.modalidadDia || "DOBLE";
    const valAus = estadoDia !== "NORMAL" ? 0 : (modDia === "TRIPLE" ? 0.33 : (modDia === "SIMPLE" ? 1.0 : 0.5));
    const items = payload.registros || [];

    // Verificar si existía parte previo para esa fecha+turno para revertir su impacto mensual
    const { data: prevParte } = await sb
      .from("asistencias_partes")
      .select("*")
      .eq("curso_id", cursoId)
      .eq("fecha", payload.fechaFormateada)
      .eq("turno_grupo", payload.turnoGrupo)
      .maybeSingle();

    const mesCol = String(payload.mes || "Noviembre").toLowerCase();
    const ordAEstId = {};
    Object.keys(sbContexto.estIdObj).forEach(id => { ordAEstId[Number(sbContexto.estIdObj[id].orden)] = id; });

    const deltas = {}; // { estId: deltaMes }
    if (prevParte && prevParte.estado_dia === "NORMAL") {
      const prevVal = Number(prevParte.valor_ausencia || 0.5);
      String(prevParte.nomina_ausentes || "").split("|").forEach(seg => {
        if (seg.includes("[J]")) return;
        const m = seg.trim().match(/^(\d+)\./);
        if (m && ordAEstId[Number(m[1])]) {
          const eid = ordAEstId[Number(m[1])];
          deltas[eid] = (deltas[eid] || 0) - prevVal;
        }
      });
      String(prevParte.nomina_tardes || "").split("|").forEach(seg => {
        const m = seg.trim().match(/^(\d+)\./);
        if (m && ordAEstId[Number(m[1])]) {
          const eid = ordAEstId[Number(m[1])];
          deltas[eid] = (deltas[eid] || 0) - 0.25;
        }
      });
    }

    let p = 0, a = 0, t = 0;
    const ausTxt = [], tarTxt = [];
    if (estadoDia === "NORMAL") {
      items.forEach(it => {
        const eid = sbContexto.filaAEstId[Number(it.filaHoja)];
        if (it.estadoAsistencia === "P") p++;
        else if (it.estadoAsistencia === "A") {
          a++; ausTxt.push(`${it.orden}. ${it.nombre} (${it.grupo})`);
          if (eid) deltas[eid] = (deltas[eid] || 0) + valAus;
        } else if (it.estadoAsistencia === "J") {
          a++; ausTxt.push(`${it.orden}. ${it.nombre} (${it.grupo}) [J]`);
        } else if (it.estadoAsistencia === "T") {
          t++; tarTxt.push(`${it.orden}. ${it.nombre} (${it.grupo})`);
          if (eid) deltas[eid] = (deltas[eid] || 0) + 0.25;
        }
      });
    }

    await sb.from("asistencias_partes").upsert({
      curso_id: cursoId,
      fecha: payload.fechaFormateada,
      mes: payload.mes,
      turno_grupo: payload.turnoGrupo,
      preceptor: payload.preceptor || sbContexto.perfil?.nombre || "",
      matricula: items.length,
      presentes: p,
      ausentes: a,
      tardes: t,
      valor_ausencia: valAus,
      estado_dia: estadoDia,
      motivo_dia: payload.motivoDiaTexto || "",
      materias_sin_profesor: payload.materiasSinProfesor || [],
      nomina_ausentes: estadoDia !== "NORMAL" ? `[SIN ACTIVIDAD: ${payload.motivoDiaTexto || estadoDia} — No computa inasistencias]` : (ausTxt.length ? ausTxt.join(" | ") : "Sin ausentes"),
      nomina_tardes: estadoDia !== "NORMAL" ? "Sin actividad" : (tarTxt.length ? tarTxt.join(" | ") : "Sin tardes"),
      observaciones: payload.observaciones || ""
    }, { onConflict: "curso_id,fecha,turno_grupo" });

    // Aplicar deltas a asistencias_mensual
    const eidsMod = Object.keys(deltas).filter(id => Math.abs(deltas[id]) > 0.001);
    if (eidsMod.length > 0 && SB_MESES_COLS.includes(mesCol)) {
      const { data: currAM } = await sb.from("asistencias_mensual").select("*").in("estudiante_id", eidsMod);
      const mapCurr = {};
      (currAM || []).forEach(r => { mapCurr[r.estudiante_id] = r; });

      const upserts = eidsMod.map(eid => {
        const base = mapCurr[eid] || { estudiante_id: eid };
        const nuevo = Math.max(0, Math.round(((Number(base[mesCol] || 0)) + deltas[eid]) * 100) / 100);
        const obj = { estudiante_id: eid };
        SB_MESES_COLS.forEach(mc => { obj[mc] = Number(base[mc] || 0); });
        obj[mesCol] = nuevo;
        return obj;
      });
      await sb.from("asistencias_mensual").upsert(upserts, { onConflict: "estudiante_id" });
    }

    await sbRegistrarAuditoria("REGISTRAR_ASISTENCIA", cursoNom, `${payload.fechaFormateada} ${payload.turnoGrupo}`);
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "guardarHorarioParte") {
    const cursoId = sbContexto.cursoId;
    const prec = payload.preceptores || {};
    const updCurso = {
      preceptor_tm: prec.tm || "___________",
      preceptor_tt: prec.tt || "___________",
      preceptor_tv: prec.tv || "___________"
    };
    if (payload.metadatosCurso) {
      const m = payload.metadatosCurso;
      if (m.modalidad) updCurso.modalidad = m.modalidad;
      if (m.anio) updCurso.anio = Number(m.anio);
      if (m.grupoTaller1) updCurso.grupo_taller_1 = m.grupoTaller1;
      if (m.grupoTaller2) updCurso.grupo_taller_2 = m.grupoTaller2;
    }
    await sb.from("cursos").update(updCurso).eq("id", cursoId);
    await sb.from("horarios_parte").delete().eq("curso_id", cursoId);

    const bloques = (payload.bloques || []).map((b, idx) => ({
      curso_id: cursoId,
      dia: String(b.dia || "LUNES").toUpperCase(),
      horario: b.horario || "",
      turno: b.turno || "TT - Teoría",
      grupo: b.grupo || "TEORÍA",
      materia: String(b.materia || "").toUpperCase(),
      profesor: String(b.profesor || "").toUpperCase(),
      modalidad: String(b.modalidad || (b.esTaller ? "TALLER" : "TEORIA")).toUpperCase(),
      es_taller: Boolean(b.esTaller || String(b.modalidad || "").toUpperCase() === "TALLER"),
      orden_bloque: idx
    }));
    if (bloques.length > 0) await sb.from("horarios_parte").insert(bloques);

    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "crearCurso") {
    if (!sbRolesDePerfil(sbContexto.perfil).includes("ADMIN")) {
      throw new Error("Solo el Administrador puede crear nuevos cursos.");
    }
    const nomLimpio = String(payload.nombreCurso || "").trim().replace(/\s+/g, "_");
    const esCB = payload.esCicloBasico !== undefined ? Boolean(payload.esCicloBasico) : sbEsCursoCB(nomLimpio);
    const meta = payload.metadatosCurso || sbInferirMetaDefault(nomLimpio);
    const prec = payload.preceptores || {};

    const { data: nuevoC, error: errC } = await sb.from("cursos").insert({
      ciclo: sbContexto.cicloActual,
      nombre: nomLimpio,
      ciclo_nivel: esCB ? "CICLO_BASICO" : "CICLO_SUPERIOR",
      anio: Number(meta.anio || 0),
      modalidad: meta.modalidad || (esCB ? "CICLO_BASICO" : "SIN_CLASIFICAR"),
      grupo_taller_1: meta.grupoTaller1 || "",
      grupo_taller_2: meta.grupoTaller2 || "",
      es_ciclo_basico: esCB,
      preceptor_tm: prec.tm || "___________",
      preceptor_tt: prec.tt || "___________",
      preceptor_tv: prec.tv || "___________"
    }).select().single();
    if (errC) throw errC;

    // Materias iniciales
    let matsBase = (payload.materias || []).filter(Boolean);
    if (!matsBase.length) {
      matsBase = esCB
        ? ["Prácticas del Lenguaje", "Matemática", "Ciencias Naturales", "Ciencias Sociales", "Inglés", "Educación Artística", "Educación Física", "Construcción de Ciudadanía", "Taller"]
        : ["Materia 1", "Materia 2", "Materia 3", "Materia 4", "Materia 5", "Materia 6"];
    }
    const matsFin = [];
    matsBase.forEach(m => {
      if (esCB && m.toLowerCase() === "taller") {
        matsFin.push("Taller: Procedimientos Técnicos", "Taller: Lenguajes Tecnológicos", "Taller: Sistemas Tecnológicos", "TALLER (Calificación General)");
      } else matsFin.push(m);
    });
    await sb.from("materias").insert(matsFin.map((nom, idx) => ({
      curso_id: nuevoC.id,
      indice: idx,
      nombre: nom,
      es_sub_taller_cb: sbEsSubTallerCB(nom),
      es_resumen_taller_cb: sbEsResumenTallerCB(nom)
    })));

    if ((payload.estudiantesIniciales || []).length > 0) {
      await sb.from("estudiantes").insert(payload.estudiantesIniciales.map((e, i) => ({
        curso_id: nuevoC.id,
        orden: e.orden || (i + 1),
        nombre: String(e.nombre || "").toUpperCase(),
        grupo: e.grupo || "SIN ASIGNAR",
        estado: "Activo"
      })));
    }
    return { ok: true, data: await sbObtenerDatosCurso(nomLimpio, sbContexto.cicloActual) };
  }

  if (accion === "eliminarCurso") {
    if (!sbRolesDePerfil(sbContexto.perfil).includes("ADMIN")) {
      throw new Error("Solo el Administrador puede eliminar cursos.");
    }
    await sb.from("cursos").delete().eq("ciclo", sbContexto.cicloActual).eq("nombre", payload.nombreCurso);
    return { ok: true, data: await sbObtenerDatosCurso("", sbContexto.cicloActual) };
  }

  if (accion === "guardarMetadatosCurso") {
    const m = payload.metadatosCurso || {};
    await sb.from("cursos").update({
      modalidad: m.modalidad || "SIN_CLASIFICAR",
      anio: Number(m.anio || 0),
      ciclo_nivel: (m.modalidad === "CICLO_BASICO" || Number(m.anio) <= 3) ? "CICLO_BASICO" : "CICLO_SUPERIOR",
      grupo_taller_1: m.grupoTaller1 || "",
      grupo_taller_2: m.grupoTaller2 || ""
    }).eq("ciclo", sbContexto.cicloActual).eq("nombre", payload.nombreCurso);
    const d = await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual);
    return { ok: true, metadatosCursos: d.metadatosCursos };
  }

  if (accion === "agregarEstudiante") {
    const a = payload.datosAlumno || {};
    await sb.from("estudiantes").insert({
      curso_id: sbContexto.cursoId,
      orden: Number(a.orden || 1),
      nombre: String(a.nombre || "").toUpperCase(),
      grupo: a.grupo || "SIN ASIGNAR",
      estado: a.estado || "Activo"
    });
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "agregarEstudiantesLote") {
    const rows = (payload.estudiantes || []).map((e, i) => ({
      curso_id: sbContexto.cursoId,
      orden: Number(e.orden || (i + 1)),
      nombre: String(e.nombre || "").toUpperCase(),
      grupo: e.grupo || "SIN ASIGNAR",
      estado: e.estado || "Activo"
    }));
    if (rows.length) await sb.from("estudiantes").insert(rows);
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "renumerarEstudiantes") {
    const { data: ests } = await sb.from("estudiantes").select("*").eq("curso_id", sbContexto.cursoId).order("orden", { ascending: true });
    const sorted = (ests || []).sort((a, b) => (a.orden - b.orden) || a.nombre.localeCompare(b.nombre, "es"));
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i].orden !== i + 1) {
        await sb.from("estudiantes").update({ orden: i + 1 }).eq("id", sorted[i].id);
      }
    }
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "agregarMateria") {
    const maxIdx = sbContexto.materias.reduce((m, x) => Math.max(m, x.indice), -1);
    const nom = String(payload.nombreMateria || "").trim();
    await sb.from("materias").insert({
      curso_id: sbContexto.cursoId,
      indice: maxIdx + 1,
      nombre: nom,
      es_sub_taller_cb: sbEsSubTallerCB(nom),
      es_resumen_taller_cb: sbEsResumenTallerCB(nom)
    });
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "actualizarNombreMateria") {
    const mat = sbContexto.materias.find(m => m.columnaInicio === Number(payload.columnaInicio));
    if (mat) await sb.from("materias").update({ nombre: payload.nuevoNombre }).eq("id", mat.id);
    return { ok: true, resultado: { nombre: payload.nuevoNombre } };
  }

  if (accion === "eliminarMateria") {
    const mat = sbContexto.materias.find(m => m.columnaInicio === Number(payload.columnaInicio));
    if (mat) await sb.from("materias").delete().eq("id", mat.id);
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "actualizarDatosContactoFamilia") {
    const dv = payload.datosContacto || {};
    const { data: resV, error: errV } = await sb.rpc("actualizar_datos_contacto_familia", {
      p_estudiante_id: dv.estudianteId,
      p_adulto_responsable: dv.adultoResponsable || "",
      p_domicilio: dv.domicilio || "",
      p_telefono_1: dv.telefono1 || "",
      p_telefono_2: dv.telefono2 || "",
      p_email_familia: dv.emailFamilia || ""
    });
    if (errV) throw errV;
    return { ok: true, resultado: resV, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "guardarDatosFamiliaEstudiante") {
    const df = payload.datosFamilia || {};
    const estRow = Object.values(sbContexto.estIdObj).find(e => sbNorm(e.nombre) === sbNorm(df.nombre));
    if (estRow) {
      await sb.from("estudiantes").update({
        dni: sbLimpiarDni(df.dni),
        adulto_responsable: String(df.adultoResponsable || "").toUpperCase(),
        email_familia: String(df.emailFamilia || "").toLowerCase(),
        telefono_familia: String(df.telefonoFamilia || "").trim(),
        telefono_familia_2: String(df.telefonoFamilia2 || "").trim()
      }).eq("id", estRow.id);
    }
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "enviarNotificacionFamilia") {
    const n = payload.notificacion || {};
    const estRow = Object.values(sbContexto.estIdObj).find(e => sbNorm(e.nombre) === sbNorm(n.nombreAlumno));
    await sb.from("notificaciones").insert({
      curso_id: sbContexto.cursoId,
      estudiante_id: estRow ? estRow.id : null,
      orden_alumno: String(n.ordenAlumno || ""),
      nombre_alumno: n.nombreAlumno || "CURSO COMPLETO",
      dni_alumno: sbLimpiarDni(n.dniAlumno || ""),
      tipo: n.tipo || "COMUNICADO",
      asunto: n.asunto,
      mensaje: n.mensaje,
      fecha_citacion: n.fechaCitacion || "",
      hora_citacion: n.horaCitacion || "",
      email_destino: n.emailDestino || "",
      emitido_por: sbContexto.perfil?.nombre || ""
    });
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual), emailEnviado: false, detalleEmail: "Publicada en el Portal de Familias." };
  }

  if (accion === "confirmarLecturaNotificacion") {
    await sb.from("notificaciones").update({
      estado_lectura: "NOTIFICADO",
      fecha_lectura: new Date().toISOString(),
      leido_por: sbContexto.perfil?.nombre || "FAMILIA"
    }).eq("id", payload.idNotificacion);
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "eliminarNotificacionFamilia") {
    await sb.from("notificaciones").delete().eq("id", payload.idNotificacion);
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "guardarActa") {
    const a = payload.acta || {};
    await sb.from("actas").insert({
      curso_id: sbContexto.cursoId,
      fecha: a.fecha || "",
      hora: a.hora || "",
      orden_alumno: String(a.ordenAlumno || ""),
      nombre_alumno: a.nombreAlumno || "",
      dni_alumno: sbLimpiarDni(a.dniAlumno || ""),
      tipo_acta: a.tipoActa || "",
      escalon: a.escalon || "",
      reservada: String(a.escalon || "").includes("[RESERVADA]"),
      total_faltas: String(a.totalFaltas || "0"),
      adulto_responsable: a.adultoResponsable || "",
      autoridades: a.autoridades || "",
      cuerpo_texto: a.cuerpoTexto || "",
      labrada_por: sbContexto.perfil?.nombre || ""
    });
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "eliminarActa") {
    await sb.from("actas").delete().eq("id", payload.idActa);
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "guardarMateriaPendiente") {
    const p = payload.pendiente || {};
    await sb.from("materias_pendientes").insert({
      dni_alumno: sbLimpiarDni(p.dniAlumno || ""),
      nombre_alumno: String(p.nombreAlumno || "").toUpperCase(),
      curso_actual: cursoNom,
      anio_origen: p.anioOrigen || "",
      materia: String(p.materia || "").toUpperCase(),
      area: p.area || "TEORIA",
      condicion: p.condicion || "COMISION_EVALUADORA",
      estado: "PENDIENTE",
      instancia_fecha: p.instanciaFecha || "",
      observaciones: p.observaciones || "",
      cargado_por: sbContexto.perfil?.nombre || ""
    });
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "acreditarMateriaPendiente") {
    const ac = payload.acreditacion || {};
    await sb.from("materias_pendientes").update({
      estado: "ACREDITADA",
      nota_acreditacion: String(ac.nota),
      instancia_fecha: ac.instanciaFecha || "",
      observaciones: ac.observaciones || ""
    }).eq("id", ac.idPendiente);
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "reabrirMateriaPendiente") {
    await sb.from("materias_pendientes").update({ estado: "PENDIENTE", nota_acreditacion: "" }).eq("id", payload.idPendiente);
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "cambiarCondicionPendiente") {
    await sb.from("materias_pendientes").update({ condicion: payload.nuevaCondicion }).eq("id", payload.idPendiente);
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "eliminarMateriaPendiente") {
    await sb.from("materias_pendientes").delete().eq("id", payload.idPendiente);
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "obtenerMisCoincidenciasHorarios") {
    const roles = sbRolesDePerfil(sbContexto.perfil);
    const coincidencias = await sbAutoDetectarCoincidencias(sbContexto.perfil.nombre, roles);
    return { ok: true, coincidencias };
  }

  if (accion === "actualizarMiNombreVisible") {
    const { data, error } = await sb.rpc("actualizar_mi_nombre_visible", {
      p_nuevo_nombre: String(payload.nuevoNombre || "").trim()
    });
    if (error) throw error;
    if (sbContexto.perfil && data && data.nombre) {
      sbContexto.perfil.nombre = data.nombre;
    }
    return { ok: true, nombre: data?.nombre || payload.nuevoNombre };
  }

  if (accion === "actualizarMisAsignaciones") {
    if (payload.nuevoNombreVisible) {
      const { data: resNom, error: errNom } = await sb.rpc("actualizar_mi_nombre_visible", {
        p_nuevo_nombre: String(payload.nuevoNombreVisible).trim()
      });
      if (errNom) throw errNom;
      if (sbContexto.perfil && resNom && resNom.nombre) {
        sbContexto.perfil.nombre = resNom.nombre;
      }
    }
    const p = sbContexto.perfil;
    let rol1 = p.rol, rol2 = p.rol_secundario || "";
    let detalle = [];

    if (payload.quitarRol) {
      const q = String(payload.quitarRol).toUpperCase();
      if (!rol2) throw new Error("No podés quitar tu único rol activo.");
      if (q === rol2) rol2 = "";
      else if (q === rol1) { rol1 = rol2; rol2 = ""; }
      detalle.push("Rol removido: " + q);
    }

    // Pre-detectar cursos/materias desde horarios para roles actuales (y si suma 2do cargo, luego re-detectamos)
    const rolesPrev = rol2 ? [rol1, rol2] : [rol1];
    const detPrev = await sbAutoDetectarCoincidencias(p.nombre, ["PRECEPTOR", "DOCENTE"]);
    const tieneTotPrev = rolesPrev.some(r => SB_ROLES_ACCESO_TOTAL.includes(r));

    let cursosGuardar = tieneTotPrev ? ["TODOS"] : (rolesPrev.includes("PRECEPTOR") ? detPrev.cursosPreceptor : []);
    let matsGuardar = p.materias_docente || [];

    if (Array.isArray(payload.materiasDocente)) {
      const permSet = new Set(detPrev.materiasDocente.map(d => d.curso.toLowerCase() + "::" + sbClaveMat(d.materia)));
      matsGuardar = payload.materiasDocente.filter(m => permSet.has(String(m.curso).toLowerCase() + "::" + sbClaveMat(m.materia)));
    } else if (payload.sincronizarDesdeHorarios || payload.codigoSegundoRol) {
      matsGuardar = detPrev.materiasDocente.map(d => ({ curso: d.curso, materia: d.materia }));
    }

    const { data: resRpc, error: errRpc } = await sb.rpc("actualizar_mis_asignaciones_seguro", {
      p_rol: rol1,
      p_rol_secundario: rol2,
      p_cursos_permitidos: cursosGuardar,
      p_materias_docente: matsGuardar,
      p_codigo_segundo_rol: String(payload.codigoSegundoRol || "").trim()
    });
    if (errRpc) throw errRpc;

    if (resRpc) {
      const rolesNuevos = [resRpc.rol, resRpc.rol_secundario].filter(Boolean);
      const tieneTotNuevo = rolesNuevos.some(r => SB_ROLES_ACCESO_TOTAL.includes(r));
      const cursosFinal = tieneTotNuevo ? ["TODOS"] : (rolesNuevos.includes("PRECEPTOR") ? detPrev.cursosPreceptor : []);
      const matsFinal = rolesNuevos.includes("DOCENTE") ? matsGuardar : [];
      if (payload.codigoSegundoRol) {
        await sb.rpc("actualizar_mis_asignaciones_seguro", {
          p_rol: resRpc.rol,
          p_rol_secundario: resRpc.rol_secundario || "",
          p_cursos_permitidos: cursosFinal,
          p_materias_docente: matsFinal,
          p_codigo_segundo_rol: ""
        });
      }
      detalle.push(`Cursos PR: ${cursosFinal.length}, Materias Doc: ${matsFinal.length}`);
    }

    if (payload.areasPreceptor && typeof payload.areasPreceptor === "object") {
      const { error: errAreas } = await sb.rpc("actualizar_mis_areas_preceptor", {
        p_areas: payload.areasPreceptor
      });
      if (errAreas) throw errAreas;
      if (sbContexto.perfil) sbContexto.perfil.areas_preceptor = payload.areasPreceptor;
      detalle.push("Áreas PR guardadas");
    }

    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual), detalle: detalle.join(" | ") || "Sincronizado" };
  }

  if (accion === "guardarCodigosAcceso") {
    const rows = (payload.codigos || []).map(c => ({ rol: c.rol, codigo: c.codigo, descripcion: c.descripcion || "" }));
    await sb.from("codigos_acceso").upsert(rows, { onConflict: "rol" });
    const { data: cods } = await sb.from("codigos_acceso").select("*").order("rol");
    return { ok: true, codigosAcceso: cods || [] };
  }

  if (accion === "obtenerAuditoria") {
    const { data: aud } = await sb.from("auditoria").select("*").order("fecha_hora", { ascending: false }).limit(120);
    return {
      ok: true,
      auditoria: (aud || []).map(a => ({
        fechaHora: a.fecha_hora ? new Date(a.fecha_hora).toLocaleString("es-AR") : "",
        usuario: a.usuario, rol: a.rol, accion: a.accion, ciclo: a.ciclo, curso: a.curso, detalle: a.detalle
      }))
    };
  }

  if (accion === "guardarUsuario") {
    const du = payload.datosUsuario || {};
    const { data: hit } = await sb.from("perfiles_usuarios").select("id").or(`dni.eq.${du.usuario},email.eq.${du.emailAbc || du.usuario}`).maybeSingle();
    if (!hit) throw new Error("En Supabase el usuario se crea automáticamente al iniciar sesión con Google. Desde acá podés editar roles y cursos de usuarios ya registrados.");
    await sb.from("perfiles_usuarios").update({
      nombre: String(du.nombre || "").toUpperCase(),
      rol: du.rol,
      rol_secundario: du.rolSecundario || "",
      cursos_permitidos: Array.isArray(du.cursosPermitidos) ? du.cursosPermitidos : String(du.cursosPermitidos || "").split(",").map(s => s.trim()).filter(Boolean),
      activo: du.activo !== false
    }).eq("id", hit.id);
    const d = await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual);
    return { ok: true, usuarios: d.usuariosSistema, cursosTotales: d.cursosTotales };
  }

  if (accion === "eliminarUsuario") {
    await sb.from("perfiles_usuarios").delete().or(`dni.eq.${payload.usuarioEliminar},email.eq.${payload.usuarioEliminar}`);
    const d = await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual);
    return { ok: true, usuarios: d.usuariosSistema, cursosTotales: d.cursosTotales };
  }

  if (accion === "crearCicloLectivo") {
    const anio = String(payload.anioNuevo || "").trim();
    if (payload.activarNuevo) {
      await sb.from("ciclos_lectivos").update({ estado: "CERRADO" }).eq("estado", "ACTIVO");
    }
    await sb.from("ciclos_lectivos").insert({
      ciclo: anio,
      etiqueta: `Ciclo ${anio} (Mar ${anio} - Feb ${Number(anio) + 1})`,
      estado: payload.activarNuevo ? "ACTIVO" : "PREPARACION"
    });
    // Copiar cursos y horarios desde cicloBase
    const { data: cursosBase } = await sb.from("cursos").select("*").eq("ciclo", payload.cicloBase || sbContexto.cicloActual);
    for (const cb of (cursosBase || [])) {
      const { data: cn } = await sb.from("cursos").insert({
        ciclo: anio, nombre: cb.nombre, ciclo_nivel: cb.ciclo_nivel, anio: cb.anio,
        modalidad: cb.modalidad, grupo_taller_1: cb.grupo_taller_1, grupo_taller_2: cb.grupo_taller_2,
        es_ciclo_basico: cb.es_ciclo_basico, preceptor_tm: cb.preceptor_tm, preceptor_tt: cb.preceptor_tt, preceptor_tv: cb.preceptor_tv
      }).select().single();
      if (cn) {
        const [{ data: mb }, { data: hb }] = await Promise.all([
          sb.from("materias").select("*").eq("curso_id", cb.id),
          sb.from("horarios_parte").select("*").eq("curso_id", cb.id)
        ]);
        if (mb?.length) await sb.from("materias").insert(mb.map(m => ({ curso_id: cn.id, indice: m.indice, nombre: m.nombre, es_taller: m.es_taller, es_sub_taller_cb: m.es_sub_taller_cb, es_resumen_taller_cb: m.es_resumen_taller_cb })));
        if (hb?.length) await sb.from("horarios_parte").insert(hb.map(h => ({ curso_id: cn.id, dia: h.dia, horario: h.horario, turno: h.turno, grupo: h.grupo, materia: h.materia, profesor: h.profesor, modalidad: h.modalidad, es_taller: h.es_taller, orden_bloque: h.orden_bloque })));
      }
    }
    return { ok: true, resultado: { cursosCopiados: (cursosBase || []).length }, data: await sbObtenerDatosCurso("", anio) };
  }

  if (accion === "cambiarEstadoCiclo") {
    if (payload.nuevoEstado === "ACTIVO") {
      await sb.from("ciclos_lectivos").update({ estado: "CERRADO" }).eq("estado", "ACTIVO");
    }
    await sb.from("ciclos_lectivos").update({ estado: payload.nuevoEstado }).eq("ciclo", payload.cicloObjetivo);
    return { ok: true, data: await sbObtenerDatosCurso("", payload.cicloObjetivo) };
  }

  if (accion === "listarNominaPersonal") {
    const [resNom, resPerf, resCursos, resMats] = await Promise.all([
      sb.from("nomina_personal").select("*").order("apellido", { ascending: true }),
      sb.from("perfiles_usuarios").select("id, email, dni, nombre, rol"),
      sb.from("cursos").select("id, nombre").eq("ciclo", sbContexto.cicloActual).order("nombre", { ascending: true }),
      sb.from("materias").select("curso_id, nombre, es_resumen_taller_cb")
    ]);
    if (resNom.error) throw resNom.error;

    const perfEmails = new Set((resPerf.data || []).map(x => String(x.email || "").toLowerCase()));
    const perfDnis = new Set((resPerf.data || []).map(x => sbLimpiarDni(x.dni)).filter(Boolean));

    const personal = (resNom.data || []).map(p => ({
      ...p,
      cuenta_vinculada: (p.email_abc && perfEmails.has(p.email_abc.toLowerCase())) || (p.dni && perfDnis.has(sbLimpiarDni(p.dni)))
    }));

    const matsPorCurso = {};
    (resMats.data || []).forEach(m => {
      if (m.es_resumen_taller_cb) return;
      if (!matsPorCurso[m.curso_id]) matsPorCurso[m.curso_id] = [];
      matsPorCurso[m.curso_id].push(m.nombre);
    });
    const catalogoCursos = (resCursos.data || []).map(c => ({
      curso: c.nombre,
      materias: matsPorCurso[c.id] || []
    }));

    return { ok: true, personal, catalogoCursos };
  }

  if (accion === "guardarPersonalNomina") {
    const dp = payload.datosPersonal || {};
    const ap = String(dp.apellido || "").trim().toUpperCase();
    const nom = String(dp.nombre || "").trim().toUpperCase().split(/\s+/)[0] || "";
    const dni = sbLimpiarDni(dp.dni || "");
    const email = String(dp.email_abc || "").trim().toLowerCase();
    const row = {
      apellido: ap,
      nombre: nom,
      dni: dni,
      email_abc: email,
      rol: dp.rol || "DOCENTE",
      rol_secundario: dp.rol_secundario || "",
      cursos_asignados: Array.isArray(dp.cursos_asignados) ? dp.cursos_asignados : [],
      materias_asignadas: Array.isArray(dp.materias_asignadas) ? dp.materias_asignadas : [],
      activo: true,
      updated_at: new Date().toISOString()
    };

    if (dp.id) {
      const { error } = await sb.from("nomina_personal").update(row).eq("id", dp.id);
      if (error) throw error;
    } else {
      const { error } = await sb.from("nomina_personal").insert(row);
      if (error) throw error;
    }

    // Sincronizar automáticamente con perfiles_usuarios si ya inició sesión alguna vez
    if (email || dni) {
      const conds = [];
      if (email) conds.push(`email.eq.${email}`);
      if (dni) conds.push(`dni.eq.${dni}`);
      const { data: perfHit } = await sb.from("perfiles_usuarios").select("id").or(conds.join(",")).maybeSingle();
      if (perfHit) {
        await sb.from("perfiles_usuarios").update({
          nombre: `${ap}, ${nom}`,
          dni: dni || undefined,
          rol: row.rol,
          rol_secundario: row.rol_secundario,
          cursos_permitidos: row.cursos_asignados,
          materias_docente: row.materias_asignadas
        }).eq("id", perfHit.id);
      }
    }

    await sbRegistrarAuditoria("GUARDAR_NOMINA_PERSONAL", "", `${ap}, ${nom} (${row.rol})`);
    return { ok: true };
  }

  if (accion === "eliminarPersonalNomina") {
    const { error } = await sb.from("nomina_personal").delete().eq("id", payload.idPersonal);
    if (error) throw error;
    return { ok: true };
  }

  if (accion === "buscarEstudiantesGlobal") {
    const q = sbNorm(payload.query || "");
    const qDni = sbLimpiarDni(payload.query || "");
    const { data: cursosCiclo } = await sb.from("cursos").select("id, nombre, modalidad, anio").eq("ciclo", sbContexto.cicloActual);
    const cursosMap = {};
    const cursoIds = (cursosCiclo || []).map(c => { cursosMap[c.id] = c; return c.id; });
    if (cursoIds.length === 0) return { ok: true, resultados: [] };

    const { data: estsAll, error: errE } = await sb
      .from("estudiantes")
      .select("id, curso_id, orden, nombre, grupo, estado, tipo_movimiento, motivo_movimiento, fecha_movimiento, curso_destino, fecha_ingreso, dni, adulto_responsable, email_familia, telefono_familia, telefono_familia_2")
      .in("curso_id", cursoIds)
      .order("nombre", { ascending: true });
    if (errE) throw errE;

    const filtrados = (estsAll || []).filter(e => {
      if (!q && !qDni) return true;
      const nomN = sbNorm(e.nombre);
      const dniN = sbLimpiarDni(e.dni);
      const cNom = sbNorm(cursosMap[e.curso_id]?.nombre || "");
      const adN = sbNorm(e.adulto_responsable);
      if (qDni && qDni.length >= 3 && dniN.includes(qDni)) return true;
      const tokens = q.split(/\s+/).filter(Boolean);
      const bag = `${nomN} ${dniN} ${cNom} ${adN}`;
      return tokens.every(tk => bag.includes(tk));
    }).slice(0, 60);

    return {
      ok: true,
      resultados: filtrados.map(e => ({
        id: e.id,
        orden: e.orden,
        nombre: e.nombre,
        dni: e.dni || "",
        grupo: e.grupo || "",
        estado: e.estado || "Activo",
        tipoMovimiento: e.tipo_movimiento || "ACTIVO",
        motivoMovimiento: e.motivo_movimiento || "",
        fechaMovimiento: e.fecha_movimiento || "",
        cursoDestino: e.curso_destino || "",
        fechaIngreso: e.fecha_ingreso || "",
        curso: cursosMap[e.curso_id]?.nombre || "",
        adultoResponsable: e.adulto_responsable || "",
        emailFamilia: e.email_familia || "",
        telefonoFamilia: e.telefono_familia || "",
        telefonoFamilia2: e.telefono_familia_2 || ""
      }))
    };
  }

  if (accion === "registrarMovimientoEstudiante") {
    const estId = sbContexto.filaAEstId[Number(payload.filaHoja)];
    const estRow = estId ? sbContexto.estIdObj[estId] : null;
    if (!estId || !estRow) throw new Error("Estudiante no encontrado.");

    const mv = payload.movimiento || {};
    const { error: errUpd } = await sb.from("estudiantes").update({
      estado: mv.estado || "Activo",
      tipo_movimiento: mv.tipoMovimiento || "ACTIVO",
      motivo_movimiento: mv.motivoMovimiento || "",
      fecha_movimiento: mv.fechaMovimiento || "",
      curso_destino: mv.cursoDestino || "",
      fecha_ingreso: mv.fechaIngreso || ""
    }).eq("id", estId);
    if (errUpd) throw errUpd;

    // Si es Pase Interno y se tildó copiar al curso destino, agregarlo automáticamente como Entrado
    if (mv.tipoMovimiento === "PASE_INTERNO" && mv.copiarADestino && mv.cursoDestino) {
      const { data: cursoDestRow } = await sb
        .from("cursos")
        .select("id, nombre")
        .eq("ciclo", sbContexto.cicloActual)
        .eq("nombre", mv.cursoDestino)
        .maybeSingle();

      if (cursoDestRow) {
        const { data: estsDest } = await sb.from("estudiantes").select("orden, nombre").eq("curso_id", cursoDestRow.id);
        const yaEsta = (estsDest || []).some(x => sbNorm(x.nombre) === sbNorm(estRow.nombre));
        if (!yaEsta) {
          const maxOrd = (estsDest || []).reduce((m, x) => Math.max(m, Number(x.orden || 0)), 0);
          await sb.from("estudiantes").insert({
            curso_id: cursoDestRow.id,
            orden: maxOrd + 1,
            nombre: estRow.nombre,
            grupo: "SIN ASIGNAR",
            estado: "Activo",
            tipo_movimiento: "ACTIVO",
            motivo_movimiento: `Pase desde ${cursoNom.replace(/_/g, " ")}`,
            fecha_ingreso: mv.fechaMovimiento || "",
            dni: estRow.dni || "",
            adulto_responsable: estRow.adulto_responsable || "",
            email_familia: estRow.email_familia || "",
            telefono_familia: estRow.telefono_familia || "",
            telefono_familia_2: estRow.telefono_familia_2 || ""
          });
        }
      }
    }

    await sbRegistrarAuditoria("MOVIMIENTO_MATRICULA", cursoNom, `${estRow.nombre}: ${mv.estado} (${mv.fechaMovimiento || "s/f"})`);
    return { ok: true, data: await sbObtenerDatosCurso(cursoNom, sbContexto.cicloActual) };
  }

  if (accion === "guardarDatosPersonalesEstudiante") {
    const estId = sbContexto.filaAEstId[Number(payload.filaHoja)];
    const estRow = estId ? sbContexto.estIdObj[estId] : null;
    if (!estId || !estRow) throw new Error("Estudiante no encontrado.");

    const dp = payload.datosPersonales || {};
    const upd = {};
    if (dp.fechaNacimiento !== undefined) upd.fecha_nacimiento = String(dp.fechaNacimiento || "").trim();
    if (dp.nacionalidad !== undefined) upd.nacionalidad = String(dp.nacionalidad || "").trim().toUpperCase();
    if (dp.numeroLegajo !== undefined) upd.numero_legajo = String(dp.numeroLegajo || "").trim().toUpperCase();
    if (dp.tipoDocumento !== undefined) upd.tipo_documento = String(dp.tipoDocumento || "DNI").trim().toUpperCase();
    if (dp.dni !== undefined) upd.dni = sbLimpiarDni(dp.dni);
    if (dp.domicilio !== undefined) upd.domicilio = String(dp.domicilio || "").trim().toUpperCase();
    if (dp.adultoResponsable !== undefined) upd.adulto_responsable = String(dp.adultoResponsable || "").trim().toUpperCase();
    if (dp.telefonoFamilia !== undefined) upd.telefono_familia = String(dp.telefonoFamilia || "").trim();
    if (dp.telefonoFamilia2 !== undefined) upd.telefono_familia_2 = String(dp.telefonoFamilia2 || "").trim();

    const { error: errUpd } = await sb.from("estudiantes").update(upd).eq("id", estId);
    if (errUpd) throw errUpd;

    Object.assign(estRow, upd);
    return { ok: true, actualizado: upd };
  }

  throw new Error("Acción no implementada en Supabase: " + accion);
}

// ============================================================================

// ============================================================================
// EXPORTADOR DE BACKUP COMPLETO (.JSON) — SOLO ADMIN / DIRECTIVO
// ============================================================================

async function exportarBackupCompletoSupabase() {
  const roles = sbRolesDePerfil(sbContexto.perfil);
  if (!roles.includes("ADMIN") && !roles.includes("DIRECTIVO")) {
    return mostrarToast("⚠️ Solo Administrador o Directivo puede descargar el backup completo.", 4000);
  }

  const btn = document.getElementById("btnExportarBackupCompleto");
  const statusEl = document.getElementById("lblEstadoExportBackup");
  const setSt = (msg) => { if (statusEl) statusEl.textContent = msg; };

  try {
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Generando respaldo..."; }
    setSt("⏳ Leyendo tablas de la base de datos...");

    const [
      rCiclos, rCods, rCursos, rMats, rEsts, rCals,
      rAM, rHors, rPartes, rNotifs, rActas, rPends, rNomina
    ] = await Promise.all([
      sb.from("ciclos_lectivos").select("*").order("ciclo", { ascending: true }),
      sb.from("codigos_acceso").select("*").order("rol", { ascending: true }),
      sb.from("cursos").select("*").order("ciclo", { ascending: true }).order("nombre", { ascending: true }),
      sb.from("materias").select("*").order("indice", { ascending: true }),
      sb.from("estudiantes").select("*").order("orden", { ascending: true }),
      sb.from("calificaciones").select("*"),
      sb.from("asistencias_mensual").select("*"),
      sb.from("horarios_parte").select("*").order("orden_bloque", { ascending: true }),
      sb.from("asistencias_partes").select("*").order("created_at", { ascending: true }),
      sb.from("notificaciones").select("*").order("created_at", { ascending: true }),
      sb.from("actas").select("*").order("created_at", { ascending: true }),
      sb.from("materias_pendientes").select("*").order("created_at", { ascending: true }),
      sb.from("nomina_personal").select("*").order("apellido", { ascending: true })
    ]);

    const ciclosLectivos = (rCiclos.data || []).map(c => ({
      ciclo: c.ciclo, etiqueta: c.etiqueta, estado: c.estado
    }));

    const codigosAcceso = (rCods.data || []).map(x => ({
      rol: x.rol, codigo: x.codigo, descripcion: x.descripcion || ""
    }));

    // Indexar por curso_id y estudiante_id
    const matsPorCurso = {};
    const matIdAIdx = {};
    (rMats.data || []).forEach(m => {
      matIdAIdx[m.id] = m.indice;
      if (!matsPorCurso[m.curso_id]) matsPorCurso[m.curso_id] = [];
      matsPorCurso[m.curso_id].push(m);
    });

    const calsPorEst = {};
    (rCals.data || []).forEach(c => {
      const idxM = matIdAIdx[c.materia_id];
      if (idxM === undefined) return;
      if (!calsPorEst[c.estudiante_id]) calsPorEst[c.estudiante_id] = {};
      calsPorEst[c.estudiante_id][idxM] = {
        val1: c.val1 || "", cal1: c.cal1 || "", val2: c.val2 || "", cal2: c.cal2 || "",
        int1: c.int1 || "", intDic: c.int_dic || "", intFeb: c.int_feb || "", final: c.final || ""
      };
    });

    const amPorEst = {};
    (rAM.data || []).forEach(am => { amPorEst[am.estudiante_id] = am; });

    const estsPorCurso = {};
    (rEsts.data || []).forEach(e => {
      if (!estsPorCurso[e.curso_id]) estsPorCurso[e.curso_id] = [];
      estsPorCurso[e.curso_id].push(e);
    });

    const horsPorCurso = {};
    (rHors.data || []).forEach(h => {
      if (!horsPorCurso[h.curso_id]) horsPorCurso[h.curso_id] = [];
      horsPorCurso[h.curso_id].push(h);
    });

    const partesPorCurso = {};
    (rPartes.data || []).forEach(p => {
      if (!partesPorCurso[p.curso_id]) partesPorCurso[p.curso_id] = [];
      partesPorCurso[p.curso_id].push(p);
    });

    const notifsPorCurso = {};
    (rNotifs.data || []).forEach(n => {
      if (!notifsPorCurso[n.curso_id]) notifsPorCurso[n.curso_id] = [];
      notifsPorCurso[n.curso_id].push(n);
    });

    const actasPorCurso = {};
    (rActas.data || []).forEach(a => {
      if (!actasPorCurso[a.curso_id]) actasPorCurso[a.curso_id] = [];
      actasPorCurso[a.curso_id].push(a);
    });

    const cursosPorCiclo = {};
    let totalCursos = 0, totalEsts = 0;

    (rCursos.data || []).forEach(c => {
      totalCursos++;
      const cicloKey = String(c.ciclo || "2026");
      if (!cursosPorCiclo[cicloKey]) cursosPorCiclo[cicloKey] = [];

      const estsCurso = (estsPorCurso[c.id] || []).map(e => {
        totalEsts++;
        const am = amPorEst[e.id] || {};
        const mesesObj = {};
        SB_MESES.forEach((mNom, mIdx) => {
          mesesObj[mNom] = Number(am[SB_MESES_COLS[mIdx]] || 0);
        });
        return {
          orden: e.orden,
          nombre: e.nombre,
          grupo: e.grupo || "SIN ASIGNAR",
          estado: e.estado || "Activo",
          tipoMovimiento: e.tipo_movimiento || "ACTIVO",
          motivoMovimiento: e.motivo_movimiento || "",
          fechaMovimiento: e.fecha_movimiento || "",
          cursoDestino: e.curso_destino || "",
          fechaIngreso: e.fecha_ingreso || "",
          fechaNacimiento: e.fecha_nacimiento || "",
          nacionalidad: e.nacionalidad || "",
          numeroLegajo: e.numero_legajo || "",
          tipoDocumento: e.tipo_documento || "DNI",
          domicilio: e.domicilio || "",
          dni: e.dni || "",
          adultoResponsable: e.adulto_responsable || "",
          emailFamilia: e.email_familia || "",
          telefonoFamilia: e.telefono_familia || "",
          telefonoFamilia2: e.telefono_familia_2 || "",
          notas: calsPorEst[e.id] || {},
          inasistencias: { meses: mesesObj }
        };
      });

      cursosPorCiclo[cicloKey].push({
        nombre: c.nombre,
        esCicloBasico: Boolean(c.es_ciclo_basico),
        meta: {
          ciclo: c.ciclo_nivel || "SIN_CLASIFICAR",
          anio: c.anio || 0,
          modalidad: c.modalidad || "SIN_CLASIFICAR",
          grupoTaller1: c.grupo_taller_1 || "",
          grupoTaller2: c.grupo_taller_2 || ""
        },
        materias: (matsPorCurso[c.id] || []).map(m => ({
          indice: m.indice,
          nombre: m.nombre,
          esSubTallerCB: Boolean(m.es_sub_taller_cb),
          esResumenTallerCB: Boolean(m.es_resumen_taller_cb)
        })),
        estudiantes: estsCurso,
        horarioParte: {
          preceptores: {
            tm: c.preceptor_tm || "___________",
            tt: c.preceptor_tt || "___________",
            tv: c.preceptor_tv || "___________"
          },
          bloques: (horsPorCurso[c.id] || []).map(b => ({
            dia: b.dia, horario: b.horario, turno: b.turno, grupo: b.grupo,
            materia: b.materia, profesor: b.profesor, modalidad: b.modalidad || "TEORIA",
            esTaller: Boolean(b.es_taller)
          }))
        },
        historialAsistencias: (partesPorCurso[c.id] || []).map(p => ({
          fecha: p.fecha, mes: p.mes, turnoGrupo: p.turno_grupo,
          preceptor: p.preceptor || "", matricula: p.matricula || 0,
          presentes: p.presentes || 0, ausentes: p.ausentes || 0, tardes: p.tardes || 0,
          valorAusencia: Number(p.valor_ausencia || 0.5), estadoDia: p.estado_dia || "NORMAL",
          motivoDia: p.motivo_dia || "", materiasSinProfesor: p.materias_sin_profesor || [],
          nominaAusentes: p.nomina_ausentes || "Sin ausentes", nominaTardes: p.nomina_tardes || "Sin tardes",
          observaciones: p.observaciones || ""
        })),
        notificaciones: (notifsPorCurso[c.id] || []).map(n => ({
          ordenAlumno: n.orden_alumno || "", nombreAlumno: n.nombre_alumno || "",
          dniAlumno: n.dni_alumno || "", tipo: n.tipo || "COMUNICADO",
          asunto: n.asunto || "", mensaje: n.mensaje || "",
          fechaCitacion: n.fecha_citacion || "", horaCitacion: n.hora_citacion || "",
          emailDestino: n.email_destino || "", estadoLectura: n.estado_lectura || "PENDIENTE",
          fechaLectura: n.fecha_lectura || null, leidoPor: n.leido_por || "",
          emitidoPor: n.emitido_por || ""
        })),
        actas: (actasPorCurso[c.id] || []).map(a => ({
          fecha: a.fecha || "", hora: a.hora || "", ordenAlumno: a.orden_alumno || "",
          nombreAlumno: a.nombre_alumno || "", dniAlumno: a.dni_alumno || "",
          tipoActa: a.tipo_acta || "", escalon: a.escalon || "",
          reservada: Boolean(a.reservada), totalFaltas: a.total_faltas || "0",
          adultoResponsable: a.adulto_responsable || "", autoridades: a.autoridades || "",
          cuerpoTexto: a.cuerpo_texto || "", labradaPor: a.labrada_por || ""
        }))
      });
    });

    const materiasPendientes = (rPends.data || []).map(p => ({
      dniAlumno: p.dni_alumno || "", nombreAlumno: p.nombre_alumno || "",
      cursoActual: p.curso_actual || "", anioOrigen: p.anio_origen || "",
      materia: p.materia || "", area: p.area || "TEORIA",
      condicion: p.condicion || "COMISION_EVALUADORA", estado: p.estado || "PENDIENTE",
      notaAcreditacion: p.nota_acreditacion || "", instanciaFecha: p.instancia_fecha || "",
      observaciones: p.observaciones || "", cargadoPor: p.cargado_por || ""
    }));

    const nominaPersonal = (rNomina.data || []).map(np => ({
      apellido: np.apellido || "", nombre: np.nombre || "", dni: np.dni || "",
      email_abc: np.email_abc || "", rol: np.rol || "DOCENTE",
      rol_secundario: np.rol_secundario || "", cursos_asignados: np.cursos_asignados || [],
      materias_asignadas: np.materias_asignadas || [], activo: np.activo !== false
    }));

    const backupObj = {
      version: "eest2-supabase-backup-v2",
      institucion: "E.E.S.T. N° 2 San Fernando",
      exportadoEn: new Date().toISOString(),
      exportadoPor: sbContexto.perfil?.email || "",
      ciclosLectivos,
      codigosAcceso,
      cursosPorCiclo,
      materiasPendientes,
      nominaPersonal
    };

    const blob = new Blob([JSON.stringify(backupObj, null, 2)], { type: "application/json;charset=utf-8" });
    const hoy = new Date();
    const fechaSlug = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
    const filename = `backup_eest2_${fechaSlug}.json`;

    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);

    await sbRegistrarAuditoria("EXPORTAR_BACKUP_COMPLETO", "", `${totalCursos} cursos, ${totalEsts} estudiantes`);
    setSt(`✅ Backup descargado: ${filename} (${totalCursos} cursos, ${totalEsts} estudiantes).`);
    mostrarToast(`✅ Respaldo ${filename} descargado`, 4500);
  } catch (err) {
    setSt("⚠️ Error al exportar: " + err.message);
    mostrarToast("⚠️ Error al exportar: " + err.message, 5000);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "📤 Descargar Backup Completo (.json)"; }
  }
}

// ============================================================================
// IMPORTADOR DE BACKUP JSON COMPLETO (1 CLIC)
// ============================================================================

async function importarBackupJSONDesdeArchivo(inputFile) {
  const file = inputFile?.files?.[0];
  if (!file) return;
  const statusEl = document.getElementById("lblEstadoImportBackup");
  const setSt = (msg) => { if (statusEl) statusEl.textContent = msg; };

  try {
    setSt("⏳ Leyendo archivo JSON...");
    const txt = await file.text();
    const backup = JSON.parse(txt);

    // 1. Ciclos lectivos
    setSt("⏳ Importando ciclos lectivos...");
    for (const c of (backup.ciclosLectivos || [])) {
      await sb.from("ciclos_lectivos").upsert({
        ciclo: String(c.ciclo),
        etiqueta: c.etiqueta || `Ciclo ${c.ciclo}`,
        estado: c.estado || "ACTIVO"
      }, { onConflict: "ciclo" });
    }

    // 2. Códigos de acceso
    if ((backup.codigosAcceso || []).length > 0) {
      await sb.from("codigos_acceso").upsert(backup.codigosAcceso.map(x => ({
        rol: x.rol, codigo: x.codigo, descripcion: x.descripcion || ""
      })), { onConflict: "rol" });
    }

    // 3. Cursos por ciclo
    const ciclosKeys = Object.keys(backup.cursosPorCiclo || {});
    let totalCursos = 0, totalEsts = 0;

    for (const cicloStr of ciclosKeys) {
      const cursosArr = backup.cursosPorCiclo[cicloStr] || [];
      for (const cData of cursosArr) {
        totalCursos++;
        setSt(`⏳ Importando curso ${cData.nombre} (${cicloStr})...`);
        const meta = cData.meta || sbInferirMetaDefault(cData.nombre);
        const prec = (cData.horarioParte && cData.horarioParte.preceptores) || {};

        const { data: cursoRow, error: errC } = await sb.from("cursos").upsert({
          ciclo: cicloStr,
          nombre: cData.nombre,
          ciclo_nivel: meta.ciclo || "SIN_CLASIFICAR",
          anio: Number(meta.anio || 0),
          modalidad: meta.modalidad || "SIN_CLASIFICAR",
          grupo_taller_1: meta.grupoTaller1 || "",
          grupo_taller_2: meta.grupoTaller2 || "",
          es_ciclo_basico: Boolean(cData.esCicloBasico),
          preceptor_tm: prec.tm || "___________",
          preceptor_tt: prec.tt || "___________",
          preceptor_tv: prec.tv || "___________"
        }, { onConflict: "ciclo,nombre" }).select().single();
        if (errC) throw errC;

        // Limpiar datos previos del curso para reimportación idempotente
        await Promise.all([
          sb.from("materias").delete().eq("curso_id", cursoRow.id),
          sb.from("estudiantes").delete().eq("curso_id", cursoRow.id),
          sb.from("horarios_parte").delete().eq("curso_id", cursoRow.id),
          sb.from("asistencias_partes").delete().eq("curso_id", cursoRow.id)
        ]);

        // Materias
        const matIdxAId = {};
        if ((cData.materias || []).length > 0) {
          const { data: insMats } = await sb.from("materias").insert(cData.materias.map((m, i) => ({
            curso_id: cursoRow.id,
            indice: m.indice !== undefined ? m.indice : i,
            nombre: m.nombre,
            es_sub_taller_cb: Boolean(m.esSubTallerCB),
            es_resumen_taller_cb: Boolean(m.esResumenTallerCB)
          }))).select();
          (insMats || []).forEach(im => { matIdxAId[im.indice] = im.id; });
        }

        // Estudiantes + calificaciones + asistencia mensual
        if ((cData.estudiantes || []).length > 0) {
          const { data: insEsts } = await sb.from("estudiantes").insert(cData.estudiantes.map((e, i) => ({
            curso_id: cursoRow.id,
            orden: Number(e.orden || (i + 1)),
            nombre: e.nombre,
            grupo: e.grupo || "SIN ASIGNAR",
            estado: e.estado || "Activo",
            tipo_movimiento: e.tipoMovimiento || "ACTIVO",
            motivo_movimiento: e.motivoMovimiento || "",
            fecha_movimiento: e.fechaMovimiento || "",
            curso_destino: e.cursoDestino || "",
            fecha_ingreso: e.fechaIngreso || "",
            fecha_nacimiento: e.fechaNacimiento || "",
            nacionalidad: e.nacionalidad || "",
            numero_legajo: e.numeroLegajo || "",
            tipo_documento: e.tipoDocumento || "DNI",
            domicilio: e.domicilio || "",
            dni: sbLimpiarDni(e.dni || ""),
            adulto_responsable: e.adultoResponsable || "",
            email_familia: e.emailFamilia || "",
            telefono_familia: e.telefonoFamilia || "",
            telefono_familia_2: e.telefonoFamilia2 || ""
          }))).select();

          const calsBatch = [];
          const amBatch = [];

          (insEsts || []).forEach((estDB, idx) => {
            totalEsts++;
            const orig = cData.estudiantes[idx];
            if (!orig) return;

            if (orig.notas) {
              Object.keys(orig.notas).forEach(idxMat => {
                const matId = matIdxAId[Number(idxMat)];
                const nm = orig.notas[idxMat];
                if (!matId || !nm) return;
                if (nm.val1 || nm.cal1 || nm.val2 || nm.cal2 || nm.int1 || nm.intDic || nm.intFeb || nm.final) {
                  calsBatch.push({
                    estudiante_id: estDB.id,
                    materia_id: matId,
                    val1: nm.val1 || "", cal1: nm.cal1 || "", val2: nm.val2 || "", cal2: nm.cal2 || "",
                    int1: nm.int1 || "", int_dic: nm.intDic || "", int_feb: nm.intFeb || "", final: nm.final || ""
                  });
                }
              });
            }

            if (orig.inasistencias && orig.inasistencias.meses) {
              const amObj = { estudiante_id: estDB.id };
              SB_MESES.forEach((mNom, mIdx) => {
                amObj[SB_MESES_COLS[mIdx]] = Number(orig.inasistencias.meses[mNom] || 0);
              });
              amBatch.push(amObj);
            }
          });

          if (calsBatch.length > 0) await sb.from("calificaciones").insert(calsBatch);
          if (amBatch.length > 0) await sb.from("asistencias_mensual").insert(amBatch);
        }

        // Horarios
        const bloques = (cData.horarioParte && cData.horarioParte.bloques) || [];
        if (bloques.length > 0) {
          await sb.from("horarios_parte").insert(bloques.map((b, i) => ({
            curso_id: cursoRow.id, dia: b.dia, horario: b.horario, turno: b.turno, grupo: b.grupo,
            materia: b.materia, profesor: b.profesor, modalidad: b.modalidad || "TEORIA",
            es_taller: Boolean(b.esTaller), orden_bloque: i
          })));
        }

        // Historial asistencias
        if ((cData.historialAsistencias || []).length > 0) {
          const partesMap = new Map();
          cData.historialAsistencias.forEach(p => {
            const k = `${p.fecha}::${p.turnoGrupo}`;
            if (!partesMap.has(k)) {
              partesMap.set(k, {
                curso_id: cursoRow.id, fecha: p.fecha, mes: p.mes, turno_grupo: p.turnoGrupo,
                preceptor: p.preceptor || "", matricula: Number(p.matricula || 0),
                presentes: Number(p.presentes || 0), ausentes: Number(p.ausentes || 0), tardes: Number(p.tardes || 0),
                valor_ausencia: Number(p.valorAusencia || 0.5), estado_dia: p.estadoDia || "NORMAL",
                materias_sin_profesor: p.materiasSinProfesor || [],
                nomina_ausentes: p.nominaAusentes || "Sin ausentes", nomina_tardes: p.nominaTardes || "Sin tardes"
              });
            }
          });
          await sb.from("asistencias_partes").insert(Array.from(partesMap.values()));
        }

        // Notificaciones del curso (si vienen en el backup v2)
        if ((cData.notificaciones || []).length > 0) {
          await sb.from("notificaciones").delete().eq("curso_id", cursoRow.id);
          await sb.from("notificaciones").insert(cData.notificaciones.map(n => ({
            curso_id: cursoRow.id,
            orden_alumno: String(n.ordenAlumno || ""),
            nombre_alumno: n.nombreAlumno || "",
            dni_alumno: sbLimpiarDni(n.dniAlumno || ""),
            tipo: n.tipo || "COMUNICADO",
            asunto: n.asunto || "",
            mensaje: n.mensaje || "",
            fecha_citacion: n.fechaCitacion || "",
            hora_citacion: n.horaCitacion || "",
            email_destino: n.emailDestino || "",
            estado_lectura: n.estadoLectura || "PENDIENTE",
            fecha_lectura: n.fechaLectura || null,
            leido_por: n.leidoPor || "",
            emitido_por: n.emitidoPor || ""
          })));
        }

        // Actas del curso (si vienen en el backup v2)
        if ((cData.actas || []).length > 0) {
          await sb.from("actas").delete().eq("curso_id", cursoRow.id);
          await sb.from("actas").insert(cData.actas.map(a => ({
            curso_id: cursoRow.id,
            fecha: a.fecha || "",
            hora: a.hora || "",
            orden_alumno: String(a.ordenAlumno || ""),
            nombre_alumno: a.nombreAlumno || "",
            dni_alumno: sbLimpiarDni(a.dniAlumno || ""),
            tipo_acta: a.tipoActa || "",
            escalon: a.escalon || "",
            reservada: Boolean(a.reservada),
            total_faltas: String(a.totalFaltas || "0"),
            adulto_responsable: a.adultoResponsable || "",
            autoridades: a.autoridades || "",
            cuerpo_texto: a.cuerpoTexto || "",
            labrada_por: a.labradaPor || ""
          })));
        }
      }
    }

    // 4. Materias pendientes globales
    if ((backup.materiasPendientes || []).length > 0) {
      setSt("⏳ Importando materias pendientes...");
      await sb.from("materias_pendientes").insert(backup.materiasPendientes.map(p => ({
        dni_alumno: sbLimpiarDni(p.dniAlumno), nombre_alumno: p.nombreAlumno, curso_actual: p.cursoActual,
        anio_origen: p.anioOrigen, materia: p.materia, area: p.area || "TEORIA",
        condicion: p.condicion || "COMISION_EVALUADORA", estado: p.estado || "PENDIENTE",
        nota_acreditacion: p.notaAcreditacion || "", instancia_fecha: p.instanciaFecha || "",
        observaciones: p.observaciones || "", cargado_por: p.cargadoPor || ""
      })));
    }

    // 5. Nómina de personal (si viene en el backup v2)
    if ((backup.nominaPersonal || []).length > 0) {
      setSt("⏳ Importando nómina de personal...");
      for (const np of backup.nominaPersonal) {
        await sb.from("nomina_personal").upsert({
          apellido: np.apellido || "",
          nombre: np.nombre || "",
          dni: sbLimpiarDni(np.dni || ""),
          email_abc: String(np.email_abc || "").toLowerCase(),
          rol: np.rol || "DOCENTE",
          rol_secundario: np.rol_secundario || "",
          cursos_asignados: np.cursos_asignados || [],
          materias_asignadas: np.materias_asignadas || [],
          activo: np.activo !== false
        }, { onConflict: "email_abc" });
      }
    }

    setSt(`✅ Importación exitosa: ${totalCursos} curso(s) y ${totalEsts} estudiante(s) restaurados en la base de datos.`);
    mostrarToast("✅ Backup importado a Supabase", 4500);
    await cargarDatosDesdeSheet("", false);
  } catch (err) {
    setSt("⚠️ Error al importar: " + err.message);
    mostrarToast("⚠️ Error al importar: " + err.message, 5000);
  } finally {
    if (inputFile) inputFile.value = "";
  }
}

// ============================================================================
// INTERCEPTOR TRANSPARENTE DE fetch() HACIA SUPABASE
// ============================================================================

const fetchPrevioAntesSupabase = window.fetch.bind(window);
window.fetch = async function(input, init) {
  const url = typeof input === "string" ? input : input.url;
  if (url && (url.includes("script.google.com") || url === scriptUrl) && init && init.method && init.method.toUpperCase() === "POST" && init.body) {
    try {
      const payload = JSON.parse(init.body);
      const resObj = await manejarAccionSupabase(payload);
      return new Response(JSON.stringify(resObj), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    } catch (err) {
      return new Response(JSON.stringify({ ok: false, error: err.message || String(err) }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
  }
  return fetchPrevioAntesSupabase(input, init);
};

// Arranque automático de sesión con Supabase Auth al cargar la página
window.addEventListener("DOMContentLoaded", () => {
  // Ocultar botones que ya no hacen falta con Google Auth (Clave y URL Script)
  const btnClave = document.querySelector('button[onclick="cambiarMiPropiaClavePrompt()"]');
  if (btnClave) btnClave.style.display = "none";
  const btnCfgUrl = document.getElementById("btnHeaderConfigUrl");
  if (btnCfgUrl) btnCfgUrl.style.display = "none";

  sb.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_IN" && session && !sbContexto.perfil && !sbVerificandoSesion) {
      sbVerificarSesionInicial();
    }
  });
  sbVerificarSesionInicial();
});
