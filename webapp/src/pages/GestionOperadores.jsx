import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  Plus,
  Edit2,
  Trash2,
  X,
  Check,
  Star,
  UserPlus,
  Eye,
  Monitor,
  Settings,
  FileText,
  Folder,
  FolderOpen,
  RefreshCw,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Bell,
  Send,
  MoreVertical,
  GripVertical,
} from "lucide-react";
import api from "../services/api";
import "./GestionOperadores.css";

const TIPOS_MERITO = [
  { value: "COLABORACION_DENUNCIA", label: "Colaboración en denuncias" },
  {
    value: "COLABORACION_ALLANAMIENTO",
    label: "Colaboración en allanamientos",
  },
  { value: "CHOFER", label: "Chofer" },
  { value: "TRASLADO_DETENIDOS", label: "Traslado de detenidos" },
  { value: "CUARTELERO", label: "Cuartelero" },
  { value: "COBERTURA_GUARDIA", label: "Cobertura de guardia" },
  { value: "ORDEN_SERVICIO", label: "Orden de servicio" },
  { value: "LOGISTICA", label: "Logística" },
  { value: "CAPACITACION", label: "Capacitación" },
  { value: "CARGA_COLABORACION", label: "Carga como colaborador" },
  { value: "OTRO", label: "Otro (especificar)" },
];

const extractDelito = (delito) => {
  if (!delito) return "-";
  // El texto del PDF incluye datos del formulario después del tipo de delito
  const markers = [
    " MODALIDAD:",
    "\nMODALIDAD:",
    " DATOS DEL",
    "\nDATOS DEL",
    "\n",
  ];
  for (const m of markers) {
    const idx = delito.indexOf(m);
    if (idx > 0) return delito.substring(0, idx).trim();
  }
  return delito.trim();
};

const HOY = new Date().toISOString().split("T")[0];
const AHORA = new Date().toTimeString().substring(0, 5);
const MESH_BASE_URL = (import.meta.env.VITE_MESHCENTRAL_URL || "").replace(
  /\/+$/,
  "",
);
const buildMeshUrl = (value) => {
  const raw = (value || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (!MESH_BASE_URL) return "";
  if (raw.includes("gotonode=")) {
    const query = raw.startsWith("?") ? raw.slice(1) : raw;
    return `${MESH_BASE_URL}/?${query}`;
  }
  if (raw.includes("@"))
    return `${MESH_BASE_URL}/?viewmode=11&gotonode=${encodeURIComponent(raw)}`;
  return `${MESH_BASE_URL}/#/device/${encodeURIComponent(raw)}`;
};

function GestionOperadores() {
  const navigate = useNavigate();
  const usuario = JSON.parse(localStorage.getItem("usuario") || "{}");
  const esAdmin = ["admin", "jefe"].includes(usuario.rol);
  const esFiltrador = usuario.rol === "filtrador";
  const puedeCargarMerito = ["admin", "jefe", "oficial"].includes(usuario.rol);
  const mostrarCuenta = !esFiltrador;
  const mostrarAcciones = esAdmin || puedeCargarMerito;
  const totalColumnas = 4 + (mostrarCuenta ? 1 : 0) + (mostrarAcciones ? 1 : 0);
  const colSpanLabelTotal = 2 + (mostrarCuenta ? 1 : 0);

  const [operadores, setOperadores] = useState([]);
  const [comisariasDisponibles, setComisariasDisponibles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draggedOperadorId, setDraggedOperadorId] = useState(null);
  const [dragOverOperadorId, setDragOverOperadorId] = useState(null);
  const [guardandoOrden, setGuardandoOrden] = useState(false);

  // Modal crear/editar operador
  const [modalAbierto, setModalAbierto] = useState(false);
  const [operadorEditando, setOperadorEditando] = useState(null);
  const [nuevoOperador, setNuevoOperador] = useState({
    nombre_completo: "",
    numero_orden: "",
  });

  // Modal gestionar comisarías
  const [modalComisarias, setModalComisarias] = useState(false);
  const [operadorComisarias, setOperadorComisarias] = useState(null);
  const [busquedaComisarias, setBusquedaComisarias] = useState("");

  // Modal cargar mérito
  const [modalMerito, setModalMerito] = useState(false);
  const [operadorMerito, setOperadorMerito] = useState(null);
  const [formMerito, setFormMerito] = useState({
    tipo: "",
    descripcion: "",
    fecha: HOY,
    hora: AHORA,
  });
  const [guardandoMerito, setGuardandoMerito] = useState(false);

  // Modal crear cuenta de usuario
  const [modalUsuario, setModalUsuario] = useState(false);
  const [operadorUsuario, setOperadorUsuario] = useState(null);
  const [formUsuario, setFormUsuario] = useState({
    nombre: "",
    apellido: "",
    email: "",
    contraseña: "",
    rol: "operador",
  });
  const [guardandoUsuario, setGuardandoUsuario] = useState(false);

  // Panel denuncias sin cargar
  const [panelDenuncias, setPanelDenuncias] = useState(false);
  const [denunciasSinCargar, setDenunciasSinCargar] = useState(null);
  const [cargandoDenuncias, setCargandoDenuncias] = useState(false);
  const [anioScan, setAnioScan] = useState(new Date().getFullYear().toString());
  const [regionalesExpandidas, setRegionalesExpandidas] = useState({});
  const [comisariasExpandidas, setComisariasExpandidas] = useState({});

  // Vista errores vs sin cargar — control global para toda la tabla
  const [vistaGlobalSinCargar, setVistaGlobalSinCargar] = useState(false);
  const [conteosSinCargar, setConteosSinCargar] = useState({});

  // Modal detalle denuncias sin cargar de una comisaria
  const [modalDetalleSC, setModalDetalleSC] = useState(false);
  const [detalleScComisaria, setDetalleScComisaria] = useState(null);
  const [detalleScDatos, setDetalleScDatos] = useState(null);
  const [detalleScLoading, setDetalleScLoading] = useState(false);
  const [detalleScAnio, setDetalleScAnio] = useState(
    new Date().getFullYear().toString(),
  );
  const [exportandoScPdf, setExportandoScPdf] = useState(false);

  // Modal detalle errores de carga de una comisaria
  const [modalDetalleErrores, setModalDetalleErrores] = useState(false);
  const [detalleErroresComisaria, setDetalleErroresComisaria] = useState(null);
  const [detalleErroresDatos, setDetalleErroresDatos] = useState(null);
  const [detalleErroresLoading, setDetalleErroresLoading] = useState(false);
  const [detalleErroresAnio, setDetalleErroresAnio] = useState(
    new Date().getFullYear().toString(),
  );

  // Menu acciones por fila
  const [menuAccionAbierto, setMenuAccionAbierto] = useState(null);
  const [menuPosicion, setMenuPosicion] = useState({ top: 0, left: 0 });
  const cerrarMenuAccion = () => setMenuAccionAbierto(null);

  // Modal exportar errores PDF
  const [modalErroresPdf, setModalErroresPdf] = useState(false);
  const [operadorErroresPdf, setOperadorErroresPdf] = useState(null);
  const [pdfDesde, setPdfDesde] = useState("2025-01-01");
  const [pdfHasta, setPdfHasta] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [generandoPdf, setGenerandoPdf] = useState(false);
  // Modal MeshCentral (escritorio remoto)
  const [modalMesh, setModalMesh] = useState(false);
  const [operadorMesh, setOperadorMesh] = useState(null);
  const [meshDeviceId, setMeshDeviceId] = useState("");
  const [guardandoMesh, setGuardandoMesh] = useState(false);

  // Modal editar cuenta de usuario existente (admin)
  const [modalEditarUsuario, setModalEditarUsuario] = useState(false);
  const [operadorEditandoUsuario, setOperadorEditandoUsuario] = useState(null);
  const [formEditarUsuario, setFormEditarUsuario] = useState({
    nombre: "",
    apellido: "",
    email: "",
    contraseña: "",
    rol: "",
  });
  const [guardandoEditarUsuario, setGuardandoEditarUsuario] = useState(false);

  // Modal notificaciones — enviar alerta a operador
  const [modalNotif, setModalNotif] = useState(false);
  const [opNotif, setOpNotif] = useState(null);
  const [tipoNotif, setTipoNotif] = useState("ERRORES_CARGA");
  const [mensajeNotif, setMensajeNotif] = useState("");
  const [enviandoNotif, setEnviandoNotif] = useState(false);
  const [datosNotifSC, setDatosNotifSC] = useState(null); // listado denuncias sin cargar
  const [cargandoDatosNotif, setCargandoDatosNotif] = useState(false);
  const [historialNotif, setHistorialNotif] = useState([]); // notificaciones ya enviadas al operador

  useEffect(() => {
    cargarOperadores();
    if (esAdmin) cargarComisariasDisponibles();
  }, []);

  const cargarOperadores = async () => {
    try {
      setLoading(true);
      const response = await api.get("/operadores");
      setOperadores(response.data);
    } catch (error) {
      console.error("Error cargando operadores:", error);
    } finally {
      setLoading(false);
    }
  };

  const cargarComisariasDisponibles = async () => {
    try {
      const response = await api.get("/operadores/comisarias-disponibles");
      setComisariasDisponibles(response.data);
    } catch (error) {
      console.error("Error cargando comisarías disponibles:", error);
    }
  };

  const ordenarOperadores = (lista, idOrigen, idDestino) => {
    const fromIndex = lista.findIndex((op) => op.id === idOrigen);
    const toIndex = lista.findIndex((op) => op.id === idDestino);
    if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return lista;

    const next = [...lista];
    const [movido] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, movido);

    return next.map((op, index) => ({ ...op, numero_orden: index + 1 }));
  };

  const guardarOrdenOperadores = async (listaOrdenada) => {
    if (!Array.isArray(listaOrdenada) || listaOrdenada.length === 0) return;
    setGuardandoOrden(true);
    try {
      const payload = listaOrdenada.map((op, index) => ({
        id: op.id,
        numero_orden: index + 1,
      }));
      await api.put("/operadores/reordenar", { orden: payload });
    } catch (error) {
      alert("Error al guardar el orden de operadores");
      cargarOperadores();
    } finally {
      setGuardandoOrden(false);
    }
  };

  const iniciarArrastreOperador = (id) => (e) => {
    if (!esAdmin || guardandoOrden) return;
    setDraggedOperadorId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(id));
  };

  const arrastreSobreOperador = (id) => (e) => {
    if (!esAdmin || guardandoOrden) return;
    e.preventDefault();
    if (dragOverOperadorId !== id) setDragOverOperadorId(id);
    e.dataTransfer.dropEffect = "move";
  };

  const soltarOperador = (idDestino) => async (e) => {
    if (!esAdmin || guardandoOrden) return;
    e.preventDefault();
    const data = e.dataTransfer.getData("text/plain");
    const idOrigen = Number(data || draggedOperadorId);
    if (!idOrigen || idOrigen === idDestino) {
      setDragOverOperadorId(null);
      return;
    }

    const reordenados = ordenarOperadores(operadores, idOrigen, idDestino);
    if (reordenados === operadores) {
      setDragOverOperadorId(null);
      setDraggedOperadorId(null);
      return;
    }
    setOperadores(reordenados);
    setDragOverOperadorId(null);
    setDraggedOperadorId(null);
    await guardarOrdenOperadores(reordenados);
  };

  const finalizarArrastreOperador = () => {
    setDraggedOperadorId(null);
    setDragOverOperadorId(null);
  };

  // ─── Operador (crear/editar) ───────────────────────────────────────────────
  const abrirModalNuevo = () => {
    setNuevoOperador({ nombre_completo: "", numero_orden: "" });
    setOperadorEditando(null);
    setModalAbierto(true);
  };
  const abrirModalEditar = (op) => {
    setNuevoOperador({
      nombre_completo: op.nombre_completo,
      numero_orden: op.numero_orden || "",
    });
    setOperadorEditando(op);
    setModalAbierto(true);
  };
  const cerrarModal = () => {
    setModalAbierto(false);
    setOperadorEditando(null);
  };

  const guardarOperador = async () => {
    if (!nuevoOperador.nombre_completo.trim()) {
      alert("El nombre es obligatorio");
      return;
    }
    try {
      if (operadorEditando) {
        await api.put(`/operadores/${operadorEditando.id}`, nuevoOperador);
      } else {
        await api.post("/operadores", nuevoOperador);
      }
      cargarOperadores();
      cerrarModal();
    } catch (error) {
      alert("Error al guardar operador");
    }
  };

  const eliminarOperador = async (id, nombre) => {
    if (
      !confirm(
        `¿Eliminar operador ${nombre}? Sus comisarías quedarán sin asignar.`,
      )
    )
      return;
    try {
      await api.delete(`/operadores/${id}`);
      cargarOperadores();
      cargarComisariasDisponibles();
    } catch (error) {
      alert("Error al eliminar operador");
    }
  };

  // ─── Comisarías ───────────────────────────────────────────────────────────
  const abrirModalComisarias = (op) => {
    setOperadorComisarias(op);
    setModalComisarias(true);
  };
  const cerrarModalComisarias = () => {
    setModalComisarias(false);
    setOperadorComisarias(null);
    setBusquedaComisarias("");
    cargarOperadores();
    cargarComisariasDisponibles();
  };

  const agregarComisaria = async (idComisaria) => {
    try {
      await api.post(`/operadores/${operadorComisarias.id}/comisarias`, {
        id_comisaria: idComisaria,
      });
      const c = comisariasDisponibles.find((c) => c.id === idComisaria);
      setOperadorComisarias((prev) => ({
        ...prev,
        comisarias: [...prev.comisarias, { ...c, errores: 0 }],
      }));
      setComisariasDisponibles((prev) =>
        prev.filter((c) => c.id !== idComisaria),
      );
    } catch (error) {
      alert("Error al agregar comisaría");
    }
  };

  const quitarComisaria = async (idComisaria) => {
    try {
      await api.delete(
        `/operadores/${operadorComisarias.id}/comisarias/${idComisaria}`,
      );
      const c = operadorComisarias.comisarias.find((c) => c.id === idComisaria);
      setOperadorComisarias((prev) => ({
        ...prev,
        comisarias: prev.comisarias.filter((c) => c.id !== idComisaria),
      }));
      setComisariasDisponibles((prev) => [...prev, c]);
    } catch (error) {
      alert("Error al quitar comisaría");
    }
  };

  const irAComisaria = (id) => navigate(`/comisaria/${id}`);

  const getDesglose = (c) => {
    const e = [];
    if (c.errores_sin_identificador > 0)
      e.push(`Sin ID: ${c.errores_sin_identificador}`);
    if (c.errores_formato_sumario > 0)
      e.push(`Formato: ${c.errores_formato_sumario}`);
    if (c.errores_sin_fecha > 0) e.push(`Sin fecha: ${c.errores_sin_fecha}`);
    if (c.errores_delito_modus > 0)
      e.push(`Delito-Modus: ${c.errores_delito_modus}`);
    if (c.errores_franja_horaria > 0)
      e.push(`Franja: ${c.errores_franja_horaria}`);
    if (c.errores_elemento_sustraido > 0)
      e.push(`Elemento: ${c.errores_elemento_sustraido}`);
    if (c.errores_arma_robo_agravado > 0)
      e.push(`Arma: ${c.errores_arma_robo_agravado}`);
    if (c.errores_lugar_detalle > 0)
      e.push(`Lugar: ${c.errores_lugar_detalle}`);
    if (c.errores_allanamiento_incorrecto > 0)
      e.push(`Alla.: ${c.errores_allanamiento_incorrecto}`);
    if (c.errores_anio_2024 > 0) e.push(`Año ant.: ${c.errores_anio_2024}`);
    return e.length > 0 ? e.join(" | ") : "Sin errores";
  };

  const parseFechaError = (valor) => {
    if (!valor) return null;
    const iso = /^\d{4}-\d{2}-\d{2}/.test(valor) ? valor : null;
    if (iso) return new Date(`${valor.substring(0, 10)}T00:00:00`);
    const dmy = valor.match(/(\d{1,2})-(\d{1,2})-(\d{4})/);
    if (dmy) {
      const dia = dmy[1].padStart(2, "0");
      const mes = dmy[2].padStart(2, "0");
      return new Date(`${dmy[3]}-${mes}-${dia}T00:00:00`);
    }
    const parsed = new Date(valor);
    return isNaN(parsed.getTime()) ? null : parsed;
  };

  const formatFechaError = (valor) => {
    if (!valor) return "-";
    const fecha = parseFechaError(valor);
    return fecha ? fecha.toLocaleDateString("es-AR") : valor;
  };

  const buildDetalleErrores = (errores = []) => {
    const mesesMap = new Map();
    errores.forEach((err) => {
      const rawFecha =
        err.fecha_delito_date || err.fecha_delito || err.fecha_registro;
      const fechaObj = parseFechaError(rawFecha);
      const key = fechaObj
        ? `${fechaObj.getFullYear()}-${String(fechaObj.getMonth() + 1).padStart(2, "0")}`
        : "sin-fecha";
      const label = fechaObj
        ? `${fechaObj.toLocaleString("es-AR", { month: "long" }).toUpperCase()} ${fechaObj.getFullYear()}`
        : "SIN FECHA";
      if (!mesesMap.has(key)) {
        mesesMap.set(key, {
          key,
          mes: label,
          cantidad: 0,
          registros: [],
          sortKey: fechaObj
            ? fechaObj.getFullYear() * 100 + (fechaObj.getMonth() + 1)
            : -1,
        });
      }
      const item = mesesMap.get(key);
      item.cantidad += 1;
      item.registros.push(err);
    });

    const meses = Array.from(mesesMap.values())
      .map((m) => {
        m.registros.sort((a, b) => {
          const fa = parseFechaError(
            a.fecha_delito_date || a.fecha_delito || a.fecha_registro,
          );
          const fb = parseFechaError(
            b.fecha_delito_date || b.fecha_delito || b.fecha_registro,
          );
          return (fb?.getTime() || 0) - (fa?.getTime() || 0);
        });
        return m;
      })
      .sort((a, b) => b.sortKey - a.sortKey)
      .map(({ sortKey, ...rest }) => rest);

    return { total: errores.length, meses };
  };

  // ─── Carga de méritos ──────────────────────────────────────────────────────
  const abrirModalMerito = (op) => {
    setOperadorMerito(op);
    setFormMerito({ tipo: "", descripcion: "", fecha: HOY, hora: AHORA });
    setModalMerito(true);
  };
  const cerrarModalMerito = () => {
    setModalMerito(false);
    setOperadorMerito(null);
  };

  const guardarMerito = async () => {
    if (!formMerito.tipo) {
      alert("Seleccioná el tipo de mérito");
      return;
    }
    if (!formMerito.fecha) {
      alert("La fecha es obligatoria");
      return;
    }
    if (!formMerito.hora) {
      alert("El horario es obligatorio");
      return;
    }
    if (
      (formMerito.tipo === "OTRO" || formMerito.tipo === "CAPACITACION") &&
      !formMerito.descripcion.trim()
    ) {
      alert('Ingresá una descripción para "Otro"');
      return;
    }
    setGuardandoMerito(true);
    try {
      await api.post("/meritos", {
        id_operador: operadorMerito.id,
        tipo: formMerito.tipo,
        descripcion: formMerito.descripcion || null,
        fecha: formMerito.fecha,
        hora: formMerito.hora,
      });
      cerrarModalMerito();
      alert(`✅ Mérito cargado a ${operadorMerito.nombre_completo}`);
    } catch (error) {
      alert("Error al cargar mérito");
    } finally {
      setGuardandoMerito(false);
    }
  };

  // ─── Crear cuenta de usuario ───────────────────────────────────────────────
  const abrirModalUsuario = (op) => {
    const partes = op.nombre_completo.trim().split(" ");
    const apellido = partes[0] || "";
    const nombre = partes.slice(1).join(" ") || "";
    setOperadorUsuario(op);
    setFormUsuario({
      nombre,
      apellido,
      email: `${apellido.toLowerCase().replace(/\s+/g, "")}.${nombre.toLowerCase().replace(/\s+/g, "")}@gmail.com`,
      contraseña: "",
      rol: "operador",
    });
    setModalUsuario(true);
  };
  const cerrarModalUsuario = () => {
    setModalUsuario(false);
    setOperadorUsuario(null);
  };

  // ─── Editar cuenta existente (admin) ──────────────────────────────────────
  const abrirModalEditarUsuario = (op) => {
    // Pre-rellenar con los datos actuales del usuario
    const parts = (op.usuario_nombre || "").trim().split(" ");
    const nombre = parts.slice(1).join(" ") || "";
    const apellido = parts[0] || "";
    setOperadorEditandoUsuario(op);
    setFormEditarUsuario({
      nombre,
      apellido,
      email: op.usuario_email || "",
      contraseña: "",
      rol: op.usuario_rol || "operador",
    });
    setModalEditarUsuario(true);
  };
  const cerrarModalEditarUsuario = () => {
    setModalEditarUsuario(false);
    setOperadorEditandoUsuario(null);
  };

  const guardarEditarUsuario = async () => {
    const { nombre, apellido, email, contraseña, rol } = formEditarUsuario;
    if (!nombre || !apellido || !email) {
      alert("Nombre, apellido y email son obligatorios");
      return;
    }
    if (contraseña && contraseña.length < 6) {
      alert("La contraseña debe tener al menos 6 caracteres");
      return;
    }
    setGuardandoEditarUsuario(true);
    try {
      const payload = { nombre, apellido, email, rol };
      if (contraseña.trim()) payload.contraseña = contraseña;
      await api.put(
        `/operadores/${operadorEditandoUsuario.id}/editar-usuario`,
        payload,
      );
      cerrarModalEditarUsuario();
      cargarOperadores();
      alert(
        `✅ Cuenta actualizada para ${operadorEditandoUsuario.nombre_completo}`,
      );
    } catch (error) {
      if (error.response?.status === 409) alert("Ese email ya está en uso");
      else alert("Error al actualizar usuario");
    } finally {
      setGuardandoEditarUsuario(false);
    }
  };

  const guardarUsuario = async () => {
    const { nombre, apellido, email, contraseña, rol } = formUsuario;
    if (!nombre || !apellido || !email || !contraseña) {
      alert("Todos los campos son obligatorios");
      return;
    }
    if (contraseña.length < 6) {
      alert("La contraseña debe tener al menos 6 caracteres");
      return;
    }
    setGuardandoUsuario(true);
    try {
      await api.post(`/operadores/${operadorUsuario.id}/crear-usuario`, {
        nombre,
        apellido,
        email,
        contraseña,
        rol,
      });
      cerrarModalUsuario();
      cargarOperadores();
      alert(
        `✅ Cuenta creada para ${operadorUsuario.nombre_completo}\nEmail: ${email}`,
      );
    } catch (error) {
      if (error.response?.status === 409) alert("Ese email ya está en uso");
      else alert("Error al crear usuario");
    } finally {
      setGuardandoUsuario(false);
    }
  };

  // ─── Exportar errores PDF ─────────────────────────────────────────────────
  const abrirModalErroresPdf = (op) => {
    setOperadorErroresPdf(op);
    setPdfDesde("2025-01-01");
    setPdfHasta(new Date().toISOString().split("T")[0]);
    setModalErroresPdf(true);
  };
  const cerrarModalErroresPdf = () => {
    setModalErroresPdf(false);
    setOperadorErroresPdf(null);
  };

  // ─── MeshCentral (escritorio remoto) ─────────────────────────────────────
  const abrirModalMesh = (op) => {
    setOperadorMesh(op);
    setMeshDeviceId(op.meshcentral_device_id || "");
    setModalMesh(true);
  };
  const cerrarModalMesh = () => {
    setModalMesh(false);
    setOperadorMesh(null);
    setMeshDeviceId("");
  };

  const guardarMeshDevice = async () => {
    if (!operadorMesh) return;
    const deviceId = meshDeviceId.trim();
    setGuardandoMesh(true);
    try {
      await api.put(`/operadores/${operadorMesh.id}/meshcentral`, {
        meshcentral_device_id: deviceId || null,
      });
      await cargarOperadores();
      cerrarModalMesh();
      if (deviceId && MESH_BASE_URL) {
        const url = buildMeshUrl(deviceId);
        if (url) window.open(url, "_blank", "noopener");
      }
    } catch (error) {
      alert("Error al guardar el DeviceID de MeshCentral");
    } finally {
      setGuardandoMesh(false);
    }
  };

  const abrirEscritorioRemoto = (op) => {
    if (!op.meshcentral_device_id) {
      abrirModalMesh(op);
      return;
    }
    const url = buildMeshUrl(op.meshcentral_device_id);
    if (!url) {
      alert(
        "Configura VITE_MESHCENTRAL_URL o pegá la URL completa del escritorio remoto.",
      );
      return;
    }
    window.open(url, "_blank", "noopener");
  };

  const generarPdfErrores = async () => {
    if (!pdfDesde || !pdfHasta) {
      alert("Seleccioná el período");
      return;
    }
    setGenerandoPdf(true);
    try {
      // 1) Obtener comisarías con errores en el período
      const resp = await api.get(
        `/operadores/${operadorErroresPdf.id}/errores-por-periodo`,
        {
          params: { fecha_desde: pdfDesde, fecha_hasta: pdfHasta },
        },
      );
      const data = resp.data;

      if (data.comisarias.length === 0) {
        alert(
          `✅ ${operadorErroresPdf.nombre_completo} no tiene errores en el período ${pdfDesde} — ${pdfHasta}`,
        );
        setGenerandoPdf(false);
        return;
      }

      // 2) Descargar un PDF individual por cada comisaría con errores
      for (const comisaria of data.comisarias) {
        const pdfResp = await api.get(
          `/registros/${comisaria.id}/errores/pdf`,
          {
            params: { fecha_desde: pdfDesde, fecha_hasta: pdfHasta },
            responseType: "blob",
          },
        );
        const url = window.URL.createObjectURL(new Blob([pdfResp.data]));
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute(
          "download",
          `Errores_${comisaria.nombre.replace(/\s+/g, "_")}_${pdfDesde}_${pdfHasta}.pdf`,
        );
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
        // Pequeña pausa entre descargas para que el navegador no las bloquee
        await new Promise((r) => setTimeout(r, 400));
      }

      cerrarModalErroresPdf();
    } catch (err) {
      console.error("Error generando PDF:", err);
      alert("Error al generar el PDF: " + err.message);
    } finally {
      setGenerandoPdf(false);
    }
  };

  const cargarDetalleErrores = async (comisariaId) => {
    if (!comisariaId) return;
    setDetalleErroresLoading(true);
    setDetalleErroresDatos(null);
    try {
      const fechaDesde = `${detalleErroresAnio}-01-01`;
      const fechaHasta = `${detalleErroresAnio}-12-31`;
      const resp = await api.get(`/registros/${comisariaId}/errores`, {
        params: { fecha_desde: fechaDesde, fecha_hasta: fechaHasta },
      });
      const lista = Array.isArray(resp.data)
        ? resp.data
        : resp.data?.errores || [];
      setDetalleErroresDatos(buildDetalleErrores(lista));
    } catch (e) {
      alert("Error al cargar errores: " + e.message);
    } finally {
      setDetalleErroresLoading(false);
    }
  };

  const abrirDetalleErrores = async (
    comisariaId,
    comisariaNombre,
    operadorNombre,
  ) => {
    setDetalleErroresComisaria({
      id: comisariaId,
      nombre: comisariaNombre,
      operadorNombre,
    });
    setModalDetalleErrores(true);
    await cargarDetalleErrores(comisariaId);
  };

  const recargarDetalleErrores = async () => {
    if (!detalleErroresComisaria) return;
    await cargarDetalleErrores(detalleErroresComisaria.id);
  };

  // ─── Vista sin cargar — control global ─────────────────────────────────────
  const activarVistaSinCargar = async () => {
    setVistaGlobalSinCargar(true);
    const opsPendientes = operadores.filter(
      (op) => op.comisarias?.length > 0 && !conteosSinCargar[op.id]?.cargado,
    );
    if (opsPendientes.length === 0) return;
    setConteosSinCargar((prev) => {
      const next = { ...prev };
      opsPendientes.forEach((op) => {
        next[op.id] = { loading: true, cargado: false, comisarias: [] };
      });
      return next;
    });
    await Promise.all(
      opsPendientes.map(async (op) => {
        try {
          const resp = await api.get(`/denuncias-sin-cargar/operador/${op.id}`);
          setConteosSinCargar((prev) => ({
            ...prev,
            [op.id]: {
              loading: false,
              cargado: true,
              comisarias: resp.data.comisarias,
            },
          }));
        } catch {
          setConteosSinCargar((prev) => ({
            ...prev,
            [op.id]: { loading: false, cargado: true, comisarias: [] },
          }));
        }
      }),
    );
  };

  const abrirDetalleSC = async (
    comisariaId,
    comisariaNombre,
    operadorNombre,
  ) => {
    setDetalleScComisaria({
      id: comisariaId,
      nombre: comisariaNombre,
      operadorNombre,
    });
    setModalDetalleSC(true);
    setDetalleScLoading(true);
    setDetalleScDatos(null);
    try {
      const resp = await api.get(
        `/denuncias-sin-cargar/comisaria/${comisariaId}`,
        {
          params: { anio: detalleScAnio },
        },
      );
      setDetalleScDatos(resp.data);
    } catch (e) {
      alert("Error al cargar datos: " + e.message);
    } finally {
      setDetalleScLoading(false);
    }
  };

  const recargarDetalleSC = async () => {
    if (!detalleScComisaria) return;
    setDetalleScLoading(true);
    setDetalleScDatos(null);
    try {
      const resp = await api.get(
        `/denuncias-sin-cargar/comisaria/${detalleScComisaria.id}`,
        {
          params: { anio: detalleScAnio },
        },
      );
      setDetalleScDatos(resp.data);
    } catch (e) {
      alert("Error: " + e.message);
    } finally {
      setDetalleScLoading(false);
    }
  };

  const exportarPdfSC = async () => {
    if (!detalleScComisaria) return;
    setExportandoScPdf(true);
    try {
      const resp = await api.get(
        `/denuncias-sin-cargar/comisaria/${detalleScComisaria.id}/pdf`,
        {
          params: {
            anio: detalleScAnio,
            operador: detalleScComisaria.operadorNombre,
          },
          responseType: "blob",
        },
      );
      const url = window.URL.createObjectURL(new Blob([resp.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `Denuncias_Sin_Cargar_${detalleScComisaria.nombre.replace(/\s+/g, "_")}_${detalleScAnio}.pdf`,
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      alert("Error al exportar PDF: " + e.message);
    } finally {
      setExportandoScPdf(false);
    }
  };

  // ─── Denuncias sin cargar (panel global) ─────────────────────────────
  const cargarDenunciasSinCargar = async () => {
    setCargandoDenuncias(true);
    setDenunciasSinCargar(null);
    setRegionalesExpandidas({});
    setComisariasExpandidas({});
    try {
      const response = await api.get("/denuncias-sin-cargar", {
        params: { anio: anioScan },
      });
      setDenunciasSinCargar(response.data);
      // Expandir todas las regionales por defecto
      const exp = {};
      response.data.regionales.forEach((r) => {
        exp[r.regional] = true;
      });
      setRegionalesExpandidas(exp);
    } catch (error) {
      alert(
        "Error al escanear las carpetas: " +
          (error.response?.data?.error || error.message),
      );
    } finally {
      setCargandoDenuncias(false);
    }
  };

  const toggleRegional = (nombre) =>
    setRegionalesExpandidas((prev) => ({ ...prev, [nombre]: !prev[nombre] }));

  const toggleComisaria = (key) =>
    setComisariasExpandidas((prev) => ({ ...prev, [key]: !prev[key] }));

  const comisariasDisponiblesFiltradas = comisariasDisponibles.filter((c) =>
    c.nombre.toLowerCase().includes(busquedaComisarias.toLowerCase()),
  );

  // ─── Notificaciones ───────────────────────────────────────────────────────
  const abrirModalNotif = async (op) => {
    setOpNotif(op);
    setTipoNotif("ERRORES_CARGA");
    setMensajeNotif("");
    setDatosNotifSC(null);
    setHistorialNotif([]);
    setModalNotif(true);
    // Cargar historial de notificaciones enviadas a este operador
    try {
      const r = await api.get(`/notificaciones/operador/${op.id}`);
      setHistorialNotif(r.data);
    } catch {
      /* historial no crítico */
    }
  };

  const cerrarModalNotif = () => {
    setModalNotif(false);
    setOpNotif(null);
    setDatosNotifSC(null);
  };

  const cargarDenunciasParaNotif = async () => {
    if (!opNotif) return;
    setCargandoDatosNotif(true);
    setDatosNotifSC(null);
    try {
      // Cargar para cada comisaria del operador
      const comisarias = opNotif.comisarias || [];
      const resultados = await Promise.all(
        comisarias.map(async (c) => {
          try {
            const r = await api.get(`/denuncias-sin-cargar/comisaria/${c.id}`);
            return { comisaria: c.nombre, denuncias: r.data.archivos || [] };
          } catch {
            return { comisaria: c.nombre, denuncias: [] };
          }
        }),
      );
      setDatosNotifSC(resultados.filter((r) => r.denuncias.length > 0));
    } catch (e) {
      alert("Error cargando denuncias: " + e.message);
    } finally {
      setCargandoDatosNotif(false);
    }
  };

  const enviarNotificacion = async () => {
    if (!opNotif) return;
    setEnviandoNotif(true);
    try {
      // Armar titulo automático según tipo
      const titulos = {
        ERRORES_CARGA: `⚠ Errores de carga detectados — ${opNotif.nombre_completo}`,
        DENUNCIAS_SIN_CARGAR: `📋 Denuncias sin cargar — ${opNotif.nombre_completo}`,
        HECHOS_DELICTIVOS: `🚨 Alta actividad delictiva en tu zona — ${opNotif.nombre_completo}`,
        OTRO: `🔔 Notificación — ${opNotif.nombre_completo}`,
      };
      const titulo = titulos[tipoNotif] || titulos.OTRO;
      const datos_json =
        tipoNotif === "DENUNCIAS_SIN_CARGAR" && datosNotifSC
          ? { comisarias: datosNotifSC }
          : undefined;
      await api.post("/notificaciones", {
        id_operador: opNotif.id,
        tipo: tipoNotif,
        titulo,
        mensaje: mensajeNotif.trim() || null,
        datos_json,
      });
      // Refrescar historial
      const r = await api.get(`/notificaciones/operador/${opNotif.id}`);
      setHistorialNotif(r.data);
      setMensajeNotif("");
      setDatosNotifSC(null);
      alert(`✅ Notificación enviada a ${opNotif.nombre_completo}`);
    } catch (e) {
      alert(
        "Error enviando notificación: " +
          (e.response?.data?.error || e.message),
      );
    } finally {
      setEnviandoNotif(false);
    }
  };

  const eliminarNotifHistorial = async (id) => {
    try {
      await api.delete(`/notificaciones/${id}`);
      setHistorialNotif((prev) => prev.filter((n) => n.id !== id));
    } catch (e) {
      alert("Error eliminando: " + e.message);
    }
  };

  if (loading)
    return (
      <div className="gestion-operadores">
        <div className="spinner-container">
          <div className="spinner"></div>
        </div>
      </div>
    );

  return (
    <div className="gestion-operadores">
      <button
        className="btn-volver"
        onClick={() => navigate('/')}
        title="Volver al dashboard"
      >
        <ChevronLeft size={18} /> Volver
      </button>
      <div className="header-gestion">
        <div className="titulo-seccion">
          <Users size={32} />
          <h1>Gestión de Operadores</h1>
        </div>
        <div className="header-gestion-right">
          {guardandoOrden && (
            <span className="orden-guardando">Guardando orden...</span>
          )}
          {esAdmin && (
            <button
              className={`btn-denuncias-sin-cargar ${panelDenuncias ? "activo" : ""}`}
              onClick={() => setPanelDenuncias((v) => !v)}
              title="Ver denuncias sin cargar por comisaría"
            >
              <FolderOpen size={20} />
              {panelDenuncias
                ? "Ocultar denuncias sin cargar"
                : "Denuncias sin cargar"}
            </button>
          )}
          {esAdmin && (
            <button className="btn-nuevo-operador" onClick={abrirModalNuevo}>
              <Plus size={20} /> Nuevo Operador
            </button>
          )}
        </div>
      </div>

      <div className="tabla-operadores">
        <table>
          <thead>
            <tr>
              <th>Nº</th>
              <th>Apellido y Nombre</th>
              {mostrarCuenta && <th>Cuenta</th>}
              <th>
                <div className="th-comisarias-header">
                  <span>Comisarías</span>
                  {(esAdmin || esFiltrador) && (
                    <div className="vista-toggle">
                      <button
                        className={`btn-vista ${!vistaGlobalSinCargar ? "btn-vista-activo" : ""}`}
                        onClick={() => setVistaGlobalSinCargar(false)}
                        title="Ver errores de carga"
                      >
                        Errores
                      </button>
                      <button
                        className={`btn-vista ${vistaGlobalSinCargar ? "btn-vista-activo btn-vista-sc" : ""}`}
                        onClick={activarVistaSinCargar}
                        title="Ver denuncias sin cargar"
                      >
                        Sin cargar
                      </button>
                    </div>
                  )}
                </div>
              </th>
              <th className="th-total">
                {vistaGlobalSinCargar ? "Total SC" : "Total"}
              </th>
              {mostrarAcciones && <th>Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {operadores.map((op, idx) => (
              <tr
                key={op.id}
                className={`${dragOverOperadorId === op.id ? "drag-over" : ""} ${draggedOperadorId === op.id ? "dragging" : ""}`}
                onDragOver={esAdmin ? arrastreSobreOperador(op.id) : undefined}
                onDrop={esAdmin ? soltarOperador(op.id) : undefined}
              >
                <td className="td-orden">
                  {esAdmin && (
                    <button
                      type="button"
                      className="drag-handle"
                      draggable={!guardandoOrden}
                      onDragStart={iniciarArrastreOperador(op.id)}
                      onDragEnd={finalizarArrastreOperador}
                      title="Arrastrar para reordenar"
                      aria-label="Arrastrar para reordenar"
                      disabled={guardandoOrden}
                    >
                      <GripVertical size={16} />
                    </button>
                  )}
                  <span className="orden-numero">
                    {op.numero_orden || idx + 1}
                  </span>
                </td>
                <td className="nombre-operador">{op.nombre_completo}</td>
                {mostrarCuenta && (
                  <td className="td-cuenta">
                    {op.usuario_email ? (
                      <div className="cuenta-con-editar">
                        <span
                          className="cuenta-badge cuenta-activa"
                          title={`Rol: ${op.usuario_rol}`}
                        >
                          ✅ {op.usuario_email}
                        </span>
                        {esAdmin && (
                          <button
                            className="btn-editar-cuenta"
                            onClick={() => abrirModalEditarUsuario(op)}
                            title="Editar cuenta"
                          >
                            <Settings size={13} />
                          </button>
                        )}
                      </div>
                    ) : esAdmin ? (
                      <button
                        className="btn-crear-cuenta"
                        onClick={() => abrirModalUsuario(op)}
                        title="Crear cuenta"
                      >
                        <UserPlus size={14} /> Crear cuenta
                      </button>
                    ) : (
                      <span className="cuenta-sin">Sin cuenta</span>
                    )}
                  </td>
                )}
                <td className="comisarias-lista">
                  {op.comisarias?.length > 0 ? (
                    <div className="comisarias-wrapper">
                      {!vistaGlobalSinCargar ? (
                        op.comisarias.map((c) => (
                          <div key={c.id} className="comisaria-item">
                            <span
                              className="comisaria-link"
                              onClick={() => irAComisaria(c.id)}
                            >
                              {c.nombre}
                            </span>
                            {c.errores > 0 && (
                              <span
                                className="badge-errores"
                                title={`${getDesglose(c)} | Ver errores`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  abrirDetalleErrores(
                                    c.id,
                                    c.nombre,
                                    op.nombre_completo,
                                  );
                                }}
                              >
                                ({c.errores})
                              </span>
                            )}
                          </div>
                        ))
                      ) : conteosSinCargar[op.id]?.loading ? (
                        <span className="sc-cargando">⏳ Escaneando...</span>
                      ) : (
                        op.comisarias.map((c) => {
                          const scData = conteosSinCargar[
                            op.id
                          ]?.comisarias?.find((x) => x.id === c.id);
                          const cnt = scData?.sin_cargar || 0;
                          return (
                            <div key={c.id} className="comisaria-item">
                              <span
                                className="comisaria-link"
                                onClick={() => irAComisaria(c.id)}
                              >
                                {c.nombre}
                              </span>
                              {cnt > 0 ? (
                                <span
                                  className="badge-sin-cargar"
                                  title="Ver denuncias sin cargar"
                                  onClick={() =>
                                    abrirDetalleSC(
                                      c.id,
                                      c.nombre,
                                      op.nombre_completo,
                                    )
                                  }
                                >
                                  ({cnt})
                                </span>
                              ) : conteosSinCargar[op.id]?.cargado ? (
                                <span
                                  className="badge-ok-sc"
                                  title="Sin pendientes"
                                >
                                  ✓
                                </span>
                              ) : null}
                            </div>
                          );
                        })
                      )}
                    </div>
                  ) : (
                    <span className="sin-comisarias">Sin comisarías</span>
                  )}
                </td>
                <td className="td-total">
                  {(() => {
                    if (!op.comisarias || op.comisarias.length === 0)
                      return "-";
                    if (!vistaGlobalSinCargar) {
                      // Modo errores
                      const totalErrores = op.comisarias.reduce(
                        (sum, c) => sum + (c.errores || 0),
                        0,
                      );
                      return totalErrores > 0 ? (
                        <span className="total-errores">{totalErrores}</span>
                      ) : (
                        <span className="total-ok">0</span>
                      );
                    } else {
                      // Modo sin cargar
                      if (conteosSinCargar[op.id]?.loading)
                        return <span className="total-loading">⏳</span>;
                      const totalSC = (
                        conteosSinCargar[op.id]?.comisarias || []
                      ).reduce((sum, c) => sum + (c.sin_cargar || 0), 0);
                      return totalSC > 0 ? (
                        <span className="total-sin-cargar">{totalSC}</span>
                      ) : conteosSinCargar[op.id]?.cargado ? (
                        <span className="total-ok">0</span>
                      ) : (
                        "-"
                      );
                    }
                  })()}
                </td>
                {mostrarAcciones && (
                  <td className="acciones-operador">
                    <div className="acciones-menu-wrap">
                      <button
                        className="btn-acciones-trigger"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (menuAccionAbierto === op.id) {
                            setMenuAccionAbierto(null);
                          } else {
                            const rect =
                              e.currentTarget.getBoundingClientRect();
                            setMenuPosicion({
                              top: rect.bottom + 4,
                              left: rect.right - 172,
                            });
                            setMenuAccionAbierto(op.id);
                          }
                        }}
                        title="Acciones"
                      >
                        <MoreVertical size={16} />
                      </button>
                      {menuAccionAbierto === op.id && (
                        <>
                          <div
                            className="acciones-backdrop"
                            onClick={cerrarMenuAccion}
                          />
                          <div
                            className="acciones-dropdown"
                            ref={(el) => {
                              if (el && menuAccionAbierto === op.id) {
                                const dropdownHeight = el.offsetHeight;
                                let top = menuPosicion.top;

                                // Si se corta abajo, abrir hacia arriba
                                if (
                                  top + dropdownHeight >
                                  window.innerHeight - 20
                                ) {
                                  top =
                                    menuPosicion.top - dropdownHeight - 8 - 34; // 34 = altura del botón
                                }

                                el.style.top = `${top}px`;
                                el.style.left = `${menuPosicion.left}px`;
                              }
                            }}
                          >
                            {esAdmin && (
                              <button
                                className="acc-item acc-notif"
                                onClick={() => {
                                  cerrarMenuAccion();
                                  abrirModalNotif(op);
                                }}
                              >
                                <Bell size={14} /> Notificación
                              </button>
                            )}
                            {esAdmin && (
                              <button
                                className="acc-item acc-pdf"
                                onClick={() => {
                                  cerrarMenuAccion();
                                  abrirModalErroresPdf(op);
                                }}
                              >
                                <FileText size={14} /> Exportar PDF
                              </button>
                            )}
                            {esAdmin && (
                              <button
                                className="acc-item acc-perfil"
                                onClick={() => {
                                  cerrarMenuAccion();
                                  navigate(`/operadores/${op.id}/perfil`);
                                }}
                              >
                                <Eye size={14} /> Ver perfil
                              </button>
                            )}
                            {esAdmin && (
                              <button
                                className="acc-item acc-remote"
                                onClick={() => {
                                  cerrarMenuAccion();
                                  abrirEscritorioRemoto(op);
                                }}
                              >
                                <Monitor size={14} /> Escritorio remoto
                              </button>
                            )}
                            {puedeCargarMerito && (
                              <button
                                className="acc-item acc-merito"
                                onClick={() => {
                                  cerrarMenuAccion();
                                  abrirModalMerito(op);
                                }}
                              >
                                <Star size={14} /> Cargar mérito
                              </button>
                            )}
                            {esAdmin && (
                              <button
                                className="acc-item acc-comisarias"
                                onClick={() => {
                                  cerrarMenuAccion();
                                  abrirModalComisarias(op);
                                }}
                              >
                                <Edit2 size={14} /> Comisarías
                              </button>
                            )}
                            {esAdmin && (
                              <button
                                className="acc-item acc-editar"
                                onClick={() => {
                                  cerrarMenuAccion();
                                  abrirModalEditar(op);
                                }}
                              >
                                <Edit2 size={14} /> Editar
                              </button>
                            )}
                            {esAdmin && (
                              <>
                                <div className="acc-separator" />
                                <button
                                  className="acc-item acc-eliminar"
                                  onClick={() => {
                                    cerrarMenuAccion();
                                    eliminarOperador(op.id, op.nombre_completo);
                                  }}
                                >
                                  <Trash2 size={14} /> Eliminar
                                </button>
                              </>
                            )}
                            {!esAdmin && !puedeCargarMerito && (
                              <div
                                style={{
                                  padding: "12px",
                                  color: "#888",
                                  fontSize: "13px",
                                  textAlign: "center",
                                }}
                              >
                                No tenés permisos para
                                <br />
                                gestionar operadores
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {operadores.length > 0 && (
              <tr className="fila-totales">
                <td colSpan={colSpanLabelTotal} className="label-total-general">
                  <strong>TOTAL GENERAL</strong>
                </td>
                <td className="td-total-comisarias">
                  {(() => {
                    const totalComisarias = operadores.reduce(
                      (sum, op) => sum + (op.comisarias?.length || 0),
                      0,
                    );
                    return `${totalComisarias} comisarías`;
                  })()}
                </td>
                <td className="td-total-general">
                  {(() => {
                    if (!vistaGlobalSinCargar) {
                      // Total general de errores
                      const totalErroresGeneral = operadores.reduce(
                        (sum, op) => {
                          return (
                            sum +
                            (op.comisarias || []).reduce(
                              (s, c) => s + (c.errores || 0),
                              0,
                            )
                          );
                        },
                        0,
                      );
                      return (
                        <strong className="total-errores-general">
                          {totalErroresGeneral}
                        </strong>
                      );
                    } else {
                      // Total general sin cargar
                      const algunCargando = operadores.some(
                        (op) => conteosSinCargar[op.id]?.loading,
                      );
                      if (algunCargando)
                        return <span className="total-loading">⏳</span>;

                      const totalSCGeneral = operadores.reduce((sum, op) => {
                        return (
                          sum +
                          (conteosSinCargar[op.id]?.comisarias || []).reduce(
                            (s, c) => s + (c.sin_cargar || 0),
                            0,
                          )
                        );
                      }, 0);
                      return (
                        <strong className="total-sc-general">
                          {totalSCGeneral}
                        </strong>
                      );
                    }
                  })()}
                </td>
                {mostrarAcciones && <td></td>}
              </tr>
            )}
            {operadores.length === 0 && (
              <tr>
                <td colSpan={totalColumnas} className="sin-datos">
                  No hay operadores registrados
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ── Panel Denuncias Sin Cargar ────────────────────────── */}
      {panelDenuncias && esAdmin && (
        <div className="panel-denuncias-sin-cargar">
          <div className="panel-denuncias-header">
            <div className="panel-denuncias-titulo">
              <FolderOpen size={22} />
              <h2>Denuncias sin cargar en el sistema</h2>
              {denunciasSinCargar && (
                <span className="badge-total-denuncias">
                  {denunciasSinCargar.total} sin cargar
                </span>
              )}
            </div>
            <div className="panel-denuncias-controles">
              <label className="label-anio">Año</label>
              <input
                type="number"
                className="input-anio"
                value={anioScan}
                min="2020"
                max="2030"
                onChange={(e) => setAnioScan(e.target.value)}
              />
              <button
                className="btn-escanear"
                onClick={cargarDenunciasSinCargar}
                disabled={cargandoDenuncias}
              >
                <RefreshCw
                  size={16}
                  className={cargandoDenuncias ? "girando" : ""}
                />
                {cargandoDenuncias ? "Escaneando..." : "Escanear carpetas"}
              </button>
            </div>
          </div>

          {!denunciasSinCargar && !cargandoDenuncias && (
            <div className="panel-denuncias-vacio">
              <FolderOpen size={40} style={{ color: "#aaa" }} />
              <p>
                Hacé clic en <strong>Escanear carpetas</strong> para ver qué
                denuncias no fueron cargadas en el sistema.
              </p>
              <p style={{ fontSize: "12px", color: "#aaa" }}>
                Lee los PDFs de{" "}
                <code>Z:\MAPA DEL DELITO\DENUNCIAS {anioScan}</code> y detecta
                los que solo tienen número (sin descripción).
              </p>
            </div>
          )}

          {cargandoDenuncias && (
            <div className="panel-denuncias-vacio">
              <div className="spinner" style={{ margin: "0 auto" }}></div>
              <p style={{ marginTop: 12, color: "#888" }}>
                Leyendo carpetas del servidor...
              </p>
            </div>
          )}

          {denunciasSinCargar && denunciasSinCargar.total === 0 && (
            <div className="panel-denuncias-vacio" style={{ color: "#27ae60" }}>
              <Check size={40} />
              <p>
                <strong>¡Todo cargado!</strong> No hay denuncias pendientes de
                carga en {denunciasSinCargar.anio}.
              </p>
            </div>
          )}

          {denunciasSinCargar && denunciasSinCargar.total > 0 && (
            <div className="panel-denuncias-body">
              {denunciasSinCargar.regionales.map((regional) => (
                <div key={regional.regional} className="regional-bloque">
                  <button
                    className="regional-cabecera"
                    onClick={() => toggleRegional(regional.regional)}
                  >
                    <span className="regional-nombre">{regional.regional}</span>
                    <span className="regional-total">
                      <AlertTriangle size={14} /> {regional.total} sin cargar
                    </span>
                    {regionalesExpandidas[regional.regional] ? (
                      <ChevronUp size={18} />
                    ) : (
                      <ChevronDown size={18} />
                    )}
                  </button>

                  {regionalesExpandidas[regional.regional] && (
                    <div className="comisarias-denuncias-lista">
                      {regional.comisarias.map((com) => {
                        const key = `${regional.regional}__${com.comisaria}`;
                        return (
                          <div key={key} className="comisaria-denuncias-row">
                            <div
                              className="comisaria-denuncias-header"
                              onClick={() => toggleComisaria(key)}
                              style={{ cursor: "pointer" }}
                            >
                              <span className="comisaria-denuncias-nombre">
                                {com.comisaria}
                              </span>
                              <span className="badge-denuncias-count">
                                {com.cantidad}
                              </span>
                              {comisariasExpandidas[key] ? (
                                <ChevronUp size={14} />
                              ) : (
                                <ChevronDown size={14} />
                              )}
                            </div>
                            {comisariasExpandidas[key] && (
                              <ul className="lista-archivos-sin-cargar">
                                {com.archivos.map((archivo) => (
                                  <li key={archivo}>{archivo}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Modal Detalle Denuncias Sin Cargar ────────────────── */}
      {modalDetalleSC && detalleScComisaria && (
        <div className="modal-overlay" onClick={() => setModalDetalleSC(false)}>
          <div
            className="modal-content modal-detalle-sc"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2>📂 Denuncias sin cargar</h2>
                <p className="modal-subtitulo">
                  {detalleScComisaria.nombre} ·{" "}
                  {detalleScComisaria.operadorNombre}
                </p>
              </div>
              <button
                className="btn-cerrar"
                onClick={() => setModalDetalleSC(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="sc-controles">
                <label className="label-anio">Año</label>
                <input
                  type="number"
                  value={detalleScAnio}
                  onChange={(e) => setDetalleScAnio(e.target.value)}
                  className="input-anio"
                  min="2020"
                  max="2030"
                />
                <button
                  className="btn-reload-sc"
                  onClick={recargarDetalleSC}
                  disabled={detalleScLoading}
                >
                  <RefreshCw
                    size={13}
                    className={detalleScLoading ? "girando" : ""}
                  />{" "}
                  Actualizar
                </button>
                <button
                  className="btn-open-folder"
                  onClick={async () => {
                    if (!detalleScComisaria) return;
                    try {
                      // Intentar pedir al backend que abra la carpeta con explorer
                      const resp = await api.post(
                        `/denuncias-sin-cargar/comisaria/${detalleScComisaria.id}/open`,
                        { anio: detalleScAnio },
                      );
                      if (resp.data && resp.data.success) {
                        const carpeta = resp.data.path || "";
                        try {
                          await navigator.clipboard.writeText(carpeta);
                        } catch (e) {
                          /* ignore */
                        }
                        return alert(
                          "Se abrió la carpeta en el servidor. Ruta copiada al portapapeles:\n" +
                            carpeta,
                        );
                      }
                      // Si el servidor no pudo abrirla, caer al método anterior
                    } catch (err) {
                      // Si hay error (ej: CORS, auth), intentar fallback a file:// apertura local
                      // Continua abajo para fallback
                    }
                    try {
                      const resp2 = await api.get(
                        `/denuncias-sin-cargar/comisaria/${detalleScComisaria.id}/path`,
                        { params: { anio: detalleScAnio } },
                      );
                      const carpeta2 = resp2.data.path;
                      if (!carpeta2)
                        return alert(
                          "No se encontró la carpeta en el servidor.",
                        );
                      const fileUrl =
                        "file:///" +
                        carpeta2.replace(/\\\\/g, "/").replace(/^\/+/, "");
                      try {
                        window.open(fileUrl);
                      } catch (e) {
                        /* ignore */
                      }
                      try {
                        await navigator.clipboard.writeText(carpeta2);
                      } catch (e) {
                        /* ignore */
                      }
                      alert(
                        "Ruta de carpeta copiada al portapapeles:\n" +
                          carpeta2 +
                          "\n\nSi el navegador no abrió la carpeta, pegá esta ruta en el Explorador de Windows.",
                      );
                    } catch (e) {
                      alert(
                        "No se pudo obtener la ruta de la comisaría: " +
                          (e.response?.data?.error || e.message),
                      );
                    }
                  }}
                  title="Abrir carpeta en servidor"
                >
                  <Folder size={13} /> Abrir carpeta
                </button>
                <button
                  className="btn-export-sc-pdf"
                  onClick={exportarPdfSC}
                  disabled={
                    exportandoScPdf ||
                    !detalleScDatos ||
                    detalleScDatos.total === 0
                  }
                >
                  <FileText size={13} />{" "}
                  {exportandoScPdf ? "Exportando..." : "Exportar PDF"}
                </button>
              </div>

              {detalleScLoading && (
                <div className="sc-loading-msg">
                  <div
                    className="spinner"
                    style={{ margin: "20px auto" }}
                  ></div>
                  <p
                    style={{ textAlign: "center", color: "#aaa", marginTop: 8 }}
                  >
                    Leyendo PDFs, puede tardar unos segundos...
                  </p>
                </div>
              )}

              {!detalleScLoading &&
                detalleScDatos &&
                detalleScDatos.total === 0 && (
                  <div className="sc-vacio-msg">
                    <Check size={32} color="#27ae60" />
                    <p>¡No hay denuncias sin cargar en {detalleScAnio}!</p>
                  </div>
                )}

              {!detalleScLoading &&
                detalleScDatos &&
                detalleScDatos.total > 0 && (
                  <div className="sc-detalle-body">
                    <p className="sc-total-txt">
                      Total: <strong>{detalleScDatos.total}</strong> denuncias
                      sin cargar
                    </p>
                    {detalleScDatos.meses.map((mes) => (
                      <div key={mes.mes} className="sc-mes-bloque">
                        <div className="sc-mes-header">
                          <span>{mes.mes}</span>
                          <span className="sc-mes-badge">{mes.cantidad}</span>
                        </div>
                        <table className="sc-tabla">
                          <thead>
                            <tr>
                              <th>Nro. Denuncia</th>
                              <th>Tipo de Delito</th>
                              <th>Fecha</th>
                            </tr>
                          </thead>
                          <tbody>
                            {mes.archivos.map((arch) => (
                              <tr key={arch.id}>
                                <td className="sc-td-id">{arch.id}</td>
                                <td className="sc-td-delito">
                                  {(() => {
                                    const d = extractDelito(arch.delito);
                                    if (
                                      d &&
                                      d !== "-" &&
                                      d !== "SIN IDENTIFICAR"
                                    )
                                      return d;
                                    if (arch.tipoLetra)
                                      return `POSIBLE: ${arch.tipoLetra}`;
                                    return "SIN IDENTIFICAR";
                                  })()}
                                </td>
                                <td className="sc-td-fecha">
                                  {arch.fecha
                                    ? new Date(arch.fecha).toLocaleString(
                                        "es-AR",
                                      )
                                    : ""}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))}
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Detalle Errores de Carga ───────────────────── */}
      {modalDetalleErrores && detalleErroresComisaria && (
        <div
          className="modal-overlay"
          onClick={() => setModalDetalleErrores(false)}
        >
          <div
            className="modal-content modal-detalle-errores"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2>⚠️ Errores de carga</h2>
                <p className="modal-subtitulo">
                  {detalleErroresComisaria.nombre} ·{" "}
                  {detalleErroresComisaria.operadorNombre}
                </p>
              </div>
              <button
                className="btn-cerrar"
                onClick={() => setModalDetalleErrores(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="err-controles">
                <label className="label-anio">Año</label>
                <input
                  type="number"
                  value={detalleErroresAnio}
                  onChange={(e) => setDetalleErroresAnio(e.target.value)}
                  className="input-anio"
                  min="2020"
                  max="2030"
                />
                <button
                  className="btn-reload-err"
                  onClick={recargarDetalleErrores}
                  disabled={detalleErroresLoading}
                >
                  <RefreshCw
                    size={13}
                    className={detalleErroresLoading ? "girando" : ""}
                  />{" "}
                  Actualizar
                </button>
              </div>

              {detalleErroresLoading && (
                <div className="err-loading-msg">
                  <div
                    className="spinner"
                    style={{ margin: "20px auto" }}
                  ></div>
                  <p
                    style={{ textAlign: "center", color: "#aaa", marginTop: 8 }}
                  >
                    Cargando errores...
                  </p>
                </div>
              )}

              {!detalleErroresLoading &&
                detalleErroresDatos &&
                detalleErroresDatos.total === 0 && (
                  <div className="err-vacio-msg">
                    <Check size={32} color="#27ae60" />
                    <p>¡No hay errores de carga en {detalleErroresAnio}!</p>
                  </div>
                )}

              {!detalleErroresLoading &&
                detalleErroresDatos &&
                detalleErroresDatos.total > 0 && (
                  <div className="err-detalle-body">
                    <p className="err-total-txt">
                      Total: <strong>{detalleErroresDatos.total}</strong>{" "}
                      errores
                    </p>
                    {detalleErroresDatos.meses.map((mes) => (
                      <div key={mes.mes} className="err-mes-bloque">
                        <div className="err-mes-header">
                          <span>{mes.mes}</span>
                          <span className="err-mes-badge">{mes.cantidad}</span>
                        </div>
                        <table className="err-tabla">
                          <thead>
                            <tr>
                              <th>Identificador</th>
                              <th>Fecha / Hora</th>
                              <th>Delito / Modus</th>
                              <th>Lugar / Detalle</th>
                              <th>Error</th>
                            </tr>
                          </thead>
                          <tbody>
                            {mes.registros.map((err) => (
                              <tr key={err.id}>
                                <td className="err-td-id">
                                  <div className="err-id-main">
                                    {err.nro_imagen_sumario || "-"}
                                  </div>
                                  {err.id_allanamiento &&
                                    err.id_allanamiento !==
                                      err.nro_imagen_sumario && (
                                      <div className="err-id-sub">
                                        Alla: {err.id_allanamiento}
                                      </div>
                                    )}
                                </td>
                                <td className="err-td-fecha">
                                  <div>
                                    {formatFechaError(
                                      err.fecha_delito_date || err.fecha_delito,
                                    )}
                                  </div>
                                  <div className="err-sub">
                                    {err.hora_delito || "-"}
                                    {err.franja_horaria
                                      ? ` · ${err.franja_horaria}`
                                      : ""}
                                  </div>
                                </td>
                                <td className="err-td-delito">
                                  <div className="err-main">
                                    {err.delito_cometido || "Sin delito"}
                                  </div>
                                  <div className="err-sub">
                                    {err.modus_operandi || "Sin modus"}
                                  </div>
                                  {err.elemento_sustraido && (
                                    <div className="err-sub">
                                      Elemento: {err.elemento_sustraido}
                                    </div>
                                  )}
                                  {err.descripcion_elemento && (
                                    <div className="err-sub">
                                      Descripción elemento:{" "}
                                      {err.descripcion_elemento}
                                    </div>
                                  )}
                                  {err.arma_utilizada && (
                                    <div className="err-sub">
                                      Arma: {err.arma_utilizada}
                                    </div>
                                  )}
                                </td>
                                <td className="err-td-lugar">
                                  <div className="err-main">
                                    {err.lugar_hecho || "Sin lugar"}
                                  </div>
                                  {err.detalle_lugar && (
                                    <div className="err-sub">
                                      {err.detalle_lugar}
                                    </div>
                                  )}
                                  {err.direccion_hecho && (
                                    <div className="err-sub">
                                      {err.direccion_hecho}
                                    </div>
                                  )}
                                </td>
                                <td className="err-td-error">
                                  {err.tipo_error || "Error detectado"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))}
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Exportar Errores PDF ─────────────────────────── */}
      {modalErroresPdf && operadorErroresPdf && (
        <div className="modal-overlay" onClick={cerrarModalErroresPdf}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "420px" }}
          >
            <div className="modal-header">
              <div>
                <h2>📄 Exportar Errores a PDF</h2>
                <p className="modal-subtitulo">
                  {operadorErroresPdf.nombre_completo}
                </p>
              </div>
              <button className="btn-cerrar" onClick={cerrarModalErroresPdf}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <p
                style={{
                  fontSize: "13px",
                  color: "#aaa",
                  marginBottom: "14px",
                }}
              >
                Se descargará un PDF individual por cada comisaría con errores
                en el período seleccionado, con el mismo formato del reporte de
                comisaría.
              </p>
              <div className="form-row">
                <div className="form-group">
                  <label>Desde</label>
                  <input
                    type="date"
                    value={pdfDesde}
                    onChange={(e) => setPdfDesde(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Hasta</label>
                  <input
                    type="date"
                    value={pdfHasta}
                    onChange={(e) => setPdfHasta(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-cancelar" onClick={cerrarModalErroresPdf}>
                Cancelar
              </button>
              <button
                className="btn-guardar"
                onClick={generarPdfErrores}
                disabled={generandoPdf}
              >
                <FileText size={18} />{" "}
                {generandoPdf ? "Descargando..." : "Descargar PDFs"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── Modal MeshCentral ─────────────────────────── */}
      {modalMesh && operadorMesh && (
        <div className="modal-overlay" onClick={cerrarModalMesh}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "420px" }}
          >
            <div className="modal-header">
              <div>
                <h2>🖥️ Escritorio remoto</h2>
                <p className="modal-subtitulo">
                  {operadorMesh.nombre_completo}
                </p>
              </div>
              <button className="btn-cerrar" onClick={cerrarModalMesh}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <p
                style={{
                  fontSize: "13px",
                  color: "#888",
                  marginBottom: "14px",
                }}
              >
                Pegá el DeviceID de MeshCentral (se ve en la URL del
                dispositivo).
              </p>
              <div className="form-group">
                <label>DeviceID</label>
                <input
                  type="text"
                  placeholder="Ej: 7b9mLQk..."
                  value={meshDeviceId}
                  onChange={(e) => setMeshDeviceId(e.target.value)}
                />
              </div>
              {!MESH_BASE_URL && (
                <p className="mesh-warning">
                  Configura VITE_MESHCENTRAL_URL para abrir el escritorio.
                </p>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-cancelar" onClick={cerrarModalMesh}>
                Cancelar
              </button>
              <button
                className="btn-guardar"
                onClick={guardarMeshDevice}
                disabled={guardandoMesh}
              >
                <Monitor size={18} />{" "}
                {guardandoMesh ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Crear/Editar Operador ────────────────────────── */}
      {modalAbierto && (
        <div className="modal-overlay" onClick={cerrarModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{operadorEditando ? "Editar Operador" : "Nuevo Operador"}</h2>
              <button className="btn-cerrar" onClick={cerrarModal}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Apellido y Nombre *</label>
                <input
                  type="text"
                  value={nuevoOperador.nombre_completo}
                  onChange={(e) =>
                    setNuevoOperador({
                      ...nuevoOperador,
                      nombre_completo: e.target.value,
                    })
                  }
                  placeholder="Ej: VALLEJO JESUS"
                />
              </div>
              <div className="form-group">
                <label>Número de Orden</label>
                <input
                  type="number"
                  value={nuevoOperador.numero_orden}
                  onChange={(e) =>
                    setNuevoOperador({
                      ...nuevoOperador,
                      numero_orden: e.target.value,
                    })
                  }
                  placeholder="Ej: 1"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-cancelar" onClick={cerrarModal}>
                Cancelar
              </button>
              <button className="btn-guardar" onClick={guardarOperador}>
                <Check size={18} /> Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Gestionar Comisarías ─────────────────────────── */}
      {modalComisarias && operadorComisarias && (
        <div className="modal-overlay" onClick={cerrarModalComisarias}>
          <div
            className="modal-content modal-comisarias"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>Comisarías — {operadorComisarias.nombre_completo}</h2>
              <button className="btn-cerrar" onClick={cerrarModalComisarias}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="seccion-comisarias">
                <h3>Asignadas ({operadorComisarias.comisarias.length})</h3>
                <div className="lista-comisarias-asignadas">
                  {operadorComisarias.comisarias.length > 0 ? (
                    operadorComisarias.comisarias.map((c) => (
                      <div key={c.id} className="comisaria-asignada">
                        <span className="nombre-comisaria">{c.nombre}</span>
                        {c.errores > 0 && (
                          <span className="badge-errores-modal">
                            {c.errores} err.
                          </span>
                        )}
                        <button
                          className="btn-quitar"
                          onClick={() => quitarComisaria(c.id)}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="sin-comisarias">Sin comisarías asignadas</p>
                  )}
                </div>
              </div>
              <div className="seccion-comisarias">
                <h3>Disponibles</h3>
                <input
                  type="text"
                  placeholder="Buscar..."
                  value={busquedaComisarias}
                  onChange={(e) => setBusquedaComisarias(e.target.value)}
                  className="input-busqueda"
                  style={{ marginBottom: "8px" }}
                />
                <div className="lista-comisarias-disponibles">
                  {comisariasDisponiblesFiltradas.length > 0 ? (
                    comisariasDisponiblesFiltradas.map((c) => (
                      <div key={c.id} className="comisaria-disponible">
                        <span className="nombre-comisaria">{c.nombre}</span>
                        <button
                          className="btn-agregar"
                          onClick={() => agregarComisaria(c.id)}
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="sin-comisarias">No hay disponibles</p>
                  )}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-guardar" onClick={cerrarModalComisarias}>
                <Check size={18} /> Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Cargar Mérito ────────────────────────────────── */}
      {modalMerito && operadorMerito && (
        <div className="modal-overlay" onClick={cerrarModalMerito}>
          <div
            className="modal-content modal-merito"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header modal-header-merito">
              <div>
                <h2>⭐ Cargar Mérito</h2>
                <p className="modal-subtitulo">
                  {operadorMerito.nombre_completo}
                </p>
              </div>
              <button className="btn-cerrar" onClick={cerrarModalMerito}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Tipo de mérito *</label>
                <div className="meritos-pills">
                  {TIPOS_MERITO.map((t) => (
                    <button
                      key={t.value}
                      className={`merito-pill ${formMerito.tipo === t.value ? "activa" : ""}`}
                      onClick={() =>
                        setFormMerito({ ...formMerito, tipo: t.value })
                      }
                      type="button"
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              {(formMerito.tipo === "OTRO" ||
                formMerito.tipo === "CAPACITACION" ||
                formMerito.tipo) && (
                <div className="form-group">
                  <label>
                    {formMerito.tipo === "OTRO"
                      ? "Descripción *"
                      : formMerito.tipo === "CAPACITACION"
                        ? "¿Qué capacitación realizó? *"
                        : "Observación (opcional)"}
                  </label>
                  <input
                    type="text"
                    placeholder={
                      formMerito.tipo === "OTRO"
                        ? "Describirlo brevemente..."
                        : formMerito.tipo === "CAPACITACION"
                          ? "Ej: Tiro, primeros auxilios, defensa personal..."
                          : "Detalles adicionales..."
                    }
                    value={formMerito.descripcion}
                    onChange={(e) =>
                      setFormMerito({
                        ...formMerito,
                        descripcion: e.target.value,
                      })
                    }
                  />
                </div>
              )}
              <div className="form-row">
                <div className="form-group">
                  <label>Fecha *</label>
                  <input
                    type="date"
                    value={formMerito.fecha}
                    onChange={(e) =>
                      setFormMerito({ ...formMerito, fecha: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label>Hora *</label>
                  <input
                    type="time"
                    value={formMerito.hora}
                    onChange={(e) =>
                      setFormMerito({ ...formMerito, hora: e.target.value })
                    }
                  />
                </div>
              </div>
              {formMerito.tipo && (
                <div className="merito-preview">
                  <span>1 token</span>
                  <span>→</span>
                  <strong>
                    {
                      TIPOS_MERITO.find((t) => t.value === formMerito.tipo)
                        ?.label
                    }
                  </strong>
                  <span>·</span>
                  <span>
                    {formMerito.fecha} {formMerito.hora}
                  </span>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-cancelar" onClick={cerrarModalMerito}>
                Cancelar
              </button>
              <button
                className="btn-guardar btn-guardar-merito"
                onClick={guardarMerito}
                disabled={guardandoMerito}
              >
                <Star size={18} />{" "}
                {guardandoMerito ? "Guardando..." : "Registrar mérito"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Crear Cuenta de Usuario ─────────────────────── */}
      {modalUsuario && operadorUsuario && (
        <div className="modal-overlay" onClick={cerrarModalUsuario}>
          <div
            className="modal-content modal-usuario"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2>Crear Cuenta de Acceso</h2>
                <p className="modal-subtitulo">
                  {operadorUsuario.nombre_completo}
                </p>
              </div>
              <button className="btn-cerrar" onClick={cerrarModalUsuario}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-row">
                <div className="form-group">
                  <label>Nombre *</label>
                  <input
                    type="text"
                    value={formUsuario.nombre}
                    onChange={(e) =>
                      setFormUsuario({ ...formUsuario, nombre: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label>Apellido *</label>
                  <input
                    type="text"
                    value={formUsuario.apellido}
                    onChange={(e) =>
                      setFormUsuario({
                        ...formUsuario,
                        apellido: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Email *</label>
                <input
                  type="email"
                  value={formUsuario.email}
                  onChange={(e) =>
                    setFormUsuario({ ...formUsuario, email: e.target.value })
                  }
                />
              </div>
              <div className="form-group">
                <label>Contraseña *</label>
                <input
                  type="password"
                  placeholder="Mínimo 6 caracteres"
                  value={formUsuario.contraseña}
                  onChange={(e) =>
                    setFormUsuario({
                      ...formUsuario,
                      contraseña: e.target.value,
                    })
                  }
                />
              </div>
              <div className="form-group">
                <label>Rol</label>
                <select
                  value={formUsuario.rol}
                  onChange={(e) =>
                    setFormUsuario({ ...formUsuario, rol: e.target.value })
                  }
                >
                  <option value="operador">
                    Operador
                  </option>
                  <option value="descarga">
                    Descarga
                  </option>
                  <option value="filtrador">
                    Filtrador
                  </option>
                  <option value="oficial">
                    Oficial
                  </option>
                  <option value="jefe">
                    Jefe — acceso completo
                  </option>
                </select>
              </div>
              <div
                className="form-group"
                style={{
                  marginTop: "20px",
                  paddingTop: "15px",
                  borderTop: "1px solid #ddd",
                }}
              >
                
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-cancelar" onClick={cerrarModalUsuario}>
                Cancelar
              </button>
              <button
                className="btn-guardar"
                onClick={guardarUsuario}
                disabled={guardandoUsuario}
              >
                <Check size={18} />{" "}
                {guardandoUsuario ? "Creando..." : "Crear cuenta"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── Modal Editar Cuenta de Usuario ─────────────────────── */}
      {modalEditarUsuario && operadorEditandoUsuario && (
        <div className="modal-overlay" onClick={cerrarModalEditarUsuario}>
          <div
            className="modal-content modal-usuario"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2>✏️ Editar Cuenta de Acceso</h2>
                <p className="modal-subtitulo">
                  {operadorEditandoUsuario.nombre_completo}
                </p>
              </div>
              <button className="btn-cerrar" onClick={cerrarModalEditarUsuario}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-row">
                <div className="form-group">
                  <label>Nombre *</label>
                  <input
                    type="text"
                    value={formEditarUsuario.nombre}
                    onChange={(e) =>
                      setFormEditarUsuario({
                        ...formEditarUsuario,
                        nombre: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="form-group">
                  <label>Apellido *</label>
                  <input
                    type="text"
                    value={formEditarUsuario.apellido}
                    onChange={(e) =>
                      setFormEditarUsuario({
                        ...formEditarUsuario,
                        apellido: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Email *</label>
                <input
                  type="email"
                  value={formEditarUsuario.email}
                  onChange={(e) =>
                    setFormEditarUsuario({
                      ...formEditarUsuario,
                      email: e.target.value,
                    })
                  }
                />
              </div>
              <div className="form-group">
                <label>
                  Nueva Contraseña{" "}
                  <span style={{ fontWeight: "400", color: "#888" }}>
                    (dejar vacío para no cambiar)
                  </span>
                </label>
                <input
                  type="password"
                  placeholder="Mínimo 6 caracteres"
                  value={formEditarUsuario.contraseña}
                  onChange={(e) =>
                    setFormEditarUsuario({
                      ...formEditarUsuario,
                      contraseña: e.target.value,
                    })
                  }
                />
              </div>
              <div className="form-group">
                <label>Rol</label>
                <select
                  value={formEditarUsuario.rol}
                  onChange={(e) =>
                    setFormEditarUsuario({
                      ...formEditarUsuario,
                      rol: e.target.value,
                    })
                  }
                >
                  <option value="operador">
                    Operador — solo acceso al mapa de sus comisarías
                  </option>
                  <option value="descarga">
                    Descarga — solo descarga de denuncias
                  </option>
                  <option value="analisis">
                    Analisis — estadísticas, informes, mapa, descarga sin Mapa
                    IA
                  </option>
                  <option value="filtrador">
                    Filtrador — acceso a todo menos gestión de operadores
                  </option>
                  <option value="oficial">
                    Oficial — carga méritos, ve estadísticas
                  </option>
                  <option value="jefe">
                    Jefe — acceso completo a méritos y perfiles
                  </option>
                </select>
              </div>
              <div
                className="form-group"
                style={{
                  marginTop: "20px",
                  paddingTop: "15px",
                  borderTop: "1px solid #ddd",
                }}
              >
                <label
                  style={{
                    marginBottom: "10px",
                    display: "block",
                    fontWeight: "bold",
                  }}
                >
                  ℹ️ Guía de Roles
                </label>
                <div
                  style={{ fontSize: "12px", lineHeight: "1.6", color: "#333" }}
                >
                  <p>
                    <strong>Admin:</strong> Acceso total a todo el sistema
                  </p>
                  <p>
                    <strong>Jefe:</strong> Acceso total a méritos, estadísticas
                    e informes
                  </p>
                  <p>
                    <strong>Oficial:</strong> Carga méritos, ve estadísticas e
                    informes
                  </p>
                  <p>
                    <strong>Filtrador:</strong> Acceso a todo excepto gestión de
                    operadores
                  </p>
                  <p>
                    <strong>Analisis:</strong> Estadísticas, informes, mapa,
                    descarga, sus comisarías (SIN Mapa IA)
                  </p>
                  <p>
                    <strong>Descarga:</strong> Solo descarga de denuncias
                  </p>
                  <p>
                    <strong>Operador:</strong> Solo acceso al mapa de sus
                    comisarías
                  </p>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                className="btn-cancelar"
                onClick={cerrarModalEditarUsuario}
              >
                Cancelar
              </button>
              <button
                className="btn-guardar"
                onClick={guardarEditarUsuario}
                disabled={guardandoEditarUsuario}
              >
                <Check size={18} />{" "}
                {guardandoEditarUsuario ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal Enviar Notificación ──────────────────────────────── */}
      {modalNotif && opNotif && (
        <div className="modal-overlay" onClick={cerrarModalNotif}>
          <div
            className="modal-content modal-notif"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>
                <Bell size={18} /> Notificación para {opNotif.nombre_completo}
              </h3>
              <button className="btn-cerrar" onClick={cerrarModalNotif}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              {/* Tipo */}
              <div className="form-group">
                <label>Tipo de alerta</label>
                <div className="notif-tipos">
                  {[
                    {
                      value: "ERRORES_CARGA",
                      label: "⚠ Errores de carga",
                      desc: "El operador tiene registros con errores de carga",
                    },
                    {
                      value: "DENUNCIAS_SIN_CARGAR",
                      label: "📋 Denuncias sin cargar",
                      desc: "Hay denuncias pendientes de ser cargadas",
                    },
                    {
                      value: "HECHOS_DELICTIVOS",
                      label: "🚨 Alta actividad delictiva",
                      desc: "Zona con alto nivel de hechos delictivos",
                    },
                    {
                      value: "OTRO",
                      label: "🔔 Otro mensaje",
                      desc: "Mensaje personalizado",
                    },
                  ].map((t) => (
                    <label
                      key={t.value}
                      className={`notif-tipo-card ${tipoNotif === t.value ? "activo" : ""}`}
                    >
                      <input
                        type="radio"
                        name="tipoNotif"
                        value={t.value}
                        checked={tipoNotif === t.value}
                        onChange={(e) => setTipoNotif(e.target.value)}
                      />
                      <strong>{t.label}</strong>
                      <span>{t.desc}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Datos denuncias sin cargar */}
              {tipoNotif === "DENUNCIAS_SIN_CARGAR" && (
                <div className="form-group">
                  <label>Denuncias sin cargar</label>
                  <button
                    className="btn-cargar-datos"
                    onClick={cargarDenunciasParaNotif}
                    disabled={cargandoDatosNotif}
                  >
                    {cargandoDatosNotif
                      ? "Cargando..."
                      : datosNotifSC
                        ? "🔄 Recargar datos"
                        : "📥 Cargar datos de denuncias"}
                  </button>
                  {datosNotifSC && datosNotifSC.length === 0 && (
                    <p className="notif-sin-datos">
                      No hay denuncias sin cargar para las comisarías de este
                      operador.
                    </p>
                  )}
                  {datosNotifSC && datosNotifSC.length > 0 && (
                    <div className="notif-denuncias-lista">
                      {datosNotifSC.map((r, i) => (
                        <div key={i} className="notif-comisaria-item">
                          <strong>{r.comisaria}</strong>
                          <span>
                            {r.denuncias.length} archivo(s) pendiente(s)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Mensaje adicional */}
              <div className="form-group">
                <label>Mensaje adicional (opcional)</label>
                <textarea
                  placeholder="Agrega detalles o instrucciones adicionales..."
                  value={mensajeNotif}
                  onChange={(e) => setMensajeNotif(e.target.value)}
                  rows={4}
                  style={{
                    width: "100%",
                    resize: "vertical",
                    fontFamily: "inherit",
                    padding: "8px",
                    borderRadius: "6px",
                    border: "1px solid #ccc",
                  }}
                />
              </div>

              {/* Historial */}
              {historialNotif.length > 0 && (
                <div className="form-group">
                  <label>Historial de notificaciones enviadas</label>
                  <div className="notif-historial">
                    {historialNotif.map((n) => {
                      const estadoColors = {
                        pendiente: "#f59e0b",
                        vista: "#3b82f6",
                        confirmada: "#22c55e",
                        desestimada: "#ef4444",
                      };
                      return (
                        <div
                          key={n.id}
                          className="notif-hist-item"
                          style={{
                            borderLeft: `3px solid ${estadoColors[n.estado] || "#888"}`,
                          }}
                        >
                          <div className="notif-hist-header">
                            <strong>{n.titulo}</strong>
                            <span
                              style={{
                                color: estadoColors[n.estado],
                                fontSize: "12px",
                              }}
                            >
                              {n.estado}
                            </span>
                            <button
                              className="btn-del-notif"
                              onClick={() => eliminarNotifHistorial(n.id)}
                              title="Eliminar"
                            >
                              ✕
                            </button>
                          </div>
                          {n.mensaje && (
                            <pre className="notif-hist-msg">{n.mensaje}</pre>
                          )}
                          {n.razon_respuesta && (
                            <p className="notif-hist-razon">
                              Razón: {n.razon_respuesta}
                            </p>
                          )}
                          <span className="notif-hist-fecha">
                            {new Date(n.created_at).toLocaleString("es-AR")}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-cancelar" onClick={cerrarModalNotif}>
                Cancelar
              </button>
              <button
                className="btn-guardar"
                onClick={enviarNotificacion}
                disabled={enviandoNotif}
              >
                <Send size={16} />{" "}
                {enviandoNotif ? "Enviando..." : "Enviar notificación"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default GestionOperadores;
