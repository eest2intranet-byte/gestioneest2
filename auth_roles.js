// ============================================================================
// AUTH_ROLES.JS — Login, Permisos, Roles Duales, Usuarios y Mis Cargos
// ============================================================================

let modoLoginSeleccionado = ""; // "" (bienvenida) | "FAMILIA" | "PERSONAL"

function seleccionarModoLogin(modo) {
  modoLoginSeleccionado = (modo === "FAMILIA") ? "FAMILIA" : "PERSONAL";
  const stepWelcome = document.getElementById("loginStepWelcome");
  const stepForm = document.getElementById("loginStepForm");
  const badge = document.getElementById("loginModeBadge");
  const hint = document.getElementById("loginHintBox");
  const lblUser = document.getElementById("lblAuthInputUser");
  const lblPass = document.getElementById("lblAuthInputPass");
  const inpUser = document.getElementById("authInputUser");
  const inpPass = document.getElementById("authInputPass");
  const btnSubmit = document.getElementById("btnSubmitLogin");
  const errBanner = document.getElementById("loginErrorBanner");

  if (errBanner) errBanner.style.display = "none";
  if (stepWelcome) stepWelcome.style.display = "none";
  if (stepForm) stepForm.style.display = "block";

  if (modoLoginSeleccionado === "FAMILIA") {
    if (badge) {
      badge.textContent = "👨‍👩‍👧 Portal de Familias";
      badge.className = "login-mode-pill mode-familia";
    }
    if (hint) {
      hint.innerHTML = "Ingresá el <b>DNI del estudiante</b> (sin puntos). En tu primer ingreso, la contraseña es el mismo DNI.";
      hint.style.display = "block";
    }
    if (lblUser) lblUser.textContent = "DNI del Estudiante (sin puntos)";
    if (lblPass) lblPass.textContent = "Contraseña o PIN";
    if (inpUser) {
      inpUser.placeholder = "Ej: 47839104";
      inpUser.setAttribute("inputmode", "numeric");
    }
    if (inpPass) inpPass.placeholder = "DNI del estudiante o tu clave";
    if (btnSubmit) {
      btnSubmit.className = "btn-main btn-w4b";
      btnSubmit.textContent = "Ingresar al Portal de Familias";
    }
  } else {
    if (badge) {
      badge.textContent = "🏫 Personal Escolar";
      badge.className = "login-mode-pill mode-personal";
    }
    if (hint) {
      hint.style.display = "none";
    }
    if (lblUser) lblUser.textContent = "Usuario";
    if (lblPass) lblPass.textContent = "Contraseña";
    if (inpUser) {
      inpUser.placeholder = "Tu usuario institucional";
      inpUser.setAttribute("inputmode", "text");
    }
    if (inpPass) inpPass.placeholder = "Tu contraseña";
    if (btnSubmit) {
      btnSubmit.className = "btn-main btn-print-blue";
      btnSubmit.textContent = "Ingresar al Sistema";
    }
  }

  const boxReg = document.getElementById("boxLinkRegistroPersonal");
  if (boxReg) boxReg.style.display = (modoLoginSeleccionado === "PERSONAL") ? "block" : "none";
  const stepReg = document.getElementById("loginStepRegister");
  if (stepReg) stepReg.style.display = "none";
  const stepRec = document.getElementById("loginStepRecover");
  if (stepRec) stepRec.style.display = "none";

  if (inpUser) {
    inpUser.value = sesionAuth.usuario || "";
    setTimeout(() => inpUser.focus(), 60);
  }
}

function volverABienvenidaLogin() {
  modoLoginSeleccionado = "";
  const stepWelcome = document.getElementById("loginStepWelcome");
  const stepForm = document.getElementById("loginStepForm");
  const stepReg = document.getElementById("loginStepRegister");
  const errBanner = document.getElementById("loginErrorBanner");
  if (errBanner) errBanner.style.display = "none";
  if (stepForm) stepForm.style.display = "none";
  if (stepReg) stepReg.style.display = "none";
  if (stepWelcome) stepWelcome.style.display = "block";
}

function abrirRegistroPersonalLogin() {
  document.getElementById("loginStepWelcome").style.display = "none";
  document.getElementById("loginStepForm").style.display = "none";
  const stepRec = document.getElementById("loginStepRecover");
  if (stepRec) stepRec.style.display = "none";
  document.getElementById("loginStepRegister").style.display = "block";
  document.getElementById("regSubStep1").style.display = "block";
  document.getElementById("regSubStep2").style.display = "none";
  const err = document.getElementById("regErrorBanner");
  if (err) err.style.display = "none";
}

function volverALoginPersonalDesdeRegistro() {
  seleccionarModoLogin("PERSONAL");
}

function mostrarErrorRegistro(msg) {
  const err = document.getElementById("regErrorBanner");
  if (!err) return;
  if (msg) {
    err.textContent = msg;
    err.style.display = "block";
  } else {
    err.style.display = "none";
  }
}

async function solicitarPinRegistroPersonal() {
  mostrarErrorRegistro("");
  const dni = document.getElementById("regInputDni")?.value.trim() || "";
  const nombre = document.getElementById("regInputNombre")?.value.trim() || "";
  const emailAbc = document.getElementById("regInputEmail")?.value.trim() || "";
  const clave = document.getElementById("regInputPass")?.value.trim() || "";
  const codigoSector1 = document.getElementById("regInputCod1")?.value.trim() || "";
  const codigoSector2 = document.getElementById("regInputCod2")?.value.trim() || "";

  if (!dni || !nombre || !emailAbc || !clave || !codigoSector1) {
    return mostrarErrorRegistro("Completá DNI, Apellido y Nombre, correo @abc.gob.ar, contraseña y Código de Sector.");
  }

  const btn = document.getElementById("btnRegSolicitarPin");
  try {
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Enviando código..."; }
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "solicitarRegistroPersonal",
        dni, nombre, emailAbc, clave, codigoSector1, codigoSector2
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    document.getElementById("regLblEmailEnviado").textContent = json.resultado.emailAbc;
    document.getElementById("regSubStep1").style.display = "none";
    document.getElementById("regSubStep2").style.display = "block";
    document.getElementById("regInputPin").value = "";
    setTimeout(() => document.getElementById("regInputPin").focus(), 60);
  } catch (err) {
    mostrarErrorRegistro(err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "📧 Enviar código de verificación a mi @abc.gob.ar"; }
  }
}

async function confirmarPinRegistroPersonal() {
  mostrarErrorRegistro("");
  const dni = document.getElementById("regInputDni")?.value.trim() || "";
  const pin = document.getElementById("regInputPin")?.value.trim() || "";
  if (!pin || pin.length < 6) return mostrarErrorRegistro("Ingresá el código de 6 dígitos que llegó a tu @abc.gob.ar.");

  const btn = document.getElementById("btnRegConfirmarPin");
  try {
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Activando cuenta..."; }
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "confirmarRegistroPersonal",
        dni, pin
      })
    });
    const json = await resp.json();
    if (!json.ok || !json.token) throw new Error(json.error || "No se pudo confirmar el registro.");

    sesionAuth.usuario = dni;
    sesionAuth.token = json.token;
    sessionStorage.setItem("eest2_auth_user", dni);
    sessionStorage.setItem("eest2_auth_token", json.token);
    localStorage.setItem("eest2_auth_user", dni);
    localStorage.setItem("eest2_auth_token", json.token);

    document.getElementById("loginOverlayScreen").classList.remove("open");
    aplicarDatosRecibidos(json.data, false);
    actualizarSubtituloHeader();

    const rAuto = json.resumenAutoAsignacion || {};
    mostrarToast(`✅ Cuenta activada (${rAuto.cursosPreceptor || 0} cursos PR, ${rAuto.materiasDocente || 0} materias Doc detectadas)`, 4500);

    if ((json.data.cursos || []).length === 0) {
      abrirModalMisAsignaciones();
    }
  } catch (err) {
    mostrarErrorRegistro(err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "✅ Confirmar y Activar mi Cuenta"; }
  }
}

function mostrarPantallaLogin(msgError) {
  const banner = document.getElementById("loginErrorBanner");
  const sw = document.getElementById("loginStepWelcome");
  const sg = document.getElementById("loginStepGoogleConfirm");
  const op = document.getElementById("loginStepOnboardPersonal");
  const of = document.getElementById("loginStepOnboardFamilia");
  if (sg) sg.style.display = "none";
  if (op) op.style.display = "none";
  if (of) of.style.display = "none";
  if (sw) sw.style.display = "block";
  if (banner) {
    if (msgError) {
      banner.textContent = msgError;
      banner.style.display = "block";
    } else {
      banner.style.display = "none";
    }
  }
  document.getElementById("loginOverlayScreen").classList.add("open");
}

async function iniciarSesionSistema() {
  const u = document.getElementById("authInputUser").value.trim();
  const c = document.getElementById("authInputPass").value.trim();
  const recordar = document.getElementById("authChkRemember").checked;

  if (!u || !c) {
    mostrarPantallaLogin(
      modoLoginSeleccionado === "FAMILIA"
        ? "Ingresá el DNI del estudiante y la contraseña."
        : "Ingresá tu usuario y tu contraseña."
    );
    return;
  }

  const btn = document.getElementById("btnSubmitLogin");
  btn.disabled = true;
  btn.textContent = "Verificando...";

  try {
    const ultimoCurso = localStorage.getItem("eest2_ultimo_curso") || "";
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "login",
        authUsuario: u,
        authClave: c,
        curso: ultimoCurso,
        ciclo: cicloSeleccionado || ""
      })
    });
    const json = await resp.json();
    if (!json.ok || !json.token) {
      throw new Error(json.error || "Usuario o contraseña incorrectos.");
    }

    sesionAuth.usuario = u;
    sesionAuth.token = json.token;
    sessionStorage.setItem("eest2_auth_user", u);
    sessionStorage.setItem("eest2_auth_token", json.token);

    if (recordar) {
      localStorage.setItem("eest2_auth_user", u);
      localStorage.setItem("eest2_auth_token", json.token);
    } else {
      localStorage.removeItem("eest2_auth_user");
      localStorage.removeItem("eest2_auth_token");
    }

    document.getElementById("authInputPass").value = "";
    document.getElementById("loginOverlayScreen").classList.remove("open");

    aplicarDatosRecibidos(json.data, false);
    actualizarSubtituloHeader();

    if (json.debeCambiarClave) {
      abrirModalCambioClaveObligatorio();
    } else if (!esRolFamiliaActual() && primeraCargaApp) {
      primeraCargaApp = false;
      abrirModalSelectorCurso(false);
    }
  } catch (err) {
    mostrarPantallaLogin(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = (modoLoginSeleccionado === "FAMILIA")
      ? "Ingresar al Portal de Familias"
      : "Ingresar al Sistema";
  }
}

async function cerrarSesionActual() {
  if (!confirm("¿Querés cerrar tu sesión actual?")) return;
  const tokenSalir = sesionAuth.token;
  sesionAuth = { usuario: "", token: "" };
  localStorage.removeItem("eest2_auth_user");
  localStorage.removeItem("eest2_auth_token");
  localStorage.removeItem("eest2_auth_pass");
  sessionStorage.removeItem("eest2_auth_user");
  sessionStorage.removeItem("eest2_auth_token");
  document.getElementById("authInputPass").value = "";

  if (tokenSalir) {
    try {
      await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ accion: "logout", authToken: tokenSalir })
      });
    } catch (e) {}
  }
  mostrarPantallaLogin("");
}

function abrirModalCambioClaveObligatorio() {
  const modal = document.getElementById("modalCambioClaveObligatorio");
  if (!modal) return;
  document.getElementById("inpClaveOblig1").value = "";
  document.getElementById("inpClaveOblig2").value = "";
  const errBox = document.getElementById("errClaveOblig");
  if (errBox) errBox.style.display = "none";
  modal.classList.add("open");
}

async function confirmarCambioClaveObligatorio() {
  const c1 = document.getElementById("inpClaveOblig1").value.trim();
  const c2 = document.getElementById("inpClaveOblig2").value.trim();
  const errBox = document.getElementById("errClaveOblig");

  const mostrarErr = (msg) => {
    if (errBox) { errBox.textContent = msg; errBox.style.display = "block"; }
  };

  if (c1.length < 6) return mostrarErr("La nueva contraseña debe tener al menos 6 caracteres.");
  if (c1 !== c2) return mostrarErr("Las contraseñas no coinciden.");

  const btn = document.getElementById("btnGuardarClaveOblig");
  try {
    if (btn) { btn.disabled = true; btn.textContent = "Guardando..."; }
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: "cambiarMiClave", nuevaClave: c1 })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    document.getElementById("modalCambioClaveObligatorio").classList.remove("open");
    mostrarToast("Contraseña actualizada");
  } catch (err) {
    mostrarErr(err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Guardar nueva contraseña"; }
  }
}

let rolSimuladoAdmin = ""; // "" = Rol real | "DIRECTIVO" | "SECRETARIA" | "JEFE_PR" | "EOE" | "PRECEPTOR" | "DOCENTE" | "FAMILIA"

function obtenerRolesRealesUsuario() {
  if (!estado.usuarioActual) return [];
  if (Array.isArray(estado.usuarioActual.roles) && estado.usuarioActual.roles.length > 0) {
    return estado.usuarioActual.roles.map(r => String(r).toUpperCase());
  }
  const arr = [];
  const r1 = String(estado.usuarioActual.rol || "").toUpperCase();
  const r2 = String(estado.usuarioActual.rolSecundario || "").toUpperCase();
  if (r1) arr.push(r1);
  if (r2 && r2 !== r1) arr.push(r2);
  return arr;
}

function esAdminRealActual() {
  return obtenerRolesRealesUsuario().includes("ADMIN");
}

function cambiarPerspectivaAdmin(nuevoRol) {
  if (!esAdminRealActual()) return;
  rolSimuladoAdmin = String(nuevoRol || "").trim().toUpperCase();
  if (rolSimuladoAdmin === "ADMIN") rolSimuladoAdmin = "";
  aplicarDatosRecibidos(estado, true);
  actualizarSubtituloHeader();
  mostrarToast(rolSimuladoAdmin ? `🧪 Viendo la app como: ${rolSimuladoAdmin}` : "🛡️ Volviste a tu vista completa de Administrador");
}

const ETIQUETAS_ROLES_UI = {
  ADMIN: "🛡️ Administrador",
  DIRECTIVO: "🏛️ Directivo",
  SECRETARIA: "🗂️ Secretaría",
  JEFE_PR: "⭐ Jefatura PR",
  EOE: "🤝 EOE",
  PRECEPTOR: "📋 Preceptor/a",
  DOCENTE: "📚 Docente",
  FAMILIA: "👨‍👩‍👧 Familia"
};

let rolActivoDual = localStorage.getItem("eest2_rol_activo_dual") || "";

function obtenerRolesActuales() {
  if (!estado.usuarioActual) return [];
  if (esAdminRealActual() && rolSimuladoAdmin) {
    return [rolSimuladoAdmin];
  }
  const reales = obtenerRolesRealesUsuario();
  if (reales.length >= 2 && !esAdminRealActual()) {
    const elegido = reales.includes(rolActivoDual) ? rolActivoDual : reales[0];
    return [elegido];
  }
  return reales;
}

function renderBarraSelectorRolDual() {
  const bar = document.getElementById("dualRoleSwitcherBar");
  const wrap = document.getElementById("dualRoleButtonsWrap");
  const hint = document.getElementById("dualRoleHintTxt");
  if (!bar || !wrap) return;

  const reales = obtenerRolesRealesUsuario();
  if (esAdminRealActual() || esRolFamiliaActual() || reales.length < 2) {
    bar.style.display = "none";
    return;
  }

  const activo = obtenerRolesActuales()[0] || reales[0];
  bar.style.display = "flex";
  wrap.innerHTML = reales.map(r => {
    const lbl = ETIQUETAS_ROLES_UI[r] || r;
    const isAct = r === activo;
    return `<button type="button" class="dual-role-btn ${isAct ? "active" : ""}" onclick="cambiarRolActivoDual('${r}')">${lbl}</button>`;
  }).join("");

  if (hint) {
    if (activo === "PRECEPTOR") {
      const nCur = (estado.usuarioActual?.cursosPermitidos || []).filter(Boolean).length;
      hint.textContent = nCur > 0 ? `(${nCur} curso${nCur === 1 ? "" : "s"} a cargo)` : "(Sin cursos PR asignados)";
    } else if (activo === "DOCENTE") {
      const nMat = (estado.usuarioActual?.materiasDocente || []).length;
      hint.textContent = nMat > 0 ? `(${nMat} materia${nMat === 1 ? "" : "s"} asignada${nMat === 1 ? "" : "s"})` : "(Sin materias asignadas)";
    } else {
      hint.textContent = "(Vista institucional completa)";
    }
  }
}

async function cambiarRolActivoDual(nuevoRol) {
  const reales = obtenerRolesRealesUsuario();
  const rolNorm = String(nuevoRol || "").trim().toUpperCase();
  if (!reales.includes(rolNorm)) return;
  if (obtenerRolesActuales()[0] === rolNorm) return;

  rolActivoDual = rolNorm;
  localStorage.setItem("eest2_rol_activo_dual", rolNorm);

  const lbl = ETIQUETAS_ROLES_UI[rolNorm] || rolNorm;

  // Si el curso actual no pertenece al nuevo rol (ej. pasar de Preceptor de 5to 6ta a Docente de 3ro 2da),
  // saltar automáticamente al primer curso asignado del nuevo rol
  if (
    (rolNorm === "PRECEPTOR" || rolNorm === "DOCENTE") &&
    estado.cursoActual &&
    !esCursoAsignadoAlUsuario(estado.cursoActual)
  ) {
    const cursoDelRol = (estado.cursos || []).find(c => esCursoAsignadoAlUsuario(c));
    if (cursoDelRol) {
      localStorage.setItem("eest2_ultimo_curso", cursoDelRol);
      mostrarToast(`🔄 Cambiando a ${lbl} (${cursoDelRol.replace(/_/g, " ")})...`);
      await cargarDatosDesdeSheet(cursoDelRol, false);
      return;
    }
  }

  aplicarDatosRecibidos(estado, true);
  actualizarSubtituloHeader();
  mostrarToast(`🔄 Modo activo: ${lbl}`);
}

function tieneRolActual(rol) {
  return obtenerRolesActuales().includes(String(rol || "").toUpperCase());
}

function tieneAlgunRolActual(lista) {
  const rs = obtenerRolesActuales();
  return (lista || []).some(r => rs.includes(r));
}

function esAdminODirectivoActual() {
  return tieneAlgunRolActual(["ADMIN", "DIRECTIVO"]);
}

function esRolFamiliaActual() {
  if (!estado.usuarioActual) return false;
  if (esAdminRealActual() && rolSimuladoAdmin) {
    return rolSimuladoAdmin === "FAMILIA";
  }
  return String(estado.usuarioActual.rol || "").toUpperCase() === "FAMILIA";
}

function esCursoAsignadoAlUsuario(nombreCurso) {
  if (tieneAlgunRolActual(["ADMIN", "DIRECTIVO", "JEFE_PR"])) return true;
  const cur = String(nombreCurso || "").toLowerCase();
  if (!cur) return false;
  if (tieneRolActual("PRECEPTOR")) {
    const perm = (estado.usuarioActual?.cursosPermitidos || []).map(c => String(c).toLowerCase());
    if (perm.includes("todos") || perm.includes(cur)) return true;
  }
  if (tieneRolActual("DOCENTE")) {
    if ((estado.usuarioActual?.materiasDocente || []).some(m => String(m.curso || "").toLowerCase() === cur)) return true;
  }
  return false;
}

function esPreceptorEnCursoActual() {
  if (tieneAlgunRolActual(["ADMIN", "DIRECTIVO", "JEFE_PR"])) return true;
  if (!tieneRolActual("PRECEPTOR")) return false;
  const perm = (estado.usuarioActual?.cursosPermitidos || []).map(c => String(c).toLowerCase());
  const cur = String(estado.cursoActual || "").toLowerCase();
  return perm.includes("todos") || (cur && perm.includes(cur));
}

function obtenerAreaPreceptorCurso(nombreCurso) {
  if (tieneAlgunRolActual(["ADMIN", "DIRECTIVO", "JEFE_PR"])) return "AMBOS";
  if (!tieneRolActual("PRECEPTOR")) return "";
  const areas = (estado.usuarioActual && estado.usuarioActual.areasPreceptor) || {};
  const cur = String(nombreCurso || estado.cursoActual || "").trim();
  if (!cur) return "";
  if (areas[cur]) return String(areas[cur]).toUpperCase();
  const curLow = cur.toLowerCase();
  const keyMatch = Object.keys(areas).find(k => String(k).toLowerCase() === curLow);
  return keyMatch ? String(areas[keyMatch]).toUpperCase() : "";
}

function obtenerAreaPreceptorEnCursoActual() {
  return obtenerAreaPreceptorCurso(estado.cursoActual);
}

function turnoPermitidoParaAreaPreceptor(turnoGrupoStr, areaPR) {
  const area = String(areaPR || "").toUpperCase().trim();
  if (!area || area === "AMBOS") return true;
  const t = String(turnoGrupoStr || "").toLowerCase();
  const esTaller = t.indexOf("taller") !== -1 || t.indexOf("grupo ") !== -1 || t.indexOf("gr.") !== -1;
  if (area === "TALLER") return esTaller;
  if (area === "TEORIA") return !esTaller;
  return true;
}

let avisoAreasPRMostradoEnSesion = false;

function verificarAreasPreceptorPendientesAlIngresar() {
  if (avisoAreasPRMostradoEnSesion) return;
  if (esRolFamiliaActual() || esAdminRealActual()) return;
  const reales = obtenerRolesRealesUsuario();
  if (!reales.includes("PRECEPTOR") || reales.some(r => ["ADMIN", "DIRECTIVO", "JEFE_PR"].includes(r))) return;
  const misCursos = (estado.usuarioActual?.cursosPermitidos || []).filter(c => c && String(c).toUpperCase() !== "TODOS");
  if (misCursos.length === 0) return;

  const areas = (estado.usuarioActual && estado.usuarioActual.areasPreceptor) || {};
  const faltaAlguno = misCursos.some(c => {
    const val = areas[c] || areas[Object.keys(areas).find(k => k.toLowerCase() === c.toLowerCase()) || ""];
    return !["TEORIA", "TALLER", "AMBOS"].includes(String(val || "").toUpperCase());
  });
  if (!faltaAlguno) return;

  avisoAreasPRMostradoEnSesion = true;
  setTimeout(() => {
    const modalAyuda = document.getElementById("modalAyudaSistema");
    if (modalAyuda && modalAyuda.classList.contains("open")) return;
    abrirModalMisAsignaciones();
    mostrarToast("📋 Elegí en cada curso si sos Preceptor/a de Teoría, Taller o Ambos", 5000);
  }, 600);
}

function obtenerMateriasDocenteEnCursoActual() {
  if (!tieneRolActual("DOCENTE")) return [];
  const cur = String(estado.cursoActual || "").toLowerCase();
  return (estado.usuarioActual?.materiasDocente || [])
    .filter(m => String(m.curso || "").toLowerCase() === cur)
    .map(m => String(m.materia || "").trim());
}

function esModoDocenteEnCursoActual() {
  if (esRolFamiliaActual()) return false;
  if (esPreceptorEnCursoActual()) return false;
  if (tieneAlgunRolActual(["EOE", "SECRETARIA"])) return false;
  return tieneRolActual("DOCENTE");
}

function puedeEditarNotasMateriaActual(matObj) {
  if (esRolFamiliaActual()) return false;
  if (esPreceptorEnCursoActual()) return true;
  if (tieneRolActual("DOCENTE")) {
    const permitidas = obtenerMateriasDocenteEnCursoActual();
    if (permitidas.length === 0) return false;
    if (!matObj) return true;
    const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
    const kMat = norm(matObj.nombre);
    return permitidas.some(p => {
      const kp = norm(p);
      return kp === kMat || (kp.length >= 5 && kMat.indexOf(kp) !== -1) || (kMat.length >= 5 && kp.indexOf(kMat) !== -1);
    });
  }
  return false;
}

function obtenerPestanasPermitidasActual() {
  if (esRolFamiliaActual()) return ["alumno"];
  const tieneCurso = Boolean(estado.cursoActual && (estado.cursos || []).length > 0);
  const tabs = new Set(["inicio"]);
  if (tieneAlgunRolActual(["ADMIN", "DIRECTIVO", "SECRETARIA"])) {
    tabs.add("personal");
  }
  if (tieneCurso) {
    if (esPreceptorEnCursoActual()) {
      ["asistencia", "registro", "parte", "materia", "alumno", "actas", "planilla"].forEach(t => tabs.add(t));
    } else {
      // Todo el personal tiene consulta sobre cualquier curso (Alumno + Planilla)
      tabs.add("alumno");
      tabs.add("planilla");
      if (tieneAlgunRolActual(["EOE", "PRECEPTOR"])) { tabs.add("actas"); }
      if (tieneRolActual("SECRETARIA")) { tabs.add("registro"); tabs.add("materia"); }
      if (tieneRolActual("DOCENTE")) { tabs.add("materia"); }
    }
  }
  return ["inicio", "asistencia", "registro", "parte", "materia", "alumno", "actas", "planilla", "personal"].filter(t => tabs.has(t));
}

function abrirModalGestionUsuarios() {
  limpiarFormularioGestionUsuario();
  renderizarTablaUsuariosSistema();
  renderizarCodigosAccesoAdmin();
  cargarAuditoriaSeguridadUI();
  document.getElementById("modalGestionUsuarios").classList.add("open");
}

function renderizarCodigosAccesoAdmin() {
  const cont = document.getElementById("contenedorCodigosAccesoAdmin");
  if (!cont) return;
  const lista = estado.codigosAcceso || [];
  if (lista.length === 0) {
    cont.innerHTML = `<p style="font-size:12px; color:#64748b;">Los códigos se cargan al abrir con cuenta Directivo/Admin.</p>`;
    return;
  }
  let html = `<div class="codigos-acceso-grid">`;
  lista.forEach((item, idx) => {
    html += `
      <div class="cod-acc-row">
        <div class="cod-acc-rol">
          <strong>${escHtml(item.rol)}</strong>
          <small>${escHtml(item.descripcion || "")}</small>
        </div>
        <input type="text" class="cod-acc-inp" data-idx="${idx}" data-rol="${escHtml(item.rol)}" data-desc="${escHtml(item.descripcion || "")}" value="${escHtml(item.codigo)}">
      </div>
    `;
  });
  html += `</div>`;
  cont.innerHTML = html;
}

async function guardarCodigosAccesoUI() {
  const inputs = Array.from(document.querySelectorAll(".cod-acc-inp"));
  const codigos = inputs.map(inp => ({
    rol: inp.dataset.rol,
    codigo: inp.value.trim().toUpperCase(),
    descripcion: inp.dataset.desc || ""
  })).filter(x => x.rol && x.codigo);

  const btn = document.getElementById("btnGuardarCodigosAcceso");
  try {
    if (btn) { btn.disabled = true; btn.textContent = "Guardando..."; }
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: "guardarCodigosAcceso", codigos })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);
    estado.codigosAcceso = json.codigosAcceso || codigos;
    renderizarCodigosAccesoAdmin();
    mostrarToast("✅ Códigos de acceso actualizados");
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "💾 Guardar Códigos"; }
  }
}

function cerrarModalGestionUsuarios() {
  document.getElementById("modalGestionUsuarios").classList.remove("open");
}

function actualizarVisibilidadCursosPreceptor() {
  const rol1 = document.getElementById("usrFormRol")?.value || "";
  const rol2 = document.getElementById("usrFormRolSec")?.value || "";
  const esPR = (rol1 === "PRECEPTOR" || rol2 === "PRECEPTOR") && !["ADMIN", "DIRECTIVO", "JEFE_PR", "SECRETARIA", "EOE"].includes(rol1);
  document.getElementById("usrFormCursosBox").style.display = esPR ? "flex" : "none";
}

function renderizarCheckboxesCursosPreceptor(seleccionados) {
  const wrap = document.getElementById("usrFormCheckboxesCursos");
  if (!wrap) return;
  const selUpper = (seleccionados || []).map(x => String(x).trim().toUpperCase());
  const todos = (estado.cursosTotales && estado.cursosTotales.length > 0) ? estado.cursosTotales : (estado.cursos || []);

  let html = `
    <label style="display:inline-flex; align-items:center; gap:4px; font-weight:800; color:#1e3a8a; cursor:pointer;">
      <input type="checkbox" class="chk-usr-curso-item" value="TODOS" ${selUpper.includes("TODOS") ? "checked" : ""}> TODOS LOS CURSOS
    </label>
  `;
  todos.forEach(c => {
    html += `
      <label style="display:inline-flex; align-items:center; gap:4px; font-weight:700; cursor:pointer;">
        <input type="checkbox" class="chk-usr-curso-item" value="${c}" ${selUpper.includes(c.toUpperCase()) ? "checked" : ""}> ${c.replace(/_/g, " ")}
      </label>
    `;
  });
  wrap.innerHTML = html;
}

function limpiarFormularioGestionUsuario() {
  document.getElementById("usrFormLogin").value = "";
  document.getElementById("usrFormClave").value = "";
  document.getElementById("usrFormNombre").value = "";
  document.getElementById("usrFormRol").value = "PRECEPTOR";
  const r2 = document.getElementById("usrFormRolSec");
  if (r2) r2.value = "";
  const em = document.getElementById("usrFormEmailAbc");
  if (em) em.value = "";
  actualizarVisibilidadCursosPreceptor();
  renderizarCheckboxesCursosPreceptor(["TODOS"]);
}

function editarUsuarioEnFormulario(u) {
  document.getElementById("usrFormLogin").value = u.usuario;
  document.getElementById("usrFormClave").value = "";
  document.getElementById("usrFormClave").placeholder = "Dejar vacío para mantener clave actual";
  document.getElementById("usrFormNombre").value = u.nombre;
  document.getElementById("usrFormRol").value = u.rol;
  const r2 = document.getElementById("usrFormRolSec");
  if (r2) r2.value = u.rolSecundario || "";
  const em = document.getElementById("usrFormEmailAbc");
  if (em) em.value = u.emailAbc || "";
  actualizarVisibilidadCursosPreceptor();
  const listaCursos = String(u.cursosPermitidos || "TODOS").split(",").map(s => s.trim());
  renderizarCheckboxesCursosPreceptor(listaCursos);
}

function renderizarTablaUsuariosSistema() {
  const cont = document.getElementById("contenedorTablaUsuariosSistema");
  if (!cont) return;
  const lista = estado.usuariosSistema || [];
  if (lista.length === 0) {
    cont.innerHTML = `<p style="padding:10px; color:#64748b;">No hay usuarios cargados.</p>`;
    return;
  }

  let html = `<table class="app-table"><thead><tr><th>Usuario / DNI</th><th>Seguridad</th><th>Nombre</th><th>Rol</th><th>Cursos / Vínculo</th><th>Acciones</th></tr></thead><tbody>`;
  lista.forEach(u => {
    const estadoClave = u.claveEncriptada
      ? `<span class="badge badge-ok">Encriptada</span>`
      : `<span class="badge badge-warn">Pendiente</span>`;
    html += `
      <tr>
        <td><strong>${escHtml(u.usuario)}</strong></td>
        <td>${estadoClave}</td>
        <td class="td-left">${escHtml(u.nombre)}</td>
        <td><span class="badge badge-grp">${escHtml(u.rol)}${u.rolSecundario ? ' + ' + escHtml(u.rolSecundario) : ''}</span></td>
        <td>${escHtml(u.cursosPermitidos)}</td>
        <td>
          <button type="button" class="btn-outline" style="padding:3px 7px; font-size:11px;" onclick='editarUsuarioEnFormulario(${JSON.stringify(u)})'>Editar</button>
          <button type="button" class="btn-danger-outline" style="padding:3px 7px; font-size:11px;" onclick="eliminarUsuarioDesdePanel('${escHtml(u.usuario)}')">🗑️</button>
        </td>
      </tr>
    `;
  });
  html += `</tbody></table>`;
  cont.innerHTML = html;
}

async function migrarClavesPendientesUI() {
  try {
    mostrarToast("Encriptando claves pendientes...");
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: "migrarClavesHash" })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);
    estado.usuariosSistema = json.usuarios || [];
    renderizarTablaUsuariosSistema();
    cargarAuditoriaSeguridadUI();
    mostrarToast(`Listo: ${json.encriptadas} clave(s) encriptadas con SHA-256`);
  } catch (err) {
    mostrarToast("Error: " + err.message, 4000);
  }
}

async function cargarAuditoriaSeguridadUI() {
  const cont = document.getElementById("contenedorTablaAuditoria");
  if (!cont) return;
  cont.innerHTML = `<p style="padding:8px; color:#64748b; font-size:12px;">Cargando registro...</p>`;
  try {
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion: "obtenerAuditoria" })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);
    const lista = json.auditoria || [];
    if (lista.length === 0) {
      cont.innerHTML = `<p style="padding:8px; color:#64748b; font-size:12px;">Sin eventos registrados aún.</p>`;
      return;
    }
    let html = `<table class="app-table"><thead><tr><th>Fecha / Hora</th><th>Usuario</th><th>Rol</th><th>Acción</th><th>Curso</th><th>Detalle</th></tr></thead><tbody>`;
    lista.forEach(item => {
      const clAcc = item.accion.indexOf("FALLIDO") !== -1 || item.accion.indexOf("BLOQUEADO") !== -1
        ? "badge-danger"
        : (item.accion.indexOf("LOGIN") !== -1 ? "badge-ok" : "badge-grp");
      html += `
        <tr>
          <td style="white-space:nowrap; font-size:11px;">${escHtml(item.fechaHora)}</td>
          <td><strong>${escHtml(item.usuario)}</strong></td>
          <td>${escHtml(item.rol)}</td>
          <td><span class="badge ${clAcc}">${escHtml(item.accion)}</span></td>
          <td>${escHtml(item.curso || "-")}</td>
          <td class="td-left" style="font-size:11px;">${escHtml(item.detalle)}</td>
        </tr>
      `;
    });
    html += `</tbody></table>`;
    cont.innerHTML = html;
  } catch (err) {
    cont.innerHTML = `<p style="padding:8px; color:#b91c1c; font-size:12px;">Error: ${escHtml(err.message)}</p>`;
  }
}

async function guardarUsuarioDesdePanel() {
  const usuario = document.getElementById("usrFormLogin").value.trim();
  const clave = document.getElementById("usrFormClave").value.trim();
  const nombre = document.getElementById("usrFormNombre").value.trim();
  const rol = document.getElementById("usrFormRol").value;
  const rolSecundario = document.getElementById("usrFormRolSec")?.value || "";
  const emailAbc = document.getElementById("usrFormEmailAbc")?.value.trim() || "";

  const existeYa = (estado.usuariosSistema || []).some(u => u.usuario.toLowerCase() === usuario.toLowerCase());
  if (!usuario) {
    mostrarToast("Completá el nombre de usuario");
    return;
  }
  if (!existeYa && !clave) {
    mostrarToast("Asigná una contraseña inicial al nuevo usuario");
    return;
  }

  const checks = Array.from(document.querySelectorAll(".chk-usr-curso-item:checked")).map(c => c.value);
  const cursosPermitidos = (rol !== "PRECEPTOR" || checks.includes("TODOS") || checks.length === 0)
    ? ["TODOS"]
    : checks;

  try {
    mostrarToast("⏳ Guardando usuario...");
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "guardarUsuario",
        datosUsuario: { usuario, clave, nombre, rol, rolSecundario, emailAbc, cursosPermitidos, activo: true }
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    estado.usuariosSistema = json.usuarios || [];
    if (json.cursosTotales) estado.cursosTotales = json.cursosTotales;
    limpiarFormularioGestionUsuario();
    renderizarTablaUsuariosSistema();
    mostrarToast("✅ Usuario guardado");
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

async function eliminarUsuarioDesdePanel(usuarioBorrar) {
  if (!confirm(`¿Seguro que querés eliminar el usuario "${usuarioBorrar}"?`)) return;
  try {
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "eliminarUsuario",
        usuarioEliminar: usuarioBorrar
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    estado.usuariosSistema = json.usuarios || [];
    renderizarTablaUsuariosSistema();
    mostrarToast("🗑️ Usuario eliminado");
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}

async function cambiarMiPropiaClavePrompt() {
  const nueva = prompt("Ingresá tu nueva contraseña (mínimo 6 caracteres):");
  if (!nueva) return;
  if (nueva.trim().length < 6) {
    mostrarToast("La contraseña debe tener al menos 6 caracteres");
    return;
  }
  try {
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "cambiarMiClave",
        nuevaClave: nueva.trim()
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    mostrarToast("Contraseña actualizada");
  } catch (err) {
    mostrarToast("Error: " + err.message, 4000);
  }
}

let coincidenciasHorariosCache = { cursosPreceptor: [], materiasDocente: [] };

async function abrirModalMisAsignaciones() {
  if (esRolFamiliaActual() || !estado.usuarioActual) return;
  const modal = document.getElementById("modalMisAsignaciones");
  if (!modal) return;

  const roles = obtenerRolesRealesUsuario();
  const emailTxt = estado.usuarioActual.emailAbc ? ` • 📧 ${escHtml(estado.usuarioActual.emailAbc)}` : "";
  const badgesRolesHTML = roles.map(r => {
    const btnQuitar = roles.length > 1
      ? ` <button type="button" title="Quitar rol ${escHtml(r)}" style="border:none; background:none; color:#b91c1c; font-weight:900; cursor:pointer; padding:0 2px; margin-left:3px;" onclick="quitarRolPropioUI('${escHtml(r)}')">✖</button>`
      : "";
    return `<span class="badge badge-grp" style="display:inline-flex; align-items:center; margin-right:4px;">${escHtml(r)}${btnQuitar}</span>`;
  }).join("");
  const ayudaQuitar = roles.length > 1
    ? `<div style="font-size:11px; color:#64748b; margin-top:4px;">Si cargaste un cargo por error, tocá la <b>✖</b> del rol que quieras remover.</div>`
    : "";
  document.getElementById("misAsigResumenRoles").innerHTML =
    `<strong>👤 ${escHtml(estado.usuarioActual.nombre)}</strong> — Roles activos: ${badgesRolesHTML}${emailTxt}${ayudaQuitar}`;
  const inpNomVis = document.getElementById("misAsigNombreVisible");
  if (inpNomVis) inpNomVis.value = estado.usuarioActual.nombre || "";

  const boxRol2 = document.getElementById("misAsigBoxSegundoRol");
  if (boxRol2) {
    boxRol2.style.display = roles.length < 2 ? "block" : "none";
    const inpR2 = document.getElementById("misAsigCodigoRol2");
    if (inpR2) inpR2.value = "";
  }

  const esPR = roles.includes("PRECEPTOR") && !tieneAlgunRolActual(["ADMIN", "DIRECTIVO", "JEFE_PR", "SECRETARIA", "EOE"]);
  const esDoc = roles.includes("DOCENTE");
  document.getElementById("misAsigBoxPreceptor").style.display = esPR ? "block" : "none";
  document.getElementById("misAsigBoxDocente").style.display = esDoc ? "block" : "none";

  // Mostrar cursos actuales de Preceptor con selector de área por curso (Teoría / Taller / Ambos)
  const contPR = document.getElementById("misAsigListaCursosPR");
  if (esPR && contPR) {
    const misCursos = (estado.usuarioActual.cursosPermitidos || []).filter(c => c && String(c).toUpperCase() !== "TODOS");
    const areasActuales = (estado.usuarioActual && estado.usuarioActual.areasPreceptor) || {};
    if (misCursos.length > 0) {
      contPR.innerHTML = misCursos.map(c => {
        const kMatch = Object.keys(areasActuales).find(k => k.toLowerCase() === c.toLowerCase());
        const areaVal = kMatch ? String(areasActuales[kMatch] || "").toUpperCase() : "";
        const faltaDef = !["TEORIA", "TALLER", "AMBOS"].includes(areaVal);
        return `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; padding:6px 9px; background:${faltaDef ? '#fffbeb' : '#f0fdf4'}; border:1px solid ${faltaDef ? '#fcd34d' : '#86efac'}; border-radius:6px;">
            <strong style="font-size:12.5px; color:#0f172a;">🏫 ${escHtml(c.replace(/_/g, " "))}</strong>
            <select class="sel-area-pr-curso" data-curso="${escHtml(c)}" style="padding:5px 8px; border:1.5px solid ${faltaDef ? '#d97706' : '#16a34a'}; border-radius:6px; font-size:12px; font-weight:800; background:#fff; color:#0f172a;">
              <option value="" ${faltaDef ? "selected" : ""}>⚠️ Elegir área...</option>
              <option value="TEORIA" ${areaVal === "TEORIA" ? "selected" : ""}>📘 Solo Teoría (y Ed. Física)</option>
              <option value="TALLER" ${areaVal === "TALLER" ? "selected" : ""}>🔧 Solo Taller</option>
              <option value="AMBOS" ${areaVal === "AMBOS" ? "selected" : ""}>📋 Teoría y Taller (Ambos)</option>
            </select>
          </div>
        `;
      }).join("");
    } else {
      contPR.innerHTML = `<span style="font-size:12px; color:#b45309;">Aún no tenés cursos detectados. Verificá que tu apellido + inicial figure en Horarios Parte y tocá <b>🔄 Sincronizar desde Horarios</b>.</span>`;
    }
  }

  const contDoc = document.getElementById("misAsigListaMateriasDoc");
  if (esDoc && contDoc) {
    contDoc.innerHTML = `<span style="font-size:12px; color:#64748b;">⏳ Buscando tus materias en los Partes Diarios...</span>`;
  }

  modal.classList.add("open");

  if (esDoc) {
    try {
      const resp = await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ accion: "obtenerMisCoincidenciasHorarios" })
      });
      const json = await resp.json();
      if (!json.ok) throw new Error(json.error);
      coincidenciasHorariosCache = json.coincidencias || { cursosPreceptor: [], materiasDocente: [] };
      renderListaMateriasDocenteCoincidentes();
    } catch (err) {
      if (contDoc) contDoc.innerHTML = `<span style="font-size:12px; color:#b91c1c;">⚠️ Error al buscar en horarios: ${escHtml(err.message)}</span>`;
    }
  }
}

function cerrarModalMisAsignaciones() {
  const modal = document.getElementById("modalMisAsignaciones");
  if (modal) modal.classList.remove("open");
}

function renderListaMateriasDocenteCoincidentes() {
  const cont = document.getElementById("misAsigListaMateriasDoc");
  if (!cont) return;
  const candidatas = (coincidenciasHorariosCache && coincidenciasHorariosCache.materiasDocente) || [];
  const activas = (estado.usuarioActual && estado.usuarioActual.materiasDocente) || [];

  if (candidatas.length === 0) {
    cont.innerHTML = `<span style="font-size:12px; color:#92400e;">No se encontraron coincidencias para <b>${escHtml(estado.usuarioActual?.nombre || "")}</b> en los horarios del Parte Diario. Verificá con Preceptoría cómo figura tu apellido + inicial.</span>`;
    return;
  }

  const normKey = (c, m) => `${String(c).toLowerCase()}::${String(m).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9]/gi, "").toUpperCase()}`;
  const setActivas = new Set(activas.map(a => normKey(a.curso, a.materia)));

  cont.innerHTML = candidatas.map((item, idx) => {
    const chk = (activas.length === 0 || setActivas.has(normKey(item.curso, item.materia))) ? "checked" : "";
    return `
      <label style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 8px; background:#fffbeb; border:1px solid #fde68a; border-radius:6px; cursor:pointer; font-size:12px;">
        <span style="display:flex; align-items:center; gap:7px;">
          <input type="checkbox" class="chk-mis-mats-doc" data-curso="${escHtml(item.curso)}" data-materia="${escHtml(item.materia)}" ${chk}>
          <span><strong>${escHtml(item.curso.replace(/_/g, " "))}</strong> — ${escHtml(item.materia)}</span>
        </span>
        <small style="color:#64748b; font-weight:700;">Parte: ${escHtml(item.profesorHorario || "")}</small>
      </label>
    `;
  }).join("");
}

async function sincronizarMisAsignacionesDesdeHorariosUI() {
  const btn = document.getElementById("btnGuardarMisAsignaciones");
  try {
    mostrarToast("⏳ Sincronizando desde Horarios Parte...");
    if (btn) btn.disabled = true;
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "actualizarMisAsignaciones",
        curso: estado.cursoActual || "",
        sincronizarDesdeHorarios: true
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, false);
    actualizarSubtituloHeader();
    await abrirModalMisAsignaciones();
    mostrarToast(`✅ Sincronizado (${json.detalle || "OK"})`, 3500);
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function guardarMisAsignacionesUI() {
  const roles = obtenerRolesRealesUsuario();
  const codigoSegundoRol = document.getElementById("misAsigCodigoRol2")?.value.trim() || "";
  const esDoc = roles.includes("DOCENTE");

  const inpNomVis = document.getElementById("misAsigNombreVisible");
  const nomNuevo = inpNomVis ? inpNomVis.value.trim() : "";
  const payload = {
    accion: "actualizarMisAsignaciones",
    curso: estado.cursoActual || ""
  };
  if (nomNuevo && nomNuevo !== (estado.usuarioActual?.nombre || "")) {
    payload.nuevoNombreVisible = nomNuevo;
  }
  if (codigoSegundoRol) payload.codigoSegundoRol = codigoSegundoRol;
  const selectsAreasPR = Array.from(document.querySelectorAll(".sel-area-pr-curso"));
  if (selectsAreasPR.length > 0) {
    const mapaAreas = {};
    let sinElegir = false;
    selectsAreasPR.forEach(sel => {
      const cur = sel.dataset.curso;
      const val = String(sel.value || "").trim().toUpperCase();
      if (cur && ["TEORIA", "TALLER", "AMBOS"].includes(val)) {
        mapaAreas[cur] = val;
      } else if (cur) {
        sinElegir = true;
      }
    });
    if (sinElegir) {
      return mostrarToast("⚠️ Elegí si sos Preceptor/a de Teoría, Taller o Ambos en todos tus cursos antes de guardar.", 4500);
    }
    payload.areasPreceptor = mapaAreas;
  }
  if (esDoc) {
    payload.materiasDocente = Array.from(document.querySelectorAll(".chk-mis-mats-doc:checked")).map(cb => ({
      curso: cb.dataset.curso,
      materia: cb.dataset.materia
    }));
  }

  const btn = document.getElementById("btnGuardarMisAsignaciones");
  try {
    if (btn) { btn.disabled = true; btn.textContent = "Guardando..."; }
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, false);
    actualizarSubtituloHeader();
    cerrarModalMisAsignaciones();
    mostrarToast("✅ Asignaciones guardadas");
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "💾 Guardar Mis Asignaciones"; }
  }
}


async function quitarRolPropioUI(rolAQuitar) {
  const roles = obtenerRolesRealesUsuario();
  if (roles.length <= 1) return mostrarToast("No podés quitar tu único rol activo.");
  if (!confirm(`¿Seguro que querés remover el rol "${rolAQuitar}" de tu cuenta?`)) return;

  try {
    mostrarToast(`⏳ Removiendo rol ${rolAQuitar}...`);
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "actualizarMisAsignaciones",
        curso: estado.cursoActual || "",
        quitarRol: rolAQuitar
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, false);
    actualizarSubtituloHeader();
    await abrirModalMisAsignaciones();
    mostrarToast(`✅ Rol "${rolAQuitar}" removido de tu cuenta`);
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4000);
  }
}


let usuarioEnRecuperacionClave = "";

function abrirRecuperarClaveLogin() {
  document.getElementById("loginStepWelcome").style.display = "none";
  document.getElementById("loginStepForm").style.display = "none";
  document.getElementById("loginStepRegister").style.display = "none";
  document.getElementById("loginStepRecover").style.display = "block";
  document.getElementById("recSubStep1").style.display = "block";
  document.getElementById("recSubStep2").style.display = "none";
  mostrarErrorRecuperar("");
  const prevUser = document.getElementById("authInputUser")?.value.trim() || "";
  const inpRec = document.getElementById("recInputId");
  if (inpRec) {
    inpRec.value = prevUser;
    setTimeout(() => inpRec.focus(), 60);
  }
}

function volverALoginDesdeRecuperar() {
  seleccionarModoLogin(modoLoginSeleccionado || "PERSONAL");
}

function mostrarErrorRecuperar(msg) {
  const err = document.getElementById("recErrorBanner");
  if (!err) return;
  if (msg) {
    err.textContent = msg;
    err.style.display = "block";
  } else {
    err.style.display = "none";
  }
}

async function solicitarPinRecuperarClave() {
  mostrarErrorRecuperar("");
  const identificador = document.getElementById("recInputId")?.value.trim() || "";
  if (!identificador) return mostrarErrorRecuperar("Ingresá tu usuario, DNI o correo.");

  const btn = document.getElementById("btnRecSolicitarPin");
  try {
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Enviando código..."; }
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "solicitarRecuperacionClave",
        identificador: identificador
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    usuarioEnRecuperacionClave = json.resultado.usuario;
    document.getElementById("recLblEmailMask").textContent = json.resultado.emailEnmascarado;
    document.getElementById("recSubStep1").style.display = "none";
    document.getElementById("recSubStep2").style.display = "block";
    document.getElementById("recInputPin").value = "";
    document.getElementById("recInputPass1").value = "";
    document.getElementById("recInputPass2").value = "";
    setTimeout(() => document.getElementById("recInputPin").focus(), 60);
  } catch (err) {
    mostrarErrorRecuperar(err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "📧 Enviar código de recuperación"; }
  }
}

async function confirmarPinRecuperarClave() {
  mostrarErrorRecuperar("");
  const pin = document.getElementById("recInputPin")?.value.trim() || "";
  const p1 = document.getElementById("recInputPass1")?.value.trim() || "";
  const p2 = document.getElementById("recInputPass2")?.value.trim() || "";

  if (!pin || pin.length < 6) return mostrarErrorRecuperar("Ingresá el código de 6 dígitos recibido en tu correo.");
  if (p1.length < 6) return mostrarErrorRecuperar("La nueva contraseña debe tener al menos 6 caracteres.");
  if (p1 !== p2) return mostrarErrorRecuperar("Las contraseñas no coinciden.");

  const btn = document.getElementById("btnRecConfirmar");
  try {
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Guardando..."; }
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "confirmarRecuperacionClave",
        usuario: usuarioEnRecuperacionClave,
        pin: pin,
        nuevaClave: p1
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    volverALoginDesdeRecuperar();
    const inpUser = document.getElementById("authInputUser");
    if (inpUser) inpUser.value = usuarioEnRecuperacionClave;
    const inpPass = document.getElementById("authInputPass");
    if (inpPass) { inpPass.value = ""; inpPass.focus(); }
    mostrarToast("✅ Contraseña restablecida. Ya podés ingresar.", 4000);
  } catch (err) {
    mostrarErrorRecuperar(err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "✅ Guardar Nueva Contraseña"; }
  }
}


async function editarMiNombreVisiblePrompt() {
  if (!estado.usuarioActual) return;
  const actual = estado.usuarioActual.nombre || "";
  const nuevo = prompt(
    "Editá cómo querés que figure tu nombre en la plataforma y en los partes (ej: Navarro E., solo apellido o solo nombre):",
    actual
  );
  if (nuevo === null) return;
  const limpio = nuevo.trim();
  if (limpio.length < 2) return mostrarToast("⚠️ El nombre debe tener al menos 2 caracteres.");
  if (limpio === actual) return;
  await ejecutarCambioNombreVisibleUI(limpio);
}

async function guardarSoloNombreVisibleDesdeModal() {
  const inp = document.getElementById("misAsigNombreVisible");
  const limpio = (inp?.value || "").trim();
  if (limpio.length < 2) return mostrarToast("⚠️ El nombre debe tener al menos 2 caracteres.");
  const ok = await ejecutarCambioNombreVisibleUI(limpio);
  if (ok) {
    await abrirModalMisAsignaciones();
  }
}

async function ejecutarCambioNombreVisibleUI(nuevoNombre) {
  try {
    mostrarToast("⏳ Actualizando nombre...");
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "actualizarMiNombreVisible",
        nuevoNombre: nuevoNombre
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    if (estado.usuarioActual) estado.usuarioActual.nombre = json.nombre || nuevoNombre;
    localStorage.setItem("eest2_preceptor", json.nombre || nuevoNombre);
    const lblNav = document.getElementById("lblActiveUserName");
    if (lblNav) lblNav.textContent = json.nombre || nuevoNombre;
    const inpPrec = document.getElementById("asistPreceptor");
    if (inpPrec) inpPrec.value = json.nombre || nuevoNombre;
    if (typeof actualizarVistaPreviaWA === "function") actualizarVistaPreviaWA();
    if (typeof renderVistaHome === "function" && vistaActualApp === "inicio") renderVistaHome();

    mostrarToast(`✅ Nombre actualizado a: ${json.nombre || nuevoNombre}`);
    return true;
  } catch (err) {
    mostrarToast("⚠️ Error: " + err.message, 4500);
    return false;
  }
}


async function guardarDatosContactoFamiliaPropioUI(estudianteUuid) {
  const errEl = document.getElementById("famEditPropioError");
  if (errEl) errEl.style.display = "none";

  const adulto = (document.getElementById("famPropAdulto")?.value || "").trim().toUpperCase();
  const domicilio = (document.getElementById("famPropDomicilio")?.value || "").trim().toUpperCase();
  const tel1 = (document.getElementById("famPropTel1")?.value || "").trim();
  const tel2 = (document.getElementById("famPropTel2")?.value || "").trim();
  const email = (document.getElementById("famPropEmail")?.value || "").trim().toLowerCase();

  if (!adulto) {
    if (errEl) { errEl.textContent = "Ingresá el Apellido y Nombre del Adulto Responsable."; errEl.style.display = "block"; }
    return;
  }
  if (!tel1 && !tel2) {
    if (errEl) { errEl.textContent = "Ingresá al menos un número de teléfono de contacto."; errEl.style.display = "block"; }
    return;
  }

  const btn = document.getElementById("btnGuardarDatosContactoFamPropio");
  try {
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Guardando..."; }
    const resp = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        accion: "actualizarDatosContactoFamilia",
        curso: estado.cursoActual,
        datosContacto: {
          estudianteId: estudianteUuid,
          adultoResponsable: adulto,
          domicilio: domicilio,
          telefono1: tel1,
          telefono2: tel2,
          emailFamilia: email
        }
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error);

    aplicarDatosRecibidos(json.data, true);
    mostrarToast("✅ Datos de contacto actualizados", 3500);
  } catch (err) {
    if (errEl) { errEl.textContent = err.message || "No se pudieron guardar los datos."; errEl.style.display = "block"; }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "💾 Guardar mis datos de contacto"; }
  }
}
