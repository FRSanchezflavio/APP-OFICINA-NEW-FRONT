import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import ReactDOM from "react-dom";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
  CircleMarker,
  Circle,
  Polygon,
  Tooltip,
} from "react-leaflet";
import L from "leaflet";
import GeocodingControl from "leaflet-control-geocoder";
import * as turf from "@turf/turf";
import MarkerClusterGroup from "react-leaflet-cluster";
import "leaflet/dist/leaflet.css";
import "leaflet-control-geocoder/dist/Control.Geocoder.css";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import { useInforme } from "../context/InformeContext";
import { useNavigate } from "react-router-dom";
import "./MapaDelitos.css";
import "./MapaDelitos-geocoder.css";
import io from "socket.io-client";
import TemporaryPointManager from "../services/TemporaryPointManager";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from "recharts";
import { openReportPreview } from "../lib/reportPreviewLauncher";

const MODALIDADES_ROBO_AGRAVADO_ALERTA = [
  "ASALTANTE",
  "ASALTANTES_EN_BANDA",
  "ENTRADERA",
  "ARIETE",
];
const MAX_ALERTAS_ROBOS_AGRAVADOS_NOTIFICACIONES = 20;

const normalizarTextoAlerta = (valor = "") => {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9_ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

// ========== MODAL DE SELECCIÓN DE HECHOS ==========
function ModalSeleccionHechos({ hechos, onConfirmar, onCancelar }) {
  const [hechosSeleccionados, setHechosSeleccionados] = useState(
    () => hechos.map((_, idx) => idx), // Todos seleccionados por defecto
  );

  const toggleHecho = (index) => {
    setHechosSeleccionados((prev) => {
      if (prev.includes(index)) {
        return prev.filter((i) => i !== index);
      } else {
        return [...prev, index].sort((a, b) => a - b);
      }
    });
  };

  const seleccionarTodos = () => {
    setHechosSeleccionados(hechos.map((_, idx) => idx));
  };

  const deseleccionarTodos = () => {
    setHechosSeleccionados([]);
  };

  const confirmar = () => {
    const hechosAExportar = hechosSeleccionados.map((idx) => hechos[idx]);
    onConfirmar(hechosAExportar);
  };

  return (
    <div className="modal-overlay-hechos" onClick={onCancelar}>
      <div
        className="modal-contenido-hechos"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header-hechos">
          <h2>📋 Seleccionar Hechos para el Cuadro de Referencia</h2>
          <button className="btn-cerrar-modal" onClick={onCancelar}>
            ✕
          </button>
        </div>

        <div className="modal-acciones">
          <button className="btn-seleccionar-todos" onClick={seleccionarTodos}>
            ✓ Seleccionar Todos
          </button>
          <button
            className="btn-deseleccionar-todos"
            onClick={deseleccionarTodos}
          >
            ✗ Deseleccionar Todos
          </button>
          <span className="contador-seleccion">
            {hechosSeleccionados.length} de {hechos.length} seleccionados
          </span>
        </div>

        <div className="lista-hechos">
          {hechos.map((hecho, index) => (
            <div
              key={index}
              className={`hecho-item ${hechosSeleccionados.includes(index) ? "seleccionado" : ""}`}
            >
              <div className="hecho-checkbox">
                <input
                  type="checkbox"
                  checked={hechosSeleccionados.includes(index)}
                  onChange={() => toggleHecho(index)}
                />
              </div>

              <div className="hecho-simbolo">
                <svg width="24" height="24" viewBox="0 0 24 24">
                  {hecho.colorCirculo && (
                    <circle
                      cx="12"
                      cy="12"
                      r="10"
                      fill="none"
                      stroke={hecho.colorCirculo}
                      strokeWidth="2"
                    />
                  )}
                  {hecho.esTentativa && (
                    <rect
                      x="3"
                      y="3"
                      width="18"
                      height="18"
                      fill="none"
                      stroke="#000"
                      strokeWidth="2"
                    />
                  )}
                  {hecho.forma === "circle" && (
                    <circle
                      cx="12"
                      cy="12"
                      r="7"
                      fill={hecho.color}
                      stroke="#fff"
                      strokeWidth="1.5"
                    />
                  )}
                  {hecho.forma === "triangle" && (
                    <path
                      d="M12 4 L20 20 L4 20 Z"
                      fill={hecho.color}
                      stroke="#fff"
                      strokeWidth="1.5"
                    />
                  )}
                  {hecho.forma === "square" && (
                    <rect
                      x="6"
                      y="6"
                      width="12"
                      height="12"
                      fill={hecho.color}
                      stroke="#fff"
                      strokeWidth="1.5"
                    />
                  )}
                </svg>
              </div>

              <div className="hecho-info">
                <div className="hecho-denuncia">
                  <strong>Denuncia:</strong> {hecho.numeroDenuncia || "S/N"}
                </div>
                <div className="hecho-delito">
                  <strong>Delito:</strong> {hecho.delito}
                </div>
                <div className="hecho-modalidad">
                  <strong>Modalidad:</strong> {hecho.modalidad}
                </div>
                <div className="hecho-fecha">
                  <strong>Fecha:</strong> {hecho.fecha}
                </div>
              </div>

              <button
                className="btn-toggle-hecho"
                onClick={() => toggleHecho(index)}
                title={
                  hechosSeleccionados.includes(index) ? "Quitar" : "Agregar"
                }
              >
                {hechosSeleccionados.includes(index) ? "✓" : "+"}
              </button>
            </div>
          ))}
        </div>

        <div className="modal-footer-hechos">
          <button className="btn-cancelar-modal" onClick={onCancelar}>
            Cancelar
          </button>
          <button
            className="btn-confirmar-modal"
            onClick={confirmar}
            disabled={hechosSeleccionados.length === 0}
          >
            Exportar {hechosSeleccionados.length} Hechos
          </button>
        </div>
      </div>
    </div>
  );
}

// ========== MODAL DE STREET VIEW ==========
function ModalStreetView({ mostrar, lat, lng, onCerrar }) {
  if (!mostrar) return null;

  // URL simplificada que abre directamente en Street View
  const urlStreetView = `https://www.google.com/maps/@${lat},${lng},3a,75y,90t/data=!3m7!1e1!3m5!1s!2e0!6s!7i13312!8i6656`;

  return (
    <div className="modal-overlay-street-view" onClick={onCerrar}>
      <div
        className="modal-contenido-street-view"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header-street-view">
          <h2>🌐 Street View 360°</h2>
          <div className="coordenadas-street-view">
            Lat: {lat.toFixed(6)} | Lng: {lng.toFixed(6)}
          </div>
          <button className="btn-cerrar-modal" onClick={onCerrar}>
            ✕
          </button>
        </div>

        <div className="modal-body-street-view">
          <div
            style={{
              padding: "3rem 2rem",
              textAlign: "center",
              background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
              borderRadius: "8px",
              color: "white",
            }}
          >
            <div style={{ fontSize: "4rem", marginBottom: "1rem" }}>🗺️</div>
            <h3 style={{ marginBottom: "1rem", fontSize: "1.5rem" }}>
              Vista Street View
            </h3>
            <p style={{ marginBottom: "2rem", opacity: 0.9 }}>
              Haz clic en el botón de abajo para ver la ubicación en Street View
              360°
            </p>
            <button
              className="btn-abrir-grande"
              onClick={() => window.open(urlStreetView, "_blank")}
              style={{
                background: "white",
                color: "#667eea",
                fontSize: "1.1rem",
                padding: "1rem 2rem",
              }}
            >
              🔗 Abrir Street View 360°
            </button>
          </div>
          <p
            style={{
              marginTop: "1rem",
              padding: "1rem",
              backgroundColor: "#fff3cd",
              borderRadius: "6px",
              fontSize: "0.85rem",
              color: "#856404",
              border: "1px solid #ffeaa7",
            }}
          >
            ⚠️ <strong>Nota:</strong> Si ves pantalla negra, puede que no haya
            cobertura de Street View en esa ubicación exacta. Intenta hacer zoom
            out o mover el mapa dentro de Google Maps para encontrar la calle
            más cercana con imágenes disponibles.
          </p>
        </div>

        <div className="modal-footer-street-view">
          <button className="btn-cerrar-modal-street-view" onClick={onCerrar}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

// ========== CONFIGURACIÓN DE DELITOS Y MODALIDADES ==========
const DELITOS_CONFIG = {
  HURTO: {
    forma: "circle",
    modalidades: {
      PUNGA: "#87CEEB",
      MECHERA: "#4CAF50",
      OPORTUNISTA: "#FFD700",
      HURTO_MOTOVEHICULO: "#D32F2F",
      HURTO_AUTOMOTOR: "#9E9E9E",
      ESCALAMIENTO: "#FF9800",
      INHIBIDOR_ALARMAS: "#FFFFFF",
      VIUDA_NEGRA: "#1A1A1A",
    },
  },
  ROBO: {
    forma: "triangle",
    modalidades: {
      ARREBATO: "#FFD700",
      ROBO_MOTOVEHICULO: "#4CAF50",
      "ROBO_TRANSFORMADORES_(EDET)": "#F57C00",
      ROBO_AUTOMOTOR: "#FFFFFF",
      "PIRANA (4 O MAS DELINCUENTES)": "#1E88E5",
      ROBO_PIRANA_DE_MOTOVEHICULO: "#43A047",
      CLAVERO_AUTOS: "#87CEEB",
      BOQUETERO: "#FF69B4",
      ROMPE_VIDRIO: "#2196F3",
      OPORTUNISTA: "#1A1A1A",
      ESCRUCHE: "#C8A882",
      SALIDERA: "#B71C1C",
    },
    estilosModalidad: {
      "PIRANA (4 O MAS DELINCUENTES)": {
        forma: "hexagon",
        color: "#1E88E5",
        strokeColor: "#000000",
        strokeWidth: 1.2,
      },
      ROBO_PIRANA_DE_MOTOVEHICULO: {
        forma: "hexagon",
        color: "#43A047",
        strokeColor: "#000000",
        strokeWidth: 1.2,
      },
    },
  },
  ROBO_AGRAVADO: {
    forma: "triangle-right",
    modalidades: {
      ASALTANTE: "#F44336",
      ASALTANTES_EN_BANDA: "#9E9E9E",
      ENTRADERA: "#388E3C",
      ARIETE: "#1A1A1A",
      ROBO_AGRAVADO_DE_MOTOVEHICULO: "#FB8C00",
      ROBO_AGRAVADO_DE_AUTOMOTOR: "#FFFFFF",
    },
    estilosModalidad: {
      ASALTANTE: {
        forma: "triangle",
        color: "#F44336",
        strokeColor: "#000000",
        strokeWidth: 1.2,
      },
      ASALTANTES_EN_BANDA: {
        forma: "triangle",
        color: "#9E9E9E",
        strokeColor: "#000000",
        strokeWidth: 1.2,
      },
      ROBO_AGRAVADO_DE_MOTOVEHICULO: {
        forma: "triangle-right",
        color: "#FB8C00",
        strokeColor: "#000000",
        strokeWidth: 1.2,
      },
      ROBO_AGRAVADO_DE_AUTOMOTOR: {
        forma: "triangle-right",
        color: "#FFFFFF",
        strokeColor: "#000000",
        strokeWidth: 2.6,
      },
    },
  },
};

const MODALIDAD_LABEL_OVERRIDES = {
  ROBO_PIRANA_DE_MOTOVEHICULO: "ROBO PIRAÑA DE MOTOVEHICULO",
  ROBO_AGRAVADO_DE_MOTOVEHICULO: "ROBO AGRAVADO DE MOTOVEHICULO",
  ROBO_AGRAVADO_DE_AUTOMOTOR: "ROBO AGRAVADO DE AUTOMOTOR",
};

const normalizarClaveVisual = (valor = "") =>
  String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[{}"'`´]/g, " ")
    .replace(/[#,.;:()]/g, " ")
    .replace(/[\\/\-]+/g, " ")
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_");

const obtenerConfigKeyDelitoVisual = (delito = "") => {
  const delitoNorm = normalizarClaveVisual(delito);
  if (!delitoNorm) return null;
  if (delitoNorm.includes("ROBO_AGRAVADO")) return "ROBO_AGRAVADO";
  if (delitoNorm.includes("ROBO")) return "ROBO";
  if (delitoNorm.includes("HURTO")) return "HURTO";
  return null;
};

const buscarModalidadConfigVisual = (configKey, modalidad = "") => {
  const config = DELITOS_CONFIG[configKey];
  if (!config || !config.modalidades) return modalidad || "SIN ESPECIFICAR";
  const modalidadLimpia = String(modalidad || "").trim();
  if (!modalidadLimpia) return "SIN ESPECIFICAR";
  if (
    Object.prototype.hasOwnProperty.call(config.modalidades, modalidadLimpia)
  ) {
    return modalidadLimpia;
  }

  const modalidadNorm = normalizarClaveVisual(modalidadLimpia);
  const claves = Object.keys(config.modalidades);

  const exacta = claves.find((k) => normalizarClaveVisual(k) === modalidadNorm);
  if (exacta) return exacta;

  const aproximada = claves.find((k) => {
    const keyNorm = normalizarClaveVisual(k);
    return modalidadNorm.includes(keyNorm) || keyNorm.includes(modalidadNorm);
  });

  return aproximada || modalidadLimpia;
};

const obtenerModalidadDerivadaVisual = (
  delito = "",
  modalidad = "",
  elementoSustraido = "",
) => {
  const delitoNorm = normalizarClaveVisual(delito);
  const modalidadNorm = normalizarClaveVisual(modalidad);
  const elementoNorm = normalizarClaveVisual(elementoSustraido);
  const elementoCompacto = elementoNorm.replace(/_/g, "");

  const esRoboAgravado = delitoNorm.includes("ROBO_AGRAVADO");
  const esRobo = delitoNorm.includes("ROBO") && !esRoboAgravado;
  const esAsaltante = modalidadNorm.includes("ASALTANTE");
  const esPirana = modalidadNorm.includes("PIRANA");
  const esMotovehiculo =
    elementoNorm.includes("MOTOVEHICULO") ||
    elementoCompacto.includes("MOTOVEHICULO");
  const esAutomotor =
    elementoNorm.includes("AUTOMOTOR") ||
    elementoCompacto.includes("AUTOMOTOR");

  if (esRoboAgravado && esAsaltante && esMotovehiculo)
    return "ROBO_AGRAVADO_DE_MOTOVEHICULO";
  if (esRoboAgravado && esAsaltante && esAutomotor)
    return "ROBO_AGRAVADO_DE_AUTOMOTOR";
  if (esRobo && esPirana && esMotovehiculo)
    return "ROBO_PIRANA_DE_MOTOVEHICULO";

  return modalidad || "SIN ESPECIFICAR";
};

const resolverModalidadVisual = (
  delito = "",
  modalidad = "",
  elementoSustraido = "",
) => {
  const configKey = obtenerConfigKeyDelitoVisual(delito);
  const modalidadDerivada = obtenerModalidadDerivadaVisual(
    delito,
    modalidad,
    elementoSustraido,
  );
  if (!configKey) {
    return {
      configKey: null,
      modalidadVisual: modalidadDerivada || "SIN ESPECIFICAR",
    };
  }
  const modalidadVisual = buscarModalidadConfigVisual(
    configKey,
    modalidadDerivada,
  );
  return { configKey, modalidadVisual };
};

const obtenerEstiloModalidadVisual = (configKey, modalidad = "") => {
  const config = DELITOS_CONFIG[configKey];
  if (!config)
    return {
      color: "#666",
      forma: "circle",
      strokeColor: "#000000",
      strokeWidth: 1.2,
    };

  const modalidadKey = modalidad || "SIN ESPECIFICAR";
  const colorBase =
    typeof config.modalidades?.[modalidadKey] === "string"
      ? config.modalidades[modalidadKey]
      : "#666";
  const custom = config.estilosModalidad?.[modalidadKey] || {};

  return {
    color: custom.color || colorBase,
    forma: custom.forma || config.forma || "circle",
    strokeColor: custom.strokeColor || "#000000",
    strokeWidth:
      typeof custom.strokeWidth === "number" ? custom.strokeWidth : 1.2,
  };
};

const obtenerEtiquetaModalidadVisual = (modalidad = "") => {
  const key = String(modalidad || "").trim();
  if (!key) return "SIN ESPECIFICAR";
  return MODALIDAD_LABEL_OVERRIDES[key] || key.replace(/_/g, " ");
};

const toTitleCaseVisual = (value = "") => {
  const cleaned = String(value || "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Sin especificar";
  return cleaned
    .toLowerCase()
    .split(" ")
    .map((word) =>
      word ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : "",
    )
    .join(" ");
};

const formatearEtiquetaDelitoModalidadVisual = (
  delito = "",
  modalidad = "",
) => {
  const delitoLabel = toTitleCaseVisual(delito || "Sin clasificar");
  const modalidadLabelCompleta = toTitleCaseVisual(
    obtenerEtiquetaModalidadVisual(modalidad || "SIN ESPECIFICAR"),
  );

  const delitoNorm = normalizarClaveVisual(delitoLabel);
  const modalidadNorm = normalizarClaveVisual(modalidadLabelCompleta);
  const delitoBaseNorm = delitoNorm
    .replace(/^TENTATIVAS?_DE_/, "")
    .replace(/^TENTATIVA_DE_/, "");
  let modalidadCorta = modalidadLabelCompleta;

  if (delitoNorm && modalidadNorm.startsWith(`${delitoNorm}_`)) {
    const cantPalabrasDelito = delitoLabel.split(" ").length;
    modalidadCorta = modalidadLabelCompleta
      .split(" ")
      .slice(cantPalabrasDelito)
      .join(" ")
      .trim();
  } else if (delitoBaseNorm && modalidadNorm.startsWith(`${delitoBaseNorm}_`)) {
    const delitoBaseLabel = toTitleCaseVisual(delitoBaseNorm);
    const cantPalabrasDelitoBase = delitoBaseLabel.split(" ").length;
    modalidadCorta = modalidadLabelCompleta
      .split(" ")
      .slice(cantPalabrasDelitoBase)
      .join(" ")
      .trim();
  }

  if (!modalidadCorta || normalizarClaveVisual(modalidadCorta) === delitoNorm) {
    return delitoLabel;
  }

  return `${delitoLabel} - ${modalidadCorta}`;
};

const renderFormaModalidadSvg = (
  forma,
  color,
  strokeColor = "#000000",
  strokeWidth = 1.2,
) => {
  if (forma === "triangle") {
    return (
      <path
        d="M12 3 L22 21 L2 21 Z"
        fill={color}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
      />
    );
  }
  if (forma === "triangle-right") {
    return (
      <path
        d="M4 1.8 L21 12 L4 22.2 Z"
        fill={color}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
      />
    );
  }
  if (forma === "square") {
    return (
      <rect
        x="4"
        y="4"
        width="16"
        height="16"
        fill={color}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
      />
    );
  }
  if (forma === "hexagon") {
    return (
      <path
        d="M12 3.5 L20 8 L20 16 L12 20.5 L4 16 L4 8 Z"
        fill={color}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
      />
    );
  }
  return (
    <circle
      cx="12"
      cy="12"
      r="8"
      fill={color}
      stroke={strokeColor}
      strokeWidth={strokeWidth}
    />
  );
};

const IconoModalidadLeyenda = ({
  configKey,
  modalidad,
  esTentativa = false,
  size = 14,
}) => {
  const estilo = obtenerEstiloModalidadVisual(configKey, modalidad);
  return (
    <span
      style={{
        width: size,
        height: size,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {esTentativa && (
          <rect
            x="2"
            y="2"
            width="20"
            height="20"
            fill="none"
            stroke="#555"
            strokeWidth="1.8"
          />
        )}
        {renderFormaModalidadSvg(
          estilo.forma,
          estilo.color,
          estilo.strokeColor,
          estilo.strokeWidth,
        )}
      </svg>
    </span>
  );
};

// Fix para íconos de Leaflet en React
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
  iconUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
});

// ========== FUNCIONES PARA GENERAR ICONOS SVG ==========
const crearIconoSVG = (
  delito,
  modalidad,
  esTentativa = false,
  tipoEsclarecido = null,
  resueltoPor = null,
) => {
  const config = DELITOS_CONFIG[delito];
  if (!config) return null;

  const estiloVisual = obtenerEstiloModalidadVisual(delito, modalidad);
  const colorModalidad = estiloVisual.color;
  const forma = estiloVisual.forma;
  const strokeModalidad = estiloVisual.strokeColor || "#000000";
  const strokeWidthModalidad =
    typeof estiloVisual.strokeWidth === "number"
      ? estiloVisual.strokeWidth
      : 1.2;

  // Determinar color del círculo exterior
  // PRIORIDAD 1: resuelto_por (si contiene FALTAN_DATOS)
  // PRIORIDAD 2: hecho_resuelto (SI o PARCIALMENTE)
  let colorCirculo;

  if (
    resueltoPor &&
    (resueltoPor.includes("FALTAN_DATOS") ||
      resueltoPor.includes("09-FALTAN_DATOS"))
  ) {
    colorCirculo = "#F57C00"; // Naranja para FALTAN DATOS
  } else if (tipoEsclarecido === "SI") {
    colorCirculo = "#2E7D32"; // Verde oscuro para esclarecidos SI
  } else if (tipoEsclarecido === "PARCIALMENTE") {
    colorCirculo = "#1565C0"; // Azul oscuro para esclarecidos PARCIALMENTE
  } else {
    colorCirculo = null;
  }

  let formaPath = "";
  let viewBox = "0 0 24 24";

  // Generar forma según tipo de delito (más pequeñas)
  if (forma === "circle") {
    formaPath = '<circle cx="12" cy="12" r="5" />';
  } else if (forma === "triangle") {
    formaPath = '<path d="M12 6 L18 18 L6 18 Z" />';
  } else if (forma === "triangle-right") {
    formaPath = '<path d="M7 4.8 L18.2 12 L7 19.2 Z" />';
  } else if (forma === "square") {
    formaPath = '<rect x="8" y="8" width="8" height="8" />';
  } else if (forma === "hexagon") {
    formaPath = '<path d="M12 5 L17 8 L17 16 L12 19 L7 16 L7 8 Z" />';
  }

  // SVG completo
  let svg = `
        <svg width="22" height="22" viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">
            ${tipoEsclarecido ? `<circle cx="12" cy="12" r="11" fill="none" stroke="${colorCirculo}" stroke-width="2.5" /><circle cx="12" cy="12" r="11" fill="none" stroke="#000000" stroke-width="0.5" />` : ""}
            ${esTentativa ? `<rect x="5" y="5" width="14" height="14" fill="none" stroke="#000000" stroke-width="1.8" opacity="0.9" />` : ""}
            <g fill="${colorModalidad}" stroke="${strokeModalidad}" stroke-width="${strokeWidthModalidad}">
                ${formaPath}
            </g>
        </svg>
    `;

  return `data:image/svg+xml;base64,${btoa(svg)}`;
};

// Ícono circular para puntos draggables en modo edición (por defecto azul)
const circuloIcon = L.divIcon({
  className: "custom-circle-icon",
  html: '<div style="width: 12px; height: 12px; background-color: rgba(102, 126, 234, 0.16); border: 2px solid #ffffff; border-radius: 50%; box-shadow: 0 0 4px rgba(0,0,0,0.4);"></div>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
  popupAnchor: [0, -8],
});

// Función para crear icono con color personalizado (rojo para errores)
const crearCirculoIcon = (tieneErrores) => {
  const color = tieneErrores
    ? "rgba(229,57,53,0.50)"
    : "rgba(102, 126, 234, 0.18)"; // Rojo si tiene errores, azul normal
  return L.divIcon({
    className: "custom-circle-icon",
    html: `<div style="width: 12px; height: 12px; background-color: ${color}; border: 2px solid #000000ff; border-radius: 50%; box-shadow: 0 0 4px rgba(0,0,0,0.4);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    popupAnchor: [0, -8],
  });
};

// ========== COMPONENTE PARA CAPTURAR REFERENCIA DEL MAPA ==========
function CapturadorMapaRef({ onMapReady }) {
  const map = useMap();

  useEffect(() => {
    onMapReady(map);
  }, [map, onMapReady]);

  return null;
}

// Componente para ajustar el mapa a los marcadores
function FitBounds({ bounds }) {
  const map = useMap();
  useEffect(() => {
    if (bounds && bounds.length > 0) {
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [bounds, map]);
  return null;
}

// Componente para cargar y mostrar Trailers y Garitas
function TrailersGaritasLayer({ mostrar, onCountsLoaded }) {
  const map = useMap();
  const layerRef = useRef(null);
  const normalizarTipoTrailerGarita = (props = {}) => {
    const tipoRaw = String(props?.tipo || props?.TIPO || "")
      .trim()
      .toUpperCase();
    if (tipoRaw === "TRAILER" || tipoRaw === "GARITA") return tipoRaw;

    const contexto =
      `${String(props?.nombre || "")} ${String(props?.direccion || "")}`.toUpperCase();
    if (contexto.includes("TRAILER")) return "TRAILER";
    if (contexto.includes("GARITA")) return "GARITA";
    return "GARITA";
  };

  useEffect(() => {
    if (!mostrar) {
      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
      return;
    }

    fetch("http://localhost:3001/api/trailers/trailers-garitas")
      .then((res) => res.json())
      .then((geojson) => {
        if (layerRef.current) {
          map.removeLayer(layerRef.current);
        }

        // Validar que hay datos
        if (!geojson || !geojson.features || geojson.features.length === 0) {
          console.log("No hay trailers/garitas con coordenadas para mostrar");
          return;
        }

        // Contar trailers y garitas
        const numTrailers = geojson.features.filter(
          (f) => normalizarTipoTrailerGarita(f.properties) === "TRAILER",
        ).length;
        const numGaritas = geojson.features.filter(
          (f) => normalizarTipoTrailerGarita(f.properties) === "GARITA",
        ).length;
        if (onCountsLoaded) {
          onCountsLoaded(numTrailers, numGaritas);
        }

        const createCustomIcon = (tipo) => {
          const imgHtml =
            '<img src="http://localhost:3001/public/logo_garitas.png" style="width:36px;height:36px;object-fit:contain;display:block;" alt="garita" onerror="this.src=\'http://localhost:3001/public/logo_policia_mapas_azul.png\'"/>';
          const contenedorLogo =
            "background:transparent; width:38px; height:38px; display:flex; align-items:center; justify-content:center;";
          if (tipo === "TRAILER") {
            return L.divIcon({
              className: "custom-trailer-icon",
              html: `<div style="${contenedorLogo}">${imgHtml}</div>`,
              iconSize: [50, 50],
              iconAnchor: [25, 25],
              popupAnchor: [0, -25],
            });
          } else {
            return L.divIcon({
              className: "custom-garita-icon",
              html: `<div style="${contenedorLogo}">${imgHtml}</div>`,
              iconSize: [45, 45],
              iconAnchor: [22, 22],
              popupAnchor: [0, -25],
            });
          }
        };

        layerRef.current = L.geoJSON(geojson, {
          pointToLayer: (feature, latlng) => {
            const tipo = normalizarTipoTrailerGarita(feature.properties);
            return L.marker(latlng, {
              icon: createCustomIcon(tipo),
            });
          },
          onEachFeature: (feature, layer) => {
            const props = feature.properties;
            const tipo = normalizarTipoTrailerGarita(props);
            let popupContent =
              '<div class="popup-trailer"><h3>' + tipo + "</h3>";
            if (props.nombre)
              popupContent +=
                "<p><strong>📍 Nombre:</strong> " + props.nombre + "</p>";
            if (props.direccion)
              popupContent +=
                "<p><strong>🏠 Dirección:</strong> " + props.direccion + "</p>";
            if (props.jurisdiccion)
              popupContent +=
                "<p><strong>⚖️ Jurisdicción:</strong> " +
                props.jurisdiccion +
                "</p>";
            if (props.distrito)
              popupContent +=
                "<p><strong>🗺️ Distrito:</strong> " + props.distrito + "</p>";
            popupContent += "</div>";
            layer.bindPopup(popupContent);
          },
        }).addTo(map);
      })
      .catch((err) => console.error("Error cargando trailers y garitas:", err));

    return () => {
      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
    };
  }, [map, mostrar]);

  return null;
}

// Componente para cargar y mostrar KML de barrios vulnerables
function KMLBarriosLayer({
  url,
  mostrar,
  barriosSeleccionados,
  onBarriosChange,
}) {
  const map = useMap();
  const layerRef = useRef(null);
  const layersArrayRef = useRef([]); // Array de capas individuales para gestionar tooltips
  const [todosLosBarrios, setTodosLosBarrios] = useState([]);

  useEffect(() => {
    if (!mostrar) {
      // Remover TODAS las capas del mapa antes de vaciar el array
      layersArrayRef.current.forEach((layer) => {
        if (map.hasLayer(layer)) {
          map.removeLayer(layer);
        }
      });
      layersArrayRef.current = [];

      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
      return;
    }

    fetch(url)
      .then((res) => res.text())
      .then((kmlText) => {
        if (!window.toGeoJSON) {
          const script = document.createElement("script");
          script.src =
            "https://cdn.jsdelivr.net/npm/@mapbox/togeojson@0.16.0/togeojson.min.js";
          script.onload = () => processKML(kmlText);
          document.head.appendChild(script);
        } else {
          processKML(kmlText);
        }
      })
      .catch((err) => console.error("Error cargando KML de barrios:", err));

    function processKML(kmlText) {
      const parser = new DOMParser();
      const kml = parser.parseFromString(kmlText, "text/xml");

      // Remover estilos del KML
      const styles = kml.querySelectorAll("Style, StyleMap, styleUrl");
      styles.forEach((style) => style.remove());

      const geojson = toGeoJSON.kml(kml);

      // Extraer nombres únicos de barrios
      const nombresBarrios = [
        ...new Set(
          geojson.features
            .filter((f) => f.properties && f.properties.name)
            .map((f) => f.properties.name),
        ),
      ].sort();

      setTodosLosBarrios(nombresBarrios);

      // Solo pasar los nombres disponibles al componente padre
      if (onBarriosChange && todosLosBarrios.length === 0) {
        onBarriosChange(nombresBarrios);
      }

      // IMPORTANTE: Remover TODAS las capas viejas del mapa antes de agregar nuevas
      layersArrayRef.current.forEach((layer) => {
        if (map.hasLayer(layer)) {
          map.removeLayer(layer);
        }
      });
      layersArrayRef.current = [];

      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }

      // Procesar y optimizar cada feature con Turf.js (como el ministerio)
      geojson.features.forEach((feature) => {
        if (!feature.properties || !feature.properties.name) return;
        if (!barriosSeleccionados.includes(feature.properties.name)) return;

        try {
          // Obtener coordenadas del polígono
          let coords =
            feature.geometry.type === "Polygon"
              ? feature.geometry.coordinates[0]
              : feature.geometry.coordinates[0] &&
                feature.geometry.coordinates[0][0];

          if (!coords || coords.length < 3) return;

          // Verificar si el polígono está cerrado (primera coord === última coord)
          const firstCoord = coords[0];
          const lastCoord = coords[coords.length - 1];
          if (
            firstCoord[0] !== lastCoord[0] ||
            firstCoord[1] !== lastCoord[1]
          ) {
            coords.push(firstCoord); // Cerrar el polígono
          }

          // Crear feature GeoJSON para Turf.js
          const polygonFeature = turf.polygon([coords]);

          // SIMPLIFICAR geometría con Turf.js (tolerancia 0.0001 grados ≈ 11 metros)
          const simplifiedPolygon = turf.simplify(polygonFeature, {
            tolerance: 0.0001,
            highQuality: false,
          });

          // Validar que la simplificación no colapsó el polígono
          if (
            !simplifiedPolygon.geometry ||
            !simplifiedPolygon.geometry.coordinates ||
            !simplifiedPolygon.geometry.coordinates[0] ||
            simplifiedPolygon.geometry.coordinates[0].length < 3
          ) {
            console.warn(
              `⚠️ Barrio ${feature.properties.name}: geometría inválida después de simplificar, se omite`,
            );
            return;
          }

          // Reducir decimales a 5 (formato ministerio) y convertir a [lat, lng] para Leaflet
          const roundedCoordinates =
            simplifiedPolygon.geometry.coordinates[0].map((coord) => [
              parseFloat(coord[1].toFixed(5)), // Latitud
              parseFloat(coord[0].toFixed(5)), // Longitud
            ]);

          // Crear polígono Leaflet con coordenadas optimizadas
          const poligono = L.polygon(roundedCoordinates, {
            color: "#588c6e", // Color del borde (ministerio)
            weight: 2,
            opacity: 1,
            fillColor: "#98ffaa", // Color de relleno (ministerio)
            fillOpacity: 0.05,
            lineCap: "round",
            lineJoin: "round",
            bubblingMouseEvents: true,
          });

          // Guardar nombre del barrio en el polígono
          poligono.nombreBarrio = feature.properties.name;

          // Popup de hover con el nombre del barrio (sigue el mouse)
          const hoverPopup = L.popup({
            closeButton: false,
            autoPan: false,
            className: "barrio-hover-popup",
            offset: [0, -4],
          }).setContent(
            `<span class="barrio-hover-nombre">${feature.properties.name}</span>`,
          );

          // Label de hover (solo visible al pasar el mouse)
          poligono.on("mouseover", function (e) {
            hoverPopup.setLatLng(e.latlng).openOn(map);
            // Agregar tooltip temporal al hacer hover
            if (!poligono.getTooltip()) {
              poligono
                .bindTooltip(feature.properties.name, {
                  permanent: true,
                  direction: "center",
                  className: "barrio-label",
                  opacity: 1,
                })
                .openTooltip();
            }
          });
          poligono.on("mousemove", function (e) {
            hoverPopup.setLatLng(e.latlng);
          });
          poligono.on("mouseout", function () {
            map.closePopup(hoverPopup);
            // Remover tooltip al salir del hover
            if (poligono.getTooltip()) {
              poligono.unbindTooltip();
            }
          });

          // Prevenir que el polígono capture clicks - permitir que pasen al mapa
          poligono.on("click", function (e) {
            // No hacer nada, dejar que el evento burbujee al mapa
            // Esto permite que funcionen: ver registros, analizar zona, dibujar polígonos, etc.
          });

          poligono.addTo(map);
          layersArrayRef.current.push(poligono);
        } catch (error) {
          console.error(
            "Error procesando barrio:",
            feature.properties.name,
            error,
          );
        }
      });
    }

    return () => {
      layersArrayRef.current.forEach((layer) => {
        if (map.hasLayer(layer)) {
          map.removeLayer(layer);
        }
      });
      layersArrayRef.current = [];
      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
    };
  }, [url, mostrar, map, barriosSeleccionados]);

  return null;
}

// Componente para cargar y mostrar KML de jurisdicciones
function KMLLayer({
  url,
  mostrar,
  mostrarIconosComisarias = true,
  onCountsLoaded,
  onPolygonClick,
  modoPoligono = false,
  medicionActiva = false,
}) {
  const map = useMap();
  const layerRef = useRef(null);
  const onPolygonClickRef = useRef(onPolygonClick);
  useEffect(() => {
    onPolygonClickRef.current = onPolygonClick;
  }, [onPolygonClick]);
  const modoPoligonoKMLRef = useRef(modoPoligono);
  useEffect(() => {
    modoPoligonoKMLRef.current = modoPoligono;
  }, [modoPoligono]);
  const medicionActivaRef = useRef(medicionActiva);
  useEffect(() => {
    medicionActivaRef.current = medicionActiva;
  }, [medicionActiva]);

  function makeIcon(esFronterizo) {
    return L.icon({
      iconUrl: esFronterizo
        ? "http://localhost:3001/public/logo_policia_mapas_verde.png"
        : "http://localhost:3001/public/logo_policia_mapas_azul.png",
      iconSize: [18, 18],
      iconAnchor: [10, 18],
      popupAnchor: [0, -24],
    });
  }

  useEffect(() => {
    if (!mostrar) {
      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
      return;
    }

    let cancelled = false;

    // Cargar leaflet-omnivore si no está disponible
    if (!window.omnivore) {
      const script = document.createElement("script");
      script.src =
        "https://cdn.jsdelivr.net/npm/leaflet-omnivore@0.3.4/leaflet-omnivore.min.js";
      script.onload = () => {
        if (!cancelled) cargarKML();
      };
      document.head.appendChild(script);
    } else {
      cargarKML();
    }

    function cargarKML() {
      if (cancelled) return;
      const estiloGris = {
        color: "#4a90d9",
        weight: 3,
        fill: false,
        opacity: 0.9,
      };

      const kmlLayer = omnivore
        .kml(url)
        .on("ready", function () {
          if (cancelled) {
            map.removeLayer(this);
            return;
          }
          const layersToRemove = [];
          let cntComisarias = 0,
            cntFronterizos = 0;

          this.eachLayer(function (layer) {
            const props = layer.feature?.properties || {};

            if (layer instanceof L.Marker) {
              const esFronterizo = (props.name || "")
                .toUpperCase()
                .startsWith("DESTACAMENTO FRONTERIZO");
              if (esFronterizo) cntFronterizos++;
              else cntComisarias++;
              if (!mostrarIconosComisarias) {
                layersToRemove.push(layer);
                return;
              }
              layer.setIcon(makeIcon(esFronterizo));

              const nombreUpper = (props.name || "").toUpperCase().trim();
              const nombreEscaped = (props.name || "Dependencia").replace(
                /'/g,
                "\\'",
              );

              // Comisaría de Capital: "COMISARIA 1A" a "COMISARIA 15A"
              const matchCapital = nombreUpper.match(/^COMISARIA\s+(\d+)A?$/);
              const esCapital =
                matchCapital &&
                parseInt(matchCapital[1], 10) >= 1 &&
                parseInt(matchCapital[1], 10) <= 15;

              let popupContent = `<div class="popup-dependencia">`;
              popupContent += `<h3>🏛️ ${props.name || "Dependencia"}</h3>`;

              if (props.DOMICILO) {
                popupContent += `<p><strong>📍 Dirección:</strong><br>${props.DOMICILO}</p>`;
              }

              if (
                props.TELEFONO &&
                props.TELEFONO.trim() &&
                /\d/.test(props.TELEFONO)
              ) {
                popupContent += `<p><strong>📞 Teléfono:</strong> ${props.TELEFONO}</p>`;
              }

              if (esCapital) {
                popupContent += `<div style="margin-top:10px">
                                    <button onclick="window.__consultarComisariaKML('${nombreEscaped}')" 
                                        style="width:100%;padding:8px 12px;background:#667eea;border:none;color:#fff;border-radius:7px;cursor:pointer;font-size:13px;font-weight:700;letter-spacing:0.5px;">
                                        📋 Consultar Registros
                                    </button>
                                </div>`;
              }

              popupContent += `</div>`;
              layer.bindPopup(popupContent, { maxWidth: 260 });
            } else if (layer.setStyle) {
              layer.setStyle(estiloGris);
              // Hacer el polígono interactivo para análisis por jurisdicción
              layer.options.interactive = true;
              layer.options.bubblingMouseEvents = false;
              layer.on("click", function (e) {
                // Si se está dibujando polígono o midiendo, reenviar el click al mapa
                if (modoPoligonoKMLRef.current) {
                  map.fire("click", e);
                  return;
                }
                if (medicionActivaRef.current) {
                  map.fire("click", e);
                  return;
                }
                if (!onPolygonClickRef.current) return;
                const nombre =
                  props.name || props.Name || props.nombre || "Jurisdicción";
                if (
                  !window.confirm(
                    `¿Consultar registros de la zona "${nombre}"?`,
                  )
                )
                  return;
                const latlngs = layer.getLatLngs();
                const anillo = Array.isArray(latlngs[0]) ? latlngs[0] : latlngs;
                const poly = anillo.map((p) => [p.lat, p.lng]);
                onPolygonClickRef.current(nombre, poly);
              });
              // Cambiar cursor al pasar sobre jurisdicción
              layer.on("mouseover", function () {
                layer.setStyle({ ...estiloGris, weight: 6, opacity: 1 });
              });
              layer.on("mouseout", function () {
                layer.setStyle(estiloGris);
              });
            }
          });

          layersToRemove.forEach((layer) => {
            this.removeLayer(layer);
          });
          if (onCountsLoaded) onCountsLoaded(cntComisarias, cntFronterizos);
        })
        .on("error", function (err) {
          console.error("Error cargando KML:", err);
        });

      if (!cancelled) {
        layerRef.current = kmlLayer.addTo(map);
      }
    }

    return () => {
      cancelled = true;
      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
    };
  }, [map, url, mostrar, mostrarIconosComisarias]);

  return null;
}
function HeatmapLayer({ points }) {
  const map = useMap();
  const heatLayerRef = useRef(null);

  useEffect(() => {
    // Limpiar capa anterior SIEMPRE al inicio
    if (heatLayerRef.current) {
      map.removeLayer(heatLayerRef.current);
      heatLayerRef.current = null;
    }

    // Si no hay puntos, solo limpiamos y salimos
    if (!map || points.length === 0) return;

    // Crear nueva capa de calor
    // Importar L.heatLayer dinámicamente
    if (!L.heatLayer) {
      // Cargar el script de leaflet.heat
      const script = document.createElement("script");
      script.src =
        "https://cdn.jsdelivr.net/npm/leaflet.heat@0.2.0/dist/leaflet-heat.js";
      script.async = true;
      script.onload = () => {
        createHeatLayer();
      };
      document.body.appendChild(script);
    } else {
      createHeatLayer();
    }

    function createHeatLayer() {
      // Verificar que no haya una capa previa antes de crear
      if (heatLayerRef.current) {
        map.removeLayer(heatLayerRef.current);
      }

      const heatData = points.map((p) => [p[0], p[1], 0.6]); // [lat, lng, intensity]
      heatLayerRef.current = L.heatLayer(heatData, {
        radius: 20, // Radio más grande para mejor visualización
        blur: 12, // Menos blur para más nitidez
        minOpacity: 0.35, // Opacidad mínima
        maxZoom: 19, // Se adapta mejor a zooms altos
        max: 0.8, // Máximo para buena saturación
        gradient: {
          0.0: "rgba(0, 0, 255, 0)", // Transparente (azul)
          0.2: "rgba(0, 255, 255, 0.4)", // Celeste
          0.4: "rgba(255, 255, 0, 0.6)", // Amarillo
          0.6: "rgba(255, 140, 0, 0.75)", // Naranja
          0.75: "rgba(255, 69, 0, 0.85)", // Rojo-naranja
          0.85: "rgba(255, 0, 0, 0.9)", // Rojo
          1.0: "rgba(200, 0, 0, 1)", // Rojo oscuro
        },
      }).addTo(map);
    }

    // Limpieza cuando el componente se desmonta o cambian los puntos
    return () => {
      if (heatLayerRef.current) {
        try {
          map.removeLayer(heatLayerRef.current);
        } catch (e) {
          // Ignorar errores si la capa ya fue removida
        }
        heatLayerRef.current = null;
      }
    };
  }, [map, points]);

  return null;
}

// Componente para popup editable con diseño moderno de tabs
function PopupEditable({ props, modoEdicion, onActualizar }) {
  const [editando, setEditando] = useState({});
  const [valores, setValores] = useState({});
  const [tabActiva, setTabActiva] = useState("general"); // general, causante, detalles

  // Estados para arrastre del popup
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const popupRef = useRef(null);
  const originalTransformRef = useRef(null); // Guardar el transform original de Leaflet

  const handleGuardar = async (campo) => {
    const nuevoValor = valores[campo];
    const success = await onActualizar(campo, nuevoValor);
    if (success) {
      setEditando({ ...editando, [campo]: false });
    } else {
      alert("Error al guardar");
    }
  };

  // Iniciar arrastre
  const handleMouseDown = (e) => {
    // Solo arrastrar si se hace clic en el header (no en botones o tabs)
    if (e.target.closest(".popup-tabs") || e.target.closest("button")) {
      return;
    }

    // Guardar el transform original de Leaflet antes de empezar a arrastrar
    const leafletPopup = popupRef.current?.closest(".leaflet-popup");
    if (leafletPopup && !originalTransformRef.current) {
      const computedStyle = window.getComputedStyle(leafletPopup);
      originalTransformRef.current =
        computedStyle.transform !== "none" ? computedStyle.transform : "";
    }

    setIsDragging(true);
    setDragOffset({
      x: e.clientX,
      y: e.clientY,
    });
    e.preventDefault();
    e.stopPropagation();
  };

  // Mover popup
  const handleMouseMove = useCallback(
    (e) => {
      if (!isDragging) return;

      const deltaX = e.clientX - dragOffset.x;
      const deltaY = e.clientY - dragOffset.y;

      setPosition((prev) => ({
        x: prev.x + deltaX,
        y: prev.y + deltaY,
      }));

      setDragOffset({
        x: e.clientX,
        y: e.clientY,
      });
    },
    [isDragging, dragOffset],
  );

  // Detener arrastre
  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  // Agregar/remover listeners de arrastre
  useEffect(() => {
    if (isDragging) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  // Aplicar transform al contenedor del popup de Leaflet
  useEffect(() => {
    if (!popupRef.current) return;

    const leafletPopup = popupRef.current.closest(".leaflet-popup");
    if (leafletPopup) {
      // Componer el transform original de Leaflet con mi transform de arrastre
      const baseTransform = originalTransformRef.current || "";
      const myTransform =
        position.x !== 0 || position.y !== 0
          ? `translate(${position.x}px, ${position.y}px)`
          : "";

      // Si hay ambos, combinarlos; si no, usar el que haya
      if (baseTransform && myTransform) {
        leafletPopup.style.transform = `${baseTransform} ${myTransform}`;
      } else if (myTransform) {
        leafletPopup.style.transform = myTransform;
      } else if (baseTransform) {
        leafletPopup.style.transform = baseTransform;
      }

      leafletPopup.style.transition = isDragging
        ? "none"
        : "transform 0.1s ease-out";
      leafletPopup.style.zIndex = isDragging ? "9999" : "600";
      if (isDragging) {
        leafletPopup.style.filter =
          "drop-shadow(0 10px 40px rgba(0, 0, 0, 0.3))";
      } else {
        leafletPopup.style.filter = "";
      }
    }
  }, [position, isDragging]);

  const renderField = ({ key, label, valor, tipo, opciones }) => {
    // Filtrar valores "NO CONSTA" - mostrarlos como N/A
    const valorMostrar =
      valor && valor.toUpperCase && valor.toUpperCase() === "NO CONSTA"
        ? null
        : valor;

    return (
      <div key={key} className="popup-field-modern">
        <div className="field-label">{label}</div>
        {editando[key] ? (
          <div className="popup-edit-group">
            {tipo === "select" ? (
              <select
                value={
                  valores[key] !== undefined ? valores[key] : valorMostrar || ""
                }
                onChange={(e) =>
                  setValores({ ...valores, [key]: e.target.value })
                }
                className="popup-input-modern"
              >
                <option value="">-- Seleccionar --</option>
                {opciones.map((opcion) => (
                  <option key={opcion} value={opcion}>
                    {opcion}
                  </option>
                ))}
              </select>
            ) : tipo === "textarea" ? (
              <textarea
                value={
                  valores[key] !== undefined ? valores[key] : valorMostrar || ""
                }
                onChange={(e) =>
                  setValores({ ...valores, [key]: e.target.value })
                }
                className="popup-textarea-modern"
                rows={4}
              />
            ) : (
              <input
                type="text"
                value={
                  valores[key] !== undefined ? valores[key] : valorMostrar || ""
                }
                onChange={(e) =>
                  setValores({ ...valores, [key]: e.target.value })
                }
                className="popup-input-modern"
              />
            )}
            <div className="edit-buttons">
              <button
                onClick={() => handleGuardar(key)}
                className="btn-save-modern"
              >
                ✓
              </button>
              <button
                onClick={() => setEditando({ ...editando, [key]: false })}
                className="btn-cancel-modern"
              >
                ✗
              </button>
            </div>
          </div>
        ) : (
          <div className="field-value-container">
            <div className="field-value">{valorMostrar || "N/A"}</div>
            {modoEdicion && (
              <button
                onClick={() => setEditando({ ...editando, [key]: true })}
                className="btn-edit-modern"
                title="Editar campo"
              >
                ✏️
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      ref={popupRef}
      className="popup-modern"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        cursor: isDragging ? "grabbing" : "default",
      }}
    >
      {/* Header - Arrastrable */}
      <div
        className="popup-modern-header"
        onMouseDown={handleMouseDown}
        style={{
          cursor: isDragging ? "grabbing" : "grab",
          userSelect: "none",
        }}
      >
        <div className="header-content">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              style={{ fontSize: "14px", opacity: 0.6, cursor: "grab" }}
              title="Arrastra para mover"
            >
              ⋮⋮
            </span>
            <h3 className="delito-title">{props.delito}</h3>
          </div>
          <div className="header-badges">
            {props.editado_manualmente === 1 && (
              <span className="badge badge-edited">✏️ Editado</span>
            )}
            {props.resuelto === "SI" && (
              <span className="badge badge-resolved">✓ Resuelto</span>
            )}
          </div>
        </div>
        <div className="identificadores">
          <span className="id-chip">
            {props.sumario || props.allanamiento || "N/A"}
          </span>
          <span className="comisaria-chip">📍 {props.comisaria}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="popup-tabs">
        <button
          className={`tab-button ${tabActiva === "general" ? "active" : ""}`}
          onClick={() => setTabActiva("general")}
        >
          📋 General
        </button>
        <button
          className={`tab-button ${tabActiva === "causante" ? "active" : ""}`}
          onClick={() => setTabActiva("causante")}
        >
          👤 Causante
        </button>
        <button
          className={`tab-button ${tabActiva === "detalles" ? "active" : ""}`}
          onClick={() => setTabActiva("detalles")}
        >
          📝 Detalles
        </button>
      </div>

      {/* Contenido de tabs */}
      <div className="popup-tab-content">
        {/* TAB GENERAL */}
        {tabActiva === "general" && (
          <div className="tab-pane">
            <div className="fields-grid">
              {renderField({
                key: "delito_cometido",
                label: "🚨 Delito",
                valor: props.delito,
              })}
              {renderField({
                key: "modus_operandi",
                label: "⚙️ Modalidad",
                valor: props.modus_operandi,
              })}
              {renderField({
                key: "fecha_delito",
                label: "📅 Fecha",
                valor: props.fecha,
              })}
              {renderField({
                key: "hora_delito",
                label: "🕐 Hora",
                valor: props.hora,
              })}
              {renderField({
                key: "lugar_hecho",
                label: "📍 Lugar",
                valor: props.lugar,
              })}
              {renderField({
                key: "direccion_hecho",
                label: "🏠 Dirección",
                valor: props.direccion_hecho,
              })}
              {renderField({
                key: "detalle_lugar",
                label: "📌 Detalle Lugar",
                valor: props.detalle_lugar,
              })}
              {renderField({
                key: "hecho_resuelto",
                label: "✅ Resuelto",
                valor: props.resuelto,
                tipo: "select",
                opciones: ["NO", "SI", "PARCIALMENTE"],
              })}
              {renderField({
                key: "tipo_error",
                label: "⚠️ Errores",
                valor: props.tipo_error,
              })}
              {props.resuelto !== "NO" &&
                renderField({
                  key: "resuelto_por",
                  label: "🎯 Resuelto Por",
                  valor: props.resuelto_por,
                  tipo: "select",
                  opciones: [
                    "01-PROCEDIMIENTO",
                    "02-ALLANAMIENTO",
                    "03-HALLAZGO",
                    "04-CONTROL_POLICIAL",
                    "05-OPERATIVO",
                    "06-DETENCION_CIVIL",
                    "07-FLAGRANCIA",
                    "08-SEGURIDAD_PRIVADA",
                    "09-FALTAN_DATOS",
                  ],
                })}
            </div>
          </div>
        )}

        {/* TAB CAUSANTE */}
        {tabActiva === "causante" && (
          <div className="tab-pane">
            <div className="fields-grid">
              {renderField({
                key: "mencionado",
                label: "👤 Causante/Mencionado",
                valor: props.mencionado,
              })}
              {renderField({
                key: "descripcion_causante",
                label: "🔍 Descripción Física",
                valor: props.descripcion_causante,
                tipo: "textarea",
              })}
              {renderField({
                key: "arma_utilizada",
                label: "🔫 Arma Utilizada",
                valor: props.arma,
              })}
              {renderField({
                key: "vehiculos_utilizados",
                label: "🚗 Usaron Vehículo",
                valor: props.vehiculos,
                tipo: "select",
                opciones: ["NO", "SI"],
              })}
              {renderField({
                key: "descripcion_vehiculos",
                label: "🚙 Descripción Vehículo",
                valor: props.descripcion_vehiculos,
                tipo: "textarea",
              })}
            </div>
          </div>
        )}

        {/* TAB DETALLES */}
        {tabActiva === "detalles" && (
          <div className="tab-pane">
            <div className="fields-grid">
              {renderField({
                key: "nro_imagen_sumario",
                label: "📄 Sumario",
                valor: props.sumario,
              })}
              {renderField({
                key: "id_allanamiento",
                label: "🔍 Allanamiento",
                valor: props.allanamiento,
              })}
              {renderField({
                key: "elemento_sustraido",
                label: "📦 Elemento Sustraído",
                valor: props.elemento_sustraido,
              })}
              {renderField({
                key: "descripcion_elemento",
                label: "📝 Descripción Elemento",
                valor: props.descripcion_elemento,
                tipo: "textarea",
              })}
              {renderField({
                key: "reseña_hecho",
                label: "📖 Relato del Hecho",
                valor: props.reseña_hecho,
                tipo: "textarea",
              })}
            </div>
          </div>
        )}
      </div>

      <style jsx>{`
        .popup-modern {
          font-family:
            -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen,
            Ubuntu, Cantarell, sans-serif;
          max-width: 550px;
          min-width: 450px;
          background: white;
          border-radius: 8px;
          position: relative;
        }

        .popup-modern-header {
          background: linear-gradient(
            135deg,
            #1a1a1a 0%,
            #2d2d2d 50%,
            #1a1a1a 100%
          );
          border-top: 3px solid #d4af37;
          border-bottom: 2px solid #d4af37;
          color: white;
          padding: 16px;
          border-radius: 8px 8px 0 0;
          margin: -20px -20px 0 -20px;
          box-shadow: 0 4px 6px rgba(212, 175, 55, 0.1);
        }

        .header-content {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 12px;
        }

        .delito-title {
          margin: 0;
          font-size: 18px;
          font-weight: 600;
          color: #d4af37;
          text-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
        }

        .header-badges {
          display: flex;
          gap: 6px;
        }

        .badge {
          padding: 4px 10px;
          border-radius: 12px;
          font-size: 11px;
          font-weight: 500;
        }

        .badge-edited {
          background: rgba(212, 175, 55, 0.3);
          border: 1px solid rgba(212, 175, 55, 0.5);
        }

        .badge-resolved {
          background: rgba(72, 187, 120, 0.9);
        }

        .identificadores {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .id-chip,
        .comisaria-chip {
          background: rgba(212, 175, 55, 0.15);
          border: 1px solid rgba(212, 175, 55, 0.3);
          padding: 4px 12px;
          border-radius: 16px;
          font-size: 12px;
          color: #f4c430;
        }

        .popup-tabs {
          display: flex;
          background: #1a1a1a;
          border-bottom: 2px solid #2d2d2d;
          margin: 0 -20px;
          padding: 0 20px;
        }

        .tab-button {
          flex: 1;
          padding: 12px 16px;
          border: none;
          background: transparent;
          cursor: pointer;
          font-size: 14px;
          font-weight: 500;
          color: #9ca3af;
          transition: all 0.2s;
          border-bottom: 3px solid transparent;
          margin-bottom: -2px;
        }

        .tab-button:hover {
          color: #d4af37;
          background: rgba(212, 175, 55, 0.05);
        }

        .tab-button.active {
          color: #d4af37;
          border-bottom-color: #d4af37;
          background: white;
        }

        .popup-tab-content {
          padding: 20px 0;
          max-height: 400px;
          overflow-y: auto;
        }

        .tab-pane {
          animation: fadeIn 0.3s;
        }

        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .fields-grid {
          display: grid;
          gap: 16px;
        }

        .popup-field-modern {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .field-label {
          font-size: 12px;
          font-weight: 600;
          color: #475569;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .field-value-container {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .field-value {
          flex: 1;
          padding: 10px 12px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 6px;
          font-size: 14px;
          color: #1e293b;
          min-height: 40px;
          display: flex;
          align-items: center;
        }

        .popup-input-modern,
        .popup-textarea-modern {
          width: 100%;
          padding: 10px 12px;
          border: 2px solid #d4af37;
          border-radius: 6px;
          font-size: 14px;
          font-family: inherit;
          transition: border-color 0.2s;
          background: white;
        }

        .popup-input-modern:focus,
        .popup-textarea-modern:focus {
          outline: none;
          border-color: #b8860b;
          box-shadow: 0 0 0 3px rgba(212, 175, 55, 0.1);
        }

        .popup-textarea-modern {
          resize: vertical;
          min-height: 80px;
        }

        .edit-buttons {
          display: flex;
          gap: 8px;
          margin-top: 8px;
        }

        .btn-edit-modern,
        .btn-save-modern,
        .btn-cancel-modern {
          padding: 6px 12px;
          border: none;
          border-radius: 6px;
          cursor: pointer;
          font-size: 14px;
          transition: all 0.2s;
        }

        .btn-edit-modern {
          background: #fef3c7;
          color: #92400e;
          border: 1px solid #d4af37;
        }

        .btn-edit-modern:hover {
          background: #fde68a;
        }

        .btn-save-modern {
          flex: 1;
          background: #d4af37;
          color: #1a1a1a;
          font-weight: 600;
        }

        .btn-save-modern:hover {
          background: #b8860b;
        }

        .btn-cancel-modern {
          flex: 1;
          background: #1a1a1a;
          color: white;
          font-weight: 500;
          border: 1px solid #3d3d3d;
        }

        .btn-cancel-modern:hover {
          background: #2d2d2d;
        }

        .popup-tab-content::-webkit-scrollbar {
          width: 6px;
        }

        .popup-tab-content::-webkit-scrollbar-track {
          background: #f5f5f5;
          border-radius: 10px;
        }

        .popup-tab-content::-webkit-scrollbar-thumb {
          background: #d4af37;
          border-radius: 10px;
        }

        .popup-tab-content::-webkit-scrollbar-thumb:hover {
          background: #b8860b;
        }
      `}</style>
    </div>
  );
}

// Componente para capturar clics en el mapa
function CapturadorClicsMapa({ onClicMapa }) {
  const map = useMap();

  useEffect(() => {
    const handleMapRightClick = (e) => {
      // Prevenir todo comportamiento por defecto
      L.DomEvent.preventDefault(e);
      L.DomEvent.stopPropagation(e);

      const { lat, lng } = e.latlng;

      // Abrir en ventana pequeña flotante
      const urlStreetView = `https://www.google.com/maps/@${lat},${lng},3a,75y,90t/data=!3m7!1e1!3m5!1s!2e0!6s!7i13312!8i6656`;

      // Dimensiones de la ventana (ancho x alto)
      const ancho = 800;
      const alto = 600;

      // Posición de la ventana (derecha de la pantalla)
      const left = window.screen.width - ancho - 20;
      const top = 50;

      window.open(
        urlStreetView,
        "StreetView360",
        `width=${ancho},height=${alto},left=${left},top=${top},resizable=yes,scrollbars=yes`,
      );

      // Evitar que el mapa se mueva
      return false;
    };

    // Usar contextmenu para clic derecho
    map.on("contextmenu", handleMapRightClick);

    return () => {
      map.off("contextmenu", handleMapRightClick);
    };
  }, [map, onClicMapa]);

  return null;
}

// Componente para capturar clics en el mapa cuando está en modo agregar hecho
function CapturadorClicsAgregarHecho({ modoActivo, onClicMapa }) {
  const map = useMap();

  useEffect(() => {
    if (!modoActivo) return;

    const handleMapClick = (e) => {
      // Prevenir comportamiento por defecto
      L.DomEvent.preventDefault(e);
      L.DomEvent.stopPropagation(e);

      // Llamar al callback con las coordenadas
      onClicMapa(e.latlng);
    };

    // Agregar event listener
    map.on("click", handleMapClick);

    // Cambiar cursor del mapa
    map.getContainer().style.cursor = "crosshair";

    return () => {
      map.off("click", handleMapClick);
      map.getContainer().style.cursor = "";
    };
  }, [map, modoActivo, onClicMapa]);

  return null;
}

// Componente para buscador de direcciones con Geocoding
// ========== UTILIDAD: PUNTO EN POLÍGONO (ray casting) ==========
function puntoEnPoligono(lat, lng, poligono) {
  let inside = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [yi, xi] = poligono[i];
    const [yj, xj] = poligono[j];
    if (
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
    ) {
      inside = !inside;
    }
  }
  return inside;
}

// ========== COMPONENTE: CAPTURADOR DE POLÍGONO ==========
const CapturadorPoligono = React.forwardRef(function CapturadorPoligono(
  { activo, onCerrarPoligono, onConteo },
  ref,
) {
  const map = useMap();
  const puntosRef = React.useRef([]);
  // Capas Leaflet para preview (SVG renderer explícito, ignorando preferCanvas)
  const grupoRef = React.useRef(null);
  const rendererRef = React.useRef(null);

  // Inicializar pane y renderer una sola vez al montar
  React.useEffect(() => {
    // Crear pane dedicado con z-index por encima de todo
    if (!map.getPane("poligonoPane")) {
      map.createPane("poligonoPane");
      map.getPane("poligonoPane").style.zIndex = 700;
      map.getPane("poligonoPane").style.pointerEvents = "none";
    }
    // Renderer SVG explícito en ese pane (ignora preferCanvas=true)
    rendererRef.current = L.svg({ pane: "poligonoPane" });
    grupoRef.current = L.layerGroup().addTo(map);
  }, [map]);

  const limpiarCapas = React.useCallback(() => {
    if (grupoRef.current) grupoRef.current.clearLayers();
  }, []);

  const dibujarPreview = React.useCallback(() => {
    if (!grupoRef.current || !rendererRef.current) return;
    grupoRef.current.clearLayers();
    const pts = puntosRef.current;
    if (pts.length < 1) return;

    const renderer = rendererRef.current;

    // Línea principal entre todos los puntos
    if (pts.length >= 2) {
      L.polyline(pts, {
        color: "#ff9800",
        weight: 4,
        opacity: 1,
        dashArray: "10 6",
        lineCap: "round",
        renderer,
        interactive: false,
        pane: "poligonoPane",
      }).addTo(grupoRef.current);
    }

    // Línea de cierre punteada si hay 3+ puntos
    if (pts.length >= 3) {
      L.polyline([pts[pts.length - 1], pts[0]], {
        color: "#ff9800",
        weight: 2,
        opacity: 0.5,
        dashArray: "5 8",
        renderer,
        interactive: false,
        pane: "poligonoPane",
      }).addTo(grupoRef.current);
    }

    // Círculo grande en el primer punto (zona de cierre)
    L.circleMarker(pts[0], {
      radius: 8,
      color: "#fff",
      weight: 2,
      fillColor: "#ff9800",
      fillOpacity: 1,
      renderer,
      interactive: false,
      pane: "poligonoPane",
    }).addTo(grupoRef.current);

    // Círculo pequeño en el último punto
    if (pts.length >= 2) {
      L.circleMarker(pts[pts.length - 1], {
        radius: 5,
        color: "#ff9800",
        weight: 2,
        fillColor: "#fff",
        fillOpacity: 1,
        renderer,
        interactive: false,
        pane: "poligonoPane",
      }).addTo(grupoRef.current);
    }
  }, []);

  const finalizarPoligono = React.useCallback(() => {
    const pts = [...puntosRef.current];
    limpiarCapas();
    map.getContainer().style.cursor = "";
    puntosRef.current = [];
    onConteo(0);
    if (pts.length >= 3) onCerrarPoligono(pts);
  }, [map, limpiarCapas, onCerrarPoligono, onConteo]);

  React.useImperativeHandle(ref, () => ({ cerrar: finalizarPoligono }), [
    finalizarPoligono,
  ]);

  useEffect(() => {
    if (!activo) {
      limpiarCapas();
      puntosRef.current = [];
      onConteo(0);
      return;
    }
    const container = map.getContainer();
    container.style.cursor = "crosshair";

    const handleClick = (e) => {
      const { lat, lng } = e.latlng;
      const pts = puntosRef.current;
      puntosRef.current = [...pts, [lat, lng]];
      onConteo(puntosRef.current.length);
      dibujarPreview();
    };

    const handleDblClick = (e) => {
      L.DomEvent.preventDefault(e);
    };

    map.on("click", handleClick);
    map.on("dblclick", handleDblClick);

    return () => {
      map.off("click", handleClick);
      map.off("dblclick", handleDblClick);
      container.style.cursor = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo]);

  return null;
});

// ========== COMPONENTE: MODAL ANÁLISIS DE POLÍGONO ==========
const COLORES_ZONA = [
  "#1E88E5",
  "#e53935",
  "#FFA726",
  "#4caf50",
  "#42A5F5",
  "#00bcd4",
  "#ff5722",
  "#607d8b",
];

function ModalAnalisisPoligono({
  registros,
  onCerrar,
  titulo,
  fechaDesde,
  fechaHasta,
  poligono,
  filtroComisaria,
  filtroRegional,
  numerosZona,
  incluirEstafas,
  mostrarRegistros,
  soloErrores,
  onOpenRegistro,
  filtroDelito,
  filtroModus,
  filtroElementoSustraido,
}) {
  const [visible, setVisible] = useState(false);
  const [tab, setTab] = useState("resumen");
  const [expandido, setExpandido] = useState(null);
  const [registrosExcluidosCuadro, setRegistrosExcluidosCuadro] = useState(
    new Set(),
  );
  const toggleRegistroCuadro = (id) =>
    setRegistrosExcluidosCuadro((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const [mostrarPanelRegistros, setMostrarPanelRegistros] = useState(false);
  const [busquedaRegistros, setBusquedaRegistros] = useState("");
  const [expandidoReg, setExpandidoReg] = useState(null);
  const [capasRefVisibles, setCapasRefVisibles] = useState({
    comisarias: true,
    fronterizos: true,
    garitas: true,
  });
  const [compData, setCompData] = useState({
    anioPasado: null,
    periodoAnterior: null,
  });
  const [cargandoComp, setCargandoComp] = useState(false);
  const [registroDetalle, setRegistroDetalle] = useState(null);
  const modalContentRef = useRef(null);

  const exportarAPDF = async () => {
    if (!modalContentRef.current) return;
    try {
      const tabAnterior = tab;
      setTab("graficos"); // Cambiar a tab de gráficos para capturar
      await new Promise((r) => setTimeout(r, 500)); // Esperar render

      // Guardar estilos originales y preparar expansión para captura
      const originalOverflow = modalContentRef.current.style.overflow;
      const originalMaxHeight = modalContentRef.current.style.maxHeight;
      modalContentRef.current.style.overflow = "visible";
      modalContentRef.current.style.maxHeight = "none";

      // Ocultar elementos marcados como no-export (botones, controles)
      const hiddenNodes = [];
      modalContentRef.current.querySelectorAll(".no-export").forEach((n) => {
        hiddenNodes.push({ el: n, display: n.style.display });
        n.style.display = "none";
      });

      await new Promise((r) => setTimeout(r, 100)); // Esperar que se expanda

      const canvas = await html2canvas(modalContentRef.current, {
        scale: 2,
        backgroundColor: "#ffffff",
        logging: false,
        windowHeight: modalContentRef.current.scrollHeight,
      });

      // Restaurar estilos originales
      modalContentRef.current.style.overflow = originalOverflow;
      modalContentRef.current.style.maxHeight = originalMaxHeight;
      // Restaurar visibilidad de elementos ocultos
      hiddenNodes.forEach((h) => {
        h.el.style.display = h.display;
      });

      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const imgWidth = pdfWidth;
      const imgHeight = (canvas.height * pdfWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = 0;

      // Agregar primera página
      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
      heightLeft -= pdfHeight;

      // Agregar páginas adicionales si es necesario
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
        heightLeft -= pdfHeight;
      }

      pdf.save(`analisis-zona-${new Date().toISOString().slice(0, 10)}.pdf`);

      setTab(tabAnterior); // Restaurar tab original
    } catch (error) {
      console.error("Error al exportar PDF:", error);
      alert("Error al generar PDF");
    }
  };

  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 10);
    return () => clearTimeout(t);
  }, []);

  // Cargar datos comparativos (año anterior y período anterior)
  useEffect(() => {
    if (!fechaDesde || !fechaHasta) return;
    const fetchComp = async () => {
      setCargandoComp(true);
      try {
        const desde = new Date(fechaDesde + "T00:00:00");
        const hasta = new Date(fechaHasta + "T00:00:00");
        // Si "hasta" es futuro, capamos al día de hoy para comparativas
        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const hastaEfectivo = hasta > hoy ? hoy : hasta;
        const diasDuracion = Math.round((hastaEfectivo - desde) / 86400000) + 1;
        // Año pasado: mismo tramo pero en el año anterior
        const desdeAnio = new Date(desde);
        desdeAnio.setFullYear(desdeAnio.getFullYear() - 1);
        const hastaAnio = new Date(hastaEfectivo);
        hastaAnio.setFullYear(hastaAnio.getFullYear() - 1);

        // Período anterior: usar períodos naturales completos cuando aplique
        // - Si el período actual empieza el 1/1 => año calendario anterior completo
        // - Si el período actual empieza el día 1 de un mes => mes calendario anterior completo
        // - Si el período actual empieza un lunes y dura <=7 días => semana calendario anterior completa (Lun-Dom)
        let desdeAnt, hastaAnt;
        if (desde.getDate() === 1 && desde.getMonth() === 0) {
          // Año anterior completo
          const aDesde = new Date(desde);
          aDesde.setFullYear(aDesde.getFullYear() - 1);
          aDesde.setMonth(0);
          aDesde.setDate(1);
          const aHasta = new Date(desde);
          aHasta.setDate(0); // 31/12 del año previo
          desdeAnt = aDesde;
          hastaAnt = aHasta;
        } else if (desde.getDate() === 1) {
          // Mes anterior completo
          const aDesde = new Date(desde);
          aDesde.setMonth(aDesde.getMonth() - 1);
          aDesde.setDate(1);
          const aHasta = new Date(desde);
          aHasta.setDate(0); // último día mes anterior
          desdeAnt = aDesde;
          hastaAnt = aHasta;
        } else if (desde.getDay() === 1 && diasDuracion <= 7) {
          // Semana anterior completa (Lun - Dom)
          const aHasta = new Date(desde);
          aHasta.setDate(aHasta.getDate() - 1); // domingo anterior
          const aDesde = new Date(aHasta);
          aDesde.setDate(aDesde.getDate() - 6); // lunes anterior
          desdeAnt = aDesde;
          hastaAnt = aHasta;
        } else {
          // Default: tramo inmediatamente anterior con misma duración
          const aHasta = new Date(desde);
          aHasta.setDate(aHasta.getDate() - 1);
          const aDesde = new Date(aHasta);
          aDesde.setDate(aDesde.getDate() - diasDuracion + 1);
          desdeAnt = aDesde;
          hastaAnt = aHasta;
        }
        const toISO = (d) => d.toISOString().split("T")[0];
        const meses = [
          "Ene",
          "Feb",
          "Mar",
          "Abr",
          "May",
          "Jun",
          "Jul",
          "Ago",
          "Sep",
          "Oct",
          "Nov",
          "Dic",
        ];
        const fmtPeriodo = (d1, d2) => {
          if (
            d1.getFullYear() === d2.getFullYear() &&
            d1.getMonth() === d2.getMonth()
          )
            return `${meses[d1.getMonth()]} ${d1.getFullYear()}`;
          if (d1.getFullYear() === d2.getFullYear())
            return `${meses[d1.getMonth()]}–${meses[d2.getMonth()]} ${d1.getFullYear()}`;
          return `${meses[d1.getMonth()]}/${String(d1.getFullYear()).slice(2)}–${meses[d2.getMonth()]}/${String(d2.getFullYear()).slice(2)}`;
        };
        const buildParams = (fd, fh) => {
          const p = new URLSearchParams();
          // Siempre incluir filtro de comisaría/regional para que la comparativa
          // solo abarque la misma jurisdicción que los registros actuales
          if (filtroComisaria && filtroComisaria.length > 0) {
            filtroComisaria.forEach((id) => p.append("id_comisaria", id));
          } else if (
            filtroRegional &&
            filtroRegional !== "" &&
            filtroRegional !== "todas"
          ) {
            p.append("id_regional", filtroRegional);
          }
          p.append("fecha_desde", fd);
          p.append("fecha_hasta", fh);
          return p;
        };
        const filtrarLocalmente = (features) => {
          let resultado;
          if (numerosZona) {
            // Filtrar por número de comisaría igual que se hace con los registros actuales
            resultado = features
              .filter((f) => {
                const com = (f.properties.comisaria || "")
                  .toUpperCase()
                  .replace(/[ÁÀÄÂ]/g, "A")
                  .replace(/[ÉÈËÊ]/g, "E")
                  .replace(/[ÍÌÏÎ]/g, "I")
                  .replace(/[ÓÒÖÔ]/g, "O")
                  .replace(/[ÚÙÜÛ]/g, "U");
                return numerosZona.some((n) =>
                  new RegExp(`\\b${n}A?\\b`).test(com),
                );
              })
              .map((f) => f.properties);
          } else if (poligono) {
            resultado = features
              .filter((f) => {
                const lat = f.geometry?.coordinates?.[1];
                const lng = f.geometry?.coordinates?.[0];
                return lat && lng && puntoEnPoligono(lat, lng, poligono);
              })
              .map((f) => f.properties);
          } else {
            resultado = features.map((f) => f.properties);
          }
          // Aplicar mismo filtro de estafas que la vista actual
          if (!incluirEstafas) {
            resultado = resultado.filter((r) => {
              const d = (r.delito || "").toUpperCase();
              const m = (r.modus_operandi || "").toUpperCase();
              if (d.includes("ESTAFA")) return m === "CUENTO_DEL_TIO";
              return true;
            });
          }
          // Aplicar mismo filtro de errores que la vista actual
          if (mostrarRegistros && !soloErrores) {
            resultado = resultado.filter((r) => !r.tiene_errores);
          } else if (!mostrarRegistros && soloErrores) {
            resultado = resultado.filter((r) => r.tiene_errores);
          }
          return resultado;
        };
        const [r1, r2] = await Promise.all([
          fetch(
            `http://localhost:3001/api/mapa/registros?${buildParams(toISO(desdeAnio), toISO(hastaAnio))}`,
          ).then((r) => r.json()),
          fetch(
            `http://localhost:3001/api/mapa/registros?${buildParams(toISO(desdeAnt), toISO(hastaAnt))}`,
          ).then((r) => r.json()),
        ]);
        const filtrarPorPoligono = (data) => {
          if (!data.features) return [];
          return filtrarLocalmente(data.features);
        };
        const aplicarFiltrosComparativos = (regs) => {
          let out = regs || [];
          try {
            const getBaseElemento = (value = "") => {
              if (!value) return value;
              const limpio = String(value)
                .replace(/[{}\"]/g, "")
                .trim();
              const m = limpio.match(/^\d+-(.+)$/);
              return m ? m[1] : limpio;
            };
            const splitElementoSustraido = (value = "") => {
              const limpio = getBaseElemento(value);
              if (!limpio) return [];
              return String(limpio)
                .split(/[;,\/?|]+/)
                .map((s) => s.trim())
                .filter(Boolean);
            };
            if (
              filtroDelito &&
              (Array.isArray(filtroDelito)
                ? filtroDelito.length > 0
                : String(filtroDelito).trim() !== "")
            ) {
              const filtros = Array.isArray(filtroDelito)
                ? filtroDelito
                : [filtroDelito];
              const filtrosNorm = filtros.map((f) =>
                normalizarTextoAlerta(getBaseDelito(f)),
              );
              out = out.filter((r) =>
                filtrosNorm.includes(
                  normalizarTextoAlerta(getBaseDelito(r.delito)),
                ),
              );
            }
            if (
              filtroModus &&
              (Array.isArray(filtroModus)
                ? filtroModus.length > 0
                : String(filtroModus).trim() !== "")
            ) {
              const filtros = Array.isArray(filtroModus)
                ? filtroModus
                : [filtroModus];
              const filtrosNorm = filtros.map((f) => normalizarTextoAlerta(f));
              out = out.filter((r) =>
                filtrosNorm.includes(normalizarTextoAlerta(r.modus_operandi)),
              );
            }
            if (
              filtroElementoSustraido &&
              (Array.isArray(filtroElementoSustraido)
                ? filtroElementoSustraido.length > 0
                : String(filtroElementoSustraido).trim() !== "")
            ) {
              const filtros = Array.isArray(filtroElementoSustraido)
                ? filtroElementoSustraido
                : [filtroElementoSustraido];
              const filtrosNorm = filtros
                .flatMap((f) => splitElementoSustraido(f))
                .map((f) => normalizarTextoAlerta(getBaseElemento(f)));
              out = out.filter((r) => {
                const partes = splitElementoSustraido(
                  r.elemento_sustraido || r.elemento || "",
                );
                if (partes.length === 0) return false;
                return partes.some((p) =>
                  filtrosNorm.includes(
                    normalizarTextoAlerta(getBaseElemento(p)),
                  ),
                );
              });
            }
          } catch (e) {
            console.error("Error aplicando filtros comparativos:", e);
          }
          return out;
        };

        const calcStats = (regs) => {
          const total = regs.length;
          const esclarecidos = regs.filter(
            (r) => r.resuelto === "SI" || r.resuelto === "PARCIALMENTE",
          ).length;
          const porDelito = {};
          regs.forEach((r) => {
            const d = (r.delito || "Sin clasificar").trim();
            porDelito[d] = (porDelito[d] || 0) + 1;
          });
          return { total, esclarecidos, porDelito };
        };

        setCompData({
          anioPasado: {
            ...calcStats(aplicarFiltrosComparativos(filtrarPorPoligono(r1))),
            label: fmtPeriodo(desdeAnio, hastaAnio),
          },
          periodoAnterior: {
            ...calcStats(aplicarFiltrosComparativos(filtrarPorPoligono(r2))),
            label: fmtPeriodo(desdeAnt, hastaAnt),
          },
        });
      } catch (e) {
        console.error("Error cargando datos comparativos:", e);
      } finally {
        setCargandoComp(false);
      }
    };
    fetchComp();
  }, [
    fechaDesde,
    fechaHasta,
    filtroComisaria,
    filtroRegional,
    numerosZona,
    poligono,
    incluirEstafas,
    mostrarRegistros,
    soloErrores,
    filtroDelito,
    filtroModus,
    filtroElementoSustraido,
  ]);

  const cerrar = () => {
    setVisible(false);
    setTimeout(onCerrar, 300);
  };

  const total = registros.length;
  const esclarecidos = registros.filter(
    (r) => r.resuelto === "SI" || r.resuelto === "PARCIALMENTE",
  ).length;

  const conteoDelito = {};
  registros.forEach((r) => {
    const d = (r.delito || "Sin clasificar").trim();
    conteoDelito[d] = (conteoDelito[d] || 0) + 1;
  });
  const dataDelito = Object.entries(conteoDelito)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({
      name: name.length > 22 ? name.slice(0, 22) + "…" : name,
      fullName: name,
      value,
    }));

  const FRANJA_DISPLAY = {
    MADRUGADA: "Madrugada",
    "MADRUGADA_(00:00-04:59)": "Madrugada",
    MANANA: "Mañana",
    MAÑANA: "Mañana",
    "MANANA_(05:00-08:59)": "Mañana",
    VESPERTINA: "Vespertina",
    "VESPERTINA_(09:00-12:59)": "Vespertina",
    MEDIODIA: "Mediodía",
    "MEDIODIA_(13:00-16:59)": "Mediodía",
    TARDE: "Tarde",
    "TARDE_(13:00-16:59)": "Tarde",
    "TARDE_(17:00-19:59)": "Tarde",
    NOCHE: "Noche",
    "NOCHE_(17:00-20:59)": "Noche",
    "NOCHE_(20:00-23:59)": "Noche",
  };
  const ORDER_FRANJAS = [
    "Madrugada",
    "Mañana",
    "Vespertina",
    "Mediodía",
    "Tarde",
    "Noche",
  ];
  const franjas = {};
  ORDER_FRANJAS.forEach((f) => {
    franjas[f] = 0;
  });
  registros.forEach((r) => {
    if (r.franja_horaria) {
      const key =
        FRANJA_DISPLAY[r.franja_horaria.trim()] ||
        r.franja_horaria.split("_(")[0].replace(/_/g, " ");
      franjas[key] = (franjas[key] || 0) + 1;
    } else if (r.hora) {
      // Fallback: calcular desde la hora si franja_horaria no viene en los datos
      const h = parseInt(String(r.hora).split(":")[0], 10);
      if (h <= 4) franjas["Madrugada"]++;
      else if (h <= 8) franjas["Mañana"]++;
      else if (h <= 12) franjas["Vespertina"]++;
      else if (h <= 16) franjas["Mediodía"]++;
      else if (h <= 19) franjas["Tarde"]++;
      else franjas["Noche"]++;
    }
  });
  const dataFranjas = ORDER_FRANJAS.map((name) => ({
    name,
    value: franjas[name] || 0,
  })).filter((d) => d.value > 0);

  // fecha_delito tiene formato "domingo 05-01-2025" — el día viene como primera palabra
  // Mapeamos variantes normalizadas (sin tildes ni signos extra) a nombres completos sin tildes
  const MAP_DIA = {
    lunes: "Lunes",
    martes: "Martes",
    miércoles: "Miercoles",
    miercoles: "Miercoles",
    mircoles: "Miercoles",
    jueves: "Jueves",
    viernes: "Viernes",
    sábado: "Sabado",
    sabado: "Sabado",
    sbado: "Sabado",
    domingo: "Domingo",
  };
  // Normaliza la primera palabra del día: quita signos de interrogación usados por codificación
  // y remueve tildes (NFD + eliminación de marcas) para permitir match con keys sin tilde.
  function normalizeDiaStr(s) {
    if (!s) return "";
    let t = String(s).toLowerCase().trim();
    // eliminar caracteres '?' que aparecen cuando la DB guardó mal la codificación
    t = t.replace(/\?/g, "");
    t = t.replace(/\uFFFD/g, "");
    t = t
      .replace(/Ã¡/g, "a")
      .replace(/Ã©/g, "e")
      .replace(/Ã\u00AD/gi, "i")
      .replace(/Ã­/g, "i")
      .replace(/Ã³/g, "o")
      .replace(/Ãº/g, "u")
      .replace(/Ã±/g, "ñ");
    if (t.normalize) t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    t = t.replace(/[^a-zñ]/g, "");
    return t;
  }
  // Mostrar nombres completos sin tildes para evitar problemas con codificación
  const ORDER_DIAS = [
    "Lunes",
    "Martes",
    "Miercoles",
    "Jueves",
    "Viernes",
    "Sabado",
    "Domingo",
  ];
  const conteoDias = {
    Lunes: 0,
    Martes: 0,
    Miercoles: 0,
    Jueves: 0,
    Viernes: 0,
    Sabado: 0,
    Domingo: 0,
  };
  registros.forEach((r) => {
    if (!r.fecha) return;
    const primeraPalabraRaw = String(r.fecha).split(" ")[0];
    const primeraPalabra = normalizeDiaStr(primeraPalabraRaw);
    const key = MAP_DIA[primeraPalabra];
    if (key) conteoDias[key]++;
  });
  const dataDias = ORDER_DIAS.map((name) => ({
    name,
    value: conteoDias[name],
  }));

  const conteoModus = {};
  registros.forEach((r) => {
    const m = (r.modus_operandi || "Sin modalidad").trim();
    conteoModus[m] = (conteoModus[m] || 0) + 1;
  });
  const dataModus = Object.entries(conteoModus)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, value]) => ({ name, value }));

  const conteoElemento = {};
  registros.forEach((r) => {
    const raw = (r.elemento_sustraido || "").replace(/[{}"]/g, "").trim();
    if (!raw) return;
    raw.split(",").forEach((item) => {
      const e = item.trim();
      if (e) conteoElemento[e] = (conteoElemento[e] || 0) + 1;
    });
  });
  const dataElemento = Object.entries(conteoElemento)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, value]) => ({ name, value }));

  const conteoLugar = {};
  registros.forEach((r) => {
    const l = (r.lugar || "").trim();
    if (l) conteoLugar[l] = (conteoLugar[l] || 0) + 1;
  });
  const dataLugar = Object.entries(conteoLugar)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, value]) => ({ name, value }));

  // Datos para vehículos utilizados
  const conteoVehiculo = {};
  registros.forEach((r) => {
    const v = (r.vehiculos || r.vehiculos_utilizados || "").trim();
    if (!v || v === "" || v === "{}") return;
    // Limpiar y extraer tipos de vehículos
    const tipos = v
      .replace(/[{}]/g, "")
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t && t !== "#NO_CONSTA");
    tipos.forEach((tipo) => {
      const nombre = tipo.replace(/_/g, " ");
      conteoVehiculo[nombre] = (conteoVehiculo[nombre] || 0) + 1;
    });
  });
  const dataVehiculos = Object.entries(conteoVehiculo)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, value]) => ({ name, value }));

  // Datos para armas utilizadas
  const conteoArma = {};
  registros.forEach((r) => {
    const arma = (r.arma || r.arma_utilizada || "").trim();
    if (!arma || arma === "" || arma === "{}") return;
    // Limpiar y extraer tipos de armas, separar múltiples valores
    const tipos = arma
      .replace(/[{}]/g, "")
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t && t !== "#NO_CONSTA" && t !== "#NINGUNA");
    tipos.forEach((tipo) => {
      const nombre = tipo.replace(/_/g, " ");
      conteoArma[nombre] = (conteoArma[nombre] || 0) + 1;
    });
  });
  const dataArmas = Object.entries(conteoArma)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, value]) => ({ name, value }));

  // Descripciones de vehículos y lista de mencionados (mapeados a registros)
  const descrVehiculosMap = {};
  const mencionadosMap = {};
  const ambiguousRe =
    /A\s*PIE|NO CONSTA|CARECE|SIN DESCRIPCION|SIN DESCRIPCIONES|SUJ|DESC|AUTOR DESCONOCIDO|DESCONOCIDO|S\.D\.|S\/D|NO_CONSTA|#NO_CONSTA|FEM DESC|MASC DESC|SUJ DESC/i;

  const extractNamesFromText = (text) => {
    if (!text) return [];
    const parts = String(text)
      .split(/[,;\/\|]+|\s+y\s+|\s+Y\s+|\s+and\s+|\s+&\s+/i)
      .map((p) => p.trim())
      .filter(Boolean);
    const res = [];
    parts.forEach((p) => {
      const cleaned = p.replace(/[\."()\[\]]/g, "").trim();
      if (!cleaned) return;
      if (ambiguousRe.test(cleaned)) {
        const tokens = cleaned
          .split(/\s+/)
          .map((t) => t.trim())
          .filter(Boolean);
        if (tokens.length >= 2) {
          const candidate = tokens.slice(-2).join(" ");
          if (
            !ambiguousRe.test(candidate) &&
            candidate.split(" ").filter((t) => t.length > 2).length >= 2
          )
            res.push(candidate);
        }
        return;
      }
      const words = cleaned.split(/\s+/).filter((w) => w.length > 2);
      if (words.length >= 2) res.push(cleaned);
      else if (/,/.test(cleaned)) {
        const c = cleaned
          .split(",")
          .map((s) => s.trim())
          .reverse()
          .join(" ");
        if (c.split(" ").filter((w) => w.length > 2).length >= 2) res.push(c);
      }
    });
    return Array.from(new Set(res));
  };

  registros.forEach((r) => {
    const desc = String(
      r.descripcion_vehiculos ||
        r.descripcion_vehiculo ||
        r.vehiculo_descripcion ||
        r.descripcion_vehiculo ||
        "",
    ).trim();
    if (
      desc &&
      desc !== "{}" &&
      desc.toLowerCase() !== "null" &&
      !ambiguousRe.test(desc)
    ) {
      if (!descrVehiculosMap[desc]) descrVehiculosMap[desc] = new Set();
      descrVehiculosMap[desc].add(r.id);
    }

    const candidTexts = [];
    if (r.mencionado) candidTexts.push(r.mencionado);
    if (r.causantes && Array.isArray(r.causantes)) {
      r.causantes.forEach((c) =>
        candidTexts.push(c.nombre_causante || c.mencionado || c.nombre || ""),
      );
    }
    candidTexts.forEach((txt) => {
      const names = extractNamesFromText(txt);
      names.forEach((n) => {
        if (!mencionadosMap[n]) mencionadosMap[n] = new Set();
        mencionadosMap[n].add(r.id);
      });
    });
  });

  const descrVehiculos = Object.entries(descrVehiculosMap).map(
    ([desc, ids]) => ({ desc, ids: Array.from(ids) }),
  );
  const mencionadosList = Object.entries(mencionadosMap)
    .map(([name, ids]) => ({ name, ids: Array.from(ids) }))
    .sort(
      (a, b) => b.ids.length - a.ids.length || a.name.localeCompare(b.name),
    );

  // Entradas de vehículos y mencionados derivadas de los mapas anteriores
  const vehicleEntries = [];
  descrVehiculos.forEach((d) => {
    d.ids.forEach((id) => {
      const r = registros.find((rr) => rr.id === id) || {};
      vehicleEntries.push({
        id: id,
        denuncia: r.sumario || r.nro_imagen_sumario || r.id,
        desc: d.desc,
        delito: r.delito || r.delito_cometido,
        fecha: r.fecha || r.fecha_delito,
        hora: r.hora,
        lugar: r.lugar || r.direccion_hecho,
        registro: r.id || id,
      });
    });
  });

  const mencionadoEntries = [];
  mencionadosList.forEach((m) => {
    m.ids.forEach((id) => {
      const r = registros.find((rr) => rr.id === id) || {};
      mencionadoEntries.push({
        id: id,
        denuncia: r.sumario || r.nro_imagen_sumario || r.id,
        nombre: m.name,
        delito: r.delito || r.delito_cometido,
        fecha: r.fecha || r.fecha_delito,
        hora: r.hora,
        lugar: r.lugar || r.direccion_hecho,
        registro: r.id || id,
        key: `${m.name}-${id}`,
      });
    });
  });

  const tooltipStyle = {
    background: "#1a1a1a",
    border: "2px solid #1E88E5",
    color: "#fff",
    borderRadius: "8px",
    fontSize: "12px",
    boxShadow: "0 2px 8px rgba(30,136,229,0.3)",
  };

  // ===== CUADRO DE REFERENCIA =====
  const registrosActivos = useMemo(
    () => registros.filter((r) => !registrosExcluidosCuadro.has(r.id)),
    [registros, registrosExcluidosCuadro],
  );
  const registrosListados = useMemo(() => {
    if (!busquedaRegistros.trim()) return registros;
    const q = busquedaRegistros.toLowerCase();
    return registros.filter(
      (r) =>
        (r.delito || "").toLowerCase().includes(q) ||
        (r.modus_operandi || "").toLowerCase().includes(q) ||
        (r.sumario || "").toLowerCase().includes(q) ||
        (r.allanamiento || "").toLowerCase().includes(q) ||
        (r.direccion_hecho || "").toLowerCase().includes(q) ||
        (r.comisaria || "").toLowerCase().includes(q),
    );
  }, [registros, busquedaRegistros]);
  const apiBase = "http://localhost:3001";
  const excludedCountCuadro = registrosExcluidosCuadro.size;
  const estadisticasCuadro = useMemo(() => {
    const getNombre = (delito) => {
      if (!delito) return "";
      const m = delito.match(/^\d+-(.+)$/);
      return m ? m[1] : delito;
    };
    const categorias = {
      HURTOS: { modalidades: new Map() },
      ROBOS: { modalidades: new Map() },
      ROBOS_AGRAVADOS: { modalidades: new Map() },
      TENTATIVAS_HURTO: { modalidades: new Map() },
      TENTATIVAS_ROBO: { modalidades: new Map() },
      TENTATIVAS_ROBO_AGRAVADO: { modalidades: new Map() },
    };
    let totalGeneral = 0,
      esclarecidosSi = 0,
      esclarecidosParcialmente = 0,
      faltanDatos = 0;
    registrosActivos.forEach((r) => {
      const delito = getNombre(r.delito);
      const modus = r.modus_operandi || "SIN ESPECIFICAR";
      let cat = null;
      if (delito.includes("TENTATIVA") && delito.includes("ROBO_AGRAVADO"))
        cat = "TENTATIVAS_ROBO_AGRAVADO";
      else if (delito.includes("TENTATIVA") && delito.includes("ROBO"))
        cat = "TENTATIVAS_ROBO";
      else if (delito.includes("TENTATIVA") && delito.includes("HURTO"))
        cat = "TENTATIVAS_HURTO";
      else if (delito.includes("ROBO_AGRAVADO")) cat = "ROBOS_AGRAVADOS";
      else if (delito.includes("ROBO")) cat = "ROBOS";
      else if (delito.includes("HURTO")) cat = "HURTOS";
      if (!cat) return;
      categorias[cat].modalidades.set(
        modus,
        (categorias[cat].modalidades.get(modus) || 0) + 1,
      );
      if (r.resuelto === "SI") esclarecidosSi++;
      else if (r.resuelto === "PARCIALMENTE") esclarecidosParcialmente++;
      if (
        r.resuelto_por &&
        (r.resuelto_por.includes("FALTAN_DATOS") ||
          r.resuelto_por.includes("09-FALTAN_DATOS"))
      )
        faltanDatos++;
    });
    const catConfig = [
      ["HURTOS", "HURTOS", "HURTO", false],
      ["ROBOS", "ROBOS", "ROBO", false],
      ["ROBOS_AGRAVADOS", "ROBOS AGRAVADOS", "ROBO_AGRAVADO", false],
      ["TENTATIVAS_HURTO", "TENTATIVAS DE HURTO", "HURTO", true],
      ["TENTATIVAS_ROBO", "TENTATIVAS DE ROBO", "ROBO", true],
      [
        "TENTATIVAS_ROBO_AGRAVADO",
        "TENTATIVAS DE ROBO AGRAVADO",
        "ROBO_AGRAVADO",
        true,
      ],
    ];
    const grupos = [];
    catConfig.forEach(([catKey, nombre, configKey, esTentativa]) => {
      const cat = categorias[catKey];
      if (cat.modalidades.size === 0) return;
      const config = DELITOS_CONFIG[configKey];
      let subtotal = 0;
      const modalidades = [];
      cat.modalidades.forEach((cantidad, modus) => {
        modalidades.push({
          label: modus.replace(/_/g, " "),
          cantidad,
          color: config?.modalidades[modus] || "#666",
          forma: config?.forma || "circle",
          esTentativa,
        });
        subtotal += cantidad;
        totalGeneral += cantidad;
      });
      grupos.push({ tipo: "grupo", nombre, modalidades, subtotal });
    });
    if (esclarecidosSi > 0)
      grupos.push({
        tipo: "esclarecido",
        tipoEsclarecido: "SI",
        color: "#4CAF50",
        cantidad: esclarecidosSi,
      });
    if (esclarecidosParcialmente > 0)
      grupos.push({
        tipo: "esclarecido",
        tipoEsclarecido: "PARCIALMENTE",
        color: "#FFA726",
        cantidad: esclarecidosParcialmente,
      });
    if (faltanDatos > 0)
      grupos.push({
        tipo: "esclarecido",
        tipoEsclarecido: "FALTAN DATOS",
        color: "#2196F3",
        cantidad: faltanDatos,
      });
    return {
      grupos,
      totalGeneral,
      totalEsclarecidos: esclarecidosSi + esclarecidosParcialmente,
    };
  }, [registrosActivos]);

  return ReactDOM.createPortal(
    <div
      onClick={cerrar}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.75)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        backdropFilter: "blur(3px)",
        opacity: visible ? 1 : 0,
        transition: "opacity 0.3s ease",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#ffffff",
          borderRadius: "16px",
          width: "92%",
          maxWidth:
            tab === "cuadro" && mostrarPanelRegistros ? "1380px" : "920px",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 25px 60px rgba(0,0,0,0.7)",
          transform: visible ? "translateY(0)" : "translateY(40px)",
          transition: "all 0.35s cubic-bezier(0.34,1.4,0.64,1)",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "18px 24px 14px",
            borderBottom: "1px solid #ddd",
            display: "flex",
            alignItems: "center",
            gap: "12px",
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: "22px" }}>📐</span>
          <div style={{ flex: 1 }}>
            <h2
              style={{
                margin: 0,
                color: "#000",
                fontSize: "18px",
                fontWeight: 700,
              }}
            >
              {titulo || "Análisis de Zona"}
            </h2>
            <p style={{ margin: 0, color: "#666", fontSize: "12px" }}>
              {total} registro{total !== 1 ? "s" : ""} dentro del polígono
            </p>
          </div>

          <button
            onClick={() =>
              openReportPreview({
                titulo: titulo || "Informe de Zona",
                tipo: "solo_jurisdiccion",
                operador: "",
              })
            }
            style={{
              background: "linear-gradient(135deg, #4caf50 0%, #45a049 100%)",
              border: "none",
              color: "#fff",
              padding: "8px 16px",
              borderRadius: "8px",
              cursor: "pointer",
              fontSize: "12px",
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: "6px",
              boxShadow: "0 2px 4px rgba(0,0,0,0.2)",
            }}
          >
            📄 Exportar PDF
          </button>
          <button
            onClick={cerrar}
            style={{
              background: "#f0f0f0",
              border: "none",
              color: "#666",
              width: "32px",
              height: "32px",
              borderRadius: "8px",
              cursor: "pointer",
              fontSize: "16px",
              lineHeight: 1,
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        </div>
        {/* Tabs */}
        <div
          style={{
            display: "flex",
            borderBottom: "1px solid #ddd",
            padding: "0 24px",
            flexShrink: 0,
            overflowX: "auto",
          }}
        >
          {[
            ["resumen", "📊 Resumen"],
            ["graficos", "📈 Gráficos"],
            ["registros", `📋 Registros (${total})`],
            ["cuadro", "🏅 Cuadro de Ref."],
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              style={{
                padding: "12px 16px",
                background: "none",
                border: "none",
                cursor: "pointer",
                color:
                  tab === id
                    ? id === "cuadro"
                      ? "#d4af37"
                      : "#1E88E5"
                    : "#888",
                borderBottom:
                  tab === id
                    ? `2px solid ${id === "cuadro" ? "#d4af37" : "#1E88E5"}`
                    : "2px solid transparent",
                fontSize: "13px",
                fontWeight: tab === id ? 700 : 400,
                transition: "all 0.2s",
                whiteSpace: "nowrap",
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {/* Content */}
        <div
          ref={modalContentRef}
          style={{ flex: 1, overflowY: "auto", padding: "20px 24px" }}
        >
          {tab === "resumen" && (
            <div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, 1fr)",
                  gap: "12px",
                  marginBottom: "8px",
                }}
              >
                {[
                  {
                    label: "Total registros",
                    value: total,
                    color: "#1E88E5",
                    emoji: "📍",
                    fullName: "__total__",
                  },
                  {
                    label: "Esclarecidos",
                    value: esclarecidos,
                    color: "#4caf50",
                    emoji: "✅",
                    fullName: "__esclarecidos__",
                  },
                  {
                    label: "Sin esclarecer",
                    value: total - esclarecidos,
                    color: "#e53935",
                    emoji: "🔴",
                    fullName: "__sinesclarecer__",
                  },
                  ...dataDelito.map((d, i) => ({
                    label: d.name,
                    fullName: d.fullName,
                    value: d.value,
                    color: COLORES_ZONA[i % COLORES_ZONA.length],
                    emoji: "🔸",
                  })),
                ].map((stat, i) => {
                  const getCompVal = (cd) => {
                    if (!cd) return null;
                    if (stat.fullName === "__total__") return cd.total;
                    if (stat.fullName === "__esclarecidos__")
                      return cd.esclarecidos;
                    if (stat.fullName === "__sinesclarecer__")
                      return cd.total - cd.esclarecidos;
                    return cd.porDelito[stat.fullName] || 0;
                  };
                  const renderComp = (cd, titulo) => {
                    if (cargandoComp)
                      return (
                        <div
                          style={{
                            fontSize: "12px",
                            color: "#aaa",
                            marginTop: "6px",
                            fontWeight: 700,
                          }}
                        >
                          {titulo}: …
                        </div>
                      );
                    const compVal = getCompVal(cd);
                    if (compVal === null) return null;
                    const diff = stat.value - compVal;
                    const pct =
                      compVal === 0
                        ? diff !== 0
                          ? 100
                          : 0
                        : Math.round((Math.abs(diff) / compVal) * 100);
                    const arrow = diff > 0 ? "↑" : diff < 0 ? "↓" : "→";
                    const arrowColor =
                      diff === 0 ? "#bbb" : diff > 0 ? "#e57373" : "#81c784";
                    return (
                      <div style={{ marginTop: "7px", lineHeight: 1.4 }}>
                        <div
                          style={{
                            fontSize: "11px",
                            color: "#000",
                            fontWeight: 700,
                          }}
                        >
                          {titulo}
                          {cd.label ? ` · ${cd.label}` : ""}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "baseline",
                            gap: "6px",
                            marginTop: "2px",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "15px",
                              color: "#000",
                              fontWeight: 800,
                            }}
                          >
                            {compVal}
                          </span>
                          <span
                            style={{
                              fontSize: "14px",
                              color: arrowColor,
                              fontWeight: 800,
                            }}
                          >
                            {arrow}
                            {pct}%
                          </span>
                        </div>
                      </div>
                    );
                  };
                  // Suprimir Per. ant. si es idéntico a Año ant. (mismo período, ej. selección full-year)
                  const mismoPeriodo =
                    compData.anioPasado &&
                    compData.periodoAnterior &&
                    compData.anioPasado.label ===
                      compData.periodoAnterior.label;
                  return (
                    <div
                      key={i}
                      style={{
                        background: "#f8f9fa",
                        borderRadius: "12px",
                        padding: "16px 18px",
                        borderLeft: `3px solid ${stat.color}`,
                      }}
                    >
                      <div
                        style={{
                          fontSize: "12px",
                          color: "#666",
                          marginBottom: "8px",
                          textTransform: "uppercase",
                          letterSpacing: "0.5px",
                        }}
                      >
                        {stat.emoji} {stat.label}
                      </div>
                      <div
                        style={{
                          fontSize: "38px",
                          fontWeight: 800,
                          color: stat.color,
                          lineHeight: 1,
                        }}
                      >
                        {stat.value}
                      </div>
                      {fechaDesde && fechaHasta && (
                        <div
                          style={{
                            marginTop: "10px",
                            borderTop: "1px solid #ddd",
                            paddingTop: "8px",
                          }}
                        >
                          {renderComp(compData.anioPasado, "Año ant.")}
                          {!mismoPeriodo &&
                            renderComp(compData.periodoAnterior, "Per. ant.")}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {tab === "graficos" && (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "28px" }}
            >
              <div>
                <div id="chart-delito">
                  <h3
                    style={{
                      color: "#333",
                      fontSize: "13px",
                      marginBottom: "12px",
                      fontWeight: 600,
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                    }}
                  >
                    Por tipo de delito
                  </h3>
                </div>
                <ResponsiveContainer
                  width="100%"
                  height={Math.max(110, dataDelito.length * 42 + 25)}
                >
                  <BarChart
                    data={dataDelito}
                    layout="vertical"
                    margin={{ left: 0, right: 40, top: 5, bottom: 5 }}
                  >
                    <XAxis
                      type="number"
                      tick={{ fill: "#666", fontSize: 11 }}
                      domain={[0, (dataMax) => dataMax + 5]}
                    />
                    <YAxis
                      dataKey="name"
                      type="category"
                      tick={{ fill: "#1a1a1a", fontSize: 11, fontWeight: 600 }}
                      width={165}
                    />
                    <RechartsTooltip contentStyle={tooltipStyle} />
                    <Bar
                      dataKey="value"
                      fill="#42A5F5"
                      radius={[0, 4, 4, 0]}
                      label={{
                        position: "right",
                        fill: "#1a1a1a",
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
                <table
                  style={{
                    width: "100%",
                    marginTop: "10px",
                    borderCollapse: "collapse",
                    fontSize: "12px",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                    borderRadius: "8px",
                    overflow: "hidden",
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background:
                          "linear-gradient(135deg, #42A5F5 0%, #2196F3 100%)",
                        color: "#fff",
                      }}
                    >
                      <th
                        style={{
                          padding: "10px 12px",
                          textAlign: "left",
                          fontWeight: 600,
                          fontSize: "12px",
                          width: "75%",
                        }}
                      >
                        Delito
                      </th>
                      <th
                        style={{
                          padding: "10px 12px",
                          textAlign: "right",
                          fontWeight: 600,
                          fontSize: "12px",
                          width: "25%",
                        }}
                      >
                        Cantidad
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataDelito.map((d, i) => (
                      <tr
                        key={i}
                        style={{
                          background: i % 2 === 0 ? "#fff" : "#f8f9fa",
                          borderBottom: "1px solid #e9ecef",
                          transition: "background 0.2s",
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background = "#e3f2fd")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background =
                            i % 2 === 0 ? "#fff" : "#f8f9fa")
                        }
                      >
                        <td
                          style={{
                            padding: "8px 12px",
                            color: "#495057",
                            width: "75%",
                          }}
                        >
                          {d.name}
                        </td>
                        <td
                          style={{
                            padding: "8px 12px",
                            textAlign: "right",
                            color: "#333",
                            fontWeight: 600,
                            width: "25%",
                          }}
                        >
                          {d.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h3
                  style={{
                    color: "#333",
                    fontSize: "13px",
                    marginBottom: "12px",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                  }}
                >
                  Modalidades
                </h3>
                <ResponsiveContainer
                  width="100%"
                  height={Math.max(110, dataModus.length * 42 + 25)}
                >
                  <BarChart
                    data={dataModus}
                    layout="vertical"
                    margin={{ left: 0, right: 40, top: 5, bottom: 5 }}
                  >
                    <XAxis
                      type="number"
                      tick={{ fill: "#666", fontSize: 11 }}
                      domain={[0, (dataMax) => dataMax + 5]}
                    />
                    <YAxis
                      dataKey="name"
                      type="category"
                      tick={{ fill: "#333", fontSize: 11 }}
                      width={220}
                    />
                    <RechartsTooltip contentStyle={tooltipStyle} />
                    <Bar
                      dataKey="value"
                      fill="#42A5F5"
                      radius={[0, 4, 4, 0]}
                      label={{
                        position: "right",
                        fill: "#1a1a1a",
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
                <table
                  style={{
                    width: "100%",
                    marginTop: "10px",
                    borderCollapse: "collapse",
                    fontSize: "12px",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                    borderRadius: "8px",
                    overflow: "hidden",
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background:
                          "linear-gradient(135deg, #29B6F5 0%, #1976D2 100%)",
                        color: "#fff",
                      }}
                    >
                      <th
                        style={{
                          padding: "10px 12px",
                          textAlign: "left",
                          fontWeight: 600,
                          fontSize: "12px",
                          width: "75%",
                        }}
                      >
                        Modalidad
                      </th>
                      <th
                        style={{
                          padding: "10px 12px",
                          textAlign: "right",
                          fontWeight: 600,
                          fontSize: "12px",
                          width: "25%",
                        }}
                      >
                        Cantidad
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataModus.map((d, i) => (
                      <tr
                        key={i}
                        style={{
                          background: i % 2 === 0 ? "#fff" : "#f8f9fa",
                          borderBottom: "1px solid #e9ecef",
                          transition: "background 0.2s",
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background = "#f3e5f5")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background =
                            i % 2 === 0 ? "#fff" : "#f8f9fa")
                        }
                      >
                        <td
                          style={{
                            padding: "8px 12px",
                            color: "#495057",
                            width: "75%",
                          }}
                        >
                          {d.name}
                        </td>
                        <td
                          style={{
                            padding: "8px 12px",
                            textAlign: "right",
                            color: "#333",
                            fontWeight: 600,
                            width: "25%",
                          }}
                        >
                          {d.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h3
                  style={{
                    color: "#333",
                    fontSize: "13px",
                    marginBottom: "12px",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                  }}
                >
                  Franjas horarias
                </h3>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={dataFranjas} margin={{ top: 25, bottom: 5 }}>
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#333", fontSize: 11 }}
                    />
                    <YAxis
                      tick={{ fill: "#666", fontSize: 11 }}
                      domain={[0, (dataMax) => dataMax + 5]}
                    />
                    <RechartsTooltip contentStyle={tooltipStyle} />
                    <Bar
                      dataKey="value"
                      fill="#42A5F5"
                      radius={[4, 4, 0, 0]}
                      label={{
                        position: "top",
                        fill: "#1a1a1a",
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
                <table
                  style={{
                    width: "100%",
                    marginTop: "10px",
                    borderCollapse: "collapse",
                    fontSize: "12px",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                    borderRadius: "8px",
                    overflow: "hidden",
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background:
                          "linear-gradient(135deg, #42A5F5 0%, #2196F3 100%)",
                        color: "#fff",
                      }}
                    >
                      <th
                        style={{
                          padding: "10px 12px",
                          textAlign: "left",
                          fontWeight: 600,
                          fontSize: "12px",
                          width: "70%",
                        }}
                      >
                        Franja Horaria
                      </th>
                      <th
                        style={{
                          padding: "10px 12px",
                          textAlign: "right",
                          fontWeight: 600,
                          fontSize: "12px",
                          width: "30%",
                        }}
                      >
                        Cantidad
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataFranjas.map((d, i) => (
                      <tr
                        key={i}
                        style={{
                          background: i % 2 === 0 ? "#fff" : "#f8f9fa",
                          borderBottom: "1px solid #e9ecef",
                          transition: "background 0.2s",
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background = "#fff3e0")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background =
                            i % 2 === 0 ? "#fff" : "#f8f9fa")
                        }
                      >
                        <td
                          style={{
                            padding: "8px 12px",
                            color: "#495057",
                            width: "70%",
                          }}
                        >
                          {d.name}
                        </td>
                        <td
                          style={{
                            padding: "8px 12px",
                            textAlign: "right",
                            color: "#333",
                            fontWeight: 600,
                            width: "30%",
                          }}
                        >
                          {d.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div id="chart-dias">
                <h3
                  style={{
                    color: "#333",
                    fontSize: "13px",
                    marginBottom: "12px",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                  }}
                >
                  Días de la semana
                </h3>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={dataDias} margin={{ top: 25, bottom: 5 }}>
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#333", fontSize: 11 }}
                    />
                    <YAxis
                      tick={{ fill: "#666", fontSize: 11 }}
                      domain={[0, (dataMax) => dataMax + 5]}
                    />
                    <RechartsTooltip contentStyle={tooltipStyle} />
                    <Bar
                      dataKey="value"
                      fill="#42A5F5"
                      radius={[4, 4, 0, 0]}
                      label={{ position: "top", fill: "#666", fontSize: 11 }}
                    />
                  </BarChart>
                </ResponsiveContainer>
                <table
                  style={{
                    width: "100%",
                    marginTop: "10px",
                    borderCollapse: "collapse",
                    fontSize: "12px",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                    borderRadius: "8px",
                    overflow: "hidden",
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background:
                          "linear-gradient(135deg, #42A5F5 0%, #2196F3 100%)",
                        color: "#fff",
                      }}
                    >
                      <th
                        style={{
                          padding: "10px 12px",
                          textAlign: "left",
                          fontWeight: 600,
                          fontSize: "12px",
                          width: "70%",
                        }}
                      >
                        Día
                      </th>
                      <th
                        style={{
                          padding: "10px 12px",
                          textAlign: "right",
                          fontWeight: 600,
                          fontSize: "12px",
                          width: "30%",
                        }}
                      >
                        Cantidad
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {dataDias.map((d, i) => (
                      <tr
                        key={i}
                        style={{
                          background: i % 2 === 0 ? "#fff" : "#f8f9fa",
                          borderBottom: "1px solid #e9ecef",
                          transition: "background 0.2s",
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background = "#e3f2fd")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background =
                            i % 2 === 0 ? "#fff" : "#f8f9fa")
                        }
                      >
                        <td
                          style={{
                            padding: "8px 12px",
                            color: "#495057",
                            width: "70%",
                          }}
                        >
                          {d.name}
                        </td>
                        <td
                          style={{
                            padding: "8px 12px",
                            textAlign: "right",
                            color: "#333",
                            fontWeight: 600,
                            width: "30%",
                          }}
                        >
                          {d.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {dataElemento.length > 0 && (
                <div>
                  <h3
                    style={{
                      color: "#333",
                      fontSize: "13px",
                      marginBottom: "12px",
                      fontWeight: 600,
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                    }}
                  >
                    Elementos sustraídos
                  </h3>
                  <ResponsiveContainer
                    width="100%"
                    height={Math.max(110, dataElemento.length * 36 + 25)}
                  >
                    <BarChart
                      data={dataElemento}
                      layout="vertical"
                      margin={{ left: 0, right: 36, top: 5, bottom: 5 }}
                    >
                      <XAxis
                        type="number"
                        tick={{ fill: "#666", fontSize: 10 }}
                        domain={[0, (dataMax) => dataMax + 2]}
                      />
                      <YAxis
                        dataKey="name"
                        type="category"
                        tick={{ fill: "#333", fontSize: 9 }}
                        width={185}
                      />
                      <RechartsTooltip contentStyle={tooltipStyle} />
                      <Bar
                        dataKey="value"
                        fill="#42A5F5"
                        radius={[0, 4, 4, 0]}
                        label={{
                          position: "right",
                          fill: "#666",
                          fontSize: 10,
                        }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                  <table
                    style={{
                      width: "100%",
                      marginTop: "10px",
                      borderCollapse: "collapse",
                      fontSize: "12px",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                      borderRadius: "8px",
                      overflow: "hidden",
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          background:
                            "linear-gradient(135deg, #42A5F5 0%, #2196F3 100%)",
                          color: "#fff",
                        }}
                      >
                        <th
                          style={{
                            padding: "10px 12px",
                            textAlign: "left",
                            fontWeight: 600,
                            fontSize: "12px",
                            width: "75%",
                          }}
                        >
                          Elemento
                        </th>
                        <th
                          style={{
                            padding: "10px 12px",
                            textAlign: "right",
                            fontWeight: 600,
                            fontSize: "12px",
                            width: "25%",
                          }}
                        >
                          Cantidad
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {dataElemento.map((d, i) => (
                        <tr
                          key={i}
                          style={{
                            background: i % 2 === 0 ? "#fff" : "#f8f9fa",
                            borderBottom: "1px solid #e9ecef",
                            transition: "background 0.2s",
                          }}
                          onMouseEnter={(e) =>
                            (e.currentTarget.style.background = "#fce4ec")
                          }
                          onMouseLeave={(e) =>
                            (e.currentTarget.style.background =
                              i % 2 === 0 ? "#fff" : "#f8f9fa")
                          }
                        >
                          <td
                            style={{
                              padding: "8px 12px",
                              color: "#495057",
                              width: "75%",
                            }}
                          >
                            {d.name}
                          </td>
                          <td
                            style={{
                              padding: "8px 12px",
                              textAlign: "right",
                              color: "#333",
                              fontWeight: 600,
                              width: "25%",
                            }}
                          >
                            {d.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {dataLugar.length > 0 && (
                <div>
                  <h3
                    style={{
                      color: "#333",
                      fontSize: "13px",
                      marginBottom: "12px",
                      fontWeight: 600,
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                    }}
                  >
                    Lugar del hecho
                  </h3>
                  <ResponsiveContainer
                    width="100%"
                    height={Math.max(110, dataLugar.length * 36 + 25)}
                  >
                    <BarChart
                      data={dataLugar}
                      layout="vertical"
                      margin={{ left: 0, right: 36, top: 5, bottom: 5 }}
                    >
                      <XAxis
                        type="number"
                        tick={{ fill: "#666", fontSize: 10 }}
                        domain={[0, (dataMax) => dataMax + 2]}
                      />
                      <YAxis
                        dataKey="name"
                        type="category"
                        tick={{ fill: "#333", fontSize: 9 }}
                        width={185}
                      />
                      <RechartsTooltip contentStyle={tooltipStyle} />
                      <Bar
                        dataKey="value"
                        fill="#42A5F5"
                        radius={[0, 4, 4, 0]}
                        label={{
                          position: "right",
                          fill: "#666",
                          fontSize: 10,
                        }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                  <table
                    style={{
                      width: "100%",
                      marginTop: "10px",
                      borderCollapse: "collapse",
                      fontSize: "12px",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                      borderRadius: "8px",
                      overflow: "hidden",
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          background:
                            "linear-gradient(135deg, #42A5F5 0%, #2196F3 100%)",
                          color: "#fff",
                        }}
                      >
                        <th
                          style={{
                            padding: "10px 12px",
                            textAlign: "left",
                            fontWeight: 600,
                            fontSize: "12px",
                            width: "75%",
                          }}
                        >
                          Lugar
                        </th>
                        <th
                          style={{
                            padding: "10px 12px",
                            textAlign: "right",
                            fontWeight: 600,
                            fontSize: "12px",
                            width: "25%",
                          }}
                        >
                          Cantidad
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {dataLugar.map((d, i) => (
                        <tr
                          key={i}
                          style={{
                            background: i % 2 === 0 ? "#fff" : "#f8f9fa",
                            borderBottom: "1px solid #e9ecef",
                            transition: "background 0.2s",
                          }}
                          onMouseEnter={(e) =>
                            (e.currentTarget.style.background = "#e8f5e9")
                          }
                          onMouseLeave={(e) =>
                            (e.currentTarget.style.background =
                              i % 2 === 0 ? "#fff" : "#f8f9fa")
                          }
                        >
                          <td
                            style={{
                              padding: "8px 12px",
                              color: "#495057",
                              width: "75%",
                            }}
                          >
                            {d.name}
                          </td>
                          <td
                            style={{
                              padding: "8px 12px",
                              textAlign: "right",
                              color: "#333",
                              fontWeight: 600,
                              width: "25%",
                            }}
                          >
                            {d.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {dataArmas.length > 0 && (
                <div>
                  <h3
                    style={{
                      color: "#333",
                      fontSize: "13px",
                      marginBottom: "12px",
                      fontWeight: 600,
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                    }}
                  >
                    Armas utilizadas
                  </h3>
                  <ResponsiveContainer
                    width="100%"
                    height={Math.max(110, dataArmas.length * 36 + 25)}
                  >
                    <BarChart
                      data={dataArmas}
                      layout="vertical"
                      margin={{ left: 0, right: 36, top: 5, bottom: 5 }}
                    >
                      <XAxis
                        type="number"
                        tick={{ fill: "#666", fontSize: 10 }}
                        domain={[0, (dataMax) => dataMax + 2]}
                      />
                      <YAxis
                        dataKey="name"
                        type="category"
                        tick={{ fill: "#333", fontSize: 9 }}
                        width={185}
                      />
                      <RechartsTooltip contentStyle={tooltipStyle} />
                      <Bar
                        dataKey="value"
                        fill="#42A5F5"
                        radius={[0, 4, 4, 0]}
                        label={{
                          position: "right",
                          fill: "#666",
                          fontSize: 10,
                        }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                  <table
                    style={{
                      width: "100%",
                      marginTop: "10px",
                      borderCollapse: "collapse",
                      fontSize: "12px",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                      borderRadius: "8px",
                      overflow: "hidden",
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          background:
                            "linear-gradient(135deg, #42A5F5 0%, #2196F3 100%)",
                          color: "#fff",
                        }}
                      >
                        <th
                          style={{
                            padding: "10px 12px",
                            textAlign: "left",
                            fontWeight: 600,
                            fontSize: "12px",
                            width: "75%",
                          }}
                        >
                          Tipo de Arma
                        </th>
                        <th
                          style={{
                            padding: "10px 12px",
                            textAlign: "right",
                            fontWeight: 600,
                            fontSize: "12px",
                            width: "25%",
                          }}
                        >
                          Cantidad
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {dataArmas.map((d, i) => (
                        <tr
                          key={i}
                          style={{
                            background: i % 2 === 0 ? "#fff" : "#f8f9fa",
                            borderBottom: "1px solid #e9ecef",
                            transition: "background 0.2s",
                          }}
                          onMouseEnter={(e) =>
                            (e.currentTarget.style.background = "#ffebee")
                          }
                          onMouseLeave={(e) =>
                            (e.currentTarget.style.background =
                              i % 2 === 0 ? "#fff" : "#f8f9fa")
                          }
                        >
                          <td
                            style={{
                              padding: "8px 12px",
                              color: "#495057",
                              width: "75%",
                            }}
                          >
                            {d.name}
                          </td>
                          <td
                            style={{
                              padding: "8px 12px",
                              textAlign: "right",
                              color: "#333",
                              fontWeight: 600,
                              width: "25%",
                            }}
                          >
                            {d.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {/* Armas y luego Vehículos (vehículos movidos al final) */}
              {/* Duplicate 'Armas utilizadas' block removed (kept earlier occurrence) */}

              {/* Vehículos: movido al final, seguido de descripciones y mencionados */}
              {dataVehiculos.length > 0 && (
                <div>
                  <h3
                    style={{
                      color: "#333",
                      fontSize: "13px",
                      marginBottom: "12px",
                      fontWeight: 600,
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                    }}
                  >
                    Vehículos utilizados
                  </h3>
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart
                      data={dataVehiculos}
                      margin={{ top: 25, bottom: 5 }}
                    >
                      <XAxis
                        dataKey="name"
                        tick={{ fill: "#333", fontSize: 11 }}
                      />
                      <YAxis
                        tick={{ fill: "#666", fontSize: 11 }}
                        domain={[0, (dataMax) => dataMax + 5]}
                      />
                      <RechartsTooltip contentStyle={tooltipStyle} />
                      <Bar
                        dataKey="value"
                        fill="#42A5F5"
                        radius={[4, 4, 0, 0]}
                        label={{ position: "top", fill: "#666", fontSize: 11 }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                  <table
                    style={{
                      width: "100%",
                      marginTop: "10px",
                      borderCollapse: "collapse",
                      fontSize: "12px",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                      borderRadius: "8px",
                      overflow: "hidden",
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          background:
                            "linear-gradient(135deg, #42A5F5 0%, #2196F3 100%)",
                          color: "#fff",
                        }}
                      >
                        <th
                          style={{
                            padding: "10px 12px",
                            textAlign: "left",
                            fontWeight: 600,
                            fontSize: "12px",
                            width: "75%",
                          }}
                        >
                          Tipo de Vehículo
                        </th>
                        <th
                          style={{
                            padding: "10px 12px",
                            textAlign: "right",
                            fontWeight: 600,
                            fontSize: "12px",
                            width: "25%",
                          }}
                        >
                          Cantidad
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {dataVehiculos.map((d, i) => (
                        <tr
                          key={i}
                          style={{
                            background: i % 2 === 0 ? "#fff" : "#f8f9fa",
                            borderBottom: "1px solid #e9ecef",
                            transition: "background 0.2s",
                          }}
                          onMouseEnter={(e) =>
                            (e.currentTarget.style.background = "#fbe9e7")
                          }
                          onMouseLeave={(e) =>
                            (e.currentTarget.style.background =
                              i % 2 === 0 ? "#fff" : "#f8f9fa")
                          }
                        >
                          <td
                            style={{
                              padding: "8px 12px",
                              color: "#495057",
                              width: "75%",
                            }}
                          >
                            {d.name}
                          </td>
                          <td
                            style={{
                              padding: "8px 12px",
                              textAlign: "right",
                              color: "#333",
                              fontWeight: 600,
                              width: "25%",
                            }}
                          >
                            {d.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {/* Descripciones de vehículos: entradas individuales (párrafos) */}
                  {vehicleEntries.length > 0 && (
                    <div style={{ marginTop: "12px" }}>
                      <div
                        style={{
                          width: "100%",
                          background: "#000",
                          color: "#fff",
                          padding: "8px 10px",
                          borderRadius: "6px",
                          fontWeight: 700,
                          fontSize: "13px",
                        }}
                      >
                        Descripciones de vehículos
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "10px",
                        }}
                      >
                        {vehicleEntries.map((v, idx) => (
                          <div
                            key={`${v.id}-${idx}`}
                            style={{
                              background: "#fff",
                              padding: "10px",
                              borderRadius: "8px",
                              border: "1px solid #e6eef8",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                            }}
                          >
                            <div
                              style={{ cursor: "pointer", flex: 1 }}
                              onClick={() => {
                                if (v.registro) {
                                  if (onOpenRegistro)
                                    onOpenRegistro(v.registro);
                                  else setRegistroDetalle(v.id);
                                }
                              }}
                            >
                              <div
                                style={{
                                  color: "#333",
                                  fontWeight: 700,
                                  marginBottom: "6px",
                                }}
                              >
                                DENUNCIA - {v.denuncia}
                              </div>
                              <div
                                style={{
                                  color: "#111",
                                  textTransform: "uppercase",
                                }}
                              >{`(${v.desc}) - ${v.delito || "Sin delito"} - ${v.fecha || ""} - ${v.hora || ""}. ${v.lugar || ""}`}</div>
                            </div>
                            <div
                              style={{
                                marginLeft: "12px",
                                display: "flex",
                                flexDirection: "column",
                                gap: "6px",
                              }}
                            >
                              <button
                                className="no-export"
                                onClick={() => sacarVehiculo(v.id)}
                                style={{
                                  background: "#ef5350",
                                  color: "#fff",
                                  border: "none",
                                  padding: "6px 8px",
                                  borderRadius: "6px",
                                  cursor: "pointer",
                                }}
                              >
                                Sacar
                              </button>
                              <button
                                className="no-export"
                                onClick={() => {
                                  if (onOpenRegistro)
                                    onOpenRegistro(v.registro);
                                  else setRegistroDetalle(v.id);
                                }}
                                style={{
                                  background: "#1E88E5",
                                  color: "#fff",
                                  border: "none",
                                  padding: "6px 8px",
                                  borderRadius: "6px",
                                  cursor: "pointer",
                                }}
                              >
                                Abrir
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Mencionados: entradas individuales (párrafos) */}
                  {mencionadoEntries.length > 0 && (
                    <div style={{ marginTop: "12px" }}>
                      <div
                        style={{
                          width: "100%",
                          background: "#000",
                          color: "#fff",
                          padding: "8px 10px",
                          borderRadius: "6px",
                          fontWeight: 700,
                          fontSize: "13px",
                        }}
                      >
                        Mencionados
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "8px",
                        }}
                      >
                        {mencionadoEntries.map((m, i) => (
                          <div
                            key={m.key || i}
                            style={{
                              background: "#fff",
                              padding: "10px",
                              borderRadius: "8px",
                              border: "1px solid #eef2ff",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                            }}
                          >
                            <div
                              style={{ cursor: "pointer", flex: 1 }}
                              onClick={() => {
                                if (m.registro) {
                                  if (onOpenRegistro)
                                    onOpenRegistro(m.registro);
                                  else setRegistroDetalle(m.id);
                                }
                              }}
                            >
                              <div style={{ fontWeight: 700 }}>
                                DENUNCIA - {m.denuncia}
                              </div>
                              <div
                                style={{ marginTop: "6px" }}
                              >{`${m.nombre} - ${m.delito || "Sin delito"} - ${m.fecha || ""} - ${m.hora || ""}. ${m.lugar || ""}`}</div>
                            </div>
                            <div
                              style={{
                                marginLeft: "12px",
                                display: "flex",
                                gap: "6px",
                                flexDirection: "column",
                              }}
                            >
                              <button
                                className="no-export"
                                onClick={() => sacarMencionado(m.id, m.nombre)}
                                style={{
                                  background: "#ef5350",
                                  color: "#fff",
                                  border: "none",
                                  padding: "6px 8px",
                                  borderRadius: "6px",
                                  cursor: "pointer",
                                }}
                              >
                                Sacar
                              </button>
                              <button
                                className="no-export"
                                onClick={() => {
                                  if (onOpenRegistro)
                                    onOpenRegistro(m.registro);
                                  else setRegistroDetalle(m.id);
                                }}
                                style={{
                                  background: "#1E88E5",
                                  color: "#fff",
                                  border: "none",
                                  padding: "6px 8px",
                                  borderRadius: "6px",
                                  cursor: "pointer",
                                }}
                              >
                                Abrir
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {tab === "cuadro" && (
            <div
              style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}
            >
              {/* ── Panel izquierdo: Cuadro ── */}
              <div
                style={{
                  flex: mostrarPanelRegistros ? "0 0 420px" : "1",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "12px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    width: "100%",
                  }}
                >
                  <p style={{ color: "#888", fontSize: "12px", margin: 0 }}>
                    📷 Tomá captura de esta sección para el informe
                  </p>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    {excludedCountCuadro > 0 && (
                      <span style={{ fontSize: "11px", color: "#e57373" }}>
                        {excludedCountCuadro} excluido
                        {excludedCountCuadro !== 1 ? "s" : ""}
                      </span>
                    )}
                    <button
                      onClick={() => setMostrarPanelRegistros((p) => !p)}
                      style={{
                        background: mostrarPanelRegistros
                          ? "#1E88E5"
                          : "#2a2a2a",
                        border: `1px solid ${mostrarPanelRegistros ? "#1E88E5" : "#444"}`,
                        color: "#fff",
                        padding: "4px 10px",
                        borderRadius: "7px",
                        cursor: "pointer",
                        fontSize: "12px",
                        fontWeight: 600,
                      }}
                    >
                      📋{" "}
                      {mostrarPanelRegistros
                        ? "Ocultar lista"
                        : "Ver registros"}
                    </button>
                  </div>
                </div>
                <div
                  style={{
                    background: "#fff",
                    border: "2px solid #d4af37",
                    borderRadius: "10px",
                    padding: "6px 8px",
                    width: "100%",
                    fontFamily: "Arial, sans-serif",
                    color: "#1a1a1a",
                    fontSize: "11px",
                    lineHeight: 1.05,
                  }}
                >
                  <h4
                    style={{
                      margin: "0 0 6px 0",
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#1a1a1a",
                      borderBottom: "2px solid #d4af37",
                      paddingBottom: "4px",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      textAlign: "center",
                    }}
                  >
                    📊 CUADRO DE REFERENCIA
                  </h4>
                  {estadisticasCuadro.grupos
                    .filter((g) => g.tipo === "grupo")
                    .map((grupo, gIdx) => (
                      <div key={gIdx} style={{ marginBottom: "6px" }}>
                        <div
                          style={{
                            fontWeight: "bold",
                            fontSize: "11px",
                            padding: "3px 6px",
                            marginBottom: "1px",
                            color: "#1a1a1a",
                            textTransform: "uppercase",
                            letterSpacing: "0.5px",
                            background: "#f5e6c8",
                            borderLeft: "4px solid #d4af37",
                            borderRadius: "3px",
                          }}
                        >
                          {grupo.nombre}
                        </div>
                        <div
                          style={{ display: "flex", flexDirection: "column" }}
                        >
                          {grupo.modalidades.map((m, mIdx) => (
                            <div
                              key={mIdx}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                padding: "2px 6px",
                                background:
                                  mIdx % 2 === 0 ? "#fffce8" : "#fff8d6",
                              }}
                            >
                              <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                xmlns="http://www.w3.org/2000/svg"
                                style={{ flexShrink: 0 }}
                              >
                                {m.esTentativa && (
                                  <rect
                                    x="2"
                                    y="2"
                                    width="20"
                                    height="20"
                                    fill="none"
                                    stroke="#555"
                                    strokeWidth="2"
                                  />
                                )}
                                {m.forma === "circle" && (
                                  <circle
                                    cx="12"
                                    cy="12"
                                    r="8"
                                    fill={m.color}
                                    stroke="#fff"
                                    strokeWidth="1"
                                  />
                                )}
                                {m.forma === "triangle" && (
                                  <path
                                    d="M12 3 L22 21 L2 21 Z"
                                    fill={m.color}
                                    stroke="#fff"
                                    strokeWidth="1"
                                  />
                                )}
                                {m.forma === "square" && (
                                  <rect
                                    x="4"
                                    y="4"
                                    width="16"
                                    height="16"
                                    fill={m.color}
                                    stroke="#fff"
                                    strokeWidth="1"
                                  />
                                )}
                              </svg>
                              <span
                                style={{
                                  flex: 1,
                                  color: "#222",
                                  fontSize: "11px",
                                }}
                              >
                                {m.label}
                              </span>
                              <span
                                style={{
                                  fontWeight: "bold",
                                  color: "#1a1a1a",
                                  fontSize: "12px",
                                  minWidth: "24px",
                                  textAlign: "right",
                                }}
                              >
                                {m.cantidad}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: "11px",
                            fontWeight: "bold",
                            padding: "3px 6px",
                            background: "#f0d090",
                            borderRadius: "0 0 3px 3px",
                            color: "#1a1a1a",
                          }}
                        >
                          <span>{grupo.nombre}:</span>
                          <span>{grupo.subtotal}</span>
                        </div>
                      </div>
                    ))}
                  {estadisticasCuadro.totalGeneral > 0 && (
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "15px",
                        fontWeight: "bold",
                        padding: "9px 10px 5px",
                        borderTop: "2px solid #d4af37",
                        color: "#1a1a1a",
                        marginTop: "4px",
                      }}
                    >
                      <span>TOTAL:</span>
                      <span>{estadisticasCuadro.totalGeneral}</span>
                    </div>
                  )}
                  {estadisticasCuadro.grupos.some(
                    (g) => g.tipo === "esclarecido",
                  ) && (
                    <div
                      style={{
                        marginTop: "12px",
                        paddingTop: "10px",
                        borderTop: "2px solid #d4af37",
                      }}
                    >
                      <div
                        style={{
                          fontWeight: "bold",
                          fontSize: "12px",
                          padding: "5px 10px",
                          marginBottom: "2px",
                          color: "#1a1a1a",
                          textTransform: "uppercase",
                          background: "#f5e6c8",
                          borderLeft: "4px solid #d4af37",
                          borderRadius: "3px",
                        }}
                      >
                        ✓ Esclarecidos
                      </div>
                      {estadisticasCuadro.grupos
                        .filter((g) => g.tipo === "esclarecido")
                        .map((g, i) => (
                          <div
                            key={i}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "9px",
                              padding: "5px 10px",
                              background: i % 2 === 0 ? "#fffce8" : "#fff8d6",
                            }}
                          >
                            <svg
                              width="22"
                              height="22"
                              viewBox="0 0 24 24"
                              style={{ flexShrink: 0 }}
                            >
                              <circle
                                cx="12"
                                cy="12"
                                r="9"
                                fill="none"
                                stroke={g.color}
                                strokeWidth="3"
                              />
                            </svg>
                            <span
                              style={{
                                flex: 1,
                                fontSize: "12px",
                                color: "#222",
                              }}
                            >
                              {g.tipoEsclarecido}:
                            </span>
                            <span
                              style={{
                                fontWeight: "bold",
                                fontSize: "13px",
                                color: "#1a1a1a",
                                minWidth: "28px",
                                textAlign: "right",
                              }}
                            >
                              {g.cantidad}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                  {estadisticasCuadro.totalGeneral === 0 && (
                    <p
                      style={{
                        color: "#999",
                        textAlign: "center",
                        fontSize: "12px",
                        margin: "16px 0",
                      }}
                    >
                      Sin registros clasificados para mostrar
                    </p>
                  )}
                  {/* ── Referencias de Capas ── */}
                  <div
                    style={{
                      marginTop: "14px",
                      paddingTop: "10px",
                      borderTop: "2px solid #d4af37",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: "bold",
                        fontSize: "12px",
                        padding: "5px 10px",
                        marginBottom: "6px",
                        color: "#1a1a1a",
                        textTransform: "uppercase",
                        background: "#f5e6c8",
                        borderLeft: "4px solid #d4af37",
                        borderRadius: "3px",
                      }}
                    >
                      Referencias de Capas
                    </div>
                    {capasRefVisibles.comisarias && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "9px",
                          padding: "5px 10px",
                          background: "#fffce8",
                        }}
                      >
                        <img
                          src={`${apiBase}/public/logo_policia_mapas_azul.png`}
                          style={{
                            width: "22px",
                            height: "22px",
                            objectFit: "contain",
                          }}
                          alt="comisaría"
                        />
                        <span
                          style={{ flex: 1, color: "#222", fontSize: "12px" }}
                        >
                          Comisarías
                        </span>
                      </div>
                    )}
                    {capasRefVisibles.fronterizos && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "9px",
                          padding: "5px 10px",
                          background: "#fff8d6",
                        }}
                      >
                        <img
                          src={`${apiBase}/public/logo_policia_mapas_verde.png`}
                          style={{
                            width: "22px",
                            height: "22px",
                            objectFit: "contain",
                          }}
                          alt="fronterizo"
                        />
                        <span
                          style={{ flex: 1, color: "#222", fontSize: "12px" }}
                        >
                          Fronterizos
                        </span>
                      </div>
                    )}
                    {capasRefVisibles.garitas && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "9px",
                          padding: "5px 10px",
                          background: "#fffce8",
                        }}
                      >
                        <img
                          src="http://localhost:3001/public/logo_garitas.png"
                          onError={(e) =>
                            (e.currentTarget.src =
                              "http://localhost:3001/public/logo_policia_mapas_azul.png")
                          }
                          style={{
                            width: "22px",
                            height: "22px",
                            objectFit: "contain",
                          }}
                          alt="garita"
                        />
                        <span
                          style={{ flex: 1, color: "#222", fontSize: "12px" }}
                        >
                          Garitas
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                {/* Controles de capas (fuera del cuadro blanco) */}
                <div
                  style={{
                    width: "100%",
                    background: "#f0f0f0",
                    borderRadius: "8px",
                    padding: "10px 14px",
                  }}
                >
                  <div
                    style={{
                      fontSize: "11px",
                      color: "#666",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      marginBottom: "8px",
                      fontWeight: 700,
                    }}
                  >
                    Mostrar en referencias
                  </div>
                  <div
                    style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}
                  >
                    {[
                      {
                        key: "comisarias",
                        label: "Comisarías",
                        color: "#4a90d9",
                      },
                      {
                        key: "fronterizos",
                        label: "Fronterizos",
                        color: "#27ae60",
                      },
                      { key: "garitas", label: "Garitas", color: "#3a47bd" },
                    ].map(({ key, label, color }) => (
                      <button
                        key={key}
                        onClick={() =>
                          setCapasRefVisibles((prev) => ({
                            ...prev,
                            [key]: !prev[key],
                          }))
                        }
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "5px",
                          padding: "4px 10px",
                          background: capasRefVisibles[key]
                            ? color + "22"
                            : "#fff",
                          border: `1px solid ${capasRefVisibles[key] ? color : "#ccc"}`,
                          borderRadius: "20px",
                          cursor: "pointer",
                          color: capasRefVisibles[key] ? color : "#999",
                          fontSize: "12px",
                          fontWeight: 600,
                          transition: "all 0.15s",
                        }}
                      >
                        <span style={{ fontSize: "10px" }}>
                          {capasRefVisibles[key] ? "✓" : "○"}
                        </span>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {/* ── Panel derecho: Lista de registros ── */}
              {mostrarPanelRegistros && (
                <div
                  style={{
                    flex: 1,
                    border: "1px solid #ddd",
                    borderRadius: "10px",
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    maxHeight: "600px",
                    background: "#fff",
                  }}
                >
                  <div
                    style={{
                      padding: "12px 14px 10px",
                      borderBottom: "1px solid #ddd",
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        marginBottom: "8px",
                      }}
                    >
                      <span style={{ fontSize: "14px" }}>📋</span>
                      <h3
                        style={{
                          margin: 0,
                          color: "#333",
                          fontSize: "13px",
                          fontWeight: 700,
                        }}
                      >
                        Lista de registros
                      </h3>
                      <span
                        style={{
                          marginLeft: "auto",
                          fontSize: "11px",
                          color: "#888",
                        }}
                      >
                        {registros.length} total · {excludedCountCuadro}{" "}
                        excluidos
                      </span>
                    </div>
                    <input
                      type="text"
                      placeholder="🔍 Buscar por delito, sumario, dirección..."
                      value={busquedaRegistros}
                      onChange={(e) => setBusquedaRegistros(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "7px 10px",
                        background: "#fff",
                        border: "1px solid #ddd",
                        borderRadius: "7px",
                        color: "#333",
                        fontSize: "12px",
                        boxSizing: "border-box",
                        outline: "none",
                      }}
                    />
                  </div>
                  <div
                    style={{
                      flex: 1,
                      overflowY: "auto",
                      padding: "8px 10px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    {registrosListados.map((r, idx) => {
                      const excluido = registrosExcluidosCuadro.has(r.id);
                      const estaExpandido = expandidoReg === (r.id ?? idx);
                      return (
                        <div
                          key={r.id ?? idx}
                          style={{
                            background: excluido ? "#f5f5f5" : "#f8f9fa",
                            borderRadius: "8px",
                            overflow: "hidden",
                            border: excluido
                              ? "1px solid #ddd"
                              : "1px solid #e0e0e0",
                            opacity: excluido ? 0.55 : 1,
                            transition: "all 0.15s",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "10px",
                              padding: "12px 14px",
                              minHeight: "52px",
                            }}
                          >
                            <button
                              onClick={() => toggleRegistroCuadro(r.id)}
                              title={
                                excluido
                                  ? "Incluir en cuadro"
                                  : "Excluir del cuadro"
                              }
                              style={{
                                width: "22px",
                                height: "22px",
                                borderRadius: "50%",
                                border: `2px solid ${excluido ? "#ccc" : "#4caf50"}`,
                                background: excluido
                                  ? "transparent"
                                  : "#4caf5022",
                                color: excluido ? "#ccc" : "#4caf50",
                                fontSize: "12px",
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                flexShrink: 0,
                                padding: 0,
                              }}
                            >
                              {excluido ? "○" : "✓"}
                            </button>
                            <div
                              style={{
                                flex: 1,
                                minWidth: 0,
                                cursor: "pointer",
                              }}
                              onClick={() =>
                                setExpandidoReg(
                                  estaExpandido ? null : (r.id ?? idx),
                                )
                              }
                            >
                              <div
                                style={{
                                  fontSize: "12px",
                                  color: excluido ? "#999" : "#333",
                                  fontWeight: 600,
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                }}
                              >
                                {r.delito || "Sin delito"}
                                {r.modus_operandi && (
                                  <span
                                    style={{
                                      fontWeight: 400,
                                      color: excluido ? "#ccc" : "#666",
                                      marginLeft: "6px",
                                    }}
                                  >
                                    — {r.modus_operandi.replace(/_/g, " ")}
                                  </span>
                                )}
                              </div>
                              <div
                                style={{
                                  fontSize: "11px",
                                  color: "#999",
                                  marginTop: "1px",
                                }}
                              >
                                {r.fecha ? String(r.fecha).slice(0, 10) : ""}
                                {r.comisaria && (
                                  <span style={{ marginLeft: "8px" }}>
                                    {r.comisaria}
                                  </span>
                                )}
                                {r.direccion_hecho && (
                                  <span style={{ marginLeft: "8px" }}>
                                    📍 {r.direccion_hecho}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              onClick={() =>
                                setExpandidoReg(
                                  estaExpandido ? null : (r.id ?? idx),
                                )
                              }
                              style={{
                                background: "none",
                                border: "none",
                                color: "#999",
                                cursor: "pointer",
                                fontSize: "11px",
                                flexShrink: 0,
                                padding: "0 2px",
                              }}
                            >
                              {estaExpandido ? "▲" : "▼"}
                            </button>
                          </div>
                          {estaExpandido && (
                            <div
                              style={{
                                padding: "0 10px 10px",
                                borderTop: "1px solid #eee",
                              }}
                            >
                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns:
                                    "repeat(auto-fill, minmax(140px,1fr))",
                                  gap: "5px",
                                  marginTop: "8px",
                                }}
                              >
                                {(() => {
                                  const preferred = [
                                    "delito",
                                    "delito_cometido",
                                    "modus_operandi",
                                    "sumario",
                                    "allanamiento",
                                    "fecha",
                                    "hora",
                                    "direccion_hecho",
                                    "direccion",
                                    "lugar",
                                    "detalle_lugar",
                                    "descripcion_vehiculos",
                                    "vehiculos_utilizados",
                                    "elemento_sustraido",
                                    "descripcion_elemento",
                                    "comisaria",
                                    "resuelto",
                                    "resuelto_por",
                                    "mencionado",
                                    "reseña_hecho",
                                    "relato",
                                  ];
                                  const seen = new Set();
                                  const entries = [];
                                  const humanLabel = (k) =>
                                    ({
                                      delito: "Delito",
                                      delito_cometido: "Delito",
                                      modus_operandi: "Modalidad",
                                      sumario: "Sumario",
                                      allanamiento: "Allanamiento",
                                      fecha: "Fecha",
                                      hora: "Hora",
                                      direccion_hecho: "Dirección",
                                      direccion: "Dirección",
                                      lugar: "Lugar",
                                      detalle_lugar: "Detalle Lugar",
                                      descripcion_vehiculos:
                                        "Descripción Vehículos",
                                      vehiculos_utilizados:
                                        "Vehículos utilizados",
                                      elemento_sustraido: "Elemento sustraído",
                                      descripcion_elemento:
                                        "Descripción elemento",
                                      comisaria: "Comisaría",
                                      resuelto: "Resuelto",
                                      resuelto_por: "Resuelto por",
                                      mencionado: "Mencionado",
                                      reseña_hecho: "Reseña del hecho",
                                      relato: "Relato del hecho",
                                    })[k] ||
                                    k
                                      .replace(/_/g, " ")
                                      .replace(/(^\w)/, (s) => s.toUpperCase());

                                  preferred.forEach((k) => {
                                    const v =
                                      r[k] !== undefined
                                        ? r[k]
                                        : k === "delito" && r.delito_cometido
                                          ? r.delito_cometido
                                          : undefined;
                                    if (
                                      v !== undefined &&
                                      v !== null &&
                                      String(v) !== ""
                                    ) {
                                      seen.add(k);
                                      entries.push([k, v]);
                                    }
                                  });

                                  Object.keys(r)
                                    .sort()
                                    .forEach((k) => {
                                      if (
                                        !seen.has(k) &&
                                        r[k] !== undefined &&
                                        r[k] !== null &&
                                        String(r[k]) !== ""
                                      )
                                        entries.push([k, r[k]]);
                                    });

                                  return entries.map(([k, v]) => {
                                    const label = humanLabel(k);
                                    let displayVal;
                                    if (Array.isArray(v))
                                      displayVal = v.join(", ");
                                    else if (
                                      typeof v === "object" &&
                                      v !== null
                                    ) {
                                      try {
                                        displayVal = JSON.stringify(v);
                                      } catch (e) {
                                        displayVal = String(v);
                                      }
                                    } else displayVal = v;

                                    if (
                                      k === "relato" ||
                                      k === "reseña_hecho"
                                    ) {
                                      return (
                                        <div
                                          key={k}
                                          style={{
                                            gridColumn: "1 / -1",
                                            background: "#fff",
                                            borderRadius: "6px",
                                            padding: "12px",
                                            border: "1px solid #eee",
                                          }}
                                        >
                                          <div
                                            style={{
                                              fontSize: "10px",
                                              color: "#999",
                                              textTransform: "uppercase",
                                              letterSpacing: "0.5px",
                                              marginBottom: "6px",
                                            }}
                                          >
                                            {label}
                                          </div>
                                          <div
                                            style={{
                                              fontSize: "12px",
                                              color: "#333",
                                              lineHeight: "1.6",
                                              whiteSpace: "pre-wrap",
                                            }}
                                          >
                                            {displayVal}
                                          </div>
                                        </div>
                                      );
                                    }

                                    return (
                                      <div
                                        key={k}
                                        style={{
                                          background: "#fff",
                                          borderRadius: "6px",
                                          padding: "7px 10px",
                                          border: "1px solid #eee",
                                        }}
                                      >
                                        <div
                                          style={{
                                            fontSize: "10px",
                                            color: "#999",
                                            textTransform: "uppercase",
                                            letterSpacing: "0.5px",
                                            marginBottom: "2px",
                                          }}
                                        >
                                          {label}
                                        </div>
                                        <div
                                          style={{
                                            fontSize: "12px",
                                            color: "#333",
                                          }}
                                        >
                                          {displayVal}
                                        </div>
                                      </div>
                                    );
                                  });
                                })()}
                              </div>
                              <button
                                onClick={() => toggleRegistroCuadro(r.id)}
                                style={{
                                  marginTop: "8px",
                                  width: "100%",
                                  padding: "6px",
                                  background: excluido
                                    ? "#27ae6022"
                                    : "#e5393522",
                                  border: `1px solid ${excluido ? "#27ae60" : "#e53935"}`,
                                  borderRadius: "6px",
                                  color: excluido ? "#27ae60" : "#e53935",
                                  fontSize: "12px",
                                  fontWeight: 600,
                                  cursor: "pointer",
                                }}
                              >
                                {excluido
                                  ? "✓ Incluir en cuadro de referencia"
                                  : "✗ Excluir del cuadro de referencia"}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {registrosListados.length === 0 && (
                      <p
                        style={{
                          color: "#999",
                          textAlign: "center",
                          fontSize: "12px",
                          padding: "20px",
                        }}
                      >
                        Sin resultados para la búsqueda
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
          {tab === "registros" && (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              <p style={{ color: "#666", fontSize: "12px", margin: "0 0 6px" }}>
                Click en cada fila para ver detalle completo
              </p>
              {registros.map((r, idx) => (
                <div
                  key={idx}
                  style={{
                    background: "#f8f9fa",
                    borderRadius: "10px",
                    overflow: "hidden",
                    border:
                      expandido === idx
                        ? "1px solid #1E88E5"
                        : "1px solid #ddd",
                    transition: "border 0.2s",
                  }}
                >
                  <button
                    onClick={() => setExpandido(expandido === idx ? null : idx)}
                    style={{
                      width: "100%",
                      padding: "11px 14px",
                      background: "none",
                      border: "none",
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <span
                      style={{
                        width: "8px",
                        height: "8px",
                        borderRadius: "50%",
                        background: r.tiene_errores ? "#e53935" : "#1E88E5",
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ flex: 1, color: "#333", fontSize: "13px" }}>
                      <strong>{r.delito || "Sin delito"}</strong>
                      {r.modus_operandi && (
                        <span style={{ color: "#666", marginLeft: "8px" }}>
                          — {r.modus_operandi}
                        </span>
                      )}
                    </span>
                    <span
                      style={{
                        color: "#888",
                        fontSize: "12px",
                        marginRight: "6px",
                      }}
                    >
                      {r.fecha ? String(r.fecha).slice(0, 10) : ""}
                    </span>
                    <span style={{ color: "#999", fontSize: "11px" }}>
                      {expandido === idx ? "▲" : "▼"}
                    </span>
                  </button>
                  {expandido === idx && (
                    <div
                      style={{
                        padding: "0 14px 14px",
                        borderTop: "1px solid #ddd",
                      }}
                    >
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns:
                            "repeat(auto-fill, minmax(190px,1fr))",
                          gap: "7px",
                          marginTop: "12px",
                        }}
                      >
                        {[
                          ["Delito", r.delito],
                          ["Modalidad", r.modus_operandi],
                          ["Sumario", r.sumario],
                          ["Allanamiento", r.allanamiento],
                          ["Fecha", r.fecha],
                          ["Hora", r.hora],
                          ["Dirección", r.direccion_hecho],
                          ["Lugar", r.lugar],
                          ["Detalle Lugar", r.detalle_lugar],
                          ["Resuelto", r.resuelto],
                          ["Resuelto Por", r.resuelto_por],
                          [
                            "Elem. Sustraído",
                            r.elemento_sustraido?.replace(/[{}]/g, ""),
                          ],
                          ["Comisaría", r.comisaria],
                        ]
                          .filter(([, v]) => v)
                          .map(([label, value]) => (
                            <div
                              key={label}
                              style={{
                                background: "#fff",
                                borderRadius: "6px",
                                padding: "7px 10px",
                                border: "1px solid #eee",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: "10px",
                                  color: "#999",
                                  textTransform: "uppercase",
                                  letterSpacing: "0.5px",
                                  marginBottom: "2px",
                                }}
                              >
                                {label}
                              </div>
                              <div style={{ fontSize: "12px", color: "#333" }}>
                                {value}
                              </div>
                            </div>
                          ))}
                      </div>
                      {r["reseña_hecho"] && (
                        <div
                          style={{
                            marginTop: "10px",
                            background: "#fff",
                            borderRadius: "6px",
                            padding: "12px",
                            border: "1px solid #eee",
                          }}
                        >
                          <div
                            style={{
                              fontSize: "10px",
                              color: "#999",
                              textTransform: "uppercase",
                              letterSpacing: "0.5px",
                              marginBottom: "6px",
                            }}
                          >
                            Reseña del hecho
                          </div>
                          <div
                            style={{
                              fontSize: "12px",
                              color: "#333",
                              lineHeight: "1.6",
                              whiteSpace: "pre-wrap",
                            }}
                          >
                            {r["reseña_hecho"]}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ========== MENÚ FILTROS HAMBURGUESA (estado interno → no re-renderiza el mapa al abrir/cerrar) ==========
function MenuFiltros({
  filtroRegional,
  setFiltroRegional,
  filtroComisaria,
  setFiltroComisaria,
  filtroDelito,
  setFiltroDelito,
  filtroModus,
  setFiltroModus,
  filtroElementoSustraido,
  setFiltroElementoSustraido,
  fechaDesde,
  setFechaDesde,
  fechaHasta,
  setFechaHasta,
  regionales,
  comisarias,
  delitos,
  modusOperandi,
  elementosSustraidos,
  cargarRegistros,
  loading,
  registros,
  hayFiltrosAplicados,
  panelRegistrosAbierto,
  setPanelRegistrosAbierto,
  exportarMapaAInforme,
  exportandoMapa,
  cantidadElementos,
  navigate,
  esOperadorRestringido = false,
}) {
  const [open, setOpen] = useState(false);
  const [filtroRegionalDraft, setFiltroRegionalDraft] = useState(
    filtroRegional ?? "",
  );
  const [filtroComisariaDraft, setFiltroComisariaDraft] = useState(
    filtroComisaria ?? null,
  );
  const [filtroDelitoDraft, setFiltroDelitoDraft] = useState(
    filtroDelito ?? "",
  );
  const [filtroModusDraft, setFiltroModusDraft] = useState(filtroModus ?? "");
  const [modusOperandiDraftList, setModusOperandiDraftList] = useState(() =>
    Array.isArray(modusOperandi)
      ? modusOperandi.filter((m) => m !== "#OTROS")
      : [],
  );
  const [filtroElementoSustraidoDraft, setFiltroElementoSustraidoDraft] =
    useState(filtroElementoSustraido ?? "");
  const [fechaDesdeDraft, setFechaDesdeDraft] = useState(fechaDesde || "");
  const [fechaHastaDraft, setFechaHastaDraft] = useState(fechaHasta || "");

  useEffect(() => {
    if (!open) {
      setFiltroRegionalDraft(filtroRegional ?? "");
      setFiltroComisariaDraft(filtroComisaria ?? null);
      setFiltroDelitoDraft(filtroDelito ?? "");
      setFiltroModusDraft(filtroModus ?? "");
      setModusOperandiDraftList(
        Array.isArray(modusOperandi)
          ? modusOperandi.filter((m) => m !== "#OTROS")
          : [],
      );
      setFiltroElementoSustraidoDraft(filtroElementoSustraido ?? "");
      setFechaDesdeDraft(fechaDesde || "");
      setFechaHastaDraft(fechaHasta || "");
    }
  }, [
    filtroRegional,
    filtroComisaria,
    filtroDelito,
    filtroModus,
    filtroElementoSustraido,
    fechaDesde,
    fechaHasta,
    open,
    modusOperandi,
  ]);

  useEffect(() => {
    if (!filtroDelitoDraft) {
      setModusOperandiDraftList([]);
      setFiltroModusDraft("");
      setModusDropdownOpen(false);
      return;
    }

    let cancelado = false;

    fetch(
      `http://localhost:3001/api/mapa/modus-operandi/${encodeURIComponent(filtroDelitoDraft)}`,
    )
      .then((res) => res.json())
      .then((data) => {
        if (cancelado) return;
        const modalidadesFiltradas = Array.isArray(data)
          ? data.filter((m) => m && m !== "#OTROS")
          : [];
        setModusOperandiDraftList(modalidadesFiltradas);
        if (!modalidadesFiltradas.includes(filtroModusDraft)) {
          setFiltroModusDraft("");
        }
        if (modalidadesFiltradas.length === 0) {
          setModusDropdownOpen(false);
        }
      })
      .catch((err) => {
        if (cancelado) return;
        console.error("Error cargando modus operandi (draft):", err);
        setModusOperandiDraftList([]);
        setFiltroModusDraft("");
        setModusDropdownOpen(false);
      });

    return () => {
      cancelado = true;
    };
  }, [filtroDelitoDraft]);

  const aplicarFiltrosDraft = useCallback(() => {
    if (filtroRegionalDraft !== (filtroRegional ?? ""))
      setFiltroRegional(filtroRegionalDraft);
    if ((filtroComisariaDraft ?? null) !== (filtroComisaria ?? null))
      setFiltroComisaria(filtroComisariaDraft ?? null);
    if (filtroDelitoDraft !== (filtroDelito ?? ""))
      setFiltroDelito(filtroDelitoDraft);
    if (filtroModusDraft !== (filtroModus ?? ""))
      setFiltroModus(filtroModusDraft);
    if (filtroElementoSustraidoDraft !== (filtroElementoSustraido ?? ""))
      setFiltroElementoSustraido(filtroElementoSustraidoDraft);
    if (fechaDesdeDraft !== fechaDesde) setFechaDesde(fechaDesdeDraft);
    if (fechaHastaDraft !== fechaHasta) setFechaHasta(fechaHastaDraft);
  }, [
    filtroRegionalDraft,
    filtroComisariaDraft,
    filtroDelitoDraft,
    filtroModusDraft,
    filtroElementoSustraidoDraft,
    fechaDesdeDraft,
    fechaHastaDraft,
    filtroRegional,
    filtroComisaria,
    filtroDelito,
    filtroModus,
    filtroElementoSustraido,
    fechaDesde,
    fechaHasta,
    setFiltroRegional,
    setFiltroComisaria,
    setFiltroDelito,
    setFiltroModus,
    setFiltroElementoSustraido,
    setFechaDesde,
    setFechaHasta,
  ]);

  // Comisaria multiselect (estado local al componente)
  const [comisariaDropdownOpen, setComisariaDropdownOpen] = useState(false);
  const comisariaBtnRef = useRef(null);
  const [comisariaDropdownStyle, setComisariaDropdownStyle] = useState({});

  // Dropdowns simples laterales (abren hacia la izquierda del menu)
  const [regionalDropdownOpen, setRegionalDropdownOpen] = useState(false);
  const regionalBtnRef = useRef(null);
  const [regionalDropdownStyle, setRegionalDropdownStyle] = useState({});

  const [delitoDropdownOpen, setDelitoDropdownOpen] = useState(false);
  const delitoBtnRef = useRef(null);
  const [delitoDropdownStyle, setDelitoDropdownStyle] = useState({});

  const [modusDropdownOpen, setModusDropdownOpen] = useState(false);
  const modusBtnRef = useRef(null);
  const [modusDropdownStyle, setModusDropdownStyle] = useState({});

  const [elementoDropdownOpen, setElementoDropdownOpen] = useState(false);
  const elementoBtnRef = useRef(null);
  const [elementoDropdownStyle, setElementoDropdownStyle] = useState({});

  const posicionarDropdownIzquierda = useCallback(
    (btnRef, setStyle, width = 280) => {
      if (!btnRef.current) return;
      const rect = btnRef.current.getBoundingClientRect();
      const top = Math.max(8, Math.min(rect.top, window.innerHeight - 230));
      const left = Math.max(8, rect.left - width - 10);
      setStyle({
        position: "fixed",
        top: `${top}px`,
        left: `${left}px`,
        width: `${width}px`,
        zIndex: 999999,
      });
    },
    [],
  );

  const cerrarDropdowns = useCallback(() => {
    setComisariaDropdownOpen(false);
    setRegionalDropdownOpen(false);
    setDelitoDropdownOpen(false);
    setModusDropdownOpen(false);
    setElementoDropdownOpen(false);
  }, []);

  const getBaseDelito = useCallback((d = "") => {
    if (!d) return d;
    const m = String(d).match(/^\d+-(.+)$/);
    return m ? m[1] : d;
  }, []);

  const cerrar = () => {
    setOpen(false);
    cerrarDropdowns();
  };

  const comisariasOrdenadas = useMemo(() => {
    const normalizar = (txt = "") =>
      txt.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const extraerNumeroCapital = (nombre = "") => {
      const match = normalizar(nombre)
        .toUpperCase()
        .match(/^COMISARIA\s+(\d+)(?:A)?$/);
      return match ? Number(match[1]) : null;
    };

    return [...comisarias].sort((a, b) => {
      const numA = extraerNumeroCapital(a.nombre);
      const numB = extraerNumeroCapital(b.nombre);

      if (numA !== null && numB !== null) return numA - numB;
      if (numA !== null) return -1;
      if (numB !== null) return 1;

      return (a.nombre || "").localeCompare(b.nombre || "", "es", {
        numeric: true,
        sensitivity: "base",
      });
    });
  }, [comisarias]);

  const textoRegionalSeleccionada = useMemo(() => {
    if (!filtroRegionalDraft) return "Seleccione regional...";
    if (filtroRegionalDraft === "todas") return "Todas las regionales";
    const encontrada = regionales.find(
      (r) => String(r.id_regional) === String(filtroRegionalDraft),
    );
    return encontrada?.nombre_regional || `Regional ${filtroRegionalDraft}`;
  }, [filtroRegionalDraft, regionales]);

  const filtrosActivos = [
    filtroRegional && filtroRegional !== "",
    filtroComisaria !== null && filtroComisaria.length > 0,
    filtroDelito !== "",
    filtroModus !== "",
    filtroElementoSustraido !== "",
    fechaDesde !== "" && fechaDesde !== "2025-01-01",
    fechaHasta !== "" && fechaHasta !== "2025-12-31",
  ].filter(Boolean).length;

  const inputStyle = {
    width: "100%",
    padding: "6px 8px",
    background: "#161616",
    border: "1px solid #404040",
    borderRadius: "5px",
    color: "#ddd",
    fontSize: "12px",
    boxSizing: "border-box",
  };
  const labelStyle = {
    fontSize: "10px",
    color: "#666",
    textTransform: "uppercase",
    letterSpacing: "0.7px",
    fontWeight: 700,
    marginBottom: "4px",
    display: "block",
  };

  return (
    <div style={{ position: "relative" }}>
      <button
        onClick={() => {
          if (open) cerrar();
          else setOpen(true);
        }}
        title="Filtros de búsqueda"
        style={{
          padding: "7px 13px",
          background: open
            ? "#4a90d9"
            : filtrosActivos > 0
              ? "#1a3a5c"
              : "#2a2a2a",
          color: "#fff",
          border: `1px solid ${filtrosActivos > 0 ? "#4a90d9" : "#555"}`,
          borderRadius: "8px",
          cursor: "pointer",
          fontSize: "15px",
          display: "flex",
          alignItems: "center",
          gap: "7px",
          transition: "background 0.2s",
          whiteSpace: "nowrap",
        }}
      >
        <span>🔍</span>
        <span style={{ fontSize: "13px", fontWeight: 600 }}>Filtros</span>
        {filtrosActivos > 0 && (
          <span
            style={{
              background: "#4a90d9",
              color: "#fff",
              borderRadius: "10px",
              padding: "0 6px",
              fontSize: "11px",
              fontWeight: "bold",
              minWidth: "18px",
              textAlign: "center",
            }}
          >
            {filtrosActivos}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            style={{ position: "fixed", inset: 0, zIndex: 999 }}
            onClick={cerrar}
          />
          <div
            style={{
              position: "absolute",
              top: "calc(100% + 6px)",
              right: 0,
              zIndex: 1000,
              background: "#1e1e1e",
              border: "1px solid #404040",
              borderRadius: "10px",
              boxShadow: "0 8px 28px rgba(0,0,0,0.6)",
              width: "280px",
              overflow: "hidden",
            }}
          >
            {/* PERIODO */}
            <div style={{ padding: "10px 14px" }}>
              <label style={labelStyle}>Periodo</label>
              <div style={{ display: "flex", gap: "8px" }}>
                <div style={{ flex: 1 }}>
                  <label style={labelStyle}>Desde</label>
                  <input
                    type="date"
                    value={fechaDesdeDraft}
                    onChange={(e) => setFechaDesdeDraft(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={labelStyle}>Hasta</label>
                  <input
                    type="date"
                    value={fechaHastaDraft}
                    onChange={(e) => setFechaHastaDraft(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>
            <div style={{ height: "1px", background: "#333" }} />

            {/* REGIONAL — oculto para operadores restringidos */}
            {!esOperadorRestringido && (
              <div style={{ padding: "12px 14px 10px" }}>
                <label style={labelStyle}>Regional</label>
                <div
                  ref={regionalBtnRef}
                  onClick={() => {
                    if (!regionalDropdownOpen) {
                      posicionarDropdownIzquierda(
                        regionalBtnRef,
                        setRegionalDropdownStyle,
                      );
                      setComisariaDropdownOpen(false);
                      setDelitoDropdownOpen(false);
                      setModusDropdownOpen(false);
                      setElementoDropdownOpen(false);
                    }
                    setRegionalDropdownOpen((v) => !v);
                  }}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    ...inputStyle,
                    cursor: "pointer",
                  }}
                >
                  <span>{textoRegionalSeleccionada}</span>
                  <span style={{ fontSize: "10px", color: "#888" }}>
                    {regionalDropdownOpen ? "▲" : "▼"}
                  </span>
                </div>
                {regionalDropdownOpen &&
                  ReactDOM.createPortal(
                    <div
                      style={{
                        ...regionalDropdownStyle,
                        background: "#1e1e1e",
                        border: "1px solid #404040",
                        borderRadius: "6px",
                        boxShadow: "0 6px 20px rgba(0,0,0,0.7)",
                        maxHeight: "260px",
                        overflowY: "auto",
                      }}
                      onClick={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      <div
                        style={{
                          padding: "8px 10px",
                          cursor: "pointer",
                          color: !filtroRegionalDraft ? "#fff" : "#bbb",
                          background: !filtroRegionalDraft
                            ? "#2a3f55"
                            : "transparent",
                          fontSize: "12px",
                        }}
                        onClick={() => {
                          setFiltroRegionalDraft("");
                          setFiltroComisariaDraft(null);
                          setRegionalDropdownOpen(false);
                        }}
                      >
                        Seleccione regional...
                      </div>
                      <div
                        style={{
                          padding: "8px 10px",
                          cursor: "pointer",
                          color:
                            filtroRegionalDraft === "todas" ? "#fff" : "#bbb",
                          background:
                            filtroRegionalDraft === "todas"
                              ? "#2a3f55"
                              : "transparent",
                          fontSize: "12px",
                        }}
                        onClick={() => {
                          const v = "todas";
                          setFiltroRegionalDraft(v);
                          setFiltroComisariaDraft(null);
                          setFiltroDelitoDraft("");
                          setFiltroModusDraft("");
                          setRegionalDropdownOpen(false);
                        }}
                      >
                        Todas las regionales
                      </div>
                      {regionales.map((r) => (
                        <div
                          key={r.id_regional}
                          style={{
                            padding: "8px 10px",
                            cursor: "pointer",
                            color:
                              String(filtroRegionalDraft) ===
                              String(r.id_regional)
                                ? "#fff"
                                : "#bbb",
                            background:
                              String(filtroRegionalDraft) ===
                              String(r.id_regional)
                                ? "#2a3f55"
                                : "transparent",
                            fontSize: "12px",
                          }}
                          onClick={() => {
                            const v = String(r.id_regional);
                            setFiltroRegionalDraft(v);
                            setFiltroComisariaDraft(null);
                            setRegionalDropdownOpen(false);
                          }}
                        >
                          {r.nombre_regional}
                        </div>
                      ))}
                    </div>,
                    document.body,
                  )}
              </div>
            )}
            {!esOperadorRestringido && (
              <div style={{ height: "1px", background: "#333" }} />
            )}

            {/* COMISARÍA */}
            <div style={{ padding: "10px 14px" }}>
              <label style={labelStyle}>Comisaría</label>
              <div
                ref={comisariaBtnRef}
                onClick={() => {
                  if (!comisariaDropdownOpen) {
                    posicionarDropdownIzquierda(
                      comisariaBtnRef,
                      setComisariaDropdownStyle,
                      300,
                    );
                    setRegionalDropdownOpen(false);
                    setDelitoDropdownOpen(false);
                    setModusDropdownOpen(false);
                    setElementoDropdownOpen(false);
                  }
                  setComisariaDropdownOpen((v) => !v);
                }}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  ...inputStyle,
                  cursor: "pointer",
                }}
              >
                <span>
                  {filtroComisariaDraft === null
                    ? "Todas"
                    : filtroComisariaDraft.length === 0
                      ? "Ninguna"
                      : `${filtroComisariaDraft.length} seleccionada${filtroComisariaDraft.length !== 1 ? "s" : ""}`}
                </span>
                <span style={{ fontSize: "10px", color: "#888" }}>
                  {comisariaDropdownOpen ? "▲" : "▼"}
                </span>
              </div>
              {comisariaDropdownOpen &&
                ReactDOM.createPortal(
                  <div
                    style={{
                      ...comisariaDropdownStyle,
                      background: "#1e1e1e",
                      border: "1px solid #404040",
                      borderRadius: "6px",
                      boxShadow: "0 6px 20px rgba(0,0,0,0.7)",
                      maxHeight: "220px",
                      overflowY: "auto",
                    }}
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    {/* Botón seleccionar / deseleccionar todos */}
                    <div
                      style={{
                        position: "sticky",
                        top: 0,
                        background: "#161616",
                        padding: "6px 8px",
                        borderBottom: "1px solid #333",
                        display: "flex",
                        gap: "4px",
                      }}
                    >
                      {!esOperadorRestringido && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setFiltroComisariaDraft(null);
                          }}
                          style={{
                            flex: 1,
                            padding: "4px",
                            background: "#2d6a2d",
                            border: "none",
                            color: "#fff",
                            borderRadius: "4px",
                            cursor: "pointer",
                            fontSize: "11px",
                          }}
                        >
                          ✓ Todas
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setFiltroComisariaDraft([]);
                        }}
                        style={{
                          flex: 1,
                          padding: "4px",
                          background: "#4a2a2a",
                          border: "none",
                          color: "#fff",
                          borderRadius: "4px",
                          cursor: "pointer",
                          fontSize: "11px",
                        }}
                      >
                        ✗ Ninguna
                      </button>
                    </div>
                    {comisariasOrdenadas.map((c) => (
                      <div
                        key={c.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          padding: "7px 10px",
                          cursor: "pointer",
                          fontSize: "12px",
                          color: "#ddd",
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background = "#252525")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background = "transparent")
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          const id = c.id;
                          setFiltroComisariaDraft((prev) => {
                            const arr = prev ?? [];
                            return arr.includes(id)
                              ? arr.filter((p) => p !== id)
                              : [...arr, id];
                          });
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={(filtroComisariaDraft ?? []).includes(c.id)}
                          readOnly
                          style={{
                            accentColor: "#4a90d9",
                            flexShrink: 0,
                            pointerEvents: "none",
                          }}
                        />
                        {c.nombre}
                      </div>
                    ))}
                  </div>,
                  document.body,
                )}
            </div>
            <div style={{ height: "1px", background: "#333" }} />

            {/* DELITO */}
            <div style={{ padding: "10px 14px" }}>
              <label style={labelStyle}>Delito</label>
              <div
                ref={delitoBtnRef}
                onClick={() => {
                  if (!delitoDropdownOpen) {
                    posicionarDropdownIzquierda(
                      delitoBtnRef,
                      setDelitoDropdownStyle,
                    );
                    setComisariaDropdownOpen(false);
                    setRegionalDropdownOpen(false);
                    setModusDropdownOpen(false);
                    setElementoDropdownOpen(false);
                  }
                  setDelitoDropdownOpen((v) => !v);
                }}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  ...inputStyle,
                  cursor: "pointer",
                }}
              >
                <span>{filtroDelitoDraft || "Todos"}</span>
                <span style={{ fontSize: "10px", color: "#888" }}>
                  {delitoDropdownOpen ? "▲" : "▼"}
                </span>
              </div>
              {delitoDropdownOpen &&
                ReactDOM.createPortal(
                  <div
                    style={{
                      ...delitoDropdownStyle,
                      background: "#1e1e1e",
                      border: "1px solid #404040",
                      borderRadius: "6px",
                      boxShadow: "0 6px 20px rgba(0,0,0,0.7)",
                      maxHeight: "260px",
                      overflowY: "auto",
                    }}
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <div
                      style={{
                        padding: "8px 10px",
                        cursor: "pointer",
                        color: !filtroDelitoDraft ? "#fff" : "#bbb",
                        background: !filtroDelitoDraft
                          ? "#2a3f55"
                          : "transparent",
                        fontSize: "12px",
                      }}
                      onClick={() => {
                        setFiltroDelitoDraft("");
                        setFiltroModusDraft("");
                        setModusDropdownOpen(false);
                        setDelitoDropdownOpen(false);
                      }}
                    >
                      Todos
                    </div>
                    {delitos.map((d, i) => (
                      <div
                        key={`${d}-${i}`}
                        style={{
                          padding: "8px 10px",
                          cursor: "pointer",
                          color:
                            filtroDelitoDraft === getBaseDelito(d)
                              ? "#fff"
                              : "#bbb",
                          background:
                            filtroDelitoDraft === getBaseDelito(d)
                              ? "#2a3f55"
                              : "transparent",
                          fontSize: "12px",
                        }}
                        onClick={() => {
                          setFiltroDelitoDraft(getBaseDelito(d));
                          setFiltroModusDraft("");
                          setModusDropdownOpen(false);
                          setDelitoDropdownOpen(false);
                        }}
                      >
                        {d}
                      </div>
                    ))}
                  </div>,
                  document.body,
                )}
            </div>
            <div style={{ height: "1px", background: "#333" }} />

            {/* MODALIDAD */}
            {filtroDelitoDraft && (
              <>
                <div style={{ padding: "10px 14px" }}>
                  <label style={labelStyle}>Modalidad</label>
                  <div
                    ref={modusBtnRef}
                    onClick={() => {
                      if (!modusDropdownOpen) {
                        posicionarDropdownIzquierda(
                          modusBtnRef,
                          setModusDropdownStyle,
                        );
                        setComisariaDropdownOpen(false);
                        setRegionalDropdownOpen(false);
                        setDelitoDropdownOpen(false);
                        setElementoDropdownOpen(false);
                      }
                      setModusDropdownOpen((v) => !v);
                    }}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      ...inputStyle,
                      cursor: "pointer",
                    }}
                  >
                    <span>{filtroModusDraft || "Todas"}</span>
                    <span style={{ fontSize: "10px", color: "#888" }}>
                      {modusDropdownOpen ? "▲" : "▼"}
                    </span>
                  </div>
                  {modusDropdownOpen &&
                    ReactDOM.createPortal(
                      <div
                        style={{
                          ...modusDropdownStyle,
                          background: "#1e1e1e",
                          border: "1px solid #404040",
                          borderRadius: "6px",
                          boxShadow: "0 6px 20px rgba(0,0,0,0.7)",
                          maxHeight: "260px",
                          overflowY: "auto",
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        <div
                          style={{
                            padding: "8px 10px",
                            cursor: "pointer",
                            color: !filtroModusDraft ? "#fff" : "#bbb",
                            background: !filtroModusDraft
                              ? "#2a3f55"
                              : "transparent",
                            fontSize: "12px",
                          }}
                          onClick={() => {
                            setFiltroModusDraft("");
                            setModusDropdownOpen(false);
                          }}
                        >
                          Todas
                        </div>
                        {modusOperandiDraftList.map((m, i) => (
                          <div
                            key={`${m}-${i}`}
                            style={{
                              padding: "8px 10px",
                              cursor: "pointer",
                              color: filtroModusDraft === m ? "#fff" : "#bbb",
                              background:
                                filtroModusDraft === m
                                  ? "#2a3f55"
                                  : "transparent",
                              fontSize: "12px",
                            }}
                            onClick={() => {
                              setFiltroModusDraft(m);
                              setModusDropdownOpen(false);
                            }}
                          >
                            {m}
                          </div>
                        ))}
                      </div>,
                      document.body,
                    )}
                </div>
                <div style={{ height: "1px", background: "#333" }} />
              </>
            )}

            {/* ELEMENTO SUSTRAÍDO */}
            <div style={{ padding: "10px 14px" }}>
              <label style={labelStyle}>Elemento Sustraído</label>
              <div
                ref={elementoBtnRef}
                onClick={() => {
                  if (!elementoDropdownOpen) {
                    posicionarDropdownIzquierda(
                      elementoBtnRef,
                      setElementoDropdownStyle,
                    );
                    setComisariaDropdownOpen(false);
                    setRegionalDropdownOpen(false);
                    setDelitoDropdownOpen(false);
                    setModusDropdownOpen(false);
                  }
                  setElementoDropdownOpen((v) => !v);
                }}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  ...inputStyle,
                  cursor: "pointer",
                }}
              >
                <span>{filtroElementoSustraidoDraft || "Todos"}</span>
                <span style={{ fontSize: "10px", color: "#888" }}>
                  {elementoDropdownOpen ? "▲" : "▼"}
                </span>
              </div>
              {elementoDropdownOpen &&
                ReactDOM.createPortal(
                  <div
                    style={{
                      ...elementoDropdownStyle,
                      background: "#1e1e1e",
                      border: "1px solid #404040",
                      borderRadius: "6px",
                      boxShadow: "0 6px 20px rgba(0,0,0,0.7)",
                      maxHeight: "260px",
                      overflowY: "auto",
                    }}
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <div
                      style={{
                        padding: "8px 10px",
                        cursor: "pointer",
                        color: !filtroElementoSustraidoDraft ? "#fff" : "#bbb",
                        background: !filtroElementoSustraidoDraft
                          ? "#2a3f55"
                          : "transparent",
                        fontSize: "12px",
                      }}
                      onClick={() => {
                        setFiltroElementoSustraidoDraft("");
                        setElementoDropdownOpen(false);
                      }}
                    >
                      Todos
                    </div>
                    {elementosSustraidos.map((el, i) => (
                      <div
                        key={`${el}-${i}`}
                        style={{
                          padding: "8px 10px",
                          cursor: "pointer",
                          color:
                            filtroElementoSustraidoDraft === el
                              ? "#fff"
                              : "#bbb",
                          background:
                            filtroElementoSustraidoDraft === el
                              ? "#2a3f55"
                              : "transparent",
                          fontSize: "12px",
                        }}
                        onClick={() => {
                          setFiltroElementoSustraidoDraft(el);
                          setElementoDropdownOpen(false);
                        }}
                      >
                        {el}
                      </div>
                    ))}
                  </div>,
                  document.body,
                )}
            </div>
            <div style={{ height: "1px", background: "#333" }} />

            {/* ACCIONES */}
            <div
              style={{
                padding: "10px 14px",
                display: "flex",
                flexDirection: "column",
                gap: "7px",
              }}
            >
              <button
                onClick={() => {
                  const filtrosAplicados = {
                    filtroRegional: filtroRegionalDraft,
                    filtroComisaria: filtroComisariaDraft,
                    filtroDelito: filtroDelitoDraft,
                    filtroModus: filtroModusDraft,
                    filtroElementoSustraido: filtroElementoSustraidoDraft,
                    fechaDesde: fechaDesdeDraft,
                    fechaHasta: fechaHastaDraft,
                  };
                  aplicarFiltrosDraft();
                  cargarRegistros(filtrosAplicados);
                  cerrar();
                }}
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "9px",
                  background: loading ? "#3a3a3a" : "#2d6a2d",
                  border: "none",
                  color: "#fff",
                  borderRadius: "6px",
                  cursor: loading ? "not-allowed" : "pointer",
                  fontSize: "13px",
                  fontWeight: "bold",
                  opacity: loading ? 0.7 : 1,
                }}
              >
                {loading ? "⏳ Cargando..." : "🔍 Buscar"}
              </button>

              {registros.features.length > 0 && (
                <button
                  onClick={() => {
                    setPanelRegistrosAbierto(!panelRegistrosAbierto);
                    cerrar();
                  }}
                  style={{
                    width: "100%",
                    padding: "8px",
                    background: panelRegistrosAbierto ? "#1a3a5c" : "#252525",
                    border: `1px solid ${panelRegistrosAbierto ? "#4a90d9" : "#444"}`,
                    color: panelRegistrosAbierto ? "#7fb3d3" : "#ddd",
                    borderRadius: "6px",
                    cursor: "pointer",
                    fontSize: "12px",
                  }}
                >
                  📋 Ver Registros ({registros.features.length})
                </button>
              )}

              {/* <button
                                onClick={() => { exportarMapaAInforme(); cerrar(); }}
                                disabled={registros.features.length === 0 || exportandoMapa}
                                style={{ width: '100%', padding: '8px', background: (registros.features.length === 0 || exportandoMapa) ? '#3a3a3a' : '#1a4a3a', border: 'none', color: (registros.features.length === 0 || exportandoMapa) ? '#666' : '#ddd', borderRadius: '6px', cursor: (registros.features.length === 0 || exportandoMapa) ? 'not-allowed' : 'pointer', fontSize: '12px' }}
                            >
                                {exportandoMapa ? '⏳ Capturando...' : '📄 Exportar al Informe'}
                            </button> */}

              {cantidadElementos > 0 && (
                <button
                  onClick={() => {
                    navigate("/informe");
                    cerrar();
                  }}
                  style={{
                    width: "100%",
                    padding: "8px",
                    background: "#2a1a4a",
                    border: "1px solid #6a4a9a",
                    color: "#b39ddb",
                    borderRadius: "6px",
                    cursor: "pointer",
                    fontSize: "12px",
                  }}
                >
                  📋 Ver Informe ({cantidadElementos})
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ========== MODAL CUADRO DE REFERENCIA GENERAL ==========
function ModalCuadroReferenciaGeneral({
  registros,
  onCerrar,
  filtroComisaria,
  mostrarIconosComisarias,
  numComisarias,
  numFronterizos,
  mostrarTrailersGaritas,
  numTrailers,
  numGaritas,
  registrosExcluidos,
  onToggleRegistro,
}) {
  const [visible, setVisible] = useState(false);
  const [mostrarPanelRegistros, setMostrarPanelRegistros] = useState(false);
  const [busquedaRegistros, setBusquedaRegistros] = useState("");
  const [expandidoReg, setExpandidoReg] = useState(null);
  const [capasRefVisibles, setCapasRefVisibles] = useState({
    comisarias: true,
    fronterizos: true,
    garitas: true,
  });
  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);
  const cerrar = () => {
    setVisible(false);
    setTimeout(onCerrar, 300);
  };
  const toggleCapa = (key) =>
    setCapasRefVisibles((prev) => ({ ...prev, [key]: !prev[key] }));

  // Registros activos (no excluidos del cuadro)
  const registrosActivos = useMemo(
    () => registros.filter((r) => !registrosExcluidos?.has(r.id)),
    [registros, registrosExcluidos],
  );

  const estadisticasCuadro = useMemo(() => {
    const getNombre = (delito) => {
      if (!delito) return "";
      const m = delito.match(/^\d+-(.+)$/);
      return m ? m[1] : delito;
    };
    const categorias = {
      HURTOS: { modalidades: new Map() },
      ROBOS: { modalidades: new Map() },
      ROBOS_AGRAVADOS: { modalidades: new Map() },
      TENTATIVAS_HURTO: { modalidades: new Map() },
      TENTATIVAS_ROBO: { modalidades: new Map() },
      TENTATIVAS_ROBO_AGRAVADO: { modalidades: new Map() },
    };
    let totalGeneral = 0,
      esclarecidosSi = 0,
      esclarecidosParcialmente = 0,
      faltanDatos = 0;
    registrosActivos.forEach((r) => {
      const delito = getNombre(r.delito);
      const modus = r.modus_operandi || "SIN ESPECIFICAR";
      let cat = null;
      if (delito.includes("TENTATIVA") && delito.includes("ROBO_AGRAVADO"))
        cat = "TENTATIVAS_ROBO_AGRAVADO";
      else if (delito.includes("TENTATIVA") && delito.includes("ROBO"))
        cat = "TENTATIVAS_ROBO";
      else if (delito.includes("TENTATIVA") && delito.includes("HURTO"))
        cat = "TENTATIVAS_HURTO";
      else if (delito.includes("ROBO_AGRAVADO")) cat = "ROBOS_AGRAVADOS";
      else if (delito.includes("ROBO")) cat = "ROBOS";
      else if (delito.includes("HURTO")) cat = "HURTOS";
      if (!cat) return;
      categorias[cat].modalidades.set(
        modus,
        (categorias[cat].modalidades.get(modus) || 0) + 1,
      );
      if (r.resuelto === "SI") esclarecidosSi++;
      else if (r.resuelto === "PARCIALMENTE") esclarecidosParcialmente++;
      if (
        r.resuelto_por &&
        (r.resuelto_por.includes("FALTAN_DATOS") ||
          r.resuelto_por.includes("09-FALTAN_DATOS"))
      )
        faltanDatos++;
    });
    const catConfig = [
      ["HURTOS", "HURTOS", "HURTO", false],
      ["ROBOS", "ROBOS", "ROBO", false],
      ["ROBOS_AGRAVADOS", "ROBOS AGRAVADOS", "ROBO_AGRAVADO", false],
      ["TENTATIVAS_HURTO", "TENTATIVAS DE HURTO", "HURTO", true],
      ["TENTATIVAS_ROBO", "TENTATIVAS DE ROBO", "ROBO", true],
      [
        "TENTATIVAS_ROBO_AGRAVADO",
        "TENTATIVAS DE ROBO AGRAVADO",
        "ROBO_AGRAVADO",
        true,
      ],
    ];
    const grupos = [];
    catConfig.forEach(([catKey, nombre, configKey, esTentativa]) => {
      const cat = categorias[catKey];
      if (cat.modalidades.size === 0) return;
      const config = DELITOS_CONFIG[configKey];
      let subtotal = 0;
      const modalidades = [];
      cat.modalidades.forEach((cantidad, modus) => {
        modalidades.push({
          label: modus.replace(/_/g, " "),
          cantidad,
          color: config?.modalidades[modus] || "#666",
          forma: config?.forma || "circle",
          esTentativa,
        });
        subtotal += cantidad;
        totalGeneral += cantidad;
      });
      grupos.push({ tipo: "grupo", nombre, modalidades, subtotal });
    });
    if (esclarecidosSi > 0)
      grupos.push({
        tipo: "esclarecido",
        tipoEsclarecido: "SI",
        color: "#4CAF50",
        cantidad: esclarecidosSi,
      });
    if (esclarecidosParcialmente > 0)
      grupos.push({
        tipo: "esclarecido",
        tipoEsclarecido: "PARCIALMENTE",
        color: "#FFA726",
        cantidad: esclarecidosParcialmente,
      });
    if (faltanDatos > 0)
      grupos.push({
        tipo: "esclarecido",
        tipoEsclarecido: "FALTAN DATOS",
        color: "#2196F3",
        cantidad: faltanDatos,
      });
    return {
      grupos,
      totalGeneral,
      totalEsclarecidos: esclarecidosSi + esclarecidosParcialmente,
    };
  }, [registrosActivos]);

  // Lista de registros con búsqueda
  const registrosListados = useMemo(() => {
    if (!busquedaRegistros.trim()) return registros;
    const q = busquedaRegistros.toLowerCase();
    return registros.filter(
      (r) =>
        (r.delito || "").toLowerCase().includes(q) ||
        (r.modus_operandi || "").toLowerCase().includes(q) ||
        (r.sumario || "").toLowerCase().includes(q) ||
        (r.allanamiento || "").toLowerCase().includes(q) ||
        (r.direccion_hecho || "").toLowerCase().includes(q) ||
        (r.comisaria || "").toLowerCase().includes(q),
    );
  }, [registros, busquedaRegistros]);

  const apiBase = "http://localhost:3001";
  const excludedCount = registrosExcluidos?.size || 0;

  return ReactDOM.createPortal(
    <div
      onClick={cerrar}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.75)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        backdropFilter: "blur(3px)",
        opacity: visible ? 1 : 0,
        transition: "opacity 0.3s ease",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#1a1a1a",
          borderRadius: "16px",
          width: mostrarPanelRegistros ? "96%" : "92%",
          maxWidth: mostrarPanelRegistros ? "980px" : "500px",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: mostrarPanelRegistros ? "row" : "column",
          boxShadow: "0 25px 60px rgba(0,0,0,0.7)",
          transform: visible ? "translateY(0)" : "translateY(40px)",
          transition: "all 0.35s cubic-bezier(0.34,1.4,0.64,1)",
          overflow: "hidden",
        }}
      >
        {/* ── PANEL IZQUIERDO: Cuadro de referencia ── */}
        <div
          style={{
            flex: mostrarPanelRegistros ? "0 0 440px" : "unset",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            minWidth: 0,
          }}
        >
          <div
            style={{
              padding: "16px 20px 12px",
              borderBottom: "1px solid #333",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: "20px" }}>🏅</span>
            <div style={{ flex: 1 }}>
              <h2
                style={{
                  margin: 0,
                  color: "#d4af37",
                  fontSize: "16px",
                  fontWeight: 700,
                }}
              >
                Cuadro de Referencia
              </h2>
              <p style={{ margin: 0, color: "#888", fontSize: "11px" }}>
                {registrosActivos.length} registros
                {excludedCount > 0 && (
                  <span style={{ color: "#e57373", marginLeft: "6px" }}>
                    ({excludedCount} excluido{excludedCount !== 1 ? "s" : ""})
                  </span>
                )}
              </p>
            </div>
            <button
              onClick={() => setMostrarPanelRegistros((p) => !p)}
              title="Ver lista de registros"
              style={{
                background: mostrarPanelRegistros ? "#1E88E5" : "#2a2a2a",
                border: `1px solid ${mostrarPanelRegistros ? "#1E88E5" : "#444"}`,
                color: "#fff",
                padding: "5px 10px",
                borderRadius: "7px",
                cursor: "pointer",
                fontSize: "12px",
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: "5px",
                whiteSpace: "nowrap",
              }}
            >
              📋 {mostrarPanelRegistros ? "Ocultar lista" : "Ver registros"}
            </button>
            <button
              onClick={cerrar}
              style={{
                background: "#333",
                border: "none",
                color: "#aaa",
                width: "30px",
                height: "30px",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "15px",
                lineHeight: 1,
                flexShrink: 0,
              }}
            >
              ✕
            </button>
          </div>
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "20px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <p style={{ color: "#888", fontSize: "12px", margin: 0 }}>
              📷 Tomá captura para el informe
            </p>
            <div
              style={{
                background: "#fff",
                border: "2px solid #d4af37",
                borderRadius: "10px",
                padding: "6px 8px",
                width: "100%",
                fontFamily: "Arial, sans-serif",
                color: "#1a1a1a",
                fontSize: "11px",
                lineHeight: 1.05,
              }}
            >
              <h4
                style={{
                  margin: "0 0 6px 0",
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#1a1a1a",
                  borderBottom: "2px solid #d4af37",
                  paddingBottom: "4px",
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                  textAlign: "center",
                }}
              >
                📊 CUADRO DE REFERENCIA
              </h4>
              {estadisticasCuadro.grupos
                .filter((g) => g.tipo === "grupo")
                .map((grupo, gIdx) => (
                  <div key={gIdx} style={{ marginBottom: "6px" }}>
                    <div
                      style={{
                        fontWeight: "bold",
                        fontSize: "11px",
                        padding: "3px 6px",
                        marginBottom: "1px",
                        color: "#1a1a1a",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                        background: "#f5e6c8",
                        borderLeft: "4px solid #d4af37",
                        borderRadius: "3px",
                      }}
                    >
                      {grupo.nombre}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column" }}>
                      {grupo.modalidades.map((m, mIdx) => (
                        <div
                          key={mIdx}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            padding: "2px 6px",
                            background: mIdx % 2 === 0 ? "#fffce8" : "#fff8d6",
                          }}
                        >
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            xmlns="http://www.w3.org/2000/svg"
                            style={{ flexShrink: 0 }}
                          >
                            {m.esTentativa && (
                              <rect
                                x="2"
                                y="2"
                                width="20"
                                height="20"
                                fill="none"
                                stroke="#555"
                                strokeWidth="2"
                              />
                            )}
                            {m.forma === "circle" && (
                              <circle
                                cx="12"
                                cy="12"
                                r="8"
                                fill={m.color}
                                stroke="#fff"
                                strokeWidth="1"
                              />
                            )}
                            {m.forma === "triangle" && (
                              <path
                                d="M12 3 L22 21 L2 21 Z"
                                fill={m.color}
                                stroke="#fff"
                                strokeWidth="1"
                              />
                            )}
                            {m.forma === "square" && (
                              <rect
                                x="4"
                                y="4"
                                width="16"
                                height="16"
                                fill={m.color}
                                stroke="#fff"
                                strokeWidth="1"
                              />
                            )}
                          </svg>
                          <span
                            style={{ flex: 1, color: "#222", fontSize: "11px" }}
                          >
                            {m.label}
                          </span>
                          <span
                            style={{
                              fontWeight: "bold",
                              color: "#1a1a1a",
                              fontSize: "12px",
                              minWidth: "24px",
                              textAlign: "right",
                            }}
                          >
                            {m.cantidad}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "11px",
                        fontWeight: "bold",
                        padding: "3px 6px",
                        background: "#f0d090",
                        borderRadius: "0 0 3px 3px",
                        color: "#1a1a1a",
                      }}
                    >
                      <span>{grupo.nombre}:</span>
                      <span>{grupo.subtotal}</span>
                    </div>
                  </div>
                ))}
              {estadisticasCuadro.totalGeneral > 0 && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "13px",
                    fontWeight: "bold",
                    padding: "6px 8px 4px",
                    borderTop: "2px solid #d4af37",
                    color: "#1a1a1a",
                    marginTop: "4px",
                  }}
                >
                  <span>TOTAL:</span>
                  <span>{estadisticasCuadro.totalGeneral}</span>
                </div>
              )}
              {estadisticasCuadro.grupos.some(
                (g) => g.tipo === "esclarecido",
              ) && (
                <div
                  style={{
                    marginTop: "8px",
                    paddingTop: "6px",
                    borderTop: "2px solid #d4af37",
                  }}
                >
                  <div
                    style={{
                      fontWeight: "bold",
                      fontSize: "11px",
                      padding: "3px 6px",
                      marginBottom: "1px",
                      color: "#1a1a1a",
                      textTransform: "uppercase",
                      background: "#f5e6c8",
                      borderLeft: "4px solid #d4af37",
                      borderRadius: "3px",
                    }}
                  >
                    ✓ Esclarecidos
                  </div>
                  {estadisticasCuadro.grupos
                    .filter((g) => g.tipo === "esclarecido")
                    .map((g, i) => (
                      <div
                        key={i}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "2px 6px",
                          background: i % 2 === 0 ? "#fffce8" : "#fff8d6",
                        }}
                      >
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          style={{ flexShrink: 0 }}
                        >
                          <circle
                            cx="12"
                            cy="12"
                            r="9"
                            fill="none"
                            stroke={g.color}
                            strokeWidth="2"
                          />
                        </svg>
                        <span
                          style={{ flex: 1, fontSize: "11px", color: "#222" }}
                        >
                          {g.tipoEsclarecido}:
                        </span>
                        <span
                          style={{
                            fontWeight: "bold",
                            fontSize: "12px",
                            color: "#1a1a1a",
                            minWidth: "24px",
                            textAlign: "right",
                          }}
                        >
                          {g.cantidad}
                        </span>
                      </div>
                    ))}
                </div>
              )}
              {estadisticasCuadro.totalGeneral === 0 && (
                <p
                  style={{
                    color: "#999",
                    textAlign: "center",
                    fontSize: "12px",
                    margin: "16px 0",
                  }}
                >
                  Sin registros clasificados para mostrar
                </p>
              )}
              {/* ── Referencias de Capas ── */}
              <div
                style={{
                  marginTop: "14px",
                  paddingTop: "10px",
                  borderTop: "2px solid #d4af37",
                }}
              >
                <div
                  style={{
                    fontWeight: "bold",
                    fontSize: "12px",
                    padding: "5px 10px",
                    marginBottom: "6px",
                    color: "#1a1a1a",
                    textTransform: "uppercase",
                    background: "#f5e6c8",
                    borderLeft: "4px solid #d4af37",
                    borderRadius: "3px",
                  }}
                >
                  Referencias de Capas
                </div>
                {/* Comisarías */}
                {capasRefVisibles.comisarias && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "9px",
                      padding: "5px 10px",
                      background: "#fffce8",
                    }}
                  >
                    <img
                      src={`${apiBase}/public/logo_policia_mapas_azul.png`}
                      style={{
                        width: "22px",
                        height: "22px",
                        objectFit: "contain",
                      }}
                      alt="comisaría"
                    />
                    <span style={{ flex: 1, color: "#222", fontSize: "12px" }}>
                      Comisarías
                    </span>
                  </div>
                )}
                {/* Fronterizos */}
                {capasRefVisibles.fronterizos && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "9px",
                      padding: "5px 10px",
                      background: "#fff8d6",
                    }}
                  >
                    <img
                      src={`${apiBase}/public/logo_policia_mapas_verde.png`}
                      style={{
                        width: "22px",
                        height: "22px",
                        objectFit: "contain",
                      }}
                      alt="fronterizo"
                    />
                    <span style={{ flex: 1, color: "#222", fontSize: "12px" }}>
                      Fronterizos
                    </span>
                  </div>
                )}
                {capasRefVisibles.garitas && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "9px",
                      padding: "5px 10px",
                      background: "#fffce8",
                    }}
                  >
                    <img
                      src="http://localhost:3001/public/logo_garitas.png"
                      onError={(e) =>
                        (e.currentTarget.src =
                          "http://localhost:3001/public/logo_policia_mapas_azul.png")
                      }
                      style={{
                        width: "22px",
                        height: "22px",
                        objectFit: "contain",
                      }}
                      alt="garita"
                    />
                    <span style={{ flex: 1, color: "#222", fontSize: "12px" }}>
                      Garitas
                    </span>
                  </div>
                )}
              </div>
            </div>
            {/* Controles de capas (fuera del cuadro blanco, no van en captura) */}
            <div
              style={{
                width: "100%",
                background: "#222",
                borderRadius: "8px",
                padding: "10px 14px",
              }}
            >
              <div
                style={{
                  fontSize: "11px",
                  color: "#888",
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                  marginBottom: "8px",
                  fontWeight: 700,
                }}
              >
                Mostrar en referencias
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {[
                  { key: "comisarias", label: "Comisarías", color: "#4a90d9" },
                  {
                    key: "fronterizos",
                    label: "Fronterizos",
                    color: "#27ae60",
                  },
                  { key: "garitas", label: "Garitas", color: "#3a47bd" },
                ].map(({ key, label, color }) => (
                  <button
                    key={key}
                    onClick={() => toggleCapa(key)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "5px",
                      padding: "4px 10px",
                      background: capasRefVisibles[key] ? color + "22" : "#333",
                      border: `1px solid ${capasRefVisibles[key] ? color : "#444"}`,
                      borderRadius: "20px",
                      cursor: "pointer",
                      color: capasRefVisibles[key] ? color : "#666",
                      fontSize: "12px",
                      fontWeight: 600,
                      transition: "all 0.15s",
                    }}
                  >
                    <span style={{ fontSize: "10px" }}>
                      {capasRefVisibles[key] ? "✓" : "○"}
                    </span>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ── PANEL DERECHO: Lista de registros ── */}
        {mostrarPanelRegistros && (
          <div
            style={{
              flex: 1,
              borderLeft: "1px solid #333",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              minWidth: 0,
            }}
          >
            <div
              style={{
                padding: "16px 18px 12px",
                borderBottom: "1px solid #333",
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  marginBottom: "10px",
                }}
              >
                <span style={{ fontSize: "16px" }}>📋</span>
                <h3
                  style={{
                    margin: 0,
                    color: "#ddd",
                    fontSize: "14px",
                    fontWeight: 700,
                  }}
                >
                  Lista de registros
                </h3>
                <span
                  style={{
                    marginLeft: "auto",
                    fontSize: "11px",
                    color: "#666",
                  }}
                >
                  {registros.length} total · {excludedCount} excluidos
                </span>
              </div>
              <input
                type="text"
                placeholder="🔍 Buscar por delito, sumario, dirección..."
                value={busquedaRegistros}
                onChange={(e) => setBusquedaRegistros(e.target.value)}
                style={{
                  width: "100%",
                  padding: "7px 10px",
                  background: "#111",
                  border: "1px solid #444",
                  borderRadius: "7px",
                  color: "#ddd",
                  fontSize: "12px",
                  boxSizing: "border-box",
                  outline: "none",
                }}
              />
            </div>
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "10px 14px",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              {registrosListados.map((r, idx) => {
                const excluido = registrosExcluidos?.has(r.id);
                const estaExpandido = expandidoReg === (r.id ?? idx);
                return (
                  <div
                    key={r.id ?? idx}
                    style={{
                      background: excluido ? "#1a1a1a" : "#252525",
                      borderRadius: "9px",
                      overflow: "hidden",
                      border: excluido
                        ? "1px solid #3a3a3a"
                        : "1px solid #383838",
                      opacity: excluido ? 0.55 : 1,
                      transition: "all 0.15s",
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "12px 14px",
                        minHeight: "52px",
                      }}
                    >
                      {/* Toggle activo/excluido */}
                      <button
                        onClick={() =>
                          onToggleRegistro && onToggleRegistro(r.id)
                        }
                        title={
                          excluido ? "Incluir en cuadro" : "Excluir del cuadro"
                        }
                        style={{
                          width: "22px",
                          height: "22px",
                          borderRadius: "50%",
                          border: `2px solid ${excluido ? "#555" : "#4caf50"}`,
                          background: excluido ? "transparent" : "#4caf5022",
                          color: excluido ? "#555" : "#4caf50",
                          fontSize: "12px",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          padding: 0,
                        }}
                      >
                        {excluido ? "○" : "✓"}
                      </button>
                      {/* Info principal */}
                      <div
                        style={{ flex: 1, minWidth: 0, cursor: "pointer" }}
                        onClick={() =>
                          setExpandidoReg(estaExpandido ? null : (r.id ?? idx))
                        }
                      >
                        <div
                          style={{
                            fontSize: "12px",
                            color: excluido ? "#555" : "#ccc",
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {r.delito || "Sin delito"}
                          {r.modus_operandi && (
                            <span
                              style={{
                                fontWeight: 400,
                                color: excluido ? "#444" : "#777",
                                marginLeft: "6px",
                              }}
                            >
                              — {r.modus_operandi.replace(/_/g, " ")}
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: "11px",
                            color: "#555",
                            marginTop: "1px",
                          }}
                        >
                          {r.fecha ? String(r.fecha).slice(0, 10) : ""}
                          {r.comisaria && (
                            <span style={{ marginLeft: "8px" }}>
                              {r.comisaria}
                            </span>
                          )}
                          {r.direccion_hecho && (
                            <span style={{ marginLeft: "8px" }}>
                              📍 {r.direccion_hecho}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() =>
                          setExpandidoReg(estaExpandido ? null : (r.id ?? idx))
                        }
                        style={{
                          background: "none",
                          border: "none",
                          color: "#555",
                          cursor: "pointer",
                          fontSize: "11px",
                          flexShrink: 0,
                          padding: "0 2px",
                        }}
                      >
                        {estaExpandido ? "▲" : "▼"}
                      </button>
                    </div>
                    {estaExpandido && (
                      <div
                        style={{
                          padding: "0 12px 12px",
                          borderTop: "1px solid #2a2a2a",
                        }}
                      >
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns:
                              "repeat(auto-fill, minmax(150px,1fr))",
                            gap: "5px",
                            marginTop: "8px",
                          }}
                        >
                          {[
                            ["Delito", r.delito],
                            ["Modalidad", r.modus_operandi?.replace(/_/g, " ")],
                            ["Sumario", r.sumario],
                            ["Allanamiento", r.allanamiento],
                            [
                              "Fecha",
                              r.fecha ? String(r.fecha).slice(0, 10) : null,
                            ],
                            ["Hora", r.hora],
                            ["Dirección", r.direccion_hecho],
                            ["Lugar", r.lugar],
                            ["Resuelto", r.resuelto],
                            ["Resuelto por", r.resuelto_por],
                            ["Comisaría", r.comisaria],
                          ]
                            .filter(([, v]) => v)
                            .map(([label, value]) => (
                              <div
                                key={label}
                                style={{
                                  background: "#1a1a1a",
                                  borderRadius: "5px",
                                  padding: "5px 8px",
                                }}
                              >
                                <div
                                  style={{
                                    fontSize: "9px",
                                    color: "#555",
                                    textTransform: "uppercase",
                                    letterSpacing: "0.5px",
                                    marginBottom: "1px",
                                  }}
                                >
                                  {label}
                                </div>
                                <div
                                  style={{ fontSize: "11px", color: "#bbb" }}
                                >
                                  {value}
                                </div>
                              </div>
                            ))}
                        </div>
                        {r["reseña_hecho"] && (
                          <div
                            style={{
                              marginTop: "8px",
                              background: "#1a1a1a",
                              borderRadius: "6px",
                              padding: "10px",
                            }}
                          >
                            <div
                              style={{
                                fontSize: "9px",
                                color: "#555",
                                textTransform: "uppercase",
                                letterSpacing: "0.5px",
                                marginBottom: "5px",
                              }}
                            >
                              Reseña del hecho
                            </div>
                            <div
                              style={{
                                fontSize: "11px",
                                color: "#ccc",
                                lineHeight: "1.5",
                                whiteSpace: "pre-wrap",
                              }}
                            >
                              {r["reseña_hecho"]}
                            </div>
                          </div>
                        )}
                        {onToggleRegistro && (
                          <button
                            onClick={() => onToggleRegistro(r.id)}
                            style={{
                              marginTop: "8px",
                              width: "100%",
                              padding: "6px",
                              background: excluido ? "#27ae6022" : "#e5393522",
                              border: `1px solid ${excluido ? "#27ae60" : "#e53935"}`,
                              borderRadius: "6px",
                              color: excluido ? "#27ae60" : "#e57373",
                              fontSize: "12px",
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            {excluido
                              ? "✓ Incluir en cuadro de referencia"
                              : "✗ Excluir del cuadro de referencia"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {registrosListados.length === 0 && (
                <p
                  style={{
                    color: "#555",
                    textAlign: "center",
                    fontSize: "12px",
                    padding: "20px",
                  }}
                >
                  Sin resultados para la búsqueda
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

// ========== MENÚ HAMBURGUESA (estado interno → no re-renderiza el mapa al abrir/cerrar) ==========
function MenuHamburguesa({
  vistaHeatmap,
  setVistaHeatmap,
  usarClustering,
  setUsarClustering,
  incluirEstafas,
  setIncluirEstafas,
  mostrarJurisdicciones,
  setMostrarJurisdicciones,
  mostrarIconosComisarias,
  setMostrarIconosComisarias,
  mostrarTrailersGaritas,
  setMostrarTrailersGaritas,
  numTrailers,
  numGaritas,
  mostrarBarrios,
  setMostrarBarrios,
  barriosDisponibles,
  barriosSeleccionados,
  setBarriosSeleccionados,
  usarFiltrosVisuales,
  setPanelVisualAbierto,
  modoAgregarHecho,
  setModoAgregarHecho,
  modoEdicion,
  setModoEdicion,
  cambiosPendientes,
  setCambiosPendientes,
  actualizarCoordenadas,
  modoPoligono,
  iniciarPoligono,
  poligonoFijo,
  setModalPoligonoAbierto,
  registrosEnPoligono,
  eliminarPoligono,
  mostrarAlertasEnMapa,
  setMostrarAlertasEnMapa,
  alertasMapaGrupos,
  alertasLugaresGrupos,
  tipoAlertaBusqueda,
  setTipoAlertaBusqueda,
  setMostrarTablaAtributos,
  filtroComisaria,
  cargandoAlertas,
  cargarAlertasEnMapa,
  registrosVisibles,
  totalErrores,
  mostrarRegistros,
  setMostrarRegistros,
  soloErrores,
  setSoloErrores,
  numComisarias,
  numFronterizos,
  onAbrirCuadro,
  medicionActiva,
  setMedicionActiva,
}) {
  const [open, setOpen] = useState(false);
  const [menuBarriosAbierto, setMenuBarriosAbierto] = useState(false);
  const cerrar = () => setOpen(false);
  const badgeCount = [
    vistaHeatmap,
    mostrarJurisdicciones,
    mostrarTrailersGaritas,
    usarClustering,
    incluirEstafas,
    mostrarBarrios && barriosSeleccionados.length > 0,
    usarFiltrosVisuales,
    mostrarAlertasEnMapa &&
      alertasMapaGrupos.length + alertasLugaresGrupos.length > 0,
    soloErrores || !mostrarRegistros,
  ].filter(Boolean).length;

  return (
    <div style={{ position: "relative" }}>
      <button
        onClick={() => setOpen(!open)}
        title="Opciones de visualización y capas"
        style={{
          padding: "7px 13px",
          background: open ? "#4a90d9" : "#2a2a2a",
          color: "#fff",
          border: "1px solid #555",
          borderRadius: "8px",
          cursor: "pointer",
          fontSize: "15px",
          display: "flex",
          alignItems: "center",
          gap: "7px",
          transition: "background 0.2s",
          whiteSpace: "nowrap",
        }}
      >
        <span>☰</span>
        <span style={{ fontSize: "13px", fontWeight: 600 }}>Capas</span>
        {badgeCount > 0 && (
          <span
            style={{
              background: "#e74c3c",
              color: "#fff",
              borderRadius: "10px",
              padding: "0 6px",
              fontSize: "11px",
              fontWeight: "bold",
              minWidth: "18px",
              textAlign: "center",
            }}
          >
            {badgeCount}
          </span>
        )}
      </button>
      {open && (
        <>
          <div
            style={{ position: "fixed", inset: 0, zIndex: 999 }}
            onClick={cerrar}
          />
          <div
            style={{
              position: "absolute",
              top: "calc(100% + 6px)",
              right: 0,
              zIndex: 1000,
              background: "#1e1e1e",
              border: "1px solid #404040",
              borderRadius: "10px",
              boxShadow: "0 8px 28px rgba(0,0,0,0.6)",
              minWidth: "272px",
              overflow: "hidden",
            }}
          >
            {/* VISTA */}
            <div
              style={{
                padding: "10px 14px 5px",
                fontSize: "10px",
                color: "#666",
                textTransform: "uppercase",
                letterSpacing: "0.8px",
                fontWeight: 700,
              }}
            >
              Vista
            </div>
            <div
              style={{ display: "flex", padding: "0 10px 10px", gap: "6px" }}
            >
              <button
                onClick={() => setVistaHeatmap(true)}
                style={{
                  flex: 1,
                  padding: "8px 4px",
                  border: "none",
                  borderRadius: "6px",
                  background: vistaHeatmap ? "#4a90d9" : "#2d2d2d",
                  color: "#fff",
                  cursor: "pointer",
                  fontSize: "12px",
                  fontWeight: vistaHeatmap ? 700 : 400,
                }}
              >
                🔥 Heatmap
              </button>
              <button
                onClick={() => setVistaHeatmap(false)}
                style={{
                  flex: 1,
                  padding: "8px 4px",
                  border: "none",
                  borderRadius: "6px",
                  background: !vistaHeatmap ? "#4a90d9" : "#2d2d2d",
                  color: "#fff",
                  cursor: "pointer",
                  fontSize: "12px",
                  fontWeight: !vistaHeatmap ? 700 : 400,
                }}
              >
                📍 Puntos
              </button>
            </div>
            <div style={{ height: "1px", background: "#333" }} />

            {/* CAPAS */}
            <div
              style={{
                padding: "10px 14px 5px",
                fontSize: "10px",
                color: "#666",
                textTransform: "uppercase",
                letterSpacing: "0.8px",
                fontWeight: 700,
              }}
            >
              Capas
            </div>
            {[
              {
                key: "estafas",
                label: "🎭 Estafas",
                checked: incluirEstafas,
                onChange: (e) => setIncluirEstafas(e.target.checked),
              },
            ].map(({ key, label, checked, onChange }) => (
              <label
                key={key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "9px 14px",
                  cursor: "pointer",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.background = "#252525")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.background = "transparent")
                }
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={onChange}
                  style={{
                    width: "15px",
                    height: "15px",
                    accentColor: "#4a90d9",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: "13px", color: "#ddd" }}>{label}</span>
              </label>
            ))}
            {/* Jurisdicciones */}
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "9px 14px",
                cursor: "pointer",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = "#252525")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              <input
                type="checkbox"
                checked={mostrarJurisdicciones}
                onChange={(e) => setMostrarJurisdicciones(e.target.checked)}
                style={{
                  width: "15px",
                  height: "15px",
                  accentColor: "#4a90d9",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              />
              <span style={{ fontSize: "13px", color: "#ddd" }}>
                🗺️ Jurisdicciones
              </span>
            </label>
            {/* Comisarías — sub-opción de Jurisdicciones */}
            {mostrarJurisdicciones && (
              <>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "4px 14px 4px 38px",
                    cursor: "pointer",
                  }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.background = "#252525")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.background = "transparent")
                  }
                >
                  <input
                    type="checkbox"
                    checked={mostrarIconosComisarias}
                    onChange={(e) =>
                      setMostrarIconosComisarias(e.target.checked)
                    }
                    style={{ accentColor: "#4a90d9", cursor: "pointer" }}
                  />
                  <span style={{ fontSize: "12px", color: "#bbb" }}>
                    🏛️ Comisarías
                  </span>
                </label>
                {mostrarIconosComisarias && (
                  <div
                    style={{
                      padding: "3px 14px 8px 54px",
                      display: "flex",
                      gap: "16px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "5px",
                      }}
                    >
                      <img
                        src="http://localhost:3001/public/logo_policia_mapas_azul.png"
                        style={{ width: "14px", height: "14px" }}
                        alt="azul"
                      />
                      <span style={{ fontSize: "11px", color: "#888" }}>
                        {numComisarias} comisarías
                      </span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "5px",
                      }}
                    >
                      <img
                        src="http://localhost:3001/public/logo_policia_mapas_verde.png"
                        style={{ width: "14px", height: "14px" }}
                        alt="verde"
                      />
                      <span style={{ fontSize: "11px", color: "#888" }}>
                        {numFronterizos} fronterizos
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}
            {/* Trailers/Garitas */}
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "9px 14px",
                cursor: "pointer",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = "#252525")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              <input
                type="checkbox"
                checked={mostrarTrailersGaritas}
                onChange={(e) => setMostrarTrailersGaritas(e.target.checked)}
                style={{
                  width: "15px",
                  height: "15px",
                  accentColor: "#4a90d9",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontSize: "13px",
                  color: "#ddd",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <img
                  src="http://localhost:3001/public/logo_garitas.png"
                  onError={(e) =>
                    (e.currentTarget.src =
                      "http://localhost:3001/public/logo_policia_mapas_azul.png")
                  }
                  style={{
                    width: "16px",
                    height: "16px",
                    objectFit: "contain",
                  }}
                  alt="garita"
                />
                Trailers/Garitas
              </span>
              {mostrarTrailersGaritas && (
                <span
                  style={{
                    marginLeft: "auto",
                    fontSize: "11px",
                    color: "#888",
                  }}
                >
                  {numTrailers}T {numGaritas}G
                </span>
              )}
            </label>
            {/* REGISTROS y ERRORES */}
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "9px 14px",
                cursor: "pointer",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = "#252525")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              <input
                type="checkbox"
                checked={mostrarRegistros}
                onChange={(e) => setMostrarRegistros(e.target.checked)}
                style={{
                  width: "15px",
                  height: "15px",
                  accentColor: "#4a90d9",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontSize: "13px",
                  color: mostrarRegistros ? "#ddd" : "#777",
                }}
              >
                📍 Registros
              </span>
              {registrosVisibles.length > 0 && (
                <span
                  style={{
                    marginLeft: "auto",
                    background: mostrarRegistros ? "#1a3a5c" : "#2a2a2a",
                    color: mostrarRegistros ? "#7fb3d3" : "#555",
                    borderRadius: "10px",
                    padding: "2px 8px",
                    fontSize: "12px",
                    fontWeight: 700,
                    border: `1px solid ${mostrarRegistros ? "#2a5a8c" : "#333"}`,
                  }}
                >
                  {registrosVisibles.length}
                </span>
              )}
            </label>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "9px 14px",
                cursor: "pointer",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = "#252525")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              <input
                type="checkbox"
                checked={soloErrores}
                onChange={(e) => setSoloErrores(e.target.checked)}
                style={{
                  width: "15px",
                  height: "15px",
                  accentColor: "#e53935",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontSize: "13px",
                  color: soloErrores ? "#e57373" : "#ddd",
                }}
              >
                ⚠️ Errores
              </span>
              {totalErrores > 0 && (
                <span
                  style={{
                    marginLeft: "auto",
                    background: soloErrores ? "#4a1a1a" : "#2a2a2a",
                    color: soloErrores ? "#e57373" : "#888",
                    borderRadius: "10px",
                    padding: "2px 8px",
                    fontSize: "12px",
                    fontWeight: 700,
                    border: `1px solid ${soloErrores ? "#7a2a2a" : "#333"}`,
                  }}
                >
                  {totalErrores}
                </span>
              )}
            </label>

            {/* BARRIOS */}
            <div style={{ padding: "0 14px 4px" }}>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "9px 0",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={mostrarBarrios}
                  onChange={(e) => {
                    setMostrarBarrios(e.target.checked);
                    if (e.target.checked) setMenuBarriosAbierto(true);
                  }}
                  style={{
                    width: "15px",
                    height: "15px",
                    accentColor: "#4a90d9",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: "13px", color: "#ddd" }}>
                  🏘️ Barrios{" "}
                  {mostrarBarrios && barriosSeleccionados.length > 0
                    ? `(${barriosSeleccionados.length})`
                    : ""}
                </span>
                {mostrarBarrios && (
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      setMenuBarriosAbierto(!menuBarriosAbierto);
                    }}
                    style={{
                      marginLeft: "auto",
                      background: "none",
                      border: "1px solid #555",
                      color: "#aaa",
                      borderRadius: "4px",
                      padding: "1px 7px",
                      cursor: "pointer",
                      fontSize: "11px",
                    }}
                  >
                    {menuBarriosAbierto ? "▲" : "▼"}
                  </button>
                )}
              </label>
              {mostrarBarrios && menuBarriosAbierto && (
                <div
                  style={{
                    marginBottom: "8px",
                    background: "#252525",
                    borderRadius: "6px",
                    border: "1px solid #383838",
                    maxHeight: "180px",
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <input
                    type="text"
                    placeholder="🔍 Buscar barrio..."
                    style={{
                      margin: "6px",
                      padding: "5px 8px",
                      background: "#1a1a1a",
                      border: "1px solid #444",
                      borderRadius: "4px",
                      color: "#ddd",
                      fontSize: "12px",
                    }}
                    onChange={(e) => {
                      const f = e.target.value.toLowerCase();
                      document
                        .querySelectorAll(".barrio-checkbox")
                        .forEach((l) => {
                          l.style.display = l.textContent
                            .toLowerCase()
                            .includes(f)
                            ? "flex"
                            : "none";
                        });
                    }}
                  />
                  <div style={{ overflowY: "auto", padding: "0 6px 6px" }}>
                    <button
                      onClick={() =>
                        barriosSeleccionados.length ===
                        barriosDisponibles.length
                          ? setBarriosSeleccionados([])
                          : setBarriosSeleccionados(barriosDisponibles)
                      }
                      style={{
                        width: "100%",
                        padding: "4px",
                        background: "#333",
                        border: "none",
                        color: "#aaa",
                        borderRadius: "4px",
                        cursor: "pointer",
                        fontSize: "11px",
                        marginBottom: "4px",
                      }}
                    >
                      {barriosSeleccionados.length ===
                        barriosDisponibles.length &&
                      barriosDisponibles.length > 0
                        ? "✓ Todos"
                        : barriosSeleccionados.length === 0
                          ? "○ Ninguno"
                          : `◑ ${barriosSeleccionados.length} sel.`}
                    </button>
                    {barriosDisponibles.map((barrio) => (
                      <label
                        key={barrio}
                        className="barrio-checkbox"
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "3px 2px",
                          cursor: "pointer",
                          fontSize: "12px",
                          color: "#ccc",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={barriosSeleccionados.includes(barrio)}
                          onChange={(e) => {
                            if (e.target.checked)
                              setBarriosSeleccionados([
                                ...barriosSeleccionados,
                                barrio,
                              ]);
                            else
                              setBarriosSeleccionados(
                                barriosSeleccionados.filter(
                                  (b) => b !== barrio,
                                ),
                              );
                          }}
                          style={{ accentColor: "#4a90d9" }}
                        />
                        {barrio}
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div style={{ height: "1px", background: "#333" }} />

            {/* ALERTAS EN MAPA */}
            <div
              style={{
                padding: "10px 14px 5px",
                fontSize: "10px",
                color: "#666",
                textTransform: "uppercase",
                letterSpacing: "0.8px",
                fontWeight: 700,
              }}
            >
              Alertas en Mapa
            </div>
            <div style={{ padding: "4px 14px 14px" }}>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  marginBottom: "8px",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={usarClustering}
                  onChange={(e) => setUsarClustering(e.target.checked)}
                  style={{
                    width: "15px",
                    height: "15px",
                    accentColor: "#4a90d9",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: "13px", color: "#ddd" }}>
                  🔵 Clustering
                </span>
              </label>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  marginBottom: "8px",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={mostrarAlertasEnMapa}
                  onChange={(e) => setMostrarAlertasEnMapa(e.target.checked)}
                  style={{
                    width: "15px",
                    height: "15px",
                    accentColor: "#e74c3c",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: "13px",
                    color: mostrarAlertasEnMapa ? "#ff6b35" : "#ddd",
                  }}
                >
                  Mostrar{" "}
                  {mostrarAlertasEnMapa &&
                  alertasMapaGrupos.length + alertasLugaresGrupos.length > 0
                    ? `(${[alertasMapaGrupos.length > 0 ? `${alertasMapaGrupos.length} zonas` : "", alertasLugaresGrupos.length > 0 ? `${alertasLugaresGrupos.length} lugares` : ""].filter(Boolean).join(" · ")})`
                    : "alertas"}
                </span>
              </label>
              <div
                style={{ display: "flex", gap: "4px", marginBottom: "10px" }}
              >
                {[
                  {
                    key: "zonas",
                    label: "🔴 Zonas",
                    title: "Radio 150m — grupos por zona",
                  },
                  {
                    key: "lugares",
                    label: "🟠 Lugares",
                    title: "Radio 50m — intersecciones o locales específicos",
                  },
                  {
                    key: "ambas",
                    label: "⬡ Ambas",
                    title: "Mostrar zonas y lugares calientes juntos",
                  },
                ].map(({ key, label, title }) => (
                  <button
                    key={key}
                    onClick={() => setTipoAlertaBusqueda(key)}
                    title={title}
                    style={{
                      flex: 1,
                      padding: "5px 2px",
                      border: "none",
                      borderRadius: "5px",
                      background:
                        tipoAlertaBusqueda === key ? "#c0392b" : "#2d2d2d",
                      color: "#fff",
                      cursor: "pointer",
                      fontSize: "11px",
                      fontWeight: tipoAlertaBusqueda === key ? 700 : 400,
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div
                style={{ display: "flex", flexDirection: "column", gap: "7px" }}
              >
                {filtroComisaria !== null && filtroComisaria.length > 0 && (
                  <div
                    style={{
                      fontSize: "11px",
                      color: "#7fb3d3",
                      fontStyle: "italic",
                    }}
                  >
                    📍 {filtroComisaria.length} comisaría
                    {filtroComisaria.length !== 1 ? "s" : ""} seleccionada
                    {filtroComisaria.length !== 1 ? "s" : ""}
                  </div>
                )}
                <button
                  onClick={cargarAlertasEnMapa}
                  disabled={cargandoAlertas}
                  style={{
                    padding: "8px",
                    background: cargandoAlertas ? "#3a3a3a" : "#c0392b",
                    border: "none",
                    color: "#fff",
                    borderRadius: "6px",
                    cursor: cargandoAlertas ? "not-allowed" : "pointer",
                    fontSize: "13px",
                    fontWeight: "bold",
                    width: "100%",
                    opacity: cargandoAlertas ? 0.7 : 1,
                  }}
                >
                  {cargandoAlertas ? "⌛ Buscando..." : "🔍 Buscar Alertas"}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function MenuHerramientas({
  usarFiltrosVisuales,
  setPanelVisualAbierto,
  modoAgregarHecho,
  setModoAgregarHecho,
  modoEdicion,
  setModoEdicion,
  cambiosPendientes,
  setCambiosPendientes,
  actualizarCoordenadas,
  modoPoligono,
  iniciarPoligono,
  poligonoFijo,
  setModalPoligonoAbierto,
  eliminarPoligono,
  onAbrirCuadro,
  medicionActiva,
  setMostrarTablaAtributos,
}) {
  const [open, setOpen] = useState(false);
  const cerrar = () => setOpen(false);
  const badgeCount = [
    modoAgregarHecho,
    modoEdicion,
    modoPoligono,
    usarFiltrosVisuales,
    cambiosPendientes.length > 0,
  ].filter(Boolean).length;

  return (
    <div style={{ position: "relative" }}>
      <button
        onClick={() => setOpen(!open)}
        title="Herramientas"
        style={{
          padding: "7px 13px",
          background: open ? "#4a90d9" : "#2a2a2a",
          color: "#fff",
          border: "1px solid #555",
          borderRadius: "8px",
          cursor: "pointer",
          fontSize: "15px",
          display: "flex",
          alignItems: "center",
          gap: "7px",
          transition: "background 0.2s",
          whiteSpace: "nowrap",
        }}
      >
        <span>🛠️</span>
        <span style={{ fontSize: "13px", fontWeight: 600 }}>Herramientas</span>
        {badgeCount > 0 && (
          <span
            style={{
              background: "#e67e22",
              color: "#fff",
              borderRadius: "10px",
              padding: "0 6px",
              fontSize: "11px",
              fontWeight: "bold",
              minWidth: "18px",
              textAlign: "center",
            }}
          >
            {badgeCount}
          </span>
        )}
      </button>
      {open && (
        <>
          <div
            style={{ position: "fixed", inset: 0, zIndex: 999 }}
            onClick={cerrar}
          />
          <div
            style={{
              position: "absolute",
              top: "calc(100% + 6px)",
              right: 0,
              zIndex: 1000,
              background: "#1e1e1e",
              border: "1px solid #404040",
              borderRadius: "10px",
              boxShadow: "0 8px 28px rgba(0,0,0,0.6)",
              minWidth: "272px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "10px 14px 5px",
                fontSize: "10px",
                color: "#666",
                textTransform: "uppercase",
                letterSpacing: "0.8px",
                fontWeight: 700,
              }}
            >
              Herramientas
            </div>

            <button
              onClick={() => {
                setModoAgregarHecho(!modoAgregarHecho);
                cerrar();
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                width: "100%",
                padding: "9px 14px",
                background: modoAgregarHecho ? "#1e3d1e" : "transparent",
                border: "none",
                color: modoAgregarHecho ? "#4caf50" : "#ddd",
                cursor: "pointer",
                fontSize: "13px",
                textAlign: "left",
              }}
              onMouseEnter={(e) => {
                if (!modoAgregarHecho)
                  e.currentTarget.style.background = "#252525";
              }}
              onMouseLeave={(e) => {
                if (!modoAgregarHecho)
                  e.currentTarget.style.background = "transparent";
              }}
            >
              <span
                style={{ fontSize: "16px", fontWeight: "bold", lineHeight: 1 }}
              >
                +
              </span>
              {modoAgregarHecho ? "Cancelar Agregar Hecho" : "Agregar Hecho"}
            </button>
            <button
              onClick={() => {
                if (modoEdicion && cambiosPendientes.length > 0) {
                  if (
                    window.confirm(
                      `Hay ${cambiosPendientes.length} cambios sin guardar. ¿Salir?`,
                    )
                  ) {
                    setCambiosPendientes([]);
                    setModoEdicion(false);
                  }
                } else {
                  setModoEdicion(!modoEdicion);
                }
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                width: "100%",
                padding: "9px 14px",
                background: modoEdicion ? "#1e2d1e" : "transparent",
                border: "none",
                color: modoEdicion ? "#ff9800" : "#ddd",
                cursor: "pointer",
                fontSize: "13px",
                textAlign: "left",
              }}
              onMouseEnter={(e) => {
                if (!modoEdicion) e.currentTarget.style.background = "#252525";
              }}
              onMouseLeave={(e) => {
                if (!modoEdicion)
                  e.currentTarget.style.background = "transparent";
              }}
            >
              <span>✏️</span>
              <span>
                {modoEdicion ? "Editando puntos..." : "Editar/Mover Puntos"}
              </span>
              {modoEdicion && cambiosPendientes.length > 0 && (
                <span
                  style={{
                    marginLeft: "auto",
                    background: "#ff9800",
                    color: "#000",
                    borderRadius: "10px",
                    padding: "1px 7px",
                    fontSize: "11px",
                    fontWeight: "bold",
                  }}
                >
                  {cambiosPendientes.length}
                </span>
              )}
            </button>
            {modoEdicion && cambiosPendientes.length > 0 && (
              <div style={{ padding: "0 14px 6px" }}>
                <button
                  onClick={async () => {
                    if (
                      !window.confirm(
                        `¿Guardar ${cambiosPendientes.length} cambios?`,
                      )
                    )
                      return;
                    let ok = 0,
                      err = 0;
                    for (const c of cambiosPendientes) {
                      if (await actualizarCoordenadas(c.id, c.lat, c.lng)) ok++;
                      else err++;
                    }
                    if (err === 0) {
                      alert(`✓ ${ok} cambios guardados`);
                      setCambiosPendientes([]);
                    } else {
                      alert(`Guardados: ${ok}, Fallidos: ${err}`);
                    }
                  }}
                  style={{
                    width: "100%",
                    padding: "7px",
                    background: "#4caf50",
                    border: "none",
                    color: "#fff",
                    borderRadius: "6px",
                    cursor: "pointer",
                    fontSize: "12px",
                    fontWeight: "bold",
                  }}
                >
                  💾 Guardar {cambiosPendientes.length} cambios
                </button>
              </div>
            )}
            <button
              onClick={() => {
                if (typeof setMostrarTablaAtributos === "function") {
                  setMostrarTablaAtributos(true);
                }
                cerrar();
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                width: "100%",
                padding: "9px 14px",
                background: "transparent",
                border: "none",
                color: "#ddd",
                cursor: "pointer",
                fontSize: "13px",
                textAlign: "left",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = "#252525")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              <span>📋</span>
              <span>Tabla de Atributos</span>
            </button>
            {/* <button
                            onClick={() => {
                                if (medicionActiva) {
                                    alert('⚠️ Desactiva la herramienta de medición antes de analizar zona');
                                    return;
                                }
                                iniciarPoligono();
                                cerrar();
                            }}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                width: '100%',
                                padding: '9px 14px',
                                background: modoPoligono ? '#1e2a1e' : 'transparent',
                                border: 'none',
                                color: (modoPoligono ? '#ff9800' : (medicionActiva ? '#666' : '#ddd')),
                                cursor: medicionActiva ? 'not-allowed' : 'pointer',
                                fontSize: '13px',
                                textAlign: 'left',
                                opacity: medicionActiva ? 0.5 : 1
                            }}
                            onMouseEnter={e => { if (!modoPoligono && !medicionActiva) e.currentTarget.style.background = '#252525'; }}
                            onMouseLeave={e => { if (!modoPoligono) e.currentTarget.style.background = 'transparent'; }}
                        >
                            <span>📐</span>
                            <span>{modoPoligono ? 'Dibujando zona...' : 'Analizar Zona'}</span>
                        </button>
                        {poligonoFijo && (
                            <div style={{ padding: '0 14px 6px', display: 'flex', gap: '6px' }}>
                                <button onClick={() => { setModalPoligonoAbierto(true); cerrar(); }}
                                    style={{ flex: 1, padding: '7px', background: '#1a3a5c', border: 'none', color: '#7fb3d3', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}>
                                    📊 Ver análisis
                                </button>
                                <button onClick={() => { eliminarPoligono(); cerrar(); }}
                                    style={{ flex: 1, padding: '7px', background: '#3d1a1a', border: 'none', color: '#e57373', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}>
                                    🗑️ Eliminar zona
                                </button>
                            </div>
                        )} */}
            <button
              onClick={() => setPanelVisualAbierto((v) => !v)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                width: "100%",
                padding: "9px 14px",
                background: "transparent",
                border: "none",
                color: usarFiltrosVisuales ? "#4caf50" : "#ddd",
                cursor: "pointer",
                fontSize: "13px",
                textAlign: "left",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = "#252525")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              <span>🎨</span>
              <span>
                Iconos Delito-ModusOperandi
                {usarFiltrosVisuales ? " ● Activo" : ""}
              </span>
            </button>

            <button
              onClick={() => {
                onAbrirCuadro();
                cerrar();
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                width: "100%",
                padding: "9px 14px",
                background: "transparent",
                border: "none",
                color: "#d4af37",
                cursor: "pointer",
                fontSize: "13px",
                textAlign: "left",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = "#252525")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
            >
              <span>🏅</span>
              <span>Cuadro de Referencia</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function BuscadorDirecciones() {
  const map = useMap();

  useEffect(() => {
    if (!map) return;

    try {
      const googleKey = import.meta.env.VITE_GOOGLE_MAPS_KEY;

      // ── GEOCODER ──────────────────────────────────────────────────
      // Usa Google Places Text Search si hay key (más preciso para AR).
      // Para volver a Nominatim: borrar VITE_GOOGLE_MAPS_KEY del .env
      let geocoder;
      if (googleKey) {
        // Geocoder personalizado usando Places Text Search API
        geocoder = {
          geocode: function (query, cb, context) {
            const apiUrl = `${import.meta.env.VITE_API_URL}/api/places/search?query=${encodeURIComponent(query)}`;
            fetch(apiUrl)
              .then((r) => r.json())
              .then((data) => {
                const results = [];
                if (data.results && data.results.length) {
                  for (const loc of data.results) {
                    const center = L.latLng(
                      loc.geometry.location.lat,
                      loc.geometry.location.lng,
                    );
                    const bbox = loc.geometry.viewport
                      ? L.latLngBounds(
                          L.latLng(loc.geometry.viewport.northeast),
                          L.latLng(loc.geometry.viewport.southwest),
                        )
                      : center.toBounds(200);
                    results.push({
                      name: loc.formatted_address || loc.name,
                      center,
                      bbox,
                    });
                  }
                }
                cb.call(context, results);
              })
              .catch(() => cb.call(context, []));
          },
          reverse: function (location, scale, cb, context) {
            cb.call(context, []);
          },
        };
      } else {
        geocoder = GeocodingControl.nominatim();
      }
      // ─────────────────────────────────────────────────────────────
      const control = L.Control.geocoder({
        defaultMarkGeocode: true,
        geocoder: geocoder,
        position: "topleft",
        collapsed: false,
        placeholder: "🔍 Buscar dirección...",
        errorMessage: "No se encontraron resultados",
        showResultIcons: true,
        suggestMinLength: 3,
        queryMinLength: 3,
      }).addTo(map);

      return () => {
        try {
          map.removeControl(control);
        } catch (e) {
          // Control ya fue removido
        }
      };
    } catch (error) {
      console.error("Error inicializando geocodificador:", error);
    }
  }, [map]);

  return null;
}

// Componente para manejar capas sin perder estado
function ManejadorCapas({ tipoMapa }) {
  const map = useMap();
  const tileLayerRef = useRef(null);

  useEffect(() => {
    if (!map) return;

    // Remover capa anterior si existe
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    // Crear nueva capa según tipo de mapa
    let url, attribution, maxZoom;

    let subdomains;

    switch (tipoMapa) {
      case "oscuro":
        url = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
        attribution =
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';
        maxZoom = 19;
        break;
      case "esriStreet":
        url =
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";
        attribution = "Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ";
        maxZoom = 20;
        break;
      case "satelite":
        url =
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
        attribution = "&copy; Esri";
        maxZoom = 20;
        break;
      case "google":
        url = "https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}";
        attribution =
          '&copy; <a href="https://maps.google.com">Google Maps</a>';
        maxZoom = 21;
        subdomains = ["0", "1", "2", "3"];
        break;
      case "googleTerrain":
        url = "https://mt{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}";
        attribution =
          '&copy; <a href="https://maps.google.com">Google Maps</a>';
        maxZoom = 21;
        subdomains = ["0", "1", "2", "3"];
        break;
      case "googleSatelite":
        url = "https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}";
        attribution =
          '&copy; <a href="https://maps.google.com">Google Maps</a>';
        maxZoom = 21;
        subdomains = ["0", "1", "2", "3"];
        break;
      case "googleHybrid":
        url = "https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}";
        attribution =
          '&copy; <a href="https://maps.google.com">Google Maps</a>';
        maxZoom = 21;
        subdomains = ["0", "1", "2", "3"];
        break;
      default: // 'claro'
        url = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
        attribution =
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
        maxZoom = 19;
    }

    tileLayerRef.current = L.tileLayer(url, {
      attribution: attribution,
      maxZoom: maxZoom,
      minZoom: 0,
      ...(subdomains && { subdomains }),
    }).addTo(map);

    return () => {
      if (tileLayerRef.current && map.hasLayer(tileLayerRef.current)) {
        map.removeLayer(tileLayerRef.current);
      }
    };
  }, [map, tipoMapa]);

  return null;
}
function MapaEventos({ onZoomChange, onMoveEnd }) {
  const map = useMap();

  useEffect(() => {
    let timeoutId;

    const handleZoom = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        onZoomChange(map.getZoom());
      }, 1000); // Esperar 1 segundo después de que termine de hacer zoom
    };

    const handleMove = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        const center = map.getCenter();
        onMoveEnd([center.lat, center.lng]);
      }, 1000); // Esperar 1 segundo después de que termine de moverse
    };

    map.on("zoomend", handleZoom);
    map.on("moveend", handleMove);

    return () => {
      clearTimeout(timeoutId);
      map.off("zoomend", handleZoom);
      map.off("moveend", handleMove);
    };
  }, [map, onZoomChange, onMoveEnd]);

  return null;
}

// Componente para el control de capas de mapa
function ControlCapasMapa({
  tipoMapa,
  onCambiarMapa,
  medicionActiva,
  setMedicionActiva,
}) {
  const map = useMap();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [puntosMedicion, setPuntosMedicion] = useState([]);
  const layerGroupMedicionRef = useRef(null);

  const opciones = [
    { id: "claro", icono: "☀️", label: "OSM" },
    { id: "esriStreet", icono: "📍", label: "ESRI" },
    { id: "oscuro", icono: "🌙", label: "Oscuro" },
    { id: "google", icono: "�️", label: "G. Roadmap" },
    { id: "googleTerrain", icono: "⛰️", label: "G. Terrain" },
    { id: "googleHybrid", icono: "🛰️", label: "G. Hybrid" },
    { id: "googleSatelite", icono: "🌌", label: "G. Satélite" },
  ];

  const opcionActual = opciones.find((op) => op.id === tipoMapa) || opciones[0];

  // Funciones de medición
  const calcularDistancia = (lat1, lng1, lat2, lng2) => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const formatearDistancia = (km) => {
    if (km < 1) {
      return `${Math.round(km * 1000)} m`;
    }
    return `${km.toFixed(2)} km`;
  };

  useEffect(() => {
    if (!layerGroupMedicionRef.current) {
      layerGroupMedicionRef.current = L.layerGroup().addTo(map);
    }

    const handleClick = (e) => {
      if (!medicionActiva) return;

      const nuevoPunto = [e.latlng.lat, e.latlng.lng];
      const nuevosPuntos = [...puntosMedicion, nuevoPunto];
      setPuntosMedicion(nuevosPuntos);

      const marker = L.circleMarker(nuevoPunto, {
        radius: 6,
        color: "#ff0000",
        fillColor: "#ff0000",
        fillOpacity: 0.8,
        weight: 2,
      }).addTo(layerGroupMedicionRef.current);

      if (nuevosPuntos.length >= 2) {
        const puntoAnterior = nuevosPuntos[nuevosPuntos.length - 2];
        const distancia = calcularDistancia(
          puntoAnterior[0],
          puntoAnterior[1],
          nuevoPunto[0],
          nuevoPunto[1],
        );

        const linea = L.polyline([puntoAnterior, nuevoPunto], {
          color: "#ff0000",
          weight: 3,
          opacity: 0.7,
          dashArray: "10, 5",
        }).addTo(layerGroupMedicionRef.current);

        const puntoMedio = [
          (puntoAnterior[0] + nuevoPunto[0]) / 2,
          (puntoAnterior[1] + nuevoPunto[1]) / 2,
        ];

        L.tooltip({
          permanent: true,
          direction: "center",
          className: "medicion-tooltip",
        })
          .setLatLng(puntoMedio)
          .setContent(`<strong>${formatearDistancia(distancia)}</strong>`)
          .addTo(layerGroupMedicionRef.current);

        if (nuevosPuntos.length > 2) {
          let distanciaTotal = 0;
          for (let i = 1; i < nuevosPuntos.length; i++) {
            distanciaTotal += calcularDistancia(
              nuevosPuntos[i - 1][0],
              nuevosPuntos[i - 1][1],
              nuevosPuntos[i][0],
              nuevosPuntos[i][1],
            );
          }

          L.tooltip({
            permanent: true,
            direction: "top",
            className: "medicion-tooltip-total",
          })
            .setLatLng(nuevoPunto)
            .setContent(
              `<strong>Total: ${formatearDistancia(distanciaTotal)}</strong>`,
            )
            .addTo(layerGroupMedicionRef.current);
        }
      }
    };

    if (medicionActiva) {
      map.on("click", handleClick);
    } else {
      map.off("click", handleClick);
    }

    return () => {
      map.off("click", handleClick);
    };
  }, [medicionActiva, puntosMedicion, map]);

  const limpiarMedicion = () => {
    if (layerGroupMedicionRef.current) {
      layerGroupMedicionRef.current.clearLayers();
    }
    setPuntosMedicion([]);
  };

  const toggleMedicion = () => {
    if (medicionActiva) {
      limpiarMedicion();
    }
    setMedicionActiva(!medicionActiva);
    setMenuAbierto(false);
  };

  return (
    <div className="leaflet-top leaflet-right">
      <div
        className="leaflet-control"
        style={{
          backgroundColor: "#fff",
          borderRadius: "5px",
          boxShadow: "0 1px 5px rgba(0,0,0,0.2)",
          marginRight: "10px",
          marginTop: "10px",
          position: "relative",
        }}
      >
        {/* Botón principal */}
        <button
          onClick={() => setMenuAbierto(!menuAbierto)}
          style={{
            backgroundColor: "#fff",
            color: "#000",
            border: "none",
            padding: "10px 14px",
            cursor: "pointer",
            fontSize: "13px",
            fontWeight: "bold",
            textAlign: "left",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            minWidth: "120px",
            justifyContent: "space-between",
            borderRadius: "5px 5px 0 0",
            borderBottom: "1px solid #eee",
          }}
          title="Seleccionar mapa base"
        >
          <span>🗺️ Mapas</span>
          <span style={{ fontSize: "10px" }}>{menuAbierto ? "▲" : "▼"}</span>
        </button>

        {/* Botón de medición */}
        <button
          onClick={toggleMedicion}
          style={{
            backgroundColor: medicionActiva ? "#ff5722" : "#fff",
            color: medicionActiva ? "#fff" : "#000",
            border: "none",
            padding: "10px 14px",
            cursor: "pointer",
            fontSize: "13px",
            fontWeight: medicionActiva ? "bold" : "normal",
            textAlign: "left",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            minWidth: "120px",
            borderRadius: "0 0 5px 5px",
            transition: "all 0.2s ease",
          }}
          onMouseEnter={(e) => {
            if (!medicionActiva) {
              e.currentTarget.style.backgroundColor = "#f5f5f5";
            }
          }}
          onMouseLeave={(e) => {
            if (!medicionActiva) {
              e.currentTarget.style.backgroundColor = "#fff";
            }
          }}
          title={medicionActiva ? "Desactivar medición" : "Activar medición"}
        >
          <span>📏</span>
          <span>{medicionActiva ? "Medición ON" : "Medir distancia"}</span>
        </button>

        {/* Botón limpiar (solo si hay puntos) */}
        {medicionActiva && puntosMedicion.length > 0 && (
          <button
            onClick={limpiarMedicion}
            style={{
              backgroundColor: "#f44336",
              color: "#fff",
              border: "none",
              padding: "6px 10px",
              cursor: "pointer",
              fontSize: "11px",
              fontWeight: "bold",
              borderRadius: "0 0 5px 5px",
              marginTop: "-5px",
            }}
            title="Limpiar medición"
          >
            🗑️ Limpiar
          </button>
        )}

        {/* Menú desplegable */}
        {menuAbierto && (
          <div
            style={{
              position: "absolute",
              top: "100%",
              right: 0,
              marginTop: "5px",
              backgroundColor: "#fff",
              borderRadius: "5px",
              boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
              overflow: "hidden",
              minWidth: "140px",
              zIndex: 10000,
            }}
          >
            {opciones.map((opcion, idx) => (
              <button
                key={opcion.id}
                onClick={() => {
                  onCambiarMapa(opcion.id);
                  setMenuAbierto(false);
                }}
                style={{
                  backgroundColor: tipoMapa === opcion.id ? "#4CAF50" : "#fff",
                  color: tipoMapa === opcion.id ? "#fff" : "#000",
                  border: "none",
                  padding: "10px 14px",
                  cursor: "pointer",
                  fontSize: "12px",
                  fontWeight: tipoMapa === opcion.id ? "bold" : "normal",
                  textAlign: "left",
                  width: "100%",
                  transition: "all 0.2s ease",
                  borderBottom:
                    idx !== opciones.length - 1 ? "1px solid #eee" : "none",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
                onMouseEnter={(e) => {
                  if (tipoMapa !== opcion.id) {
                    e.currentTarget.style.backgroundColor = "#f5f5f5";
                  }
                }}
                onMouseLeave={(e) => {
                  if (tipoMapa !== opcion.id) {
                    e.currentTarget.style.backgroundColor = "#fff";
                  }
                }}
                title={`Cambiar a ${opcion.label}`}
              >
                <span>{opcion.icono}</span>
                <span>{opcion.label}</span>
                {tipoMapa === opcion.id && (
                  <span style={{ marginLeft: "auto" }}>✓</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function MapaDelitos() {
  const { agregarElemento, cantidadElementos } = useInforme();
  const navigate = useNavigate();
  const mapaRef = useRef(null);
  const pointManagerRef = useRef(null); // Para manejar puntos temporales en notificaciones
  const circuloTemporalRef = useRef(null); // Círculo de alerta de proximidad temporal en el mapa
  const abortControllerRef = useRef(null); // Para cancelar fetch anterior al iniciar uno nuevo
  // Helpers para persistir alertas de proximidad descartadas en localStorage (con clave por mes)
  const getClaveDescartadas = () => {
    const ahora = new Date();
    return `alertasProximidadDescartadas_${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}`;
  };

  const esClaveAlertaLegacy = (valor) =>
    typeof valor === "string" && /^cluster-\d+$/.test(valor);

  const obtenerClaveAlertaProximidad = (grupo) => {
    if (!grupo) return null;

    if (typeof grupo === "string" || typeof grupo === "number") {
      const valor = String(grupo);
      return esClaveAlertaLegacy(valor) ? null : valor;
    }

    const hechos = Array.isArray(grupo.hechos) ? grupo.hechos : [];
    const idsHechos = hechos
      .map((h) => h?.id ?? h?.properties?.id)
      .filter((id) => id !== undefined && id !== null)
      .map((id) => String(id))
      .sort();

    const radio = Number(grupo.radio) || 0;

    if (idsHechos.length > 0) {
      return `hechos:r${Math.round(radio)}:${idsHechos.join("|")}`;
    }

    const lat = Number(grupo.centroLat);
    const lng = Number(grupo.centroLng);

    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return `centro:${lat.toFixed(5)}:${lng.toFixed(5)}:r${Math.round(radio)}`;
    }

    const id =
      grupo.id !== undefined && grupo.id !== null ? String(grupo.id) : "";
    return esClaveAlertaLegacy(id) ? null : id;
  };

  const getDescartadas = () => {
    try {
      const clave = getClaveDescartadas();
      const guardadas = localStorage.getItem(clave);
      const parsed = guardadas ? JSON.parse(guardadas) : [];
      if (!Array.isArray(parsed)) return new Set();

      const normalizadas = parsed
        .map((v) => (v === undefined || v === null ? "" : String(v)))
        .filter((v) => v && !esClaveAlertaLegacy(v));

      if (normalizadas.length !== parsed.length) {
        localStorage.setItem(clave, JSON.stringify(normalizadas));
      }

      return new Set(normalizadas);
    } catch {
      return new Set();
    }
  };

  const getClaveDescartadasRobosAgravados = () => {
    const ahora = new Date();
    return `alertasRobosAgravadosDescartadas_${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}`;
  };

  const obtenerClaveAlertaRoboAgravado = (alerta) => {
    if (!alerta) return null;

    const idDirecto = alerta?.id;
    if (
      idDirecto !== undefined &&
      idDirecto !== null &&
      String(idDirecto).trim() !== ""
    ) {
      return `agravado:${String(idDirecto)}`;
    }

    const props = alerta?.hecho?.properties || {};
    const partes = [
      props.id,
      props.id_allanamiento,
      props.nro_imagen_sumario,
      props.fecha_delito_date ||
        props.fecha_delito ||
        props.fecha ||
        props.fecha_registro,
    ]
      .filter((v) => v !== undefined && v !== null && String(v).trim() !== "")
      .map((v) => String(v));

    if (partes.length === 0) return null;
    return `agravado:${partes.join("|")}`;
  };

  const getDescartadasRobosAgravados = () => {
    try {
      const clave = getClaveDescartadasRobosAgravados();
      const guardadas = localStorage.getItem(clave);
      const parsed = guardadas ? JSON.parse(guardadas) : [];
      if (!Array.isArray(parsed)) return new Set();

      const normalizadas = parsed
        .map((v) => (v === undefined || v === null ? "" : String(v)))
        .filter(Boolean);

      if (normalizadas.length !== parsed.length) {
        localStorage.setItem(clave, JSON.stringify(normalizadas));
      }

      return new Set(normalizadas);
    } catch {
      return new Set();
    }
  };

  const descartarAlertaProximidad = (alerta) => {
    try {
      const claveAlerta = obtenerClaveAlertaProximidad(alerta);
      if (!claveAlerta) return;

      const clave = getClaveDescartadas();
      const descartadas = getDescartadas();
      descartadas.add(claveAlerta);
      localStorage.setItem(clave, JSON.stringify([...descartadas]));
    } catch (e) {
      console.error("Error guardando alerta descartada:", e);
    }
  };

  // Cargar estado inicial desde localStorage
  const cargarEstadoGuardado = () => {
    try {
      const estadoGuardado = localStorage.getItem("mapaDelitosEstado");
      if (estadoGuardado) {
        return JSON.parse(estadoGuardado);
      }
    } catch (error) {
      console.error("Error cargando estado guardado:", error);
    }
    return null;
  };

  const estadoInicial = cargarEstadoGuardado();

  // Determinar si el usuario es un operador/analisis con acceso restringido (solo sus comisarías)
  const _usuarioLocal = (() => {
    try {
      return JSON.parse(localStorage.getItem("usuario") || "null");
    } catch {
      return null;
    }
  })();
  const esOperadorRestringido =
    (_usuarioLocal?.rol === "operador" || _usuarioLocal?.rol === "analisis") &&
    !!_usuarioLocal?.id_operador;

  const [registros, setRegistros] = useState({
    type: "FeatureCollection",
    features: [],
  });
  const [regionales, setRegionales] = useState([]);
  const [comisarias, setComisarias] = useState([]);
  const [todasLasComisarias, setTodasLasComisarias] = useState([]);
  const [mostrarTablaAtributos, setMostrarTablaAtributos] = useState(false);
  const [selectedAtributos, setSelectedAtributos] = useState(new Set());
  const atributosColumns = [
    "id",
    "id_comisaria",
    "categoria_especial",
    "nro_imagen_sumario",
    "id_allanamiento",
    "jurisdiccion_allanamiento",
    "dependencia_allanamiento",
    "jurisdiccion",
    "dependencia",
    "fecha_delito",
    "fecha_delito_date",
    "mes_delito",
    "dia_delito",
    "hora_delito",
    "franja_horaria",
    "es_zona_urbana",
    "direccion_hecho",
    "lugar_hecho",
    "detalle_lugar",
    "delito_cometido",
    "modus_operandi",
    "vehiculos_utilizados",
    "descripcion_vehiculos",
    "arma_utilizada",
    "detalle_arma",
    "elemento_sustraido",
    "descripcion_elemento",
    "reseña_hecho",
    "coord_x",
    "coord_y",
    "sexo_victima",
    "edad_victima",
    "nombre_victima",
    "dni_victima",
    "domicilio_victima",
    "nombre_denunciante",
    "dni_denunciante",
    "edad_denunciante",
    "vinculo_denunciante_victima",
    "sexo_denunciante",
    "domicilio_denunciante",
    "mencionado",
    "alias_causante",
    "sexo_causante",
    "edad_causante",
    "dni_causante",
    "domicilio_causante",
    "descripcion_causante",
    "nombre_causante",
    "hecho_resuelto",
    "fecha_allanamiento",
    "hora_allanamiento",
    "mes_allanamiento",
    "direccion_allanamiento",
    "detalle_lugar_allanamiento",
    "descripcion_allanamiento",
    "dependencia_a_cargo",
    "detalle_elementos_secu",
    "elemento_secuestrado",
    "detalle_elemento_secuestrado_1",
    "detalle_elemento_secuestrado_2",
    "detalle_elemento_secuestrado_3",
    "situacion_causante",
    "breve_descripcion_allanamiento",
    "activo_en_dbf",
    "editado_manualmente",
    "fecha_registro",
    "fecha_modificacion",
    "resuelto_por",
  ];
  // Componente modal para Tabla de Atributos
  function AttributeTableModal({
    open,
    onClose,
    selectedIds,
    onApplySelection,
    onLocateInMap,
  }) {
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(0);
    const [limit, setLimit] = useState(100);
    const [col, setCol] = useState("nro_imagen_sumario");
    const [q, setQ] = useState("");
    const [qDebounced, setQDebounced] = useState(q);
    useEffect(() => {
      const t = setTimeout(() => setQDebounced(q), 350);
      return () => clearTimeout(t);
    }, [q]);
    const [orderBy, setOrderBy] = useState("id");
    const [orderDir, setOrderDir] = useState("DESC");
    const [draftSelectedIds, setDraftSelectedIds] = useState(new Set());
    const [selectedRowsById, setSelectedRowsById] = useState({});
    const [editingCell, setEditingCell] = useState(null);
    const [editingValue, setEditingValue] = useState("");
    const [savingCellKey, setSavingCellKey] = useState("");
    const [columnWidths, setColumnWidths] = useState(() =>
      Object.fromEntries(atributosColumns.map((c) => [c, 240])),
    );
    const resizeStateRef = useRef({ column: null, startX: 0, startWidth: 240 });
    const [contextMenu, setContextMenu] = useState(null);
    // Congelar filtros al abrir la tabla para evitar refrescos automáticos por notificaciones/polling
    const filtrosCongeladosRef = useRef(null);

    const normalizeRowId = useCallback((rowOrId) => {
      if (rowOrId && typeof rowOrId === "object") {
        return String(
          rowOrId.id ??
            rowOrId.id_allanamiento ??
            rowOrId.nro_imagen_sumario ??
            "",
        ).trim();
      }
      return String(rowOrId ?? "").trim();
    }, []);

    useEffect(() => {
      if (!open) {
        filtrosCongeladosRef.current = null;
        return;
      }
      // Congelar los filtros actuales al abrir la tabla
      filtrosCongeladosRef.current = {
        filtroComisaria,
        filtroRegional,
        filtroDelito,
        filtroModus,
        filtroElementoSustraido,
        fechaDesde,
        fechaHasta,
        incluirEstafas,
      };
      setDraftSelectedIds(
        new Set(Array.from(selectedIds || []).map((id) => String(id))),
      );
      setSelectedRowsById({});
      setEditingCell(null);
      setEditingValue("");
      setSavingCellKey("");
      setContextMenu(null);
    }, [
      open,
      selectedIds,
      filtroComisaria,
      filtroRegional,
      filtroDelito,
      filtroModus,
      filtroElementoSustraido,
      fechaDesde,
      fechaHasta,
      incluirEstafas,
    ]);

    const onResizeMouseMove = useCallback((event) => {
      const { column, startX, startWidth } = resizeStateRef.current;
      if (!column) return;
      const nextWidth = Math.max(
        120,
        Math.min(900, startWidth + (event.clientX - startX)),
      );
      setColumnWidths((prev) => ({ ...prev, [column]: nextWidth }));
    }, []);

    const stopColumnResize = useCallback(() => {
      resizeStateRef.current = { column: null, startX: 0, startWidth: 240 };
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      document.removeEventListener("mousemove", onResizeMouseMove);
      document.removeEventListener("mouseup", stopColumnResize);
    }, [onResizeMouseMove]);

    const startColumnResize = useCallback(
      (columnName, event) => {
        event.preventDefault();
        event.stopPropagation();
        resizeStateRef.current = {
          column: columnName,
          startX: event.clientX,
          startWidth: columnWidths[columnName] || 240,
        };
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
        document.addEventListener("mousemove", onResizeMouseMove);
        document.addEventListener("mouseup", stopColumnResize);
      },
      [columnWidths, onResizeMouseMove, stopColumnResize],
    );

    useEffect(() => () => stopColumnResize(), [stopColumnResize]);

    useEffect(() => {
      if (!contextMenu) return;
      const closeContextMenu = () => setContextMenu(null);
      const onEsc = (event) => {
        if (event.key === "Escape") setContextMenu(null);
      };

      window.addEventListener("click", closeContextMenu);
      window.addEventListener("resize", closeContextMenu);
      window.addEventListener("keydown", onEsc);
      return () => {
        window.removeEventListener("click", closeContextMenu);
        window.removeEventListener("resize", closeContextMenu);
        window.removeEventListener("keydown", onEsc);
      };
    }, [contextMenu]);

    const toggleRowSelection = useCallback(
      (row) => {
        const key = normalizeRowId(row);
        if (!key) return;

        setDraftSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(key)) next.delete(key);
          else next.add(key);
          return next;
        });

        setSelectedRowsById((prev) => {
          const next = { ...prev };
          if (next[key]) delete next[key];
          else next[key] = row;
          return next;
        });
      },
      [normalizeRowId],
    );

    const guardarEdicionCelda = useCallback(async (row, campo, valor) => {
      const id = row?.id;
      if (id === undefined || id === null || !campo || campo === "id")
        return false;

      const cellKey = `${String(id)}:${String(campo)}`;
      setSavingCellKey(cellKey);

      try {
        const res = await fetch("/api/mapa/actualizar-registro", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, campo, valor }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          alert(data?.error || "No se pudo guardar el campo editado.");
          return false;
        }

        setRows((prev) =>
          prev.map((item) => {
            if (String(item?.id) !== String(id)) return item;
            return { ...item, [campo]: valor };
          }),
        );

        const normalizedId = String(id);
        setSelectedRowsById((prev) => {
          if (!prev[normalizedId]) return prev;
          return {
            ...prev,
            [normalizedId]: {
              ...prev[normalizedId],
              [campo]: valor,
            },
          };
        });

        return true;
      } catch (error) {
        console.error("Error guardando edición en tabla de atributos:", error);
        alert("Error guardando cambios en el registro.");
        return false;
      } finally {
        setSavingCellKey("");
      }
    }, []);

    const iniciarEdicionCelda = useCallback(
      (event, row, campo) => {
        event.stopPropagation();
        if (!row || campo === "id") return;

        const rowId = normalizeRowId(row);
        if (!rowId) return;

        setEditingCell({ rowId, campo });
        setEditingValue(String(row?.[campo] ?? ""));
      },
      [normalizeRowId],
    );

    const cancelarEdicionCelda = useCallback(() => {
      setEditingCell(null);
      setEditingValue("");
    }, []);

    const confirmarEdicionCelda = useCallback(
      async (row, campo) => {
        const rowId = normalizeRowId(row);
        if (
          !editingCell ||
          editingCell.rowId !== rowId ||
          editingCell.campo !== campo
        )
          return;

        const valorAnterior = String(row?.[campo] ?? "");
        const valorNuevo = editingValue;
        setEditingCell(null);

        if (valorNuevo === valorAnterior) {
          setEditingValue("");
          return;
        }

        await guardarEdicionCelda(row, campo, valorNuevo);
        setEditingValue("");
      },
      [editingCell, editingValue, guardarEdicionCelda, normalizeRowId],
    );

    const toCsvCell = useCallback((value) => {
      if (value === null || value === undefined) return '""';
      const raw =
        typeof value === "object"
          ? (() => {
              try {
                return JSON.stringify(value);
              } catch {
                return String(value);
              }
            })()
          : String(value);
      const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      return `"${normalized.replace(/"/g, '""')}"`;
    }, []);

    const fetchData = useCallback(
      async (overrideQ) => {
        try {
          // Usar filtros congelados (capturados al abrir la tabla) para evitar refrescos automáticos
          const f = filtrosCongeladosRef.current || {};
          const fc = f.filtroComisaria;
          const fr = f.filtroRegional;
          const fd = f.filtroDelito;
          const fm = f.filtroModus;
          const fe = f.filtroElementoSustraido;
          const fdesde = f.fechaDesde;
          const fhasta = f.fechaHasta;
          const fincEstafas = f.incluirEstafas;

          const params = new URLSearchParams();
          if (col) params.set("column", col);
          const qToUse =
            typeof overrideQ !== "undefined" ? overrideQ : qDebounced;
          if (qToUse) params.set("q", qToUse);
          params.set("order_by", orderBy);
          params.set("order_dir", orderDir);
          params.set("limit", limit);
          params.set("offset", page * limit);
          // include current map filters (from frozen ref)
          if (fc && fc.length > 0) params.set("id_comisaria", fc.join(","));
          else if (fr && fr !== "" && fr !== "todas")
            params.set("id_regional", fr);
          if (fd) params.set("delito", fd);
          if (fm) params.set("modus_operandi", fm);
          if (fe) params.set("elemento_sustraido", fe);
          if (fdesde) params.set("fecha_desde", fdesde);
          if (fhasta) params.set("fecha_hasta", fhasta);
          params.set("incluir_estafas", fincEstafas ? "1" : "0");
          const token = localStorage.getItem("token");
          const headers = token ? { Authorization: `Bearer ${token}` } : {};
          const res = await fetch(
            `/api/registros/atributos?${params.toString()}`,
            { headers },
          );
          console.log(
            "GET /api/registros/atributos",
            res.status,
            res.statusText,
          );
          if (!res.ok) {
            const txt = await res.text();
            console.error("Error cargando atributos, status:", res.status, txt);
            if (res.status === 401)
              alert("No autorizado: por favor inicia sesión");
            setRows([]);
            setTotal(0);
            return;
          }
          const data = await res.json();
          console.log(
            "Atributos recibidos:",
            data && data.rows ? data.rows.length : 0,
            "filas, total=",
            data.total,
          );
          setRows(data.rows || []);
          setTotal(data.total || 0);
        } catch (e) {
          console.error("Error cargando atributos:", e);
        }
      },
      [col, qDebounced, orderBy, orderDir, limit, page],
    );

    // Evitar que cambios en la identidad de `fetchData` disparen el efecto.
    // Guardamos la referencia actual en un ref y dispararemos solo cuando `open` cambie.
    const fetchDataRef = useRef(null);
    useEffect(() => {
      fetchDataRef.current = fetchData;
    }, [fetchData]);
    useEffect(() => {
      if (open) {
        fetchDataRef.current && fetchDataRef.current();
      }
    }, [open]);

    const aplicarYCerrar = useCallback(() => {
      if (onApplySelection) {
        const selectedRows = Object.values(selectedRowsById).filter((row) =>
          draftSelectedIds.has(normalizeRowId(row)),
        );
        onApplySelection(new Set(draftSelectedIds), selectedRows);
      }

      if (onClose) onClose();
    }, [
      draftSelectedIds,
      selectedRowsById,
      normalizeRowId,
      onApplySelection,
      onClose,
    ]);

    if (!open) return null;

    return ReactDOM.createPortal(
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.75)",
          zIndex: 10000,
          display: "flex",
          alignItems: "stretch",
          justifyContent: "center",
        }}
        onClick={aplicarYCerrar}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            background: "#fff",
            width: "96%",
            height: "90vh",
            borderRadius: 8,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              padding: "10px 14px",
              display: "flex",
              gap: 10,
              alignItems: "center",
              borderBottom: "1px solid #eee",
            }}
          >
            <strong>Tabla de Atributos</strong>
            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                gap: 8,
                alignItems: "center",
              }}
            >
              <select
                value={col}
                onChange={(e) => setCol(e.target.value)}
                style={{ padding: 6 }}
              >
                {atributosColumns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                placeholder="Valor (LIKE)"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setPage(0);
                    fetchData(q);
                  }
                }}
                style={{ padding: 6 }}
              />
              <button
                onClick={() => {
                  setPage(0);
                  fetchData(q);
                }}
                style={{ padding: "6px 10px" }}
              >
                Buscar
              </button>
              <button onClick={aplicarYCerrar} style={{ padding: "6px 10px" }}>
                Aplicar y cerrar
              </button>
            </div>
          </div>
          <div style={{ flex: 1, overflow: "auto" }}>
            <table
              style={{
                borderCollapse: "collapse",
                width: "max-content",
                minWidth: "100%",
                tableLayout: "fixed",
              }}
            >
              <thead>
                <tr>
                  <th
                    style={{
                      position: "sticky",
                      top: 0,
                      background: "#f6f6f6",
                      padding: 8,
                      borderBottom: "1px solid #ddd",
                      width: 44,
                      minWidth: 44,
                      maxWidth: 44,
                    }}
                  >
                    ✓
                  </th>
                  <th
                    style={{
                      position: "sticky",
                      top: 0,
                      background: "#f6f6f6",
                      padding: 8,
                      borderBottom: "1px solid #ddd",
                      width: 70,
                      minWidth: 70,
                      maxWidth: 70,
                    }}
                  >
                    #
                  </th>
                  {atributosColumns.map((c) => (
                    <th
                      key={c}
                      onClick={() => {
                        if (orderBy === c)
                          setOrderDir((d) => (d === "ASC" ? "DESC" : "ASC"));
                        else {
                          setOrderBy(c);
                          setOrderDir("ASC");
                        }
                        setPage(0);
                      }}
                      style={{
                        position: "sticky",
                        top: 0,
                        background: "#f6f6f6",
                        padding: 8,
                        borderBottom: "1px solid #ddd",
                        cursor: "pointer",
                        width: columnWidths[c] || 240,
                        minWidth: 120,
                        maxWidth: 900,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <span
                          style={{
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            flex: 1,
                          }}
                        >
                          {c}
                          {orderBy === c
                            ? orderDir === "ASC"
                              ? " ▲"
                              : " ▼"
                            : ""}
                        </span>
                        <span
                          title={"Redimensionar " + c}
                          onMouseDown={(event) => startColumnResize(c, event)}
                          onClick={(event) => event.stopPropagation()}
                          style={{
                            display: "inline-block",
                            width: 10,
                            minWidth: 10,
                            alignSelf: "stretch",
                            cursor: "col-resize",
                            borderRight: "2px solid #b8b8b8",
                            opacity: 0.8,
                          }}
                        />
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const key = normalizeRowId(r);
                  const selected = draftSelectedIds.has(key);
                  return (
                    <tr
                      key={r.id ?? i}
                      onClick={(event) => {
                        event.stopPropagation();
                        toggleRowSelection(r);
                      }}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setContextMenu({
                          x: event.clientX,
                          y: event.clientY,
                          row: r,
                        });
                      }}
                      style={{
                        borderBottom: "1px solid #eee",
                        background: selected ? "#fff8b3" : "transparent",
                        cursor: "pointer",
                      }}
                    >
                      <td
                        style={{
                          padding: 6,
                          width: 44,
                          minWidth: 44,
                          maxWidth: 44,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={!!selected}
                          onChange={(event) => {
                            event.stopPropagation();
                            toggleRowSelection(r);
                          }}
                        />
                      </td>
                      <td
                        style={{
                          padding: 6,
                          width: 70,
                          minWidth: 70,
                          maxWidth: 70,
                        }}
                      >
                        {r.id}
                      </td>
                      {atributosColumns.map((c) => {
                        const isEditing =
                          editingCell &&
                          editingCell.rowId === key &&
                          editingCell.campo === c;
                        const isSaving =
                          savingCellKey === `${String(r.id)}:${String(c)}`;

                        return (
                          <td
                            key={c}
                            title={String(r[c] ?? "")}
                            onClick={(event) =>
                              iniciarEdicionCelda(event, r, c)
                            }
                            style={{
                              padding: 6,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              width: columnWidths[c] || 240,
                              minWidth: 120,
                              maxWidth: 900,
                              cursor: c === "id" ? "default" : "text",
                              background: isEditing ? "#fffbe6" : undefined,
                            }}
                          >
                            {isEditing ? (
                              <input
                                autoFocus
                                value={editingValue}
                                onChange={(event) =>
                                  setEditingValue(event.target.value)
                                }
                                onClick={(event) => event.stopPropagation()}
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") {
                                    event.preventDefault();
                                    confirmarEdicionCelda(r, c);
                                  } else if (event.key === "Escape") {
                                    event.preventDefault();
                                    cancelarEdicionCelda();
                                  }
                                }}
                                onBlur={() => confirmarEdicionCelda(r, c)}
                                style={{
                                  width: "100%",
                                  minWidth: 80,
                                  border: "1px solid #4a90d9",
                                  borderRadius: 4,
                                  padding: "4px 6px",
                                  fontSize: 12,
                                  boxSizing: "border-box",
                                }}
                              />
                            ) : (
                              <span style={{ opacity: isSaving ? 0.55 : 1 }}>
                                {String(r[c] ?? "")}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {contextMenu && (
            <div
              style={{
                position: "fixed",
                top: contextMenu.y,
                left: contextMenu.x,
                background: "#fff",
                border: "1px solid #d0d7de",
                borderRadius: 8,
                boxShadow: "0 8px 20px rgba(0,0,0,0.2)",
                padding: 6,
                zIndex: 12000,
                minWidth: 160,
              }}
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  if (onLocateInMap) onLocateInMap(contextMenu.row);
                  setContextMenu(null);
                }}
                style={{
                  width: "100%",
                  border: "none",
                  background: "#fff",
                  color: "#222",
                  padding: "8px 10px",
                  textAlign: "left",
                  borderRadius: 6,
                  cursor: "pointer",
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                Ver en el mapa
              </button>
            </div>
          )}
          <div
            style={{
              padding: 8,
              borderTop: "1px solid #eee",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <div>Total: {total}</div>
            <div>Seleccionados: {draftSelectedIds.size}</div>
            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                gap: 8,
                alignItems: "center",
              }}
            >
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
              >
                Anterior
              </button>
              <span>
                Página {page + 1} / {Math.max(1, Math.ceil(total / limit))}
              </span>
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={(page + 1) * limit >= total}
              >
                Siguiente
              </button>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(parseInt(e.target.value, 10));
                  setPage(0);
                }}
              >
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={250}>250</option>
                <option value={500}>500</option>
              </select>
              <button
                onClick={() => {
                  // export current rows to CSV
                  if (!rows || rows.length === 0)
                    return alert("No hay filas para exportar");
                  const cols = Array.from(new Set(["id", ...atributosColumns]));
                  const delimiter = ";";
                  const header = cols.map((c) => toCsvCell(c)).join(delimiter);
                  const body = rows
                    .map((r) =>
                      cols.map((c) => toCsvCell(r[c])).join(delimiter),
                    )
                    .join("\r\n");
                  const csv = "\uFEFF" + header + "\r\n" + body;
                  const blob = new Blob([csv], {
                    type: "text/csv;charset=utf-8;",
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `atributos_export_${Date.now()}.csv`;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(url);
                }}
                style={{ padding: "6px 10px" }}
              >
                Exportar CSV
              </button>
              <button
                onClick={aplicarYCerrar}
                style={{ padding: "6px 10px", fontWeight: 600 }}
              >
                Aplicar selección
              </button>
            </div>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  // Abrir la tabla de atributos en una ventana separada para evitar refrescos automáticos del SPA.
  const popupAtributosRef = useRef(null);
  const openAttributeTablePopup = useCallback((initialSelectedIds = null) => {
    try {
      const filtersSnapshot = {
        filtroComisaria,
        filtroRegional,
        filtroDelito,
        filtroModus,
        filtroElementoSustraido,
        fechaDesde,
        fechaHasta,
        incluirEstafas,
      };
      const payload = {
        filters: filtersSnapshot,
        selectedIds: Array.from(initialSelectedIds || selectedAtributos || []),
        atributosColumns,
        exportFilePrefix: "atributos_export_",
        token:
          window.localStorage && window.localStorage.getItem
            ? window.localStorage.getItem("token")
            : null,
      };
      const features =
        "width=1100,height=700,left=200,top=100,resizable=1,scrollbars=1";
      const popup = window.open("", "_atributos_popup_", features);
      if (!popup) {
        alert(
          "No se pudo abrir la ventana de atributos. Por favor permita popups.",
        );
        return;
      }
      popup.document.title = "Tabla de Atributos";
      popup.__atributosPayload = payload;
      const popupInitScript = function () {
        const payload = window.__atributosPayload || {};
        const columns = payload.atributosColumns || [];
        let page = 0;
        let limit = 100;
        const selected = new Set(payload.selectedIds || []);
        const root = document.getElementById("tableContainer");
        const colSelect = document.getElementById("colSelect");

        columns.forEach((c) => {
          const o = document.createElement("option");
          o.value = c;
          o.innerText = c;
          colSelect.appendChild(o);
        });
        colSelect.value = "nro_imagen_sumario";

        document
          .getElementById("qInput")
          .addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
              page = 0;
              fetchAndRender();
            }
          });
        document
          .getElementById("searchBtn")
          .addEventListener("click", function () {
            page = 0;
            fetchAndRender();
          });
        document
          .getElementById("prevBtn")
          .addEventListener("click", function () {
            if (page > 0) {
              page--;
              fetchAndRender();
            }
          });
        document
          .getElementById("nextBtn")
          .addEventListener("click", function () {
            page++;
            fetchAndRender();
          });
        document
          .getElementById("applyBtn")
          .addEventListener("click", function () {
            const ids = Array.from(selected);
            const rows = window.currentRows || [];
            if (window.opener && !window.opener.closed) {
              window.opener.postMessage(
                {
                  type: "atributos_popup_aplicar",
                  ids: ids,
                  rows: rows.filter((r) => ids.includes(String(r.id))),
                },
                "*",
              );
            } else {
              alert("Ventana principal no disponible");
            }
          });
        document
          .getElementById("exportBtn")
          .addEventListener("click", function () {
            const rows = window.currentRows || [];
            if (!rows || rows.length === 0) {
              alert("No hay filas para exportar");
              return;
            }
            const cols = Array.from(new Set(["id", ...columns]));
            const delimiter = ";";
            const header = cols.map((c) => toCsvCell(c)).join(delimiter);
            const body = rows
              .map((r) => cols.map((c) => toCsvCell(r[c])).join(delimiter))
              .join("\r\n");
            const csv = "\uFEFF" + header + "\r\n" + body;
            const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download =
              (payload.exportFilePrefix || "atributos_export_") +
              Date.now() +
              ".csv";
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
          });
        document
          .getElementById("closeBtn")
          .addEventListener("click", function () {
            window.close();
          });

        async function fetchAndRender() {
          const params = new URLSearchParams();
          params.set("column", colSelect.value || "");
          const q = document.getElementById("qInput").value || "";
          if (q) params.set("q", q);
          params.set("order_by", "id");
          params.set("order_dir", "DESC");
          params.set("limit", limit);
          params.set("offset", page * limit);
          const f = payload.filters || {};
          if (Array.isArray(f.filtroComisaria) && f.filtroComisaria.length > 0)
            params.set("id_comisaria", f.filtroComisaria.join(","));
          else if (
            f.filtroRegional &&
            f.filtroRegional !== "" &&
            f.filtroRegional !== "todas"
          )
            params.set("id_regional", f.filtroRegional);
          if (f.filtroDelito) params.set("delito", f.filtroDelito);
          if (f.filtroModus) params.set("modus_operandi", f.filtroModus);
          if (f.filtroElementoSustraido)
            params.set("elemento_sustraido", f.filtroElementoSustraido);
          if (f.fechaDesde) params.set("fecha_desde", f.fechaDesde);
          if (f.fechaHasta) params.set("fecha_hasta", f.fechaHasta);
          params.set("incluir_estafas", f.incluirEstafas ? "1" : "0");

          try {
            const token =
              payload && payload.token
                ? payload.token
                : window.localStorage && window.localStorage.getItem
                  ? window.localStorage.getItem("token")
                  : null;
            const headers = token ? { Authorization: "Bearer " + token } : {};
            const res = await fetch(
              "/api/registros/atributos?" + params.toString(),
              { headers, credentials: "same-origin" },
            );
            if (!res.ok) {
              root.innerHTML =
                '<div style="color:red">Error cargando datos</div>';
              return;
            }
            const data = await res.json();
            const rows = data.rows || [];
            const total = data.total || 0;
            window.currentRows = rows;
            renderTable(rows);
            const totalPages = Math.max(1, Math.ceil(total / limit));
            document.getElementById("pageInfo").innerText =
              `Página ${page + 1} de ${totalPages} | Total: ${total} registros`;
          } catch (e) {
            root.innerHTML =
              '<div style="color:red">Error cargando datos</div>';
            console.error(e);
          }
        }

        function renderTable(rows) {
          root.innerHTML = "";
          const table = document.createElement("table");
          table.style.width = "100%";
          table.style.borderCollapse = "collapse";
          table.style.fontSize = "13px";

          const thead = document.createElement("thead");
          const headerRow = document.createElement("tr");
          headerRow.style.backgroundColor = "#f8f9fa";
          headerRow.style.borderBottom = "2px solid #d0d7de";

          const headers = ["✓", "#", ...columns];
          const columnWidths = {};
          headers.forEach((h) => {
            columnWidths[h] = 100;
          });

          headers.forEach((h, idx) => {
            const th = document.createElement("th");
            th.innerText = h;
            th.style.border = "1px solid #d0d7de";
            th.style.padding = "8px 6px";
            th.style.textAlign = "left";
            th.style.fontWeight = "600";
            th.style.whiteSpace = "nowrap";
            th.style.userSelect = "none";
            th.style.width = columnWidths[h] + "px";
            th.style.minWidth = "50px";
            th.style.position = "relative";

            if (idx < headers.length - 1) {
              const resizer = document.createElement("div");
              resizer.style.position = "absolute";
              resizer.style.right = "0";
              resizer.style.top = "0";
              resizer.style.bottom = "0";
              resizer.style.width = "5px";
              resizer.style.cursor = "col-resize";
              resizer.style.userSelect = "none";

              let isResizing = false;
              let startX = 0;
              let startWidth = 0;

              resizer.addEventListener("mousedown", (e) => {
                isResizing = true;
                startX = e.pageX;
                startWidth = th.offsetWidth;
                e.preventDefault();
                document.body.style.userSelect = "none";
                document.body.style.cursor = "col-resize";
              });

              document.addEventListener("mousemove", (e) => {
                if (!isResizing) return;
                const diff = e.pageX - startX;
                const newWidth = Math.max(50, startWidth + diff);
                th.style.width = newWidth + "px";
                columnWidths[h] = newWidth;
              });

              document.addEventListener("mouseup", () => {
                if (isResizing) {
                  isResizing = false;
                  document.body.style.userSelect = "";
                  document.body.style.cursor = "";
                }
              });

              th.appendChild(resizer);
            }

            headerRow.appendChild(th);
          });

          thead.appendChild(headerRow);
          table.appendChild(thead);

          const tbody = document.createElement("tbody");
          rows.forEach((r, rowIdx) => {
            const tr = document.createElement("tr");
            if (rowIdx % 2 === 0) tr.style.backgroundColor = "#f9fafb";
            tr.style.borderBottom = "1px solid #e5e7eb";
            tr.addEventListener("mouseenter", () => {
              tr.style.backgroundColor = "#eff6ff";
            });
            tr.addEventListener("mouseleave", () => {
              tr.style.backgroundColor = rowIdx % 2 === 0 ? "#f9fafb" : "#fff";
            });

            const id =
              (r.id || r.nro_imagen_sumario || r.id_allanamiento || "") + "";
            const tdCheck = document.createElement("td");
            tdCheck.style.border = "1px solid #d0d7de";
            tdCheck.style.padding = "6px";
            tdCheck.style.textAlign = "center";
            tdCheck.style.width = columnWidths["✓"] + "px";

            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.checked = selected.has(String(id));
            cb.style.cursor = "pointer";
            cb.addEventListener("change", function (e) {
              if (e.target.checked) selected.add(String(id));
              else selected.delete(String(id));
            });
            tdCheck.appendChild(cb);
            tr.appendChild(tdCheck);

            const tdNum = document.createElement("td");
            tdNum.innerText = id;
            tdNum.style.border = "1px solid #d0d7de";
            tdNum.style.padding = "6px";
            tdNum.style.fontFamily = "monospace";
            tdNum.style.fontSize = "12px";
            tdNum.style.width = columnWidths["#"] + "px";
            tr.appendChild(tdNum);

            columns.forEach((c) => {
              const td = document.createElement("td");
              td.innerText = String(r[c] ?? "");
              td.style.border = "1px solid #d0d7de";
              td.style.padding = "6px";
              td.style.wordWrap = "break-word";
              td.style.maxWidth = "300px";
              td.style.overflow = "hidden";
              td.style.textOverflow = "ellipsis";
              td.title = String(r[c] ?? "");
              if (columnWidths[c]) td.style.width = columnWidths[c] + "px";
              tr.appendChild(td);
            });
            tbody.appendChild(tr);
          });
          table.appendChild(tbody);
          root.appendChild(table);
        }

        fetchAndRender();
      };

      const toCsvCell = function (value) {
        if (value === null || value === undefined) return '""';
        const raw =
          typeof value === "object"
            ? (() => {
                try {
                  return JSON.stringify(value);
                } catch {
                  return String(value);
                }
              })()
            : String(value);
        const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
        return '"' + normalized.replace(/"/g, '""') + '"';
      };

      const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Tabla de Atributos</title><style>html,body{height:100%;margin:0;padding:0} body{font-family:'Segoe UI',Arial,sans-serif;display:flex;flex-direction:column;background:#fafafa;color:#222} .header{padding:12px 14px;border-bottom:2px solid #d0d7de;display:flex;align-items:center;gap:12px;background:#fff;font-weight:600;font-size:14px} .header .actions{margin-left:auto;display:flex;gap:8px;align-items:center} .content{flex:1;display:flex;flex-direction:column;gap:8px;padding:10px;min-height:0;overflow:hidden} .toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap} .toolbar input{flex:1;min-width:220px;padding:8px;border:1px solid #d0d7de;border-radius:4px;font-size:13px} .toolbar select{padding:8px;border:1px solid #d0d7de;border-radius:4px;font-size:13px} .table-container{flex:1;overflow:auto;border:1px solid #d0d7de;background:#fff;border-radius:4px} .footer{padding:10px 14px;border-top:1px solid #e5e7eb;display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fff;font-size:12px} .pager{display:flex;gap:6px;align-items:center;flex-wrap:wrap} button{padding:8px 12px;border:1px solid #d0d7de;background:#fff;border-radius:4px;cursor:pointer;font-size:13px;font-weight:500;transition:all 0.2s} button:hover{background:#f3f4f6;border-color:#9ca3af} button.primary{background:#2563eb;color:#fff;border-color:#1d4ed8} button.primary:hover{background:#1d4ed8;border-color:#1d4ed8} select,input[type=text]{padding:8px;border:1px solid #d0d7de;border-radius:4px;font-size:13px} table{table-layout:auto}</style></head>
<body>
<div class="header"><strong>Tabla de Atributos</strong><div class="actions"><button id="exportBtn">Exportar CSV</button><button id="applyBtn" class="primary">Aplicar selección</button><button id="closeBtn">Cerrar</button></div></div>
<div class="content"><div class="toolbar"><select id="colSelect"></select><input id="qInput" placeholder="Valor (LIKE)"><button id="searchBtn">Buscar</button></div><div id="tableContainer" class="table-container"></div></div>
<div class="footer"><div class="pager"><button id="prevBtn">Anterior</button><span id="pageInfo">Pagina</span><button id="nextBtn">Siguiente</button></div></div>
</body></html>`;
      popup.document.open();
      popup.document.write(html);
      popup.document.close();
      const script = popup.document.createElement("script");
      script.textContent = `const toCsvCell=${toCsvCell.toString()};(${popupInitScript.toString()})();`;
      popup.document.body.appendChild(script);
      popupAtributosRef.current = popup;
    } catch (e) {
      console.error("Error abriendo popup de atributos:", e);
      alert("Error abriendo la ventana de atributos.");
    }
  }, []);

  useEffect(() => {
    if (mostrarTablaAtributos) {
      openAttributeTablePopup();
      setMostrarTablaAtributos(false);
    }
  }, [mostrarTablaAtributos, openAttributeTablePopup]);

  useEffect(() => {
    return () => {
      try {
        if (popupAtributosRef.current && !popupAtributosRef.current.closed)
          popupAtributosRef.current.close();
      } catch (e) {}
    };
  }, []);
  const [modalComisariaData, setModalComisariaData] = useState(null); // { nombre, registros }
  const comisariasRef = useRef([]); // Para guardar todas las comisarías
  const [delitos, setDelitos] = useState([]);
  const [modusOperandi, setModusOperandi] = useState([]);
  const [elementosSustraidos, setElementosSustraidos] = useState([]);
  const [loading, setLoading] = useState(false); // Comienza en false, no carga nada
  const [renderizando, setRenderizando] = useState(false); // true cuando está renderizando marcadores en el mapa
  const [vistaHeatmap, setVistaHeatmap] = useState(
    estadoInicial?.vistaHeatmap ?? false,
  ); // false = puntos por defecto
  const [usarClustering, setUsarClustering] = useState(
    estadoInicial?.usarClustering ?? false,
  ); // Activar/desactivar clustering
  const [modoEdicion, setModoEdicion] = useState(false); // Modo para editar posiciones de puntos
  const [cambiosPendientes, setCambiosPendientes] = useState([]); // Array de {id, lat, lng} sin confirmar
  const [medicionActiva, setMedicionActiva] = useState(false); // Modo medición de distancias activo
  const [mostrarJurisdicciones, setMostrarJurisdicciones] = useState(
    estadoInicial?.mostrarJurisdicciones ?? false,
  );
  const [mostrarIconosComisarias, setMostrarIconosComisarias] = useState(
    estadoInicial?.mostrarIconosComisarias ?? true,
  ); // Controla si se muestran los iconos de comisarías en KML
  const [mostrarBarrios, setMostrarBarrios] = useState(
    estadoInicial?.mostrarBarrios ?? false,
  );
  const [barriosDisponibles, setBarriosDisponibles] = useState([]);
  const [barriosSeleccionados, setBarriosSeleccionados] = useState(
    estadoInicial?.barriosSeleccionados ?? [],
  );
  const [mostrarTrailersGaritas, setMostrarTrailersGaritas] = useState(
    estadoInicial?.mostrarTrailersGaritas ?? false,
  );
  const [numTrailers, setNumTrailers] = useState(0);
  const [numGaritas, setNumGaritas] = useState(0);
  const [numComisarias, setNumComisarias] = useState(0);
  const [numFronterizos, setNumFronterizos] = useState(0);
  const [registrosExcluidosCuadro, setRegistrosExcluidosCuadro] = useState(
    new Set(),
  );
  const toggleRegistroCuadro = (id) =>
    setRegistrosExcluidosCuadro((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const [menuBarriosAbierto, setMenuBarriosAbierto] = useState(false);
  const [exportandoMapa, setExportandoMapa] = useState(false);

  // Estado para modal de selección de hechos
  const [mostrarModalHechos, setMostrarModalHechos] = useState(false);
  const [hechosParaModal, setHechosParaModal] = useState([]);
  const [datosExportacionPendiente, setDatosExportacionPendiente] =
    useState(null);

  // Estado para panel de Street View
  const [mostrarStreetView, setMostrarStreetView] = useState(false);
  const [coordenadasStreetView, setCoordenadsStreetView] = useState({
    lat: 0,
    lng: 0,
  });

  // Estado para buscador de hechos
  const [busquedaHecho, setBusquedaHecho] = useState("");
  const [buscadorHechoVisible, setBuscadorHechoVisible] = useState(false);

  // Función helper para obtener hoy en formato YYYY-MM-DD
  const obtenerHoy = () => {
    const hoy = new Date();
    return hoy.toISOString().split("T")[0];
  };
  const [sugerenciasBusqueda, setSugerenciasBusqueda] = useState([]);
  const [mostrarSugerencias, setMostrarSugerencias] = useState(false);
  const [cargandoBusqueda, setCargandoBusqueda] = useState(false);
  const busquedaDebounceRef = useRef(null);
  const buscadorRef = useRef(null);

  // ========== ESTADOS PARA PANEL DE CONTROL VISUAL ==========
  const [panelVisualAbierto, setPanelVisualAbierto] = useState(false);
  const crearFiltrosVisualesIniciales = () => ({
    // Checkboxes principales - TODOS DESMARCADOS por defecto
    hurtos: false,
    robos: false,
    robosAgravados: false,
    tentativasHurto: false,
    tentativasRobo: false,
    tentativasRoboAgravado: false,
    esclarecidosHurtos: false,
    esclarecidosRobos: false,
    esclarecidosRobosAgravados: false,
    esclarecidosTentativasHurto: false,
    esclarecidosTentativasRobo: false,
    esclarecidosTentativasRoboAgravado: false,
    // Modalidades específicas (todas desmarcadas por defecto)
    modalidadesHurto: Object.keys(DELITOS_CONFIG.HURTO.modalidades).reduce(
      (acc, m) => ({ ...acc, [m]: false }),
      {},
    ),
    modalidadesRobo: Object.keys(DELITOS_CONFIG.ROBO.modalidades).reduce(
      (acc, m) => ({ ...acc, [m]: false }),
      {},
    ),
    modalidadesRoboAgravado: Object.keys(
      DELITOS_CONFIG.ROBO_AGRAVADO.modalidades,
    ).reduce((acc, m) => ({ ...acc, [m]: false }), {}),
    modalidadesTentativasHurto: Object.keys(
      DELITOS_CONFIG.HURTO.modalidades,
    ).reduce((acc, m) => ({ ...acc, [m]: false }), {}),
    modalidadesTentativasRobo: Object.keys(
      DELITOS_CONFIG.ROBO.modalidades,
    ).reduce((acc, m) => ({ ...acc, [m]: false }), {}),
    modalidadesTentativasRoboAgravado: Object.keys(
      DELITOS_CONFIG.ROBO_AGRAVADO.modalidades,
    ).reduce((acc, m) => ({ ...acc, [m]: false }), {}),
  });
  const [usarFiltrosVisuales, setUsarFiltrosVisuales] = useState(false); // Inicia siempre desactivado
  const [incluirEstafas, setIncluirEstafas] = useState(
    estadoInicial?.incluirEstafas ?? false,
  ); // Filtro para estafas (excluyendo cuentos del tío cuando false)
  const [seccionesExpandidas, setSeccionesExpandidas] = useState(
    estadoInicial?.seccionesExpandidas ?? {
      hurtos: false,
      robos: false,
      robosAgravados: false,
      tentativasHurto: false,
      tentativasRobo: false,
      tentativasRoboAgravado: false,
    },
  );
  const [filtrosVisuales, setFiltrosVisuales] = useState(
    crearFiltrosVisualesIniciales,
  );

  // Filtros
  const [filtroRegional, setFiltroRegional] = useState(
    estadoInicial?.filtroRegional ?? "",
  );
  const [filtroComisaria, setFiltroComisaria] = useState(
    estadoInicial?.filtroComisaria?.length > 0
      ? estadoInicial.filtroComisaria
      : null,
  );

  const [filtroDelito, setFiltroDelito] = useState(
    estadoInicial?.filtroDelito ?? "",
  );
  const [filtroModus, setFiltroModus] = useState(
    estadoInicial?.filtroModus ?? "",
  );
  const [filtroElementoSustraido, setFiltroElementoSustraido] = useState(
    estadoInicial?.filtroElementoSustraido ?? "",
  );
  const [fechaDesde, setFechaDesde] = useState(
    () => estadoInicial?.fechaDesde ?? "2026-01-01",
  );
  const [fechaHasta, setFechaHasta] = useState(() => {
    if (estadoInicial?.fechaHasta) return estadoInicial.fechaHasta;
    const hoy = new Date();
    return hoy.toISOString().split("T")[0];
  });
  const [ventanaAlertasPeriodo, setVentanaAlertasPeriodo] = useState(() =>
    estadoInicial?.ventanaAlertasPeriodo === "semana_actual"
      ? "semana_actual"
      : "ultimas_2_semanas",
  );
  const periodoNotificacionesInicial =
    estadoInicial?.ventanaAlertasNotificacionesPeriodo ??
    estadoInicial?.ventanaAlertasPeriodo;
  const [
    ventanaAlertasNotificacionesPeriodo,
    setVentanaAlertasNotificacionesPeriodo,
  ] = useState(() =>
    periodoNotificacionesInicial === "semana_actual"
      ? "semana_actual"
      : "ultimas_2_semanas",
  );

  // Visibilidad de registros en mapa
  const [mostrarRegistros, setMostrarRegistros] = useState(true);
  const [soloErrores, setSoloErrores] = useState(true);

  // Estado del zoom y centro del mapa (refs para no causar re-render)
  const zoomRef = useRef(estadoInicial?.zoom ?? 13);
  const centroRef = useRef(estadoInicial?.centro ?? [-26.8083, -65.2176]);

  // Estado para tipo de mapa: 'claro' | 'oscuro' | 'satelite'
  const [tipoMapa, setTipoMapa] = useState(estadoInicial?.tipoMapa ?? "claro");

  // Función para actualizar zoom sin causar re-render
  const actualizarZoom = (nuevoZoom) => {
    zoomRef.current = nuevoZoom;
  };

  // Función para actualizar centro sin causar re-render
  const actualizarCentro = (nuevoCentro) => {
    centroRef.current = nuevoCentro;
  };

  // Panel de registros filtrados
  const [panelRegistrosAbierto, setPanelRegistrosAbierto] = useState(false);
  const [busquedaRegistros, setBusquedaRegistros] = useState("");

  // Verificar si hay filtros aplicados (incluye filtros visuales)
  const hayFiltrosVisualesActivos =
    usarFiltrosVisuales &&
    (filtrosVisuales.hurtos ||
      filtrosVisuales.robos ||
      filtrosVisuales.robosAgravados ||
      filtrosVisuales.tentativasHurto ||
      filtrosVisuales.tentativasRobo ||
      filtrosVisuales.tentativasRoboAgravado ||
      filtrosVisuales.esclarecidosHurtos ||
      filtrosVisuales.esclarecidosRobos ||
      filtrosVisuales.esclarecidosRobosAgravados ||
      filtrosVisuales.esclarecidosTentativasHurto ||
      filtrosVisuales.esclarecidosTentativasRobo ||
      filtrosVisuales.esclarecidosTentativasRoboAgravado);

  const hayFiltrosAplicados =
    (filtroComisaria !== null && filtroComisaria.length > 0) ||
    filtroDelito ||
    filtroModus ||
    filtroElementoSustraido ||
    fechaDesde !== "2026-01-01" ||
    fechaHasta !== obtenerHoy() ||
    hayFiltrosVisualesActivos;

  // Limpia todos los filtros y deja el mapa en estado inicial
  const limpiarFiltros = () => {
    setBusquedaHecho("");
    setFiltroRegional("");
    setFiltroComisaria(null);
    setFiltroDelito("");
    setFiltroModus("");
    setFiltroElementoSustraido("");
    setFechaDesde("2026-01-01");
    setFechaHasta(obtenerHoy());
    setVentanaAlertasPeriodo("ultimas_2_semanas");
    setVentanaAlertasNotificacionesPeriodo("ultimas_2_semanas");
    setMostrarRegistros(true);
    setSoloErrores(false);
    setIncluirEstafas(false);
    setUsarFiltrosVisuales(false);
    setFiltrosVisuales(crearFiltrosVisualesIniciales());
    setRegistros({ type: "FeatureCollection", features: [] });
    setHechosAnterior(new Set());
    setAlertasRobosAgravados([]);
    setAlertasMapaGrupos([]);
    setAlertasLugaresGrupos([]);
    setAlertasHechoIds(new Set());
    setMostrarAlertasEnMapa(false);
    setRenderizando(false);
    if (pointManagerRef.current) pointManagerRef.current.limpiarTodos();
  };

  // ========== ESTADOS PARA NOTIFICACIONES EN TIEMPO REAL ==========
  const [notificaciones, setNotificaciones] = useState([]); // Empieza vacío
  const [socket, setSocket] = useState(null);
  const [mostrarNotificaciones, setMostrarNotificaciones] = useState(false);
  const [hechosAnterior, setHechosAnterior] = useState(new Set()); // Para detectar hechos nuevos
  const [maRef, setMaRef] = useState(null); // Referencia del mapa para centrado
  const [alertasProximidad, setAlertasProximidad] = useState([]); // Grupos de hechos en 500m de la ventana temporal activa
  const [alertasRobosAgravados, setAlertasRobosAgravados] = useState([]); // Alertas individuales de robo agravado (sin tentativa)

  // ========== ESTADOS PARA HAMBURGUESA Y ALERTAS EN MAPA ==========
  const [menuHamburguesaAbierto, setMenuHamburguesaAbierto] = useState(false);
  const [mostrarAlertasEnMapa, setMostrarAlertasEnMapa] = useState(false);
  const [alertasMapaGrupos, setAlertasMapaGrupos] = useState([]);
  const [alertasLugaresGrupos, setAlertasLugaresGrupos] = useState([]);
  const [alertasHechoIds, setAlertasHechoIds] = useState(new Set());
  const [cargandoAlertas, setCargandoAlertas] = useState(false);
  const [tipoAlertaBusqueda, setTipoAlertaBusqueda] = useState("zonas"); // 'zonas' | 'lugares' | 'ambas'
  const [alertaHechoDetalle, setAlertaHechoDetalle] = useState(null); // hecho seleccionado para ver detalle completo
  const [alertaHechoDetalleIndex, setAlertaHechoDetalleIndex] = useState(0); // índice cuando hay múltiples registros
  const ventanaAlertasPeriodoRef = useRef(ventanaAlertasNotificacionesPeriodo);
  const filtroComisariaRef = useRef(filtroComisaria);
  const comisariasPermitidasAlertasRef = useRef(null);

  useEffect(() => {
    ventanaAlertasPeriodoRef.current = ventanaAlertasNotificacionesPeriodo;
  }, [ventanaAlertasNotificacionesPeriodo]);

  useEffect(() => {
    filtroComisariaRef.current = filtroComisaria;
  }, [filtroComisaria]);

  const obtenerRangoAlertas = (
    periodoPreferido = ventanaAlertasPeriodoRef.current,
  ) => {
    const periodo =
      periodoPreferido === "semana_actual"
        ? "semana_actual"
        : "ultimas_2_semanas";
    const hoy = new Date();
    const hoySinHora = new Date(
      hoy.getFullYear(),
      hoy.getMonth(),
      hoy.getDate(),
    );
    const desde = new Date(hoySinHora);

    if (periodo === "semana_actual") {
      const diaSemana = hoySinHora.getDay();
      const diasDesdeLunes = diaSemana === 0 ? 6 : diaSemana - 1;
      desde.setDate(hoySinHora.getDate() - diasDesdeLunes);
    } else {
      desde.setDate(hoySinHora.getDate() - 13);
    }

    return {
      periodo,
      desde: desde.toISOString().split("T")[0],
      hasta: hoySinHora.toISOString().split("T")[0],
    };
  };

  const normalizarGruposProximidad = (
    grupos = [],
    radioDefecto = 150,
    tipo = "zona",
  ) => {
    return (Array.isArray(grupos) ? grupos : []).map((grupo, index) => {
      const idBase =
        grupo?.id !== undefined && grupo?.id !== null
          ? String(grupo.id)
          : `${tipo}-${index}`;
      const radio = Number(grupo?.radio) || radioDefecto;
      return {
        ...grupo,
        id: `${idBase}-r${Math.round(radio)}`,
        radio,
        tipoAlertaProximidad: tipo,
      };
    });
  };

  const obtenerComisariasAlertasActivas = () => {
    const seleccionadas = filtroComisariaRef.current;
    if (Array.isArray(seleccionadas) && seleccionadas.length > 0) {
      return seleccionadas.map((id) => String(id));
    }

    if (!esOperadorRestringido) {
      return null;
    }

    const permitidas = comisariasPermitidasAlertasRef.current;
    if (Array.isArray(permitidas) && permitidas.length > 0) {
      return permitidas.map((id) => String(id));
    }

    return [];
  };

  const filtrarGruposPorComisariasPermitidas = (grupos = []) => {
    if (!Array.isArray(grupos)) return [];

    const comisariasActivas = obtenerComisariasAlertasActivas();
    if (!Array.isArray(comisariasActivas) || comisariasActivas.length === 0) {
      return esOperadorRestringido ? [] : grupos;
    }

    const idsPermitidos = new Set(comisariasActivas.map(String));
    return grupos
      .map((grupo) => {
        const hechosFiltrados = (grupo?.hechos || []).filter((hecho) => {
          const idComisaria =
            hecho?.id_comisaria ?? hecho?.idComisaria ?? hecho?.comisaria_id;
          if (idComisaria === undefined || idComisaria === null) return false;
          return idsPermitidos.has(String(idComisaria));
        });

        if (hechosFiltrados.length < 3) return null;

        const coordsValidas = hechosFiltrados
          .map((hecho) => ({
            lat: Number(hecho?.lat),
            lng: Number(hecho?.lng),
          }))
          .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng));

        const centroLat =
          coordsValidas.length > 0
            ? coordsValidas.reduce((acc, c) => acc + c.lat, 0) /
              coordsValidas.length
            : Number(grupo?.centroLat);
        const centroLng =
          coordsValidas.length > 0
            ? coordsValidas.reduce((acc, c) => acc + c.lng, 0) /
              coordsValidas.length
            : Number(grupo?.centroLng);
        const delitos = [
          ...new Set(hechosFiltrados.map((h) => h?.delito).filter(Boolean)),
        ];

        return {
          ...grupo,
          hechos: hechosFiltrados,
          cantidad: hechosFiltrados.length,
          centroLat: Number.isFinite(centroLat) ? centroLat : grupo?.centroLat,
          centroLng: Number.isFinite(centroLng) ? centroLng : grupo?.centroLng,
          delitos,
        };
      })
      .filter(Boolean);
  };

  const esRoboAgravadoNoTentativa = (props = {}) => {
    const delito = normalizarTextoAlerta(
      props.delito_cometido ||
        props.delito ||
        props.tipo_delito ||
        props.tipo ||
        "",
    );
    if (
      !delito.includes("ROBO") ||
      !delito.includes("AGRAV") ||
      delito.includes("TENTAT")
    ) {
      return false;
    }

    const modalidad = normalizarTextoAlerta(
      props.modus_operandi || props.modus || "",
    );
    return MODALIDADES_ROBO_AGRAVADO_ALERTA.some((token) =>
      modalidad.includes(token),
    );
  };

  const construirAlertasRobosAgravados = (features = []) => {
    const vistos = new Set();
    return (Array.isArray(features) ? features : [])
      .filter(
        (feature) =>
          feature?.properties && esRoboAgravadoNoTentativa(feature.properties),
      )
      .map((feature, index) => {
        const props = feature.properties || {};
        const baseId =
          props.id ??
          props.id_allanamiento ??
          props.nro_imagen_sumario ??
          `${props.fecha_delito || props.fecha || "sin-fecha"}-${index}`;
        const fecha =
          props.fecha_delito_date ||
          props.fecha_delito ||
          props.fecha ||
          props.fecha_registro ||
          "";

        return {
          id: `agravado-${String(baseId)}`,
          fecha,
          hecho: feature,
        };
      })
      .filter((alerta) => {
        if (!alerta?.id || vistos.has(alerta.id)) return false;
        vistos.add(alerta.id);
        return true;
      })
      .sort((a, b) => {
        const fechaA = Date.parse(String(a.fecha || "")) || 0;
        const fechaB = Date.parse(String(b.fecha || "")) || 0;
        return fechaB - fechaA;
      })
      .slice(0, MAX_ALERTAS_ROBOS_AGRAVADOS_NOTIFICACIONES);
  };

  const cargarAlertasRobosAgravados = async () => {
    try {
      const comisariasActivas = obtenerComisariasAlertasActivas();
      if (
        esOperadorRestringido &&
        (!Array.isArray(comisariasActivas) || comisariasActivas.length === 0)
      ) {
        setAlertasRobosAgravados([]);
        return;
      }

      const { desde, hasta } = obtenerRangoAlertas();
      const params = new URLSearchParams();
      params.set("fecha_desde", desde);
      params.set("fecha_hasta", hasta);

      if (Array.isArray(comisariasActivas) && comisariasActivas.length > 0) {
        comisariasActivas.forEach((id) => params.append("id_comisaria", id));
      }

      const response = await fetch(
        `http://localhost:3001/api/mapa/registros?${params}`,
      );
      const data = await response.json();
      const features = Array.isArray(data?.features) ? data.features : [];
      setAlertasRobosAgravados(construirAlertasRobosAgravados(features));
    } catch (error) {
      console.error("Error cargando alertas de robos agravados:", error);
    }
  };

  const construirAlertasHechoIds = (tipo, gruposZonas, gruposLugares) => {
    const ids = new Set();
    if (tipo !== "lugares") {
      (gruposZonas || []).forEach((g) => {
        (g.hechos || []).forEach((h) => ids.add(String(h.id)));
      });
    }
    if (tipo !== "zonas") {
      (gruposLugares || []).forEach((g) => {
        (g.hechos || []).forEach((h) => ids.add(String(h.id)));
      });
    }
    return ids;
  };

  // Helper: abrir registro completo. Acepta objeto parcial o id. Se asegura de traer 'relato' y 'causantes' antes de setear.
  const abrirRegistroCompleto = async (recOrId) => {
    try {
      let rec = recOrId;
      const id =
        typeof recOrId === "object"
          ? recOrId.id || recOrId.id_allanamiento || recOrId.nro_imagen_sumario
          : recOrId;
      if (!rec || (!rec.relato && !rec["reseña_hecho"] && !rec.reseña_hecho)) {
        // intentar enriquecer: buscar causantes y usar campos existentes
        try {
          const token = localStorage.getItem("token");
          // Obtener causantes si existe endpoint
          const resp = await fetch(
            `http://localhost:3001/api/registros/${id}/causantes`,
            { headers: { Authorization: `Bearer ${token}` } },
          );
          const caus = resp.ok ? await resp.json() : [];
          if (!rec) rec = {};
          rec.causantes = caus;
        } catch (e) {
          // ignore
        }
      }
      // Normalizar campo relato si viene con otro nombre
      if (rec && !rec.relato && (rec["reseña_hecho"] || rec.reseña_hecho))
        rec.relato = rec["reseña_hecho"] || rec.reseña_hecho;
      setAlertaHechoDetalle(rec);
      setAlertaHechoDetalleIndex(0);
    } catch (e) {
      console.error("Error abriendo registro completo:", e);
      setAlertaHechoDetalle(recOrId);
      setAlertaHechoDetalleIndex(0);
    }
  };

  // Normalizar registros antes de abrir el modal (canonicalizar campos comunes)
  const normalizeRegistrosForModal = (list) => {
    if (!Array.isArray(list)) return [];
    return list.map((item) => {
      const r = { ...item };
      if (!r.modus_operandi)
        r.modus_operandi =
          r.modus || r.modalidad || r.modus_operando || r.modo || null;
      if (!r.delito)
        r.delito =
          r.delito_cometido ||
          r.delitoCometido ||
          r.tipo_delito ||
          r.delito ||
          null;
      if (
        !r.relato &&
        (r["reseña_hecho"] || r.reseña_hecho || r.resena || r.resena_hecho)
      ) {
        r.relato =
          r["reseña_hecho"] || r.reseña_hecho || r.resena || r.resena_hecho;
      }
      return r;
    });
  };

  // ========== ESTADOS PARA AGREGAR HECHO ==========
  const [modoAgregarHecho, setModoAgregarHecho] = useState(false);
  const [ventanaAgregarHecho, setVentanaAgregarHecho] = useState(null);

  // ========== ESTADOS PARA ANÁLISIS DE POLÍGONO ==========
  const [modoPoligono, setModoPoligono] = useState(false);
  const modoPoligonoRef = useRef(false);
  useEffect(() => {
    modoPoligonoRef.current = modoPoligono;
  }, [modoPoligono]);
  const [puntosPoligonoCount, setPuntosPoligonoCount] = useState(0); // solo contador para UI
  const [poligonoFijo, setPoligonoFijo] = useState(null);
  const [registrosEnPoligono, setRegistrosEnPoligono] = useState([]);

  // Función global para que el popup KML pueda consultar registros
  window.__consultarComisariaKML = async (nombre) => {
    try {
      // Extraer número de comisaría del nombre del KML (ej: "COMISARIA 15A" → 15)
      const matchNum = nombre.toUpperCase().match(/(\d+)/);
      const numCria = matchNum ? parseInt(matchNum[1], 10) : null;

      // Filtrar registrosVisibles por jurisdiccion (formato esperado: "URC_COMISARIA_15" o similar)
      // También fallback a comisaria por si jurisdiccion está vacía
      const regs = registrosVisibles
        .filter((f) => {
          // Intentar extraer número del campo jurisdiccion
          const jur = (f.properties.jurisdiccion || "").toUpperCase();
          const com = (f.properties.comisaria || "").toUpperCase();
          if (numCria) {
            // Extraer número de jurisdiccion (ej: URC_COMISARIA_15 → 15)
            const jurMatch = jur.match(/(\d+)/);
            if (jurMatch && parseInt(jurMatch[1], 10) === numCria) return true;
            // Fallback: buscar en comisaria
            const comMatch = com.match(/(\d+)/);
            if (comMatch && parseInt(comMatch[1], 10) === numCria) return true;
          }
          return false;
        })
        .map((f) => f.properties);

      if (regs.length === 0) {
        alert(
          `No se encontraron registros para "${nombre}" en el período actual.\nVerificá que haya datos cargados para las fechas seleccionadas.`,
        );
        return;
      }

      // Buscar ID de la comisaría en todasLasComisarias para la comparativa
      const comisariaMatch = numCria
        ? todasLasComisarias.find((c) => {
            const n = (c.nombre || c.name || "").toUpperCase();
            const m = n.match(/(\d+)/);
            return m && parseInt(m[1], 10) === numCria;
          })
        : null;
      const filtroComisariaModal = comisariaMatch ? [comisariaMatch.id] : null;

      setModalComisariaData({
        nombre,
        registros: normalizeRegistrosForModal(regs),
        filtroComisaria: filtroComisariaModal,
        numerosZona: numCria ? [numCria] : null,
      });
    } catch (e) {
      console.error("Error consultando comisaría:", e);
      alert("Error al consultar registros de la comisaría.");
    }
  };
  const [modalPoligonoAbierto, setModalPoligonoAbierto] = useState(false);
  const [modalCuadroAbierto, setModalCuadroAbierto] = useState(false);
  const capturadorPoligonoRef = React.useRef(null); // para llamar cerrar desde botón

  // ========== HANDLERS POLÍGONO ==========
  const iniciarPoligono = () => {
    setPoligonoFijo(null);
    setPuntosPoligonoCount(0);
    setModoPoligono(true);
  };

  const eliminarPoligono = () => {
    setPoligonoFijo(null);
    setPuntosPoligonoCount(0);
    setModoPoligono(false);
    setRegistrosEnPoligono([]);
    setModalPoligonoAbierto(false);
  };

  // Recibe los puntos finales desde CapturadorPoligono
  const cerrarPoligono = (poly) => {
    if (!poly || poly.length < 3) return;
    setPoligonoFijo(poly);
    setModoPoligono(false);
    setPuntosPoligonoCount(0);
    // Calcular registros dentro del polígono
    const dentro = registrosVisibles
      .filter((f) => {
        const lat = f.geometry.coordinates[1];
        const lng = f.geometry.coordinates[0];
        return puntoEnPoligono(lat, lng, poly);
      })
      .map((f) => f.properties);
    setRegistrosEnPoligono(dentro);
    setModalPoligonoAbierto(true);
  };

  // Cargar regionales al inicio
  useEffect(() => {
    fetch("http://localhost:3001/api/mapa/regionales")
      .then((res) => res.json())
      .then((data) => setRegionales(data))
      .catch((err) => console.error("Error cargando regionales:", err));
  }, []);

  // Cargar todas las comisarías al inicio
  useEffect(() => {
    const usuarioData = localStorage.getItem("usuario");
    const usuarioLocal = usuarioData ? JSON.parse(usuarioData) : null;
    const esOperadorRestringido =
      (usuarioLocal?.rol === "operador" || usuarioLocal?.rol === "analisis") &&
      usuarioLocal?.id_operador;

    fetch("http://localhost:3001/api/mapa/comisarias")
      .then((res) => res.json())
      .then(async (data) => {
        if (esOperadorRestringido) {
          // Traer sólo las comisarías asignadas al operador
          try {
            const token = localStorage.getItem("token");
            const res = await fetch(
              "http://localhost:3001/api/operadores/mi-perfil",
              {
                headers: { Authorization: `Bearer ${token}` },
              },
            );
            const perfil = await res.json();
            const misIds = new Set(
              (perfil.comisarias || []).map((c) => c.id_comisaria || c.id),
            );
            const filtradas = data.filter((c) => misIds.has(c.id));
            setTodasLasComisarias(filtradas);
            setComisarias(filtradas);
            comisariasRef.current = filtradas;
            comisariasPermitidasAlertasRef.current = filtradas.map((c) =>
              String(c.id),
            );
            // Pre-aplicar filtro a sus comisarías
            setFiltroComisaria(filtradas.map((c) => c.id));
          } catch (err) {
            console.error(
              "Error cargando perfil para restricción de comisarías:",
              err,
            );
            setTodasLasComisarias(data);
            setComisarias(data);
            comisariasRef.current = data;
            comisariasPermitidasAlertasRef.current = [];
          }
        } else {
          setTodasLasComisarias(data);
          setComisarias(data);
          comisariasRef.current = data; // sincronizar ref para el popup KML
          comisariasPermitidasAlertasRef.current = null;
        }
      })
      .catch((err) => console.error("Error cargando comisarías:", err));
  }, []);

  // (dropdown comisaria se gestiona internamente en MenuFiltros)

  // Filtrar comisarías cuando cambia la regional (solo para usuarios no restringidos)
  useEffect(() => {
    const usuarioData = localStorage.getItem("usuario");
    const usuarioLocal = usuarioData ? JSON.parse(usuarioData) : null;
    const esOperadorRestringido =
      (usuarioLocal?.rol === "operador" || usuarioLocal?.rol === "analisis") &&
      usuarioLocal?.id_operador;
    if (esOperadorRestringido) return; // operadores y analisis no pueden cambiar el filtro de regional

    if (filtroRegional === "") {
      setComisarias(todasLasComisarias);
    } else if (filtroRegional === "todas") {
      setComisarias(todasLasComisarias);
    } else {
      const filtradas = todasLasComisarias.filter(
        (c) => c.id_regional === parseInt(filtroRegional),
      );
      setComisarias(filtradas);
    }
  }, [filtroRegional, todasLasComisarias]);

  const normalizarClaveComisaria = useCallback((valor = "") => {
    return String(valor || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
  }, []);

  const nombreComisariaCatalogo = useCallback((comisaria = {}) => {
    return (
      comisaria?.nombre ||
      comisaria?.nombre_comisaria ||
      comisaria?.dependencia ||
      ""
    );
  }, []);

  const obtenerComisariaIdFeature = useCallback(
    (feature, catalogo = todasLasComisarias) => {
      const props = feature?.properties || {};
      const idDirecto =
        props.id_comisaria ?? props.idComisaria ?? props.comisaria_id;
      if (
        idDirecto !== undefined &&
        idDirecto !== null &&
        String(idDirecto).trim() !== ""
      ) {
        return String(idDirecto);
      }
      const clave = normalizarClaveComisaria(
        props.comisaria || props.dependencia || props.jurisdiccion || "",
      );
      if (!clave) return null;
      const encontrada = (catalogo || []).find(
        (c) => normalizarClaveComisaria(nombreComisariaCatalogo(c)) === clave,
      );
      return encontrada ? String(encontrada.id) : null;
    },
    [todasLasComisarias, normalizarClaveComisaria, nombreComisariaCatalogo],
  );

  // Cargar lista de delitos
  useEffect(() => {
    fetch("http://localhost:3001/api/mapa/delitos")
      .then((res) => res.json())
      .then((data) => setDelitos(data))
      .catch((err) => console.error("Error cargando delitos:", err));
  }, []);

  // Guardar estado en localStorage cuando cambian los filtros o configuraciones
  useEffect(() => {
    const guardarEstado = () => {
      const estadoAGuardar = {
        filtroRegional,
        filtroComisaria,
        filtroDelito,
        filtroModus,
        filtroElementoSustraido,
        fechaDesde,
        fechaHasta,
        ventanaAlertasPeriodo,
        ventanaAlertasNotificacionesPeriodo,
        vistaHeatmap,
        usarClustering,
        mostrarJurisdicciones,
        mostrarIconosComisarias,
        mostrarBarrios,
        barriosSeleccionados,
        mostrarTrailersGaritas,
        incluirEstafas,
        filtrosVisuales,
        seccionesExpandidas,
        tipoMapa,
        zoom: zoomRef.current,
        centro: centroRef.current,
      };

      localStorage.setItem("mapaDelitosEstado", JSON.stringify(estadoAGuardar));
    };

    guardarEstado();
  }, [
    filtroRegional,
    filtroComisaria,
    filtroDelito,
    filtroModus,
    filtroElementoSustraido,
    fechaDesde,
    fechaHasta,
    vistaHeatmap,
    usarClustering,
    mostrarJurisdicciones,
    mostrarIconosComisarias,
    mostrarBarrios,
    barriosSeleccionados,
    mostrarTrailersGaritas,
    usarFiltrosVisuales,
    incluirEstafas,
    filtrosVisuales,
    seccionesExpandidas,
    tipoMapa,
    ventanaAlertasPeriodo,
    ventanaAlertasNotificacionesPeriodo,
  ]);

  // ========== VERIFICACIÓN PASIVA DE PROXIMIDAD (ventana acotada) ==========
  const verificarProximidad = async () => {
    try {
      const comisariasActivas = obtenerComisariasAlertasActivas();
      if (
        esOperadorRestringido &&
        (!Array.isArray(comisariasActivas) || comisariasActivas.length === 0)
      ) {
        setAlertasProximidad([]);
        return;
      }

      const { desde, hasta, periodo } = obtenerRangoAlertas();
      const baseParams = new URLSearchParams({
        desde,
        hasta,
        minimo: "3",
        periodo,
      });
      if (Array.isArray(comisariasActivas) && comisariasActivas.length > 0) {
        baseParams.set("comisarias", comisariasActivas.join(","));
      }

      const zonasParams = new URLSearchParams(baseParams);
      zonasParams.set("radio", "150");
      const lugaresParams = new URLSearchParams(baseParams);
      lugaresParams.set("radio", "50");

      const [zonasResponse, lugaresResponse] = await Promise.all([
        fetch(
          `http://localhost:3001/api/mapa/alertas-proximidad?${zonasParams}`,
        ),
        fetch(
          `http://localhost:3001/api/mapa/alertas-proximidad?${lugaresParams}`,
        ),
      ]);

      const zonasData = await zonasResponse.json();
      const lugaresData = await lugaresResponse.json();

      const zonasFiltradas = filtrarGruposPorComisariasPermitidas(
        zonasData?.grupos || [],
      );
      const lugaresFiltrados = filtrarGruposPorComisariasPermitidas(
        lugaresData?.grupos || [],
      );

      const gruposCombinados = [
        ...normalizarGruposProximidad(zonasFiltradas, 150, "zona"),
        ...normalizarGruposProximidad(lugaresFiltrados, 50, "lugar"),
      ];

      setAlertasProximidad(gruposCombinados);
    } catch (error) {
      console.error("Error verificando proximidad:", error);
    }
  };

  // ========== CARGAR ALERTAS DE PROXIMIDAD EN MAPA POR PERÍODO ==========
  const cargarAlertasEnMapa = async () => {
    setCargandoAlertas(true);
    setLoading(true);
    try {
      const desde = fechaDesde;
      const hasta = fechaHasta;
      if (!desde || !hasta) {
        alert(
          "Defini un rango de fechas en Filtros (Desde/Hasta) para buscar alertas.",
        );
        return;
      }
      if (desde > hasta) {
        alert(
          'El rango de fechas es invalido: "Desde" no puede ser mayor que "Hasta".',
        );
        return;
      }

      const baseParams = new URLSearchParams({ desde, hasta, minimo: "3" });

      // Aplicar filtro de comisaría a las alertas (si el usuario lo seleccionó)
      if (filtroComisaria !== null && filtroComisaria.length > 0) {
        filtroComisaria.forEach((id) => baseParams.append("comisarias", id));
      } else if (
        filtroRegional &&
        filtroRegional !== "" &&
        filtroRegional !== "todas"
      ) {
        baseParams.append("regional", filtroRegional);
      }

      // Aplicar filtro de delito a las alertas (si el usuario lo seleccionó)
      if (filtroDelito && filtroDelito.trim() !== "") {
        baseParams.append("delito", filtroDelito);
      }

      // Aplicar filtro de modus_operandi a las alertas (si el usuario lo seleccionó)
      if (filtroModus && filtroModus.trim() !== "") {
        baseParams.append("modus_operandi", filtroModus);
      }

      // Aplicar filtro de elemento_sustraido a las alertas (si el usuario lo seleccionó)
      if (filtroElementoSustraido && filtroElementoSustraido.trim() !== "") {
        baseParams.append("elemento_sustraido", filtroElementoSustraido);
      }

      const zonasParams = new URLSearchParams(baseParams);
      zonasParams.set("radio", 150);
      const lugaresParams = new URLSearchParams(baseParams);
      lugaresParams.set("radio", 50);

      const registroParams = new URLSearchParams();
      if (filtroComisaria !== null && filtroComisaria.length > 0) {
        filtroComisaria.forEach((id) =>
          registroParams.append("id_comisaria", id),
        );
      } else if (
        filtroRegional &&
        filtroRegional !== "" &&
        filtroRegional !== "todas"
      ) {
        registroParams.append("id_regional", filtroRegional);
      }
      registroParams.set("fecha_desde", desde);
      registroParams.set("fecha_hasta", hasta);

      // Agregar filtros de delito/modus/elemento a los registros también
      if (filtroDelito && filtroDelito.trim() !== "") {
        registroParams.append("delito", filtroDelito);
      }
      if (filtroModus && filtroModus.trim() !== "") {
        registroParams.append("modus_operandi", filtroModus);
      }
      if (filtroElementoSustraido && filtroElementoSustraido.trim() !== "") {
        registroParams.append("elemento_sustraido", filtroElementoSustraido);
      }

      const [zonasRes, lugaresRes, registroRes] = await Promise.all([
        tipoAlertaBusqueda !== "lugares"
          ? fetch(
              `http://localhost:3001/api/mapa/alertas-proximidad-mapa?${zonasParams}`,
            )
          : Promise.resolve(null),
        tipoAlertaBusqueda !== "zonas"
          ? fetch(
              `http://localhost:3001/api/mapa/alertas-proximidad-mapa?${lugaresParams}`,
            )
          : Promise.resolve(null),
        fetch(`http://localhost:3001/api/mapa/registros?${registroParams}`),
      ]);

      const zonasData = zonasRes ? await zonasRes.json() : { grupos: [] };
      const lugaresData = lugaresRes ? await lugaresRes.json() : { grupos: [] };
      const registroData = await registroRes.json();

      const gruposZonas = zonasData.grupos || [];
      const gruposLugares = lugaresData.grupos || [];

      setAlertasMapaGrupos(gruposZonas);
      setAlertasLugaresGrupos(gruposLugares);

      const ids = construirAlertasHechoIds(
        tipoAlertaBusqueda,
        gruposZonas,
        gruposLugares,
      );
      setAlertasHechoIds(ids);
      setMostrarAlertasEnMapa(ids.size > 0);

      if (registroData.features) {
        const features = !incluirEstafas
          ? registroData.features.filter((f) => {
              const d = (f.properties.delito || "").toUpperCase();
              return (
                !d.includes("ESTAFA") ||
                f.properties.modus_operandi === "CUENTO_DEL_TIO"
              );
            })
          : registroData.features;
        setRegistros({ ...registroData, features });
      }

      if (ids.size === 0) {
        alert(
          `No se encontraron alertas de proximidad para el rango ${desde} a ${hasta}.`,
        );
      }
    } catch (e) {
      console.error("Error cargando alertas en mapa:", e);
      alert("Error al buscar alertas de proximidad.");
    } finally {
      setCargandoAlertas(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    const ids = construirAlertasHechoIds(
      tipoAlertaBusqueda,
      alertasMapaGrupos,
      alertasLugaresGrupos,
    );
    setAlertasHechoIds(ids);
  }, [tipoAlertaBusqueda, alertasMapaGrupos, alertasLugaresGrupos]);

  useEffect(() => {
    verificarProximidad();
    cargarAlertasRobosAgravados();
  }, [ventanaAlertasNotificacionesPeriodo, filtroComisaria]);

  // ========== CONEXIÓN SOCKET.IO PARA NOTIFICACIONES EN TIEMPO REAL ==========
  useEffect(() => {
    // Cargar notificaciones pendientes al inicializar
    const cargarNotificacionesPendientes = async () => {
      try {
        const response = await fetch(
          "http://localhost:3001/api/registros/notificaciones-pendientes",
        );
        const data = await response.json();

        if (data.hechos && data.hechos.length > 0) {
          // Filtrar duplicados por nro_imagen_sumario e id_allanamiento
          const seenSumarios = new Set();
          const seenAllanamientos = new Set();

          const hechosUnicos = data.hechos.filter((hecho) => {
            const props = hecho.properties;
            const sumario = props?.nro_imagen_sumario;
            const allanamiento = props?.id_allanamiento;

            // Si tiene nro_imagen_sumario y ya lo vimos, filtrar
            if (sumario && seenSumarios.has(sumario)) {
              return false;
            }
            if (sumario) seenSumarios.add(sumario);

            // Si tiene id_allanamiento y ya lo vimos, filtrar
            if (allanamiento && seenAllanamientos.has(allanamiento)) {
              return false;
            }
            if (allanamiento) seenAllanamientos.add(allanamiento);

            return true;
          });

          const notificacionesPendientes = hechosUnicos
            .map((hecho, index) => ({
              id: hecho.properties?.id || Date.now() + index,
              hecho: hecho,
              timestamp: new Date(),
              leida: false,
            }))
            .slice(0, 50);

          if (notificacionesPendientes.length > 0) {
            console.log(
              `📥 Cargadas ${notificacionesPendientes.length} notificaciones pendientes (filtradas duplicados)`,
            );
            setNotificaciones(notificacionesPendientes);
          }
        }
      } catch (error) {
        console.error("Error cargando notificaciones pendientes:", error);
      }
    };

    // Cargar pendientes primero y luego refrescar alertas para evitar race condition
    cargarNotificacionesPendientes().then(async () => {
      await Promise.all([verificarProximidad(), cargarAlertasRobosAgravados()]);
    });

    const socketConnection = io("http://localhost:3001");
    setSocket(socketConnection);

    socketConnection.on("connect", () => {
      console.log("✅ Conectado a notificaciones en tiempo real");
    });

    socketConnection.on("nuevos-hechos", (data) => {
      console.log("🔔 Nuevos hechos recibidos:", data);

      // Los hechos nuevos que llegan por socket siempre se muestran
      // (no se filtran por localStorage porque son nuevos)
      const nuevosHechos = data.hechos;
      console.log("📊 Cantidad de hechos nuevos:", nuevosHechos.length);

      if (nuevosHechos.length === 0) {
        console.log("ℹ️ No hay hechos nuevos");
        return;
      }

      // Filtrar hechos que no sean duplicados por nro_imagen_sumario o id_allanamiento
      setNotificaciones((currentNotifs) => {
        // Obtener valores ya existentes en las notificaciones actuales
        const existingSumarios = new Set();
        const existingAllanamientos = new Set();

        currentNotifs.forEach((notif) => {
          const props = notif.hecho?.properties;
          if (props?.nro_imagen_sumario) {
            existingSumarios.add(props.nro_imagen_sumario);
          }
          if (props?.id_allanamiento) {
            existingAllanamientos.add(props.id_allanamiento);
          }
        });

        // Filtrar hechos nuevos que no sean duplicados
        const hechosFiltrados = nuevosHechos.filter((hecho) => {
          const props = hecho.properties;
          const sumario = props?.nro_imagen_sumario;
          const allanamiento = props?.id_allanamiento;

          // Si tiene nro_imagen_sumario y ya existe, filtrar
          if (sumario && existingSumarios.has(sumario)) {
            console.log(`🚫 Hecho filtrado por sumario duplicado: ${sumario}`);
            return false;
          }

          // Si tiene id_allanamiento y ya existe, filtrar
          if (allanamiento && existingAllanamientos.has(allanamiento)) {
            console.log(
              `🚫 Hecho filtrado por allanamiento duplicado: ${allanamiento}`,
            );
            return false;
          }

          return true;
        });

        console.log(
          "✅ Hechos después de filtrar duplicados:",
          hechosFiltrados.length,
        );

        if (hechosFiltrados.length === 0) {
          console.log("ℹ️ Todos los hechos nuevos eran duplicados");
          return currentNotifs;
        }

        // Crear notificaciones para los hechos filtrados
        const nuevasNotificaciones = hechosFiltrados.map((hecho, index) => ({
          id: hecho.properties?.id || Date.now() + index,
          hecho: hecho,
          timestamp: new Date(),
          leida: false,
        }));

        console.log("✅ Notificaciones creadas:", nuevasNotificaciones.length);
        console.log(
          "📝 IDs de notificaciones:",
          nuevasNotificaciones.map((n) => n.id),
        );

        const combined = [...nuevasNotificaciones, ...currentNotifs].slice(
          0,
          50,
        );
        console.log(
          "📦 Total notificaciones después de agregar:",
          combined.length,
        );

        // Reproducir sonido si hay notificaciones nuevas
        if (nuevasNotificaciones.length > 0 && "Notification" in window) {
          try {
            new Notification("🔔 Nuevos Hechos", {
              body: `${nuevasNotificaciones.length} nuevo(s) hecho(s) registrado(s)`,
              icon: "/notification-icon.png",
              tag: "nuevos-hechos",
            });
          } catch (e) {
            console.log("Notificación no disponible");
          }
        }

        return combined;
      });

      // Re-verificar alertas tras detectar nuevos hechos
      setTimeout(() => {
        verificarProximidad();
        cargarAlertasRobosAgravados();
      }, 3000);
    });

    socketConnection.on("alertas-proximidad", (data) => {
      console.log(
        "⚠️ Alertas de proximidad recibidas por socket:",
        data.grupos?.length,
      );
      const zonasSocketFiltradas = filtrarGruposPorComisariasPermitidas(
        data?.grupos || [],
      );
      const zonasSocket = normalizarGruposProximidad(
        zonasSocketFiltradas,
        150,
        "zona",
      );
      setAlertasProximidad((prev) => {
        const lugaresPrevios = (Array.isArray(prev) ? prev : []).filter(
          (grupo) =>
            Number(grupo?.radio) === 50 ||
            grupo?.tipoAlertaProximidad === "lugar",
        );
        return [...zonasSocket, ...lugaresPrevios];
      });
    });

    socketConnection.on("disconnect", () => {
      console.log("❌ Desconectado de notificaciones");
    });

    return () => {
      socketConnection.disconnect();
    };
  }, []);

  // Limpiar puntos temporales al desmontar
  useEffect(() => {
    return () => {
      if (pointManagerRef.current) {
        pointManagerRef.current.limpiarTodos();
      }
    };
  }, []);

  // Solicitar permisos para notificaciones del navegador
  useEffect(() => {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    fetch("http://localhost:3001/api/mapa/elementos-sustraidos")
      .then((res) => res.json())
      .then((data) => setElementosSustraidos(data))
      .catch((err) =>
        console.error("Error cargando elementos sustraídos:", err),
      );
  }, []);

  // Cargar modus operandi cuando cambia el delito
  useEffect(() => {
    if (filtroDelito) {
      fetch(
        `http://localhost:3001/api/mapa/modus-operandi/${encodeURIComponent(filtroDelito)}`,
      )
        .then((res) => res.json())
        .then((data) => {
          // Filtrar #OTROS
          const modalidadesFiltradas = data.filter((m) => m !== "#OTROS");
          setModusOperandi(modalidadesFiltradas);
          // Resetear filtro de modus si el delito no tiene modus disponibles
          if (modalidadesFiltradas.length === 0) {
            setFiltroModus("");
          }
        })
        .catch((err) => console.error("Error cargando modus operandi:", err));
    } else {
      setModusOperandi([]);
      setFiltroModus("");
    }
  }, [filtroDelito]);

  // Escuchar mensajes de la ventana popup de agregar hecho
  useEffect(() => {
    const handleMessage = (event) => {
      // Verificar que el mensaje viene de la misma origen
      if (event.origin !== window.location.origin) return;

      if (event.data.type === "HECHO_AGREGADO") {
        console.log("✅ Hecho agregado exitosamente:", event.data.data);

        // Recargar registros para mostrar el nuevo hecho
        if (filtroComisaria && filtroComisaria.length > 0) {
          cargarRegistros();
        }

        // Cerrar la ventana popup si aún está abierta
        if (ventanaAgregarHecho && !ventanaAgregarHecho.closed) {
          ventanaAgregarHecho.close();
        }
        setVentanaAgregarHecho(null);

        // Mostrar notificación de éxito
        alert("✅ Hecho registrado exitosamente en el mapa");
      }
    };

    window.addEventListener("message", handleMessage);

    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, [filtroComisaria, ventanaAgregarHecho]);

  // Funciones para notificaciones
  const abrirModalPoligonoDesdeAlerta = (grupo) => {
    const hechos = Array.isArray(grupo?.hechos) ? grupo.hechos : [];
    if (hechos.length === 0) return;

    const registrosNormalizados = normalizeRegistrosForModal(
      hechos.map((hecho) => ({
        ...hecho,
        delito_cometido:
          hecho?.delito || hecho?.delito_cometido || hecho?.tipo_delito || "",
        delito:
          hecho?.delito || hecho?.delito_cometido || hecho?.tipo_delito || "",
        modus_operandi: hecho?.modus_operandi || hecho?.modus || "",
        fecha_delito: hecho?.fecha_delito || hecho?.fecha || "",
        fecha: hecho?.fecha || hecho?.fecha_delito || "",
        nro_imagen_sumario: hecho?.nro_imagen_sumario || hecho?.sumario || "",
        id_allanamiento: hecho?.id_allanamiento || hecho?.allanamiento || "",
      })),
    );

    setRegistrosEnPoligono(registrosNormalizados);
    setModalPoligonoAbierto(true);
  };

  const cerrarAlertaVisualActual = useCallback(() => {
    const map = maRef;
    const ref = circuloTemporalRef.current;
    if (!map || !ref) return;

    clearInterval(ref.pulseInterval);
    try {
      map.off("click", ref.clickHandler);
    } catch (e) {}
    try {
      ref.inner?.off("click", ref.openModalHandler);
    } catch (e) {}
    try {
      ref.outer?.off("click", ref.openModalHandler);
    } catch (e) {}
    try {
      ref.closeMarker?.off("click", ref.closeHandler);
    } catch (e) {}
    try {
      map.removeLayer(ref.inner);
    } catch (e) {}
    try {
      map.removeLayer(ref.outer);
    } catch (e) {}
    try {
      map.removeLayer(ref.closeMarker);
    } catch (e) {}
    (ref.markers || []).forEach((marker) => {
      try {
        map.removeLayer(marker);
      } catch (e) {}
    });
    circuloTemporalRef.current = null;
  }, [maRef]);

  const getRadioAlertaBuffer = useCallback((radio) => {
    const r = Number(radio) || 0;
    if (!r) return 0;
    if (r >= 120) return 200;
    return Math.round(r * 1.6);
  }, []);

  // Muestra un círculo de alerta temporal sobre el mapa (se autodestruye en 1 minuto)
  const mostrarCirculoTemporal = (lat, lng, radio, grupo) => {
    const map = maRef;
    if (!map || !map.addLayer) return;

    cerrarAlertaVisualActual(); // siempre limpiar el anterior primero

    // Crear pane de alta prioridad para los puntos (por encima de círculos, overlays y popups)
    if (!map.getPane("alertaPointsPane")) {
      const pane = map.createPane("alertaPointsPane");
      pane.style.zIndex = 850;
      pane.style.pointerEvents = "none"; // el pane en sí none, pero los hijos con auto
    } else {
      map.getPane("alertaPointsPane").style.zIndex = 850;
    }

    const radioBuffer = getRadioAlertaBuffer(radio) || Math.round(radio * 1.6);

    // Círculo interior relleno (zona real)
    const inner = L.circle([lat, lng], {
      radius: radio,
      color: "#ff4500",
      fillColor: "#ff4500",
      fillOpacity: 0.12,
      weight: 2.5,
      className: "circulo-alerta-inner",
    }).addTo(map);

    // Círculo exterior pulsante
    const outer = L.circle([lat, lng], {
      radius: radioBuffer,
      color: "#ff4500",
      fillColor: "transparent",
      fillOpacity: 0,
      weight: 1.5,
      dashArray: "10, 6",
      opacity: 0.7,
      className: "circulo-alerta-outer",
    }).addTo(map);

    const popupCirculoHtml = `
            <div style="font-size:13px;min-width:210px;">
                <strong style="color:#ff4500">&#9888; Zona de concentración</strong><br/>
                <strong>${grupo.cantidad} hechos en ${radio}m</strong><br/>
                <span style="color:#888;font-size:11px;">Buffer visual: ${radioBuffer}m</span><br/>
                <span style="color:#888;font-size:11px;">${(grupo.delitos || []).slice(0, 3).join(" • ")}</span><br/>
                <span style="color:#aaa;font-size:10px;">📅 ${grupo.mes} &nbsp;│&nbsp; Clic en el radio para analizar</span>
            </div>
        `;
    inner.bindPopup(popupCirculoHtml, { maxWidth: 290 }).openPopup();

    const openModalHandler = (e) => {
      L.DomEvent.stopPropagation(e);
      abrirModalPoligonoDesdeAlerta(grupo);
    };

    inner.on("click", openModalHandler);
    outer.on("click", openModalHandler);

    const closeOffsetLat = Math.max((radio * 1.15) / 111111, 0.0003);
    const closeIcon = L.divIcon({
      html: '<div style="width:26px;height:26px;border-radius:50%;background:#fff;color:#d32f2f;border:2px solid #d32f2f;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:16px;box-shadow:0 2px 6px rgba(0,0,0,0.4);cursor:pointer;">✕</div>',
      iconSize: [26, 26],
      iconAnchor: [13, 13],
      className: "alerta-close-marker",
    });
    const closeMarker = L.marker([lat + closeOffsetLat, lng], {
      icon: closeIcon,
      zIndexOffset: 1200,
    }).addTo(map);
    const closeHandler = (e) => {
      L.DomEvent.stopPropagation(e);
      cerrarAlertaVisualActual();
    };
    closeMarker.on("click", closeHandler);

    // --- Marcadores por cada hecho dentro del grupo ---
    const markers = [];
    (grupo.hechos || []).forEach((hecho) => {
      if (!hecho.lat || !hecho.lng) return;

      const icono = L.divIcon({
        html: `<div class="punto-alerta-cluster" style="pointer-events:auto;" title="${(hecho.delito || "").replace(/"/g, "'")} — ${(hecho.modus || "").replace(/"/g, "'")}">!</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
        popupAnchor: [0, -15],
        className: "punto-alerta-cluster-wrapper",
      });

      const popupHechoHtml = `
                <div style="font-size:12px;min-width:240px;max-width:320px;line-height:1.6;color:#222;">
                    <div style="font-weight:bold;color:#d44000;font-size:13px;margin-bottom:6px;border-bottom:1px solid #ddd;padding-bottom:4px;">
                        &#9888; ${hecho.delito || "SIN ESPECIFICAR"}
                    </div>

                    ${hecho.modus ? `<div><strong>Modalidad:</strong> ${hecho.modus}</div>` : ""}
                    ${hecho.comisaria ? `<div><strong>Comisaría:</strong> ${hecho.comisaria}</div>` : ""}

                    <div style="margin-top:5px;">
                        ${hecho.fecha ? `<div><strong>Fecha:</strong> ${hecho.fecha}${hecho.hora ? " — " + hecho.hora : ""}${hecho.franja ? " (" + hecho.franja + ")" : ""}</div>` : ""}
                    </div>

                    <div style="margin-top:5px;">
                        ${hecho.sumario ? `<div><strong>Sumario:</strong> ${hecho.sumario}</div>` : ""}
                        ${hecho.allanamiento ? `<div><strong>Allanamiento:</strong> ${hecho.allanamiento}</div>` : ""}
                    </div>

                    <div style="margin-top:5px;">
                        ${hecho.direccion ? `<div><strong>Dirección:</strong> ${hecho.direccion}</div>` : ""}
                        ${hecho.lugar ? `<div><strong>Lugar:</strong> ${hecho.lugar}${hecho.detalle_lugar ? " / " + hecho.detalle_lugar : ""}</div>` : ""}
                    </div>

                    ${
                      hecho.elemento ||
                      hecho.descripcion_elemento ||
                      hecho.detalle1
                        ? `
                    <div style="margin-top:5px;">
                        ${hecho.elemento ? `<div><strong>Elemento sustraído:</strong> ${hecho.elemento.replace(/[{}]/g, "")}</div>` : ""}
                        ${hecho.descripcion_elemento ? `<div><strong>Descripción:</strong> ${hecho.descripcion_elemento}</div>` : ""}
                        ${hecho.detalle1 ? `<div><strong>Secuestrado 1:</strong> ${hecho.detalle1}</div>` : ""}
                        ${hecho.detalle2 ? `<div><strong>Secuestrado 2:</strong> ${hecho.detalle2}</div>` : ""}
                        ${hecho.detalle3 ? `<div><strong>Secuestrado 3:</strong> ${hecho.detalle3}</div>` : ""}
                    </div>`
                        : ""
                    }

                    ${hecho.arma ? `<div style="margin-top:5px;"><strong>Arma:</strong> ${hecho.arma}</div>` : ""}

                    <div style="margin-top:5px;">
                        <strong>Resuelto:</strong>
                        <span style="color:${hecho.resuelto === "SI" ? "#2e7d32" : hecho.resuelto === "PARCIALMENTE" ? "#e65100" : "#666"}">
                            <strong>${hecho.resuelto || "NO"}</strong>
                        </span>
                        ${hecho.resuelto_por && hecho.resuelto_por !== "{}" ? `<span style="color:#444;"> — ${hecho.resuelto_por}</span>` : ""}
                    </div>

                    ${
                      hecho.relato
                        ? `
                    <div style="margin-top:8px;border-top:1px solid #ddd;padding-top:6px;">
                        <div style="font-weight:bold;margin-bottom:3px;color:#222;">&#9654; Relato del hecho:</div>
                        <div style="font-size:11px;color:#111;font-weight:600;line-height:1.5;max-height:120px;overflow-y:auto;background:#f5f5f5;padding:5px 6px;border-radius:4px;">${hecho.relato}</div>
                    </div>`
                        : ""
                    }
                </div>
            `;
      const marker = L.marker([hecho.lat, hecho.lng], {
        icon: icono,
        zIndexOffset: 800,
        pane: "alertaPointsPane",
      });
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        setAlertaHechoDetalle(hecho);
      });
      marker.addTo(map);
      markers.push(marker);
    });

    // Pulso visual del outer ring
    let pulsoActivo = true;
    const pulseInterval = setInterval(() => {
      pulsoActivo = !pulsoActivo;
      try {
        outer.setStyle({ opacity: pulsoActivo ? 0.85 : 0.15 });
      } catch (e) {}
    }, 900);

    // Destruir al hacer clic FUERA del círculo en el mapa
    const clickHandler = (e) => {
      const dist = map.distance(e.latlng, L.latLng(lat, lng));
      if (dist > radioBuffer * 1.15) {
        cerrarAlertaVisualActual();
      }
    };
    // Timeout corto para que el primer clic (el que abrió la alerta) no lo cierre
    setTimeout(() => {
      map.on("click", clickHandler);
    }, 400);

    // Centrar el mapa con zoom ajustado para ver bien los puntos
    map.setView([lat, lng], 16);

    circuloTemporalRef.current = {
      inner,
      outer,
      markers,
      pulseInterval,
      clickHandler,
      openModalHandler,
      closeMarker,
      closeHandler,
    };
  };

  const centrarEnHecho = (hecho, tipo = "notificacion") => {
    if (!hecho || !hecho.geometry || !hecho.geometry.coordinates) {
      console.error("Hecho sin coordenadas válidas:", hecho);
      return;
    }

    const [lng, lat] = hecho.geometry.coordinates;

    console.log(
      `📍 Centrando en hecho ${hecho.properties?.id} - Lat: ${lat}, Lng: ${lng}`,
    );

    // Obtener referencia del mapa
    const mapInstance = maRef; // maRef es la instancia real de Leaflet

    if (!mapInstance || !mapInstance.setView) {
      console.error("❌ Mapa no disponible:", { mapInstance });
      return;
    }

    const id_hecho = hecho.properties?.id || hecho.id;

    // SIEMPRE agregar punto temporal visible
    // (No depende de comisaría seleccionada)

    // Inicializar manager si no existe
    if (!pointManagerRef.current) {
      console.log("🔧 Inicializando TemporaryPointManager...");
      pointManagerRef.current = new TemporaryPointManager(mapInstance);
    }

    // Agregar punto temporal que desaparece en 1 minuto
    console.log(
      `✨ Agregando punto temporal para hecho ${id_hecho} con tipo '${tipo}'`,
    );
    pointManagerRef.current.agregarPunto(
      id_hecho,
      lat,
      lng,
      hecho.properties,
      60000, // 1 minuto
      tipo, // tipo de punto
    );

    // Centrar el mapa
    mapInstance.setView([lat, lng], 18);
    console.log("✅ Mapa centrado");
  };

  const aplicarSeleccionAtributos = useCallback(
    (idsSeleccionados = new Set(), rowsSeleccionadas = []) => {
      const ids = new Set(
        Array.from(idsSeleccionados || [])
          .map((id) => String(id))
          .filter(Boolean),
      );
      setSelectedAtributos(ids);

      if (ids.size === 0 || !maRef) return;

      const parseCoord = (value) => {
        const txt = String(value ?? "").trim();
        if (!txt) return NaN;
        return Number.parseFloat(txt.replace(",", "."));
      };

      const coordenadas = [];
      const vistos = new Set();
      const pushCoordenada = (id, lat, lng) => {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        let finalLat = lat;
        let finalLng = lng;
        if (Math.abs(finalLat) > 90 || Math.abs(finalLng) > 180) {
          const swappedLat = finalLng;
          const swappedLng = finalLat;
          if (Math.abs(swappedLat) <= 90 && Math.abs(swappedLng) <= 180) {
            finalLat = swappedLat;
            finalLng = swappedLng;
          }
        }

        if (Math.abs(finalLat) > 90 || Math.abs(finalLng) > 180) return;
        if (vistos.has(id)) return;
        vistos.add(id);
        coordenadas.push([finalLat, finalLng]);
      };

      const features = Array.isArray(registros?.features)
        ? registros.features
        : [];
      features.forEach((feature) => {
        const props = feature?.properties || {};
        const id = String(
          props.id ?? props.id_allanamiento ?? props.nro_imagen_sumario ?? "",
        ).trim();
        if (!id || !ids.has(id)) return;

        const lng = parseCoord(
          feature?.geometry?.coordinates?.[0] ??
            props.coord_x ??
            props.lng ??
            props.longitud,
        );
        const lat = parseCoord(
          feature?.geometry?.coordinates?.[1] ??
            props.coord_y ??
            props.lat ??
            props.latitud,
        );
        pushCoordenada(id, lat, lng);
      });

      (rowsSeleccionadas || []).forEach((row) => {
        const id = String(
          row?.id ?? row?.id_allanamiento ?? row?.nro_imagen_sumario ?? "",
        ).trim();
        if (!id || !ids.has(id)) return;

        const lng = parseCoord(row?.coord_x ?? row?.lng ?? row?.longitud);
        const lat = parseCoord(row?.coord_y ?? row?.lat ?? row?.latitud);
        pushCoordenada(id, lat, lng);
      });

      if (coordenadas.length === 0) return;
      if (coordenadas.length === 1) {
        maRef.setView(coordenadas[0], 18, { animate: true, duration: 0.6 });
        return;
      }

      maRef.fitBounds(L.latLngBounds(coordenadas), {
        padding: [50, 50],
        maxZoom: 17,
        animate: true,
        duration: 0.8,
      });
    },
    [maRef, registros],
  );

  // Escuchar mensajes desde la ventana popup de Tabla de Atributos
  useEffect(() => {
    const onMessageFromPopup = (event) => {
      if (!event || !event.data) return;
      try {
        if (event.data.type === "atributos_popup_aplicar") {
          const ids = new Set((event.data.ids || []).map((id) => String(id)));
          const rows = event.data.rows || [];
          aplicarSeleccionAtributos(ids, rows);
        }
      } catch (e) {
        console.error("Error manejando mensaje desde popup de atributos:", e);
      }
    };
    window.addEventListener("message", onMessageFromPopup);
    return () => window.removeEventListener("message", onMessageFromPopup);
  }, [aplicarSeleccionAtributos]);

  const ubicarRegistroAtributosEnMapa = useCallback(
    (row) => {
      if (!row) return;

      const parseCoord = (value) => {
        const txt = String(value ?? "").trim();
        if (!txt) return NaN;
        return Number.parseFloat(txt.replace(",", "."));
      };

      let lng = parseCoord(row.coord_x ?? row.lng ?? row.longitud);
      let lat = parseCoord(row.coord_y ?? row.lat ?? row.latitud);

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        alert(
          "El registro seleccionado no tiene coordenadas validas para ubicarlo en el mapa.",
        );
        return;
      }

      if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        const swappedLat = lng;
        const swappedLng = lat;
        if (Math.abs(swappedLat) <= 90 && Math.abs(swappedLng) <= 180) {
          lat = swappedLat;
          lng = swappedLng;
        }
      }

      const id = row.id ?? row.id_allanamiento ?? row.nro_imagen_sumario;
      if (id !== undefined && id !== null) {
        setSelectedAtributos((prev) => {
          const next = new Set(prev);
          next.add(String(id));
          return next;
        });
      }

      centrarEnHecho(
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [lng, lat] },
          properties: { ...row, id },
        },
        "tabla-atributos",
      );
    },
    [centrarEnHecho],
  );

  const buscarSugerencias = (valor) => {
    if (busquedaDebounceRef.current) clearTimeout(busquedaDebounceRef.current);
    if (!valor || valor.trim().length < 2) {
      setSugerenciasBusqueda([]);
      setMostrarSugerencias(false);
      return;
    }
    setCargandoBusqueda(true);
    busquedaDebounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `http://localhost:3001/api/mapa/buscar-hecho?q=${encodeURIComponent(valor.trim())}`,
        );
        const data = await res.json();
        setSugerenciasBusqueda(data);
        setMostrarSugerencias(data.length > 0);
      } catch (e) {
        console.error("Error buscando:", e);
      } finally {
        setCargandoBusqueda(false);
      }
    }, 250);
  };

  const seleccionarSugerencia = (feature) => {
    setMostrarSugerencias(false);
    setSugerenciasBusqueda([]);
    setBusquedaHecho("");
    if (pointManagerRef.current) pointManagerRef.current.limpiarTodos();
    centrarEnHecho(feature, "busqueda");
  };

  const buscarYCentrarHecho = () => {
    if (!busquedaHecho.trim()) {
      alert("Por favor ingresa un número de sumario o allanamiento");
      return;
    }

    // Limpiar puntos temporales anteriores antes de buscar
    if (pointManagerRef.current) {
      console.log("🧹 Limpiando puntos temporales anteriores");
      pointManagerRef.current.limpiarTodos();
    }

    const termino = busquedaHecho.trim();
    console.log("🔍 Buscando:", termino);
    console.log("📊 Registros disponibles:", registros.features.length);

    // Mostrar algunos ejemplos de valores
    if (registros.features.length > 0) {
      console.log("📋 Ejemplos de registros:");
      registros.features.slice(0, 3).forEach((f, i) => {
        console.log(
          `  ${i + 1}. sumario: "${f.properties?.sumario}", allanamiento: "${f.properties?.allanamiento}"`,
        );
      });
    }

    const hechoEncontrado = registros.features.find((feature) => {
      const props = feature.properties;
      const sumario = props?.sumario?.toString();
      const allanamiento = props?.allanamiento?.toString();
      const encontrado = sumario === termino || allanamiento === termino;
      if (encontrado) {
        console.log("✅ Encontrado:", { sumario, allanamiento, termino });
      }
      return encontrado;
    });

    if (hechoEncontrado) {
      centrarEnHecho(hechoEncontrado, "busqueda");
      setBusquedaHecho(""); // Limpiar el input después de buscar
    } else {
      console.log("❌ No encontrado. Valores buscados:", termino);
      alert(
        `No se encontró ningún hecho con sumario o allanamiento: ${busquedaHecho}`,
      );
    }
  };

  const marcarNotificacionLeida = (id_hecho) => {
    // Buscar la notificación por id_hecho
    setNotificaciones((prev) =>
      prev.map((notif) =>
        notif.hecho?.properties?.id === id_hecho || notif.id === id_hecho
          ? { ...notif, leida: true }
          : notif,
      ),
    );

    // Guardar en BD
    if (id_hecho) {
      fetch("http://localhost:3001/api/registros/marcar-notificacion-leida", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_hecho: id_hecho,
          usuario: "usuario_actual",
        }),
      }).catch((err) => console.error("Error marcando como leído:", err));

      // Remover punto temporal si existe
      if (pointManagerRef.current) {
        pointManagerRef.current.removerPunto(id_hecho);
      }
    }
  };

  const marcarTodasNotificacionesLeidas = () => {
    // Solo marca visualmente como leídas, NO persiste en localStorage
    // (solo ✕ en cada alerta individual descarta de forma permanente)
    setNotificaciones((prev) =>
      prev.map((notif) => ({ ...notif, leida: true })),
    );
    fetch(
      "http://localhost:3001/api/registros/marcar-todas-notificaciones-leidas",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuario: "usuario_actual" }),
      },
    ).catch((err) => console.error("Error marcando todas como leídas:", err));
  };

  const limpiarNotificaciones = () => {
    // Limpiar solo nuevos hechos (no afecta alertas de proximidad)
    const idsNuevos = notificacionesNuevosHechos
      .map((notif) => notif.hecho?.properties?.id || notif.id)
      .filter((id) => id !== undefined && id !== null);

    setNotificaciones([]);

    if (pointManagerRef.current) {
      idsNuevos.forEach((id) => pointManagerRef.current.removerPunto(id));
    }
  };

  const alertasProximidadActivas = useMemo(() => {
    const descartadas = getDescartadas();
    return (alertasProximidad || []).filter((grupo) => {
      if (!grupo) return false;
      const claveAlerta = obtenerClaveAlertaProximidad(grupo);
      if (!claveAlerta) return true;
      return !descartadas.has(claveAlerta);
    });
  }, [alertasProximidad]);

  const notificacionesNuevosHechos = useMemo(
    () => notificaciones.filter((notif) => notif.tipo !== "alerta_proximidad"),
    [notificaciones],
  );

  const alertasRobosAgravadosActivas = useMemo(() => {
    const descartadas = getDescartadasRobosAgravados();
    return (alertasRobosAgravados || []).filter((alerta) => {
      const claveAlerta = obtenerClaveAlertaRoboAgravado(alerta);
      if (!claveAlerta) return true;
      return !descartadas.has(claveAlerta);
    });
  }, [alertasRobosAgravados]);

  const descartarAlertaRoboAgravado = (alerta) => {
    try {
      const claveAlerta = obtenerClaveAlertaRoboAgravado(alerta);
      if (!claveAlerta) return;

      const clave = getClaveDescartadasRobosAgravados();
      const descartadas = getDescartadasRobosAgravados();
      descartadas.add(claveAlerta);
      localStorage.setItem(clave, JSON.stringify([...descartadas]));
    } catch (e) {
      console.error("Error guardando alerta de robo agravado descartada:", e);
    }
  };

  const descartarTodasAlertasRobosAgravados = () => {
    alertasRobosAgravadosActivas.forEach(descartarAlertaRoboAgravado);
    setAlertasRobosAgravados([]);
  };

  const descartarAlertaPanel = (alerta) => {
    const claveAlerta = obtenerClaveAlertaProximidad(alerta);
    descartarAlertaProximidad(alerta);

    if (!claveAlerta) {
      const idFallback = String(alerta?.id || "");
      setAlertasProximidad((prev) =>
        prev.filter((grupo) => String(grupo?.id || "") !== idFallback),
      );
      return;
    }

    setAlertasProximidad((prev) =>
      prev.filter(
        (grupo) => obtenerClaveAlertaProximidad(grupo) !== claveAlerta,
      ),
    );
  };

  const enfocarAlertaPanel = (grupo) => {
    let lat = Number(grupo?.centroLat);
    let lng = Number(grupo?.centroLng);
    const radio = Number(grupo?.radio) || 150;

    if (
      (!Number.isFinite(lat) || !Number.isFinite(lng)) &&
      Array.isArray(grupo?.hechos) &&
      grupo.hechos.length > 0
    ) {
      lat = Number(grupo.hechos[0]?.lat);
      lng = Number(grupo.hechos[0]?.lng);
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return;
    }

    setMostrarNotificaciones(false);
    setMostrarAlertasEnMapa(true);
    mostrarCirculoTemporal(lat, lng, radio, grupo);
  };

  const notificacionesNoLeidas = notificacionesNuevosHechos.filter(
    (n) => !n.leida,
  ).length;
  const totalNotificacionesPendientes =
    notificacionesNoLeidas +
    alertasProximidadActivas.length +
    alertasRobosAgravadosActivas.length;

  // Mantener sincronía visual de los filtros sin provocar búsquedas automáticas.
  // El usuario debe presionar el botón "Buscar" para invocar `cargarRegistros`.
  useEffect(() => {
    const tieneComisaria =
      filtroComisaria !== null && filtroComisaria.length > 0;
    const tieneRegional =
      filtroRegional && filtroRegional !== "" && filtroRegional !== "todas";

    // Si "Ninguna" seleccionada explícitamente, vaciar sin buscar
    if (filtroComisaria !== null && filtroComisaria.length === 0) {
      setRegistros({ type: "FeatureCollection", features: [] });
      return;
    }

    // No ejecutar `cargarRegistros` automáticamente cuando cambia `filtroRegional` o `filtroComisaria`.
    // Esto evita búsquedas implícitas al seleccionar una regional/comisaría; la búsqueda debe
    // hacerse explícitamente con el botón 🔍 Buscar.
    if (!tieneComisaria && !tieneRegional) {
      // Si no hay ningún filtro de comisaría/regional, vaciar registros
      setRegistros({ type: "FeatureCollection", features: [] });
    }
  }, [
    filtroComisaria,
    filtroRegional,
    filtroDelito,
    filtroModus,
    filtroElementoSustraido,
    fechaDesde,
    fechaHasta,
    incluirEstafas,
  ]);

  const cargarRegistros = async (filtrosOverride = null) => {
    const pick = (key, currentValue) =>
      filtrosOverride &&
      Object.prototype.hasOwnProperty.call(filtrosOverride, key)
        ? filtrosOverride[key]
        : currentValue;
    const filtroRegionalEf = pick("filtroRegional", filtroRegional);
    const filtroComisariaEf = pick("filtroComisaria", filtroComisaria);
    const filtroDelitoEf = pick("filtroDelito", filtroDelito);
    const filtroModusEf = pick("filtroModus", filtroModus);
    const filtroElementoSustraidoEf = pick(
      "filtroElementoSustraido",
      filtroElementoSustraido,
    );
    const fechaDesdeEf = pick("fechaDesde", fechaDesde);
    const fechaHastaEf = pick("fechaHasta", fechaHasta);

    // Si "Ninguna" comisaria seleccionada explícitamente → vaciar y salir
    if (filtroComisariaEf !== null && filtroComisariaEf.length === 0) {
      setRegistros({ type: "FeatureCollection", features: [] });
      return;
    }
    // No permitir búsqueda sin regional/comisaría cuando está el placeholder de regional
    const seleccionoTodasLasRegionales = filtroRegionalEf === "todas";
    const noSeleccionoComisaria =
      filtroComisariaEf === null || filtroComisariaEf.length === 0;
    const seleccionRegionalVacia = !filtroRegionalEf || filtroRegionalEf === "";

    if (
      !seleccionoTodasLasRegionales &&
      seleccionRegionalVacia &&
      noSeleccionoComisaria
    ) {
      alert("Selecciona una regional o una comisaria antes de buscar.");
      return;
    }

    // Cancelar request anterior si todavía está en vuelo
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    setLoading(true);
    try {
      const params = new URLSearchParams();

      // Si hay comisaría específica seleccionada
      if (filtroComisariaEf && filtroComisariaEf.length > 0) {
        filtroComisariaEf.forEach((id) => params.append("id_comisaria", id));
      }
      // Si solo hay regional seleccionada (y comisaría es vacío)
      else if (
        filtroRegionalEf &&
        filtroRegionalEf !== "" &&
        filtroRegionalEf !== "todas"
      ) {
        params.append("id_regional", filtroRegionalEf);
      }
      // Si es 'todas' las regionales, no enviamos filtro

      if (filtroDelitoEf) params.append("delito", filtroDelitoEf);
      if (filtroModusEf) params.append("modus_operandi", filtroModusEf);
      if (filtroElementoSustraidoEf)
        params.append("elemento_sustraido", filtroElementoSustraidoEf);
      if (fechaDesdeEf) params.append("fecha_desde", fechaDesdeEf);
      if (fechaHastaEf) params.append("fecha_hasta", fechaHastaEf);

      const response = await fetch(
        `http://localhost:3001/api/mapa/registros?${params}`,
        { signal },
      );
      if (signal.aborted) return;
      const data = await response.json();
      if (signal.aborted) return;

      // Filtrar estafas si es necesario
      let featuresFiltradas = !incluirEstafas
        ? data.features.filter((feature) => {
            const delito = (feature.properties.delito || "").toUpperCase();
            return (
              !delito.includes("ESTAFA") ||
              feature.properties.modus_operandi === "CUENTO_DEL_TIO"
            );
          })
        : data.features;

      // Validación de consistencia por regional: garantizar presencia de comisarías con registros.
      const busquedaPorRegional =
        filtroRegionalEf &&
        filtroRegionalEf !== "" &&
        filtroRegionalEf !== "todas" &&
        (!filtroComisariaEf || filtroComisariaEf.length === 0);
      if (busquedaPorRegional) {
        const regionalId = Number(filtroRegionalEf);
        const comisariasRegional = (todasLasComisarias || []).filter(
          (c) => Number(c.id_regional) === regionalId,
        );

        if (comisariasRegional.length > 0) {
          const presentes = new Set(
            featuresFiltradas
              .map((f) => obtenerComisariaIdFeature(f, comisariasRegional))
              .filter(Boolean),
          );

          const faltantes = comisariasRegional.filter(
            (c) => !presentes.has(String(c.id)),
          );

          if (faltantes.length > 0) {
            const paramsBase = new URLSearchParams();
            if (filtroDelitoEf) paramsBase.append("delito", filtroDelitoEf);
            if (filtroModusEf)
              paramsBase.append("modus_operandi", filtroModusEf);
            if (filtroElementoSustraidoEf)
              paramsBase.append(
                "elemento_sustraido",
                filtroElementoSustraidoEf,
              );
            if (fechaDesdeEf) paramsBase.append("fecha_desde", fechaDesdeEf);
            if (fechaHastaEf) paramsBase.append("fecha_hasta", fechaHastaEf);

            const resultadosFaltantes = await Promise.all(
              faltantes.map(async (comisaria) => {
                try {
                  const p = new URLSearchParams(paramsBase);
                  p.append("id_comisaria", comisaria.id);
                  const res = await fetch(
                    `http://localhost:3001/api/mapa/registros?${p}`,
                    { signal },
                  );
                  if (!res.ok || signal.aborted) return [];
                  const body = await res.json();
                  const features = Array.isArray(body?.features)
                    ? body.features
                    : [];
                  return !incluirEstafas
                    ? features.filter((feature) => {
                        const delito = (
                          feature?.properties?.delito || ""
                        ).toUpperCase();
                        return (
                          !delito.includes("ESTAFA") ||
                          feature?.properties?.modus_operandi ===
                            "CUENTO_DEL_TIO"
                        );
                      })
                    : features;
                } catch {
                  return [];
                }
              }),
            );

            const extras = resultadosFaltantes.flat();
            if (extras.length > 0) {
              const vistos = new Set();
              const merge = [];
              [...featuresFiltradas, ...extras].forEach((f) => {
                const props = f?.properties || {};
                const key = String(
                  props.id ??
                    `${props.sumario || props.nro_imagen_sumario || ""}|${props.allanamiento || props.id_allanamiento || ""}|${f?.geometry?.coordinates?.join(",") || ""}`,
                );
                if (vistos.has(key)) return;
                vistos.add(key);
                merge.push(f);
              });
              featuresFiltradas = merge;
            }
          }
        }
      }

      // ========== DETECTAR HECHOS NUEVOS ==========
      const denuncia_ids = new Set(
        featuresFiltradas.map((f) => f.properties.numero_denuncia),
      );

      // Solo detectar nuevos si ya tenemos datos anteriores (no en la primer carga)
      if (hechosAnterior.size > 0) {
        const hechosNuevos = featuresFiltradas.filter(
          (feature) => !hechosAnterior.has(feature.properties.numero_denuncia),
        );

        // Si hay hechos nuevos, agregarlos a notificaciones
        if (hechosNuevos.length > 0) {
          const nuevasNotificaciones = hechosNuevos.map((hecho, index) => ({
            id: Date.now() + index,
            hecho: hecho,
            timestamp: new Date(),
            leida: false,
          }));

          setNotificaciones((prev) =>
            [...nuevasNotificaciones, ...prev].slice(0, 50),
          );
        }
      }

      // Actualizar lista de hechos anteriores
      setHechosAnterior(denuncia_ids);

      // Ceder un frame para que el loader pinte antes del render pesado.
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (signal.aborted) return;
      setRegistros({ ...data, features: featuresFiltradas });
    } catch (error) {
      if (error.name === "AbortError") return; // request cancelado intencionalmente, ignorar
      console.error("Error cargando registros:", error);
      setRegistros({ type: "FeatureCollection", features: [] });
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  };

  // Detectar cuando terminan de renderizarse los marcadores
  useEffect(() => {
    if (loading) {
      // Si está cargando datos, activar renderizando también
      setRenderizando(true);
    } else if (registros.features && registros.features.length > 0) {
      // Cuando termina de cargar datos, dar tiempo para renderizar marcadores
      setRenderizando(true);

      // Calcular tiempo de espera basado en cantidad de registros
      // Más registros = más tiempo de espera
      const cantidadRegistros = registros.features.length;
      let tiempoEspera = 500; // mínimo 500ms

      if (cantidadRegistros > 5000) {
        tiempoEspera = 3000; // 3 segundos para más de 5000 registros
      } else if (cantidadRegistros > 2000) {
        tiempoEspera = 2000; // 2 segundos para más de 2000 registros
      } else if (cantidadRegistros > 1000) {
        tiempoEspera = 1500; // 1.5 segundos para más de 1000 registros
      } else if (cantidadRegistros > 500) {
        tiempoEspera = 1000; // 1 segundo para más de 500 registros
      }

      const timer = setTimeout(() => {
        setRenderizando(false);
      }, tiempoEspera);

      return () => clearTimeout(timer);
    } else if (registros.features && registros.features.length === 0) {
      // Si no hay registros, desactivar renderizando inmediatamente
      setRenderizando(false);
    }
  }, [loading, registros.features]);

  // Exportar mapa al informe
  const exportarMapaAInforme = async () => {
    if (registros.features.length === 0) {
      alert("⚠️ No hay datos en el mapa. Realiza una búsqueda primero.");
      return;
    }

    // Obtener registros filtrados visualmente
    const registrosFiltrados =
      usarFiltrosVisuales && hayFiltrosVisualesActivos
        ? registros.features.filter((feature) => {
            const props = feature.properties;
            const esclarecido =
              props.resuelto === "SI" || props.resuelto === "PARCIALMENTE";
            return debeMostrarMarcador(
              props.delito,
              props.modus_operandi,
              esclarecido,
            );
          })
        : registros.features;

    // Preparar lista de hechos para el modal
    const getNombreDelito = (delito) => {
      if (!delito) return "";
      const match = delito.match(/^\d+-(.+)$/);
      return match ? match[1] : delito;
    };

    const hechosPreparados = registrosFiltrados.map((feature) => {
      const props = feature.properties;
      const delitoNombre = getNombreDelito(props.delito);
      const modalidad = props.modus_operandi || "SIN ESPECIFICAR";

      // Determinar forma y si es tentativa
      const esTentativa = delitoNombre.includes("TENTATIVA");
      const esRoboAgravado = delitoNombre.includes("ROBO_AGRAVADO");
      const esRobo = delitoNombre.includes("ROBO") && !esRoboAgravado;
      const esHurto = delitoNombre.includes("HURTO");

      let configKey = "";
      if (esHurto) configKey = "HURTO";
      else if (esRobo) configKey = "ROBO";
      else if (esRoboAgravado) configKey = "ROBO_AGRAVADO";

      const config = DELITOS_CONFIG[configKey];
      const color = config?.modalidades[modalidad] || "#666";
      const forma = config?.forma || "circle";

      // Determinar color del círculo exterior
      // PRIORIDAD 1: resuelto_por (si contiene FALTAN_DATOS)
      // PRIORIDAD 2: hecho_resuelto (SI o PARCIALMENTE)
      let colorCirculo = null;
      if (
        props.resuelto_por &&
        (props.resuelto_por.includes("FALTAN_DATOS") ||
          props.resuelto_por.includes("09-FALTAN_DATOS"))
      ) {
        colorCirculo = "#2196F3"; // Azul
      } else if (props.resuelto === "SI") {
        colorCirculo = "#4CAF50"; // Verde
      } else if (props.resuelto === "PARCIALMENTE") {
        colorCirculo = "#FFA726"; // Naranja
      }

      return {
        id: props.id,
        numeroDenuncia: props.sumario || props.allanamiento || "S/N",
        delito: delitoNombre.replace(/_/g, " "),
        modalidad: modalidad.replace(/_/g, " "),
        fecha: props.fecha || "Sin fecha",
        forma,
        color,
        colorCirculo,
        esTentativa,
        // Datos originales para reconstruir estadísticas
        _delitoOriginal: props.delito,
        _modalidadOriginal: props.modus_operandi,
        _resuelto: props.resuelto,
        _resuelto_por: props.resuelto_por,
      };
    });

    // Guardar datos para cuando se confirme
    setHechosParaModal(hechosPreparados);
    setMostrarModalHechos(true);
  };

  // Función que se ejecuta al confirmar selección de hechos
  const confirmarExportacionHechos = (hechosSeleccionados) => {
    // Calcular estadísticas solo con los hechos seleccionados
    const estadisticasAgrupadas = [];
    let totalGeneral = 0;
    let totalEsclarecidos = 0;
    let esclarecidosSi = 0;
    let esclarecidosParcialmente = 0;
    let faltanDatos = 0;

    const getNombreDelito = (delito) => {
      if (!delito) return "";
      const match = delito.match(/^\d+-(.+)$/);
      return match ? match[1] : delito;
    };

    // Agrupar por categoría principal
    const categorias = {
      HURTOS: { registros: [], modalidades: new Map(), esclarecidos: 0 },
      ROBOS: { registros: [], modalidades: new Map(), esclarecidos: 0 },
      ROBOS_AGRAVADOS: {
        registros: [],
        modalidades: new Map(),
        esclarecidos: 0,
      },
      TENTATIVAS_HURTO: {
        registros: [],
        modalidades: new Map(),
        esclarecidos: 0,
      },
      TENTATIVAS_ROBO: {
        registros: [],
        modalidades: new Map(),
        esclarecidos: 0,
      },
      TENTATIVAS_ROBO_AGRAVADO: {
        registros: [],
        modalidades: new Map(),
        esclarecidos: 0,
      },
    };

    hechosSeleccionados.forEach((hecho) => {
      const delito = getNombreDelito(hecho._delitoOriginal);
      const modus = hecho._modalidadOriginal;
      const esclarecido =
        hecho._resuelto === "SI" || hecho._resuelto === "PARCIALMENTE";

      // Determinar categoría
      let categoria = null;
      if (delito.includes("TENTATIVA") && delito.includes("ROBO_AGRAVADO")) {
        categoria = "TENTATIVAS_ROBO_AGRAVADO";
      } else if (delito.includes("TENTATIVA") && delito.includes("ROBO")) {
        categoria = "TENTATIVAS_ROBO";
      } else if (delito.includes("TENTATIVA") && delito.includes("HURTO")) {
        categoria = "TENTATIVAS_HURTO";
      } else if (delito.includes("ROBO_AGRAVADO")) {
        categoria = "ROBOS_AGRAVADOS";
      } else if (delito.includes("ROBO")) {
        categoria = "ROBOS";
      } else if (delito.includes("HURTO")) {
        categoria = "HURTOS";
      }

      if (categoria && categorias[categoria]) {
        categorias[categoria].registros.push(hecho);

        // Contar por modalidad
        if (modus) {
          const count = categorias[categoria].modalidades.get(modus) || 0;
          categorias[categoria].modalidades.set(modus, count + 1);
        }

        // Contar esclarecidos
        if (esclarecido) {
          categorias[categoria].esclarecidos++;
          if (hecho._resuelto === "SI") esclarecidosSi++;
          else if (hecho._resuelto === "PARCIALMENTE")
            esclarecidosParcialmente++;
          totalEsclarecidos++;
        }

        // Contar FALTAN_DATOS
        if (
          hecho._resuelto_por &&
          (hecho._resuelto_por.includes("FALTAN_DATOS") ||
            hecho._resuelto_por.includes("09-FALTAN_DATOS"))
        ) {
          faltanDatos++;
        }
      }
    });

    // Construir estadísticas agrupadas
    Object.entries(categorias).forEach(([catKey, catData]) => {
      if (catData.registros.length > 0) {
        let configKey = "";
        if (catKey === "HURTOS" || catKey === "TENTATIVAS_HURTO")
          configKey = "HURTO";
        else if (catKey === "ROBOS" || catKey === "TENTATIVAS_ROBO")
          configKey = "ROBO";
        else if (
          catKey === "ROBOS_AGRAVADOS" ||
          catKey === "TENTATIVAS_ROBO_AGRAVADO"
        )
          configKey = "ROBO_AGRAVADO";

        const config = DELITOS_CONFIG[configKey];

        let nombreDelito = "";
        if (catKey === "HURTOS") nombreDelito = "HURTOS";
        else if (catKey === "ROBOS") nombreDelito = "ROBOS";
        else if (catKey === "ROBOS_AGRAVADOS") nombreDelito = "ROBOS AGRAVADOS";
        else if (catKey === "TENTATIVAS_HURTO")
          nombreDelito = "TENTATIVAS DE HURTO";
        else if (catKey === "TENTATIVAS_ROBO")
          nombreDelito = "TENTATIVAS DE ROBO";
        else if (catKey === "TENTATIVAS_ROBO_AGRAVADO")
          nombreDelito = "TENTATIVAS DE ROBO AGRAVADO";

        const grupoDelito = {
          tipo: "grupo",
          nombre: nombreDelito,
          modalidades: [],
          subtotal: 0,
        };

        if (catData.modalidades.size > 0) {
          catData.modalidades.forEach((cantidad, modalidad) => {
            const color = config?.modalidades[modalidad] || "#666";
            const forma = config?.forma || "circle";
            const esTentativa = catKey.includes("TENTATIVAS");

            grupoDelito.modalidades.push({
              label: modalidad.replace(/_/g, " "),
              cantidad,
              color,
              forma,
              esTentativa,
            });

            grupoDelito.subtotal += cantidad;
            totalGeneral += cantidad;
          });
        }

        estadisticasAgrupadas.push(grupoDelito);
      }
    });

    // Agregar esclarecidos
    if (esclarecidosSi > 0) {
      estadisticasAgrupadas.push({
        tipo: "esclarecido",
        tipoEsclarecido: "SI",
        color: "#4CAF50",
        cantidad: esclarecidosSi,
      });
    }

    if (esclarecidosParcialmente > 0) {
      estadisticasAgrupadas.push({
        tipo: "esclarecido",
        tipoEsclarecido: "PARCIALMENTE",
        color: "#FFA726",
        cantidad: esclarecidosParcialmente,
      });
    }

    if (faltanDatos > 0) {
      estadisticasAgrupadas.push({
        tipo: "esclarecido",
        tipoEsclarecido: "FALTAN_DATOS",
        color: "#2196F3",
        cantidad: faltanDatos,
      });
    }

    // Crear descripción
    let descripcion = `Mapa generado el ${new Date().toLocaleDateString("es-AR")}\n`;
    descripcion += `Período: ${fechaDesde} a ${fechaHasta}\n`;
    descripcion += `Total de hechos seleccionados: ${hechosSeleccionados.length}\n`;

    if (filtroRegional)
      descripcion += `Regional: ${regionales.find((r) => r.id_regional == filtroRegional)?.nombre_regional || filtroRegional}\n`;
    if (filtroComisaria && filtroComisaria.length > 0) {
      const nombresComisarias = filtroComisaria
        .map((id) => comisarias.find((c) => c.id == id)?.nombre || id)
        .join(", ");
      descripcion += `Comisarías: ${nombresComisarias}\n`;
    }

    agregarElemento({
      tipo: "mapa",
      titulo: `Mapa Delictual`,
      imagenUrl: null,
      descripcion: descripcion.trim(),
      estadisticasAgrupadas,
      totalGeneral,
      totalEsclarecidos,
      esclarecidosSi,
      esclarecidosParcialmente,
    });

    setMostrarModalHechos(false);
    alert(
      "✅ Información del mapa agregada al informe.\n\n💡 Tip: Andá al informe y pegá tu captura (Ctrl+V) en el espacio del mapa.",
    );
  };

  // Actualizar coordenadas de un punto
  const actualizarCoordenadas = async (id, nuevaLat, nuevaLng) => {
    try {
      const response = await fetch(
        "http://localhost:3001/api/mapa/actualizar-coordenadas",
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            id,
            coord_x: nuevaLng,
            coord_y: nuevaLat,
          }),
        },
      );

      const data = await response.json();
      if (data.success) {
        // Recargar puntos para reflejar el cambio
        await cargarRegistros();
        return true;
      } else {
        console.error("Error actualizando coordenadas:", data.error);
        return false;
      }
    } catch (error) {
      console.error("Error actualizando coordenadas:", error);
      return false;
    }
  };

  // Calcular bounds para centrar el mapa (useMemo para no crear nueva referencia en cada render)
  const bounds = useMemo(
    () =>
      registros.features.length > 0
        ? registros.features.map((f) => [
            f.geometry.coordinates[1],
            f.geometry.coordinates[0],
          ])
        : null,
    [registros],
  );

  // ========== FUNCIÓN PARA DETERMINAR SI UN MARCADOR DEBE MOSTRARSE ==========
  const debeMostrarMarcador = (delito, modalidad, esclarecido) => {
    // Si NO se están usando filtros visuales, mostrar todos
    if (!usarFiltrosVisuales) return true;

    // Si no hay delito, no mostrar
    if (!delito) return false;

    // Normalizar
    const delitoUpper = delito.toUpperCase().trim().replace(/\s+/g, "_");
    const modalidadUpper = (modalidad || "").toUpperCase().trim();

    // Detectar tipo de delito
    const esTentativa = delitoUpper.includes("TENTATIVA");
    const esRoboAgravado = delitoUpper.includes("ROBO_AGRAVADO");
    const esRobo = delitoUpper.includes("ROBO") && !esRoboAgravado;
    const esHurto = delitoUpper.includes("HURTO");
    const esEstafa = delitoUpper.includes("ESTAFA");

    // Filtro especial para estafas
    if (esEstafa) {
      if (!incluirEstafas && modalidadUpper !== "CUENTO_DEL_TIO") return false;
      return true;
    }

    // Si no es ninguna categoría reconocida, no mostrar
    if (!esHurto && !esRobo && !esRoboAgravado) return false;

    // PASO 1: Verificar categoría principal - debe estar ACTIVADA para mostrar
    // O si tiene un filtro de esclarecidos activo
    let cumpleCategoriaPrincipal = false;

    // Tentativas tienen filtros separados
    if (esTentativa) {
      if (
        esHurto &&
        (filtrosVisuales.tentativasHurto ||
          filtrosVisuales.esclarecidosTentativasHurto)
      )
        cumpleCategoriaPrincipal = true;
      if (
        esRobo &&
        (filtrosVisuales.tentativasRobo ||
          filtrosVisuales.esclarecidosTentativasRobo)
      )
        cumpleCategoriaPrincipal = true;
      if (
        esRoboAgravado &&
        (filtrosVisuales.tentativasRoboAgravado ||
          filtrosVisuales.esclarecidosTentativasRoboAgravado)
      )
        cumpleCategoriaPrincipal = true;
    } else {
      // No tentativas - filtros normales
      if (
        esHurto &&
        (filtrosVisuales.hurtos || filtrosVisuales.esclarecidosHurtos)
      )
        cumpleCategoriaPrincipal = true;
      if (
        esRobo &&
        (filtrosVisuales.robos || filtrosVisuales.esclarecidosRobos)
      )
        cumpleCategoriaPrincipal = true;
      if (
        esRoboAgravado &&
        (filtrosVisuales.robosAgravados ||
          filtrosVisuales.esclarecidosRobosAgravados)
      )
        cumpleCategoriaPrincipal = true;
    }

    // Si la categoría principal no está activada, no mostrar
    if (!cumpleCategoriaPrincipal) return false;

    // PASO 2: Verificar filtro de ESCLARECIDOS
    // Si el checkbox de esclarecidos ESTÁ tildado, solo mostrar los que SÍ están esclarecidos
    if (esTentativa && esHurto && filtrosVisuales.esclarecidosTentativasHurto) {
      if (!esclarecido) return false;
    }
    if (esTentativa && esRobo && filtrosVisuales.esclarecidosTentativasRobo) {
      if (!esclarecido) return false;
    }
    if (
      esTentativa &&
      esRoboAgravado &&
      filtrosVisuales.esclarecidosTentativasRoboAgravado
    ) {
      if (!esclarecido) return false;
    }
    if (!esTentativa && esHurto && filtrosVisuales.esclarecidosHurtos) {
      if (!esclarecido) return false;
    }
    if (!esTentativa && esRobo && filtrosVisuales.esclarecidosRobos) {
      if (!esclarecido) return false;
    }
    if (
      !esTentativa &&
      esRoboAgravado &&
      filtrosVisuales.esclarecidosRobosAgravados
    ) {
      if (!esclarecido) return false;
    }

    // PASO 3: Filtro por modalidad específica
    let modalidadesFiltro = null;
    if (esTentativa) {
      if (esRoboAgravado)
        modalidadesFiltro = filtrosVisuales.modalidadesTentativasRoboAgravado;
      else if (esRobo)
        modalidadesFiltro = filtrosVisuales.modalidadesTentativasRobo;
      else if (esHurto)
        modalidadesFiltro = filtrosVisuales.modalidadesTentativasHurto;
    } else {
      if (esRoboAgravado)
        modalidadesFiltro = filtrosVisuales.modalidadesRoboAgravado;
      else if (esRobo) modalidadesFiltro = filtrosVisuales.modalidadesRobo;
      else if (esHurto) modalidadesFiltro = filtrosVisuales.modalidadesHurto;
    }

    if (modalidadesFiltro && modalidadUpper) {
      // Verificar si HAY ALGUNA modalidad activa en este grupo
      const hayModalidadesActivas = Object.values(modalidadesFiltro).some(
        (val) => val === true,
      );

      // Si NO hay ninguna modalidad activa, mostrar TODO el grupo
      if (!hayModalidadesActivas) {
        return true;
      }

      // Si HAY modalidades activas, solo mostrar las que están tildadas
      let modalidadEncontrada = null;
      for (const modalidadKey of Object.keys(modalidadesFiltro)) {
        const keyNorm = modalidadKey.toUpperCase().replace(/\s+/g, "_");
        const modNorm = modalidadUpper.replace(/\s+/g, "_");
        if (modNorm.includes(keyNorm) || keyNorm.includes(modNorm)) {
          modalidadEncontrada = modalidadKey;
          break;
        }
      }

      // Si encontramos la modalidad, solo mostrar si está activa
      if (modalidadEncontrada) {
        return modalidadesFiltro[modalidadEncontrada];
      }
    }

    return true;
  };

  // ========== FUNCIÓN PARA OBTENER ICONO PERSONALIZADO ==========
  const obtenerIconoMarcador = (
    delito,
    modalidad,
    esclarecido,
    resueltoPor,
  ) => {
    // Si NO se están usando filtros visuales, retornar null (usar íconos por defecto)
    if (!usarFiltrosVisuales) return null;

    if (!delito) return null;

    const delitoUpper = delito.toUpperCase().trim().replace(/\s+/g, "_");
    const modalidadUpper = (modalidad || "").toUpperCase().trim();
    const esTentativa = delitoUpper.includes("TENTATIVA");
    const esRoboAgravado = delitoUpper.includes("ROBO_AGRAVADO");
    const esRobo = delitoUpper.includes("ROBO") && !esRoboAgravado;
    const esHurto = delitoUpper.includes("HURTO");

    let categoria = null;
    let modalidadEncontrada = null;

    // Determinar categoría y buscar modalidad con mejor matching
    if (esRoboAgravado) {
      categoria = "ROBO_AGRAVADO";
      for (const modalidadKey of Object.keys(
        DELITOS_CONFIG.ROBO_AGRAVADO.modalidades,
      )) {
        const keyNorm = modalidadKey.toUpperCase().replace(/\s+/g, "_");
        const modNorm = modalidadUpper.replace(/\s+/g, "_");
        if (modNorm.includes(keyNorm) || keyNorm.includes(modNorm)) {
          modalidadEncontrada = modalidadKey;
          break;
        }
      }
    } else if (esRobo) {
      categoria = "ROBO";
      for (const modalidadKey of Object.keys(DELITOS_CONFIG.ROBO.modalidades)) {
        const keyNorm = modalidadKey.toUpperCase().replace(/\s+/g, "_");
        const modNorm = modalidadUpper.replace(/\s+/g, "_");
        if (modNorm.includes(keyNorm) || keyNorm.includes(modNorm)) {
          modalidadEncontrada = modalidadKey;
          break;
        }
      }
    } else if (esHurto) {
      categoria = "HURTO";
      for (const modalidadKey of Object.keys(
        DELITOS_CONFIG.HURTO.modalidades,
      )) {
        const keyNorm = modalidadKey.toUpperCase().replace(/\s+/g, "_");
        const modNorm = modalidadUpper.replace(/\s+/g, "_");
        if (modNorm.includes(keyNorm) || keyNorm.includes(modNorm)) {
          modalidadEncontrada = modalidadKey;
          break;
        }
      }
    }

    if (!categoria || !modalidadEncontrada) {
      // Icono por defecto si no encuentra
      return null;
    }

    const iconUrl = crearIconoSVG(
      categoria,
      modalidadEncontrada,
      esTentativa,
      esclarecido,
      resueltoPor,
    );

    return L.icon({
      iconUrl,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -16],
    });
  };

  // Centro por defecto (Tucumán)
  const defaultCenter = [-26.8083, -65.2176];

  // ========== OBTENER PATH OPTIONS PARA CIRCLEMARKER (CANVAS) ==========
  // Rojo si tiene errores, azul para todo lo demás. Sin borde especial.
  const obtenerPathOptionsMarcador = (tieneErrores) => {
    const fillColor = tieneErrores ? "#e53935" : "#1E88E5";
    return {
      fillColor,
      color: "#000",
      fillOpacity: 0.55,
      weight: 1.5,
      opacity: 0.9,
    };
  };

  // Calcular registros visibles después de aplicar filtros visuales
  const registrosVisibles = registros.features.filter((feature) => {
    // Si ninguna capa está activa, ocultar todo
    if (!mostrarRegistros && !soloErrores) return false;

    const props = feature.properties;
    const esclarecido =
      props.resuelto === "SI" || props.resuelto === "PARCIALMENTE";
    if (!debeMostrarMarcador(props.delito, props.modus_operandi, esclarecido))
      return false;

    const tieneError =
      props.tiene_errores === 1 || props.tiene_errores === true;
    // Solo errores activo (sin registros normales) → mostrar únicamente los con error
    if (!mostrarRegistros && soloErrores && !tieneError) return false;
    // Solo registros normales activo → mostrar solo los sin error
    if (mostrarRegistros && !soloErrores && tieneError) return false;

    // Con alertas activas: mostrar SOLO los hechos que el backend incluyó en los grupos
    if (mostrarAlertasEnMapa && alertasHechoIds.size > 0) {
      return alertasHechoIds.has(String(props.id));
    }

    return true;
  });

  // Contar errores totales para el badge en Capas
  const totalErrores = registros.features.filter(
    (f) =>
      f.properties.tiene_errores === 1 || f.properties.tiene_errores === true,
  ).length;

  // Preparar puntos para heatmap (usa registrosVisibles para respetar filtro de alertas)
  const heatmapPoints = registrosVisibles.map((f) => [
    f.geometry.coordinates[1], // lat
    f.geometry.coordinates[0], // lng
  ]);

  // ========== COMPONENTE DE NOTIFICACIONES ==========
  const ComponenteNotificaciones = () => {
    const etiquetaVentanaAlertas =
      ventanaAlertasNotificacionesPeriodo === "semana_actual"
        ? "Semana actual"
        : "Ultimas 2 semanas";

    return (
      <div className="notificaciones-container">
        <button
          className={`btn-notificaciones ${totalNotificacionesPendientes > 0 ? "tiene-notificaciones" : ""} ${alertasProximidadActivas.length + alertasRobosAgravadosActivas.length > 0 ? "tiene-alertas" : ""}`}
          onClick={() => setMostrarNotificaciones(!mostrarNotificaciones)}
          title="Notificaciones de alertas y nuevos hechos"
        >
          🔔
          {totalNotificacionesPendientes > 0 && (
            <span className="contador-notificaciones">
              {totalNotificacionesPendientes > 99
                ? "99+"
                : totalNotificacionesPendientes}
            </span>
          )}
        </button>

        <button
          className="btn-reload-notificaciones"
          onClick={async () => {
            try {
              console.log("🔄 Ejecutando notificaciones.js...");
              const response = await fetch(
                "http://localhost:3001/api/registros/ejecutar-notificaciones",
                {
                  method: "POST",
                },
              );
              const result = await response.json();
              console.log("✅ Resultado:", result);
              // Refrescar alertas después de sincronizar
              await Promise.all([
                verificarProximidad(),
                cargarAlertasRobosAgravados(),
              ]);
            } catch (error) {
              console.error("❌ Error ejecutando notificaciones:", error);
              alert("Error ejecutando notificaciones");
            }
          }}
          title="Ejecutar búsqueda de nuevos hechos y refrescar alertas"
        >
          🔄
        </button>

        {mostrarNotificaciones && (
          <div className="panel-notificaciones">
            <div className="panel-notificaciones-header">
              <h3>Notificaciones</h3>
              <div style={{ display: "flex", gap: "4px" }}>
                <button
                  className="btn-marcar-leida"
                  onClick={marcarTodasNotificacionesLeidas}
                  title="Marcar nuevos hechos como leídos"
                >
                  ✓✓
                </button>
                <button
                  className="btn-limpiar-notificaciones"
                  onClick={limpiarNotificaciones}
                  title="Limpiar nuevos hechos (no alertas)"
                >
                  🗑️
                </button>
              </div>
            </div>

            <div className="panel-notificaciones-filtros">
              <div className="panel-notificaciones-filtros-titulo">
                Ventana de alertas
              </div>
              <div className="panel-notificaciones-filtros-opciones">
                <button
                  className={`btn-ventana-alerta ${ventanaAlertasNotificacionesPeriodo === "semana_actual" ? "activo" : ""}`}
                  onClick={() =>
                    setVentanaAlertasNotificacionesPeriodo("semana_actual")
                  }
                  title="Analizar solo la semana en curso"
                >
                  📅 Semana
                </button>
                <button
                  className={`btn-ventana-alerta ${ventanaAlertasNotificacionesPeriodo === "ultimas_2_semanas" ? "activo" : ""}`}
                  onClick={() =>
                    setVentanaAlertasNotificacionesPeriodo("ultimas_2_semanas")
                  }
                  title="Analizar últimos 14 días"
                >
                  🗓️ 2 sem.
                </button>
              </div>
              <div className="panel-notificaciones-filtros-estado">
                Activo: {etiquetaVentanaAlertas}
              </div>
            </div>

            <div className="lista-notificaciones">
              <div className="bloque-notificaciones-seccion">
                <div className="encabezado-seccion-notificaciones encabezado-alertas">
                  <span>⚠️ Alertas de proximidad</span>
                  <div className="acciones-seccion-notificaciones">
                    <span className="chip-cantidad-seccion">
                      {alertasProximidadActivas.length}
                    </span>
                    {alertasProximidadActivas.length > 0 && (
                      <button
                        className="btn-descartar-seccion"
                        onClick={() => {
                          setAlertasProximidad((prev) => {
                            prev.forEach((grupo) =>
                              descartarAlertaProximidad(grupo),
                            );
                            return [];
                          });
                        }}
                        title="Descartar todas las alertas visibles"
                      >
                        Descartar
                      </button>
                    )}
                  </div>
                </div>

                {alertasProximidadActivas.length === 0 ? (
                  <div className="sin-notificaciones seccion-vacia">
                    Sin alertas activas en la ventana seleccionada.
                  </div>
                ) : (
                  alertasProximidadActivas.map((grupo, idx) => {
                    const cantidad = Number(
                      grupo?.cantidad || grupo?.hechos?.length || 0,
                    );
                    const radio = Number(grupo?.radio) || 150;
                    const delitos = Array.isArray(grupo?.delitos)
                      ? grupo.delitos.filter(Boolean)
                      : [];
                    const resumenDelitos =
                      delitos.length > 0
                        ? delitos.slice(0, 3).join(" • ")
                        : "Sin delitos tipificados";
                    const centroLat = Number(grupo?.centroLat);
                    const centroLng = Number(grupo?.centroLng);
                    const centroTexto =
                      Number.isFinite(centroLat) && Number.isFinite(centroLng)
                        ? `${centroLat.toFixed(5)}, ${centroLng.toFixed(5)}`
                        : "Sin coordenadas";

                    return (
                      <div
                        key={`${grupo?.id || `alerta-${idx}`}-r${radio}`}
                        className="item-notificacion item-alerta-proximidad no-leida"
                      >
                        <div
                          className="notificacion-clickeable"
                          onClick={() => enfocarAlertaPanel(grupo)}
                          style={{ cursor: "pointer", flex: 1 }}
                        >
                          <div className="notificacion-contenido">
                            <div className="notificacion-titulo-alerta">
                              <strong>
                                ⚠️ {cantidad} hecho{cantidad === 1 ? "" : "s"}{" "}
                                en {radio}m
                              </strong>
                            </div>
                            <div className="notificacion-modalidad">
                              {resumenDelitos}
                            </div>
                            <div className="notificacion-detalles">
                              <strong>📍 Centro:</strong> {centroTexto}
                            </div>
                            <div className="notificacion-tiempo">
                              <strong>📅 Ventana:</strong>{" "}
                              {grupo?.mes || etiquetaVentanaAlertas}
                            </div>
                          </div>
                        </div>
                        <button
                          className="btn-descartar-alerta"
                          onClick={(e) => {
                            e.stopPropagation();
                            descartarAlertaPanel(grupo);
                          }}
                          title="Descartar alerta"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="bloque-notificaciones-seccion">
                <div className="encabezado-seccion-notificaciones encabezado-alertas">
                  <span>🚨 Robos agravados (sin tentativa)</span>
                  <div className="acciones-seccion-notificaciones">
                    <span className="chip-cantidad-seccion">
                      {alertasRobosAgravadosActivas.length}
                    </span>
                    {alertasRobosAgravadosActivas.length > 0 && (
                      <button
                        className="btn-descartar-seccion"
                        onClick={descartarTodasAlertasRobosAgravados}
                        title="Descartar alertas de robos agravados"
                      >
                        Descartar
                      </button>
                    )}
                  </div>
                </div>

                {alertasRobosAgravadosActivas.length === 0 ? (
                  <div className="sin-notificaciones seccion-vacia">
                    Sin robos agravados en la ventana seleccionada.
                  </div>
                ) : (
                  alertasRobosAgravadosActivas.map((alerta) => {
                    const props = alerta?.hecho?.properties || {};
                    const delito =
                      props.delito_cometido || props.delito || "ROBO AGRAVADO";
                    const modalidad = props.modus_operandi || "SIN MODALIDAD";
                    const comisaria =
                      props.comisaria ||
                      props.dependencia ||
                      props.dependencia_allanamiento ||
                      props.comisaria_nombre ||
                      props.jurisdiccion ||
                      "Sin comisaría";
                    const fecha =
                      props.fecha_delito || props.fecha || "Sin fecha";

                    return (
                      <div
                        key={alerta.id}
                        className="item-notificacion item-alerta-proximidad no-leida"
                      >
                        <div
                          className="notificacion-clickeable"
                          onClick={() =>
                            centrarEnHecho(alerta.hecho, "alerta_agravado")
                          }
                          style={{ cursor: "pointer", flex: 1 }}
                        >
                          <div className="notificacion-contenido">
                            <div className="notificacion-titulo-alerta">
                              <strong>🚨 {delito}</strong>
                            </div>
                            <div className="notificacion-modalidad">
                              {modalidad}
                            </div>
                            <div className="notificacion-detalles">
                              <strong>📍 Comisaría:</strong> {comisaria}
                            </div>
                            <div className="notificacion-tiempo">
                              <strong>📅 Fecha:</strong> {fecha}
                            </div>
                          </div>
                        </div>
                        <button
                          className="btn-descartar-alerta"
                          onClick={(e) => {
                            e.stopPropagation();
                            const claveDescartada =
                              obtenerClaveAlertaRoboAgravado(alerta);
                            descartarAlertaRoboAgravado(alerta);
                            setAlertasRobosAgravados((prev) =>
                              prev.filter((item) => {
                                const claveItem =
                                  obtenerClaveAlertaRoboAgravado(item);
                                if (claveDescartada && claveItem) {
                                  return claveItem !== claveDescartada;
                                }
                                return item.id !== alerta.id;
                              }),
                            );
                          }}
                          title="Descartar alerta"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="bloque-notificaciones-seccion">
                <div className="encabezado-seccion-notificaciones encabezado-hechos">
                  <span>🔔 Nuevos hechos</span>
                  <div className="acciones-seccion-notificaciones">
                    <span className="chip-cantidad-seccion">
                      {notificacionesNoLeidas}
                    </span>
                  </div>
                </div>

                {notificacionesNuevosHechos.length === 0 ? (
                  <div className="sin-notificaciones seccion-vacia">
                    No hay nuevos hechos pendientes.
                  </div>
                ) : (
                  notificacionesNuevosHechos.map((notif) => (
                    <div
                      key={notif.id}
                      className={`item-notificacion ${notif.leida ? "leida" : "no-leida"}`}
                    >
                      <div
                        className="notificacion-clickeable"
                        onClick={() => centrarEnHecho(notif.hecho)}
                        style={{ cursor: "pointer", flex: 1 }}
                      >
                        <div className="notificacion-contenido">
                          <div className="notificacion-titulo">
                            <strong>
                              {notif.hecho.properties.delito_cometido ||
                                "SIN ESPECIFICAR"}
                            </strong>
                          </div>
                          <div className="notificacion-modalidad">
                            {notif.hecho.properties.modus_operandi ||
                              "SIN MODALIDAD"}
                          </div>
                          <div className="notificacion-detalles">
                            <strong>Nº:</strong>{" "}
                            {notif.hecho.properties.nro_imagen_sumario || "S/N"}
                          </div>
                          <div className="notificacion-detalles">
                            <strong>📅 Fecha delito:</strong>{" "}
                            {notif.hecho.properties.fecha_delito || "S/F"}
                          </div>
                          <div className="notificacion-tiempo">
                            <strong>🕐 Cargado:</strong>{" "}
                            {notif.hecho.properties.fecha_registro
                              ? new Date(
                                  notif.hecho.properties.fecha_registro,
                                ).toLocaleString("es-AR", {
                                  day: "2-digit",
                                  month: "2-digit",
                                  year: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "Sin fecha"}
                          </div>
                        </div>
                      </div>
                      {!notif.leida && (
                        <button
                          className="btn-marcar-leida"
                          onClick={(e) => {
                            e.stopPropagation();
                            marcarNotificacionLeida(
                              notif.hecho?.properties?.id || notif.id,
                            );
                          }}
                          title="Marcar como leída"
                        >
                          ✓
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mapa-delitos-container">
      <div className="mapa-header">
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <img
            src="/LOGOANALISIS.png"
            alt="Sección Análisis"
            style={{ height: "90px", objectFit: "contain", cursor: "pointer" }}
            onClick={() => navigate("/")}
            title="Volver al inicio"
          />
          <h1>Mapa Delictual</h1>
        </div>
        <div className="mapa-stats">
          <button
            onClick={() => setBuscadorHechoVisible(!buscadorHechoVisible)}
            title="Mostrar/ocultar buscador de hechos"
            style={{
              background: buscadorHechoVisible ? "#4a90d9" : "#2a2a2a",
              color: "#fff",
              border: "1px solid #555",
              borderRadius: "8px",
              padding: "7px 13px",
              cursor: "pointer",
              fontSize: "15px",
              display: "flex",
              alignItems: "center",
              gap: "7px",
              transition: "background 0.2s",
              whiteSpace: "nowrap",
            }}
          >
            <span>🔍</span>
            <span style={{ fontSize: "13px", fontWeight: 600 }}>Buscar</span>
          </button>
          {buscadorHechoVisible && (
            <div
              className="buscador-hecho"
              ref={buscadorRef}
              style={{
                position: "absolute",
                top: "60px",
                left: "20px",
                width: "350px",
                zIndex: 1000,
                background: "#1e1e1e",
                border: "1px solid #404040",
                borderRadius: "10px",
                boxShadow: "0 8px 28px rgba(0,0,0,0.6)",
                padding: "12px",
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget))
                  setMostrarSugerencias(false);
              }}
            >
              <input
                type="text"
                placeholder="Buscar sumario, allanamiento..."
                value={busquedaHecho}
                onChange={(e) => {
                  setBusquedaHecho(e.target.value);
                  buscarSugerencias(e.target.value);
                }}
                onFocus={() => {
                  if (sugerenciasBusqueda.length > 0)
                    setMostrarSugerencias(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setMostrarSugerencias(false);
                    setBuscadorHechoVisible(false);
                  }
                }}
                className="input-busqueda-hecho"
                autoComplete="off"
                style={{ width: "100%", boxSizing: "border-box" }}
              />
              {cargandoBusqueda && (
                <span
                  style={{
                    position: "absolute",
                    right: "22px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    fontSize: "11px",
                    color: "#888",
                  }}
                >
                  ...
                </span>
              )}
              {mostrarSugerencias && sugerenciasBusqueda.length > 0 && (
                <div
                  style={{
                    position: "absolute",
                    top: "calc(100% + 8px)",
                    left: 0,
                    right: 0,
                    background: "#1e1e1e",
                    border: "1px solid #404040",
                    borderRadius: "8px",
                    boxShadow: "0 8px 24px rgba(0,0,0,0.7)",
                    zIndex: 99999,
                    maxHeight: "320px",
                    overflowY: "auto",
                  }}
                >
                  {sugerenciasBusqueda.map((f, i) => (
                    <div
                      key={f.properties.id || i}
                      tabIndex={0}
                      onClick={() => seleccionarSugerencia(f)}
                      onKeyDown={(e) =>
                        e.key === "Enter" && seleccionarSugerencia(f)
                      }
                      style={{
                        padding: "8px 12px",
                        cursor: "pointer",
                        borderBottom: "1px solid #2a2a2a",
                        userSelect: "none",
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.background = "#252525")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.background = "transparent")
                      }
                    >
                      <div
                        style={{
                          fontSize: "13px",
                          color: "#e0e0e0",
                          fontWeight: 600,
                        }}
                      >
                        {f.properties.sumario || f.properties.allanamiento}
                      </div>
                      <div
                        style={{
                          fontSize: "13px",
                          color: "#e0e0e0",
                          marginTop: "2px",
                        }}
                      >
                        {[f.properties.delito, f.properties.modus_operandi]
                          .filter(Boolean)
                          .join(" · ")}
                        {f.properties.fecha && (
                          <span style={{ marginLeft: "8px", color: "#e0e0e0" }}>
                            {f.properties.fecha}
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: "13px",
                          color: "#e0e0e0",
                          marginTop: "1px",
                        }}
                      >
                        📍 {f.properties.comisaria || "—"}
                        {f.properties.direccion_hecho && (
                          <span style={{ color: "#e0e0e0", marginLeft: "6px" }}>
                            {f.properties.direccion_hecho}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <button
            onClick={limpiarFiltros}
            title={"Limpiar todos los filtros"}
            style={{
              background: "rgba(212,175,55,0.15)",
              border: "1px solid rgba(212,175,55,0.6)",
              borderRadius: "8px",
              color: "#d4af37",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "5px",
              padding: "0 12px",
              height: "34px",
              fontSize: "13px",
              fontWeight: 600,
              whiteSpace: "nowrap",
              flexShrink: 0,
              transition: "background 0.2s, border-color 0.2s, color 0.2s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(212,175,55,0.28)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "rgba(212,175,55,0.15)";
            }}
          >
            <span style={{ fontSize: "15px" }}>✕</span> Limpiar filtros
          </button>
          <MenuFiltros
            filtroRegional={filtroRegional}
            setFiltroRegional={setFiltroRegional}
            filtroComisaria={filtroComisaria}
            setFiltroComisaria={setFiltroComisaria}
            filtroDelito={filtroDelito}
            setFiltroDelito={setFiltroDelito}
            filtroModus={filtroModus}
            setFiltroModus={setFiltroModus}
            filtroElementoSustraido={filtroElementoSustraido}
            setFiltroElementoSustraido={setFiltroElementoSustraido}
            fechaDesde={fechaDesde}
            setFechaDesde={setFechaDesde}
            fechaHasta={fechaHasta}
            setFechaHasta={setFechaHasta}
            regionales={regionales}
            comisarias={comisarias}
            delitos={delitos}
            modusOperandi={modusOperandi}
            elementosSustraidos={elementosSustraidos}
            cargarRegistros={cargarRegistros}
            loading={loading}
            registros={registros}
            hayFiltrosAplicados={hayFiltrosAplicados}
            panelRegistrosAbierto={panelRegistrosAbierto}
            setPanelRegistrosAbierto={setPanelRegistrosAbierto}
            exportarMapaAInforme={exportarMapaAInforme}
            exportandoMapa={exportandoMapa}
            cantidadElementos={cantidadElementos}
            navigate={navigate}
            esOperadorRestringido={esOperadorRestringido}
          />
          <MenuHamburguesa
            vistaHeatmap={vistaHeatmap}
            setVistaHeatmap={setVistaHeatmap}
            usarClustering={usarClustering}
            setUsarClustering={setUsarClustering}
            incluirEstafas={incluirEstafas}
            setIncluirEstafas={setIncluirEstafas}
            mostrarJurisdicciones={mostrarJurisdicciones}
            setMostrarJurisdicciones={setMostrarJurisdicciones}
            mostrarIconosComisarias={mostrarIconosComisarias}
            setMostrarIconosComisarias={setMostrarIconosComisarias}
            mostrarTrailersGaritas={mostrarTrailersGaritas}
            setMostrarTrailersGaritas={setMostrarTrailersGaritas}
            numTrailers={numTrailers}
            numGaritas={numGaritas}
            mostrarBarrios={mostrarBarrios}
            setMostrarBarrios={setMostrarBarrios}
            barriosDisponibles={barriosDisponibles}
            barriosSeleccionados={barriosSeleccionados}
            setBarriosSeleccionados={setBarriosSeleccionados}
            usarFiltrosVisuales={usarFiltrosVisuales}
            setPanelVisualAbierto={setPanelVisualAbierto}
            modoAgregarHecho={modoAgregarHecho}
            setModoAgregarHecho={setModoAgregarHecho}
            modoEdicion={modoEdicion}
            setModoEdicion={setModoEdicion}
            cambiosPendientes={cambiosPendientes}
            setCambiosPendientes={setCambiosPendientes}
            actualizarCoordenadas={actualizarCoordenadas}
            modoPoligono={modoPoligono}
            iniciarPoligono={iniciarPoligono}
            poligonoFijo={poligonoFijo}
            setModalPoligonoAbierto={setModalPoligonoAbierto}
            registrosEnPoligono={registrosEnPoligono}
            eliminarPoligono={eliminarPoligono}
            mostrarAlertasEnMapa={mostrarAlertasEnMapa}
            setMostrarAlertasEnMapa={setMostrarAlertasEnMapa}
            alertasMapaGrupos={alertasMapaGrupos}
            alertasLugaresGrupos={alertasLugaresGrupos}
            tipoAlertaBusqueda={tipoAlertaBusqueda}
            setTipoAlertaBusqueda={setTipoAlertaBusqueda}
            filtroComisaria={filtroComisaria}
            cargandoAlertas={cargandoAlertas}
            cargarAlertasEnMapa={cargarAlertasEnMapa}
            registrosVisibles={registrosVisibles}
            totalErrores={totalErrores}
            mostrarRegistros={mostrarRegistros}
            setMostrarRegistros={setMostrarRegistros}
            soloErrores={soloErrores}
            setSoloErrores={setSoloErrores}
            numComisarias={numComisarias}
            numFronterizos={numFronterizos}
            onAbrirCuadro={() => setModalCuadroAbierto(true)}
            medicionActiva={medicionActiva}
            setMedicionActiva={setMedicionActiva}
            setMostrarTablaAtributos={setMostrarTablaAtributos}
          />
          <MenuHerramientas
            usarFiltrosVisuales={usarFiltrosVisuales}
            setPanelVisualAbierto={setPanelVisualAbierto}
            modoAgregarHecho={modoAgregarHecho}
            setModoAgregarHecho={setModoAgregarHecho}
            modoEdicion={modoEdicion}
            setModoEdicion={setModoEdicion}
            cambiosPendientes={cambiosPendientes}
            setCambiosPendientes={setCambiosPendientes}
            actualizarCoordenadas={actualizarCoordenadas}
            modoPoligono={modoPoligono}
            iniciarPoligono={iniciarPoligono}
            poligonoFijo={poligonoFijo}
            setModalPoligonoAbierto={setModalPoligonoAbierto}
            eliminarPoligono={eliminarPoligono}
            onAbrirCuadro={() => setModalCuadroAbierto(true)}
            medicionActiva={medicionActiva}
            setMostrarTablaAtributos={setMostrarTablaAtributos}
          />
          <AttributeTableModal
            open={mostrarTablaAtributos}
            onClose={() => setMostrarTablaAtributos(false)}
            selectedIds={selectedAtributos}
            onApplySelection={aplicarSeleccionAtributos}
            onLocateInMap={ubicarRegistroAtributosEnMapa}
          />
          {!esOperadorRestringido && <ComponenteNotificaciones />}
        </div>
      </div>

      {/* Overlay de carga/render del mapa */}
      {(loading || renderizando) && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.55)",
            backdropFilter: "blur(1.5px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 99999,
            padding: "16px",
            userSelect: "none",
            cursor: "wait",
          }}
        >
          <style>{`
                        .mapa-loader {
                            position: relative;
                            transform: rotateZ(45deg);
                            perspective: 1000px;
                            border-radius: 50%;
                            width: 56px;
                            height: 56px;
                            color: #d4af37;
                        }
                        .mapa-loader:before,
                        .mapa-loader:after {
                            content: '';
                            display: block;
                            position: absolute;
                            top: 0;
                            left: 0;
                            width: inherit;
                            height: inherit;
                            border-radius: 50%;
                            transform: rotateX(70deg);
                            animation: mapaLoaderSpin 1s linear infinite;
                        }
                        .mapa-loader:after {
                            color: #1E88E5;
                            transform: rotateY(70deg);
                            animation-delay: .4s;
                        }
                        @keyframes mapaLoaderSpin {
                            0%,
                            100% {
                                box-shadow: .2em 0 0 0 currentcolor;
                            }
                            12% {
                                box-shadow: .2em .2em 0 0 currentcolor;
                            }
                            25% {
                                box-shadow: 0 .2em 0 0 currentcolor;
                            }
                            37% {
                                box-shadow: -.2em .2em 0 0 currentcolor;
                            }
                            50% {
                                box-shadow: -.2em 0 0 0 currentcolor;
                            }
                            62% {
                                box-shadow: -.2em -.2em 0 0 currentcolor;
                            }
                            75% {
                                box-shadow: 0 -.2em 0 0 currentcolor;
                            }
                            87% {
                                box-shadow: .2em -.2em 0 0 currentcolor;
                            }
                        }
                    `}</style>
          <div
            style={{
              minWidth: "320px",
              maxWidth: "88vw",
              background: "rgba(15,15,15,0.9)",
              border: "1px solid rgba(212,175,55,0.85)",
              borderRadius: "16px",
              padding: "24px 30px",
              boxShadow: "0 14px 34px rgba(0,0,0,0.5)",
              color: "#fff",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "14px",
              userSelect: "none",
            }}
          >
            <span className="mapa-loader" />
            <div
              style={{
                fontSize: "21px",
                fontWeight: 800,
                textAlign: "center",
                letterSpacing: "0.2px",
                userSelect: "none",
              }}
            >
              {loading ? "Cargando datos del mapa..." : "Renderizando mapa..."}
            </div>
          </div>
        </div>
      )}

      <div className="mapa-wrapper">
        <MapContainer
          center={centroRef.current}
          zoom={zoomRef.current}
          maxZoom={22}
          zoomSnap={0.2}
          zoomDelta={0.2}
          wheelPxPerZoomLevel={120}
          preferCanvas={true}
          style={{ height: "100%", width: "100%" }}
        >
          {/* Capturar referencia del mapa para notificaciones */}
          <CapturadorMapaRef onMapReady={setMaRef} />

          {/* Componente para capturar clics en modo agregar hecho */}
          <CapturadorClicsAgregarHecho
            modoActivo={modoAgregarHecho}
            onClicMapa={(latlng) => {
              // Abrir ventana popup con el formulario
              const popup = window.open(
                `/agregar-hecho.html?lat=${latlng.lat}&lng=${latlng.lng}`,
                "agregar-hecho",
                "width=1200,height=1000,scrollbars=no,resizable=yes",
              );

              if (popup) {
                setVentanaAgregarHecho(popup);
                setModoAgregarHecho(false); // Salir del modo después de abrir popup
              } else {
                alert(
                  "❌ No se pudo abrir la ventana. Verifica que no tengas bloqueador de popups.",
                );
              }
            }}
          />

          {/* Componente para dibujar polígono de análisis */}
          <CapturadorPoligono
            ref={capturadorPoligonoRef}
            activo={modoPoligono}
            onCerrarPoligono={cerrarPoligono}
            onConteo={setPuntosPoligonoCount}
          />
          {/* Polígono fijo (ya cerrado) */}
          {poligonoFijo && (
            <Polygon
              positions={poligonoFijo}
              pathOptions={{
                color: "#667eea",
                weight: 4,
                fillColor: "#667eea",
                fillOpacity: 0.12,
              }}
              eventHandlers={{ click: () => setModalPoligonoAbierto(true) }}
            >
              <Tooltip sticky className="tooltip-zona-analisis">
                <div className="tooltip-zona-inner">
                  <span className="tooltip-zona-count">
                    📐 {registrosEnPoligono.length} registro
                    {registrosEnPoligono.length !== 1 ? "s" : ""} en la zona
                  </span>
                  <span className="tooltip-zona-hint">
                    👆 Click para ver análisis
                  </span>
                </div>
              </Tooltip>
            </Polygon>
          )}

          {/* Manejador de capas sin perder estado */}
          <ManejadorCapas tipoMapa={tipoMapa} />

          {/* Buscador de direcciones - DESACTIVADO (requiere billing en Google Cloud) */}
          {/* <BuscadorDirecciones /> */}

          {/* Control para cambiar entre capas y herramienta de medición */}
          <ControlCapasMapa
            tipoMapa={tipoMapa}
            onCambiarMapa={(nuevoTipo) => setTipoMapa(nuevoTipo)}
            medicionActiva={medicionActiva}
            setMedicionActiva={setMedicionActiva}
          />

          {/* Componente para capturar clics en el mapa */}
          <CapturadorClicsMapa
            onClicMapa={(lat, lng) => {
              setCoordenadsStreetView({ lat, lng });
              setMostrarStreetView(true);
            }}
          />

          {/* Componente para capturar cambios de zoom y centro */}
          <MapaEventos
            onZoomChange={actualizarZoom}
            onMoveEnd={actualizarCentro}
          />

          {bounds && <FitBounds bounds={bounds} />}

          {/* Zonas calientes — radio 150m */}
          {mostrarAlertasEnMapa &&
            alertasMapaGrupos.map((grupo, idx) => (
              <React.Fragment key={`alerta-zona-${idx}`}>
                {(() => {
                  const buffer = getRadioAlertaBuffer(grupo.radio);
                  return buffer && buffer > grupo.radio ? (
                    <Circle
                      center={[grupo.centroLat, grupo.centroLng]}
                      radius={buffer}
                      pathOptions={{
                        color: "#ff4500",
                        weight: 1.2,
                        fillOpacity: 0,
                        dashArray: "8,6",
                        opacity: 0.55,
                      }}
                    />
                  ) : null;
                })()}
                <Circle
                  center={[grupo.centroLat, grupo.centroLng]}
                  radius={grupo.radio}
                  pathOptions={{
                    color: "#ff4500",
                    weight: 2,
                    fillColor: "#ff4500",
                    fillOpacity: 0.12,
                  }}
                  eventHandlers={{
                    click: () => {
                      // Filtrar usando los registros realmente cargados y el radio del grupo
                      try {
                        const idsSet = new Set(
                          (grupo.hechos || []).map((h) => String(h.id)),
                        );
                        const limite = Number(grupo.radio) || 150;
                        const regsFull = (registros?.features || [])
                          .filter((ff) => idsSet.has(String(ff.properties.id)))
                          .filter((ff) => {
                            const latF =
                              ff.geometry?.coordinates?.[1] ??
                              ff.properties?.lat;
                            const lngF =
                              ff.geometry?.coordinates?.[0] ??
                              ff.properties?.lng;
                            if (
                              typeof latF !== "number" ||
                              typeof lngF !== "number"
                            )
                              return false;
                            return (
                              haversineMeters(
                                latF,
                                lngF,
                                Number(grupo.centroLat),
                                Number(grupo.centroLng),
                              ) <= limite
                            );
                          })
                          .map((ff) => ff.properties);
                        console.log("[Zona] abrir modal", {
                          id: grupo.id,
                          cantidadGrupo: grupo.cantidad,
                          hechosGrupo: (grupo.hechos || []).length,
                          regsInside: regsFull.length,
                          limite,
                          centro: [grupo.centroLat, grupo.centroLng],
                        });
                        setModalComisariaData({
                          nombre: `🔴 Zona caliente — ${grupo.cantidad} hechos en ${grupo.radio}m`,
                          registros: normalizeRegistrosForModal(regsFull || []),
                          poligono: null,
                          filtroComisaria: null,
                          sinPeriodos: true,
                        });
                      } catch (e) {
                        console.error(
                          "Error al filtrar registros para zona caliente",
                          e,
                        );
                        const regsFullFallback = (grupo.hechos || []).map(
                          (h) => {
                            const f = registros.features.find(
                              (ff) => String(ff.properties.id) === String(h.id),
                            );
                            return f ? f.properties : { ...h };
                          },
                        );
                        setModalComisariaData({
                          nombre: `🔴 Zona caliente — ${grupo.cantidad} hechos en ${grupo.radio}m`,
                          registros: normalizeRegistrosForModal(
                            regsFullFallback || [],
                          ),
                          poligono: null,
                          filtroComisaria: null,
                          sinPeriodos: true,
                        });
                      }
                    },
                  }}
                >
                  <Tooltip sticky>
                    <div style={{ textAlign: "center" }}>
                      <strong style={{ color: "#ff4500" }}>
                        🔴 Zona caliente — {grupo.cantidad} hechos
                      </strong>
                      <div style={{ fontSize: "11px", marginTop: "4px" }}>
                        {grupo.delitos?.slice(0, 3).join(" • ") ||
                          "Sin clasificar"}
                      </div>
                      <div style={{ fontSize: "10px", color: "#aaa" }}>
                        👆 Toca para ver análisis
                      </div>
                    </div>
                  </Tooltip>
                </Circle>
              </React.Fragment>
            ))}
          {/* Lugares calientes — radio 50m */}
          {mostrarAlertasEnMapa &&
            alertasLugaresGrupos.map((grupo, idx) => (
              <React.Fragment key={`alerta-lugar-${idx}`}>
                {(() => {
                  const buffer = getRadioAlertaBuffer(grupo.radio);
                  return buffer && buffer > grupo.radio ? (
                    <Circle
                      center={[grupo.centroLat, grupo.centroLng]}
                      radius={buffer}
                      pathOptions={{
                        color: "#ff9800",
                        weight: 1.1,
                        fillOpacity: 0,
                        dashArray: "6,6",
                        opacity: 0.5,
                      }}
                    />
                  ) : null;
                })()}
                <Circle
                  center={[grupo.centroLat, grupo.centroLng]}
                  radius={grupo.radio}
                  pathOptions={{
                    color: "#ff9800",
                    weight: 2.5,
                    fillColor: "#ff9800",
                    fillOpacity: 0.25,
                  }}
                  eventHandlers={{
                    click: () => {
                      // Filtrar usando los registros realmente cargados y el radio del grupo (lugar caliente)
                      try {
                        const idsSet = new Set(
                          (grupo.hechos || []).map((h) => String(h.id)),
                        );
                        const limite = Number(grupo.radio) || 50;
                        const regsFull = (registros?.features || [])
                          .filter((ff) => idsSet.has(String(ff.properties.id)))
                          .filter((ff) => {
                            const latF =
                              ff.geometry?.coordinates?.[1] ??
                              ff.properties?.lat;
                            const lngF =
                              ff.geometry?.coordinates?.[0] ??
                              ff.properties?.lng;
                            if (
                              typeof latF !== "number" ||
                              typeof lngF !== "number"
                            )
                              return false;
                            return (
                              haversineMeters(
                                latF,
                                lngF,
                                Number(grupo.centroLat),
                                Number(grupo.centroLng),
                              ) <= limite
                            );
                          })
                          .map((ff) => ff.properties);
                        console.log("[Lugar] abrir modal", {
                          id: grupo.id,
                          cantidadGrupo: grupo.cantidad,
                          hechosGrupo: (grupo.hechos || []).length,
                          regsInside: regsFull.length,
                          limite,
                          centro: [grupo.centroLat, grupo.centroLng],
                        });
                        setModalComisariaData({
                          nombre: `🟠 Lugar caliente — ${grupo.cantidad} hechos en ${grupo.radio}m`,
                          registros: normalizeRegistrosForModal(regsFull || []),
                          poligono: null,
                          filtroComisaria: null,
                          sinPeriodos: true,
                        });
                      } catch (e) {
                        console.error(
                          "Error al filtrar registros para lugar caliente",
                          e,
                        );
                        const regsFullFallback = (grupo.hechos || []).map(
                          (h) => {
                            const f = registros.features.find(
                              (ff) => String(ff.properties.id) === String(h.id),
                            );
                            return f ? f.properties : { ...h };
                          },
                        );
                        setModalComisariaData({
                          nombre: `🟠 Lugar caliente — ${grupo.cantidad} hechos en ${grupo.radio}m`,
                          registros: normalizeRegistrosForModal(
                            regsFullFallback || [],
                          ),
                          poligono: null,
                          filtroComisaria: null,
                          sinPeriodos: true,
                        });
                      }
                    },
                  }}
                >
                  <Tooltip sticky>
                    <div style={{ textAlign: "center" }}>
                      <strong style={{ color: "#e67e22" }}>
                        🟠 Lugar caliente — {grupo.cantidad} hechos
                      </strong>
                      <div style={{ fontSize: "11px", marginTop: "4px" }}>
                        {grupo.delitos?.slice(0, 3).join(" • ") ||
                          "Sin clasificar"}
                      </div>
                      <div style={{ fontSize: "10px", color: "#aaa" }}>
                        👆 Toca para ver análisis
                      </div>
                    </div>
                  </Tooltip>
                </Circle>
              </React.Fragment>
            ))}

          {/* Capa de jurisdicciones KML */}
          <KMLLayer
            url="http://localhost:3001/public/jurisdicciones.kml"
            mostrar={mostrarJurisdicciones}
            mostrarIconosComisarias={mostrarIconosComisarias}
            modoPoligono={modoPoligono || modoAgregarHecho}
            medicionActiva={medicionActiva}
            onCountsLoaded={(com, front) => {
              setNumComisarias(com);
              setNumFronterizos(front);
            }}
            onPolygonClick={(nombre, poly) => {
              // No abrir si se está dibujando polígono o consultando alertas
              if (
                modoPoligonoRef.current ||
                modoAgregarHecho ||
                mostrarAlertasEnMapa
              )
                return;
              // Mapeo fijo de zonas de capital → números de comisarías
              const ZONAS_CAPITAL = {
                I: [1, 2],
                II: [5, 6, 10, 12, 14],
                III: [4, 9, 11, 13],
                IV: [3, 7, 8, 15],
                "ZONA I": [1, 2],
                "ZONA II": [5, 6, 10, 12, 14],
                "ZONA III": [4, 9, 11, 13],
                "ZONA IV": [3, 7, 8, 15],
                "ZONA 1": [1, 2],
                "ZONA 2": [5, 6, 10, 12, 14],
                "ZONA 3": [4, 9, 11, 13],
                "ZONA 4": [3, 7, 8, 15],
              };
              const nombreNorm = nombre
                .toUpperCase()
                .trim()
                .replace(/[ÁÀÄÂ]/g, "A")
                .replace(/[ÉÈËÊ]/g, "E")
                .replace(/[ÍÌÏÎ]/g, "I")
                .replace(/[ÓÒÖÔ]/g, "O")
                .replace(/[ÚÙÜÛ]/g, "U");
              const numerosZona = ZONAS_CAPITAL[nombreNorm];

              let dentro;
              if (numerosZona) {
                // Filtrar por número en el campo comisaria (ej: "COMISARIA 7A")
                dentro = registrosVisibles
                  .filter((f) => {
                    const com = (f.properties.comisaria || "")
                      .toUpperCase()
                      .replace(/[ÁÀÄÂ]/g, "A")
                      .replace(/[ÉÈËÊ]/g, "E")
                      .replace(/[ÍÌÏÎ]/g, "I")
                      .replace(/[ÓÒÖÔ]/g, "O")
                      .replace(/[ÚÙÜÛ]/g, "U");
                    return numerosZona.some((n) =>
                      new RegExp(`\\b${n}A?\\b`).test(com),
                    );
                  })
                  .map((f) => f.properties);
              } else {
                // Para otras zonas: filtrado geográfico normal
                dentro = registrosVisibles
                  .filter((f) =>
                    puntoEnPoligono(
                      f.geometry.coordinates[1],
                      f.geometry.coordinates[0],
                      poly,
                    ),
                  )
                  .map((f) => f.properties);
              }
              // Guardar numerosZona para que el modal filtre comparativas igual que los registros actuales
              setModalComisariaData({
                nombre: `🗺️ ${nombre}`,
                registros: normalizeRegistrosForModal(dentro),
                poligono: numerosZona ? null : poly,
                numerosZona: numerosZona || null,
                filtroComisaria: null,
              });
            }}
          />

          {/* Capa de barrios vulnerables KML */}
          <KMLBarriosLayer
            url="http://localhost:3001/public/BARRIOS VULNERABLES.kml"
            mostrar={mostrarBarrios}
            barriosSeleccionados={barriosSeleccionados}
            onBarriosChange={(barrios) => {
              setBarriosDisponibles(barrios);
              // NO auto-seleccionar, dejar vacío por defecto
            }}
          />

          {/* Capa de Trailers y Garitas */}
          <TrailersGaritasLayer
            mostrar={mostrarTrailersGaritas}
            onCountsLoaded={(t, g) => {
              setNumTrailers(t);
              setNumGaritas(g);
            }}
          />

          {/* Renderizar SOLO la vista activa - nunca ambas al mismo tiempo */}
          {vistaHeatmap ? (
            heatmapPoints.length > 0 && <HeatmapLayer points={heatmapPoints} />
          ) : usarClustering ? (
            <MarkerClusterGroup
              chunkedLoading
              maxClusterRadius={50}
              iconCreateFunction={(cluster) => {
                const count = cluster.getChildCount();
                let size = "small";
                let sizeNum = 40;

                if (count >= 100) {
                  size = "large";
                  sizeNum = 60;
                } else if (count >= 50) {
                  size = "medium";
                  sizeNum = 50;
                }

                // Analizar delitos dentro del cluster y contar por tipo
                const markers = cluster.getAllChildMarkers();
                let countRoboAgravado = 0;
                let countRobo = 0;
                let countHurto = 0;
                let countOtros = 0;

                markers.forEach((marker) => {
                  const delito = marker.options.delito_tipo || "";
                  const delitoUpper = delito.toUpperCase();
                  if (delitoUpper.includes("ROBO_AGRAVADO")) {
                    countRoboAgravado++;
                  } else if (delitoUpper.includes("ROBO")) {
                    countRobo++;
                  } else if (delitoUpper.includes("HURTO")) {
                    countHurto++;
                  } else {
                    countOtros++;
                  }
                });

                // Determinar tipo predominante
                const tieneRoboAgravado = countRoboAgravado > 0;
                const tieneRobo = countRobo > 0;
                const tieneHurto = countHurto > 0;

                // Definir colores según prioridad (ROBO_AGRAVADO > ROBO > HURTO)
                let bgGradient, borderColor, textColor, shadowColor;

                if (tieneRoboAgravado) {
                  // Rojo muy intenso para robos agravados
                  bgGradient =
                    "linear-gradient(135deg, #ff1744 0%, #c62828 100%)";
                  borderColor = "#8b0000";
                  textColor = "#ffffff";
                  shadowColor = "rgba(198, 40, 40, 0.7)";
                } else if (tieneRobo) {
                  // Rojo medio brillante para robos
                  bgGradient =
                    "linear-gradient(135deg, #ff8a80 0%, #e53935 100%)";
                  borderColor = "#c62828";
                  textColor = "#ffffff";
                  shadowColor = "rgba(229, 57, 53, 0.5)";
                } else if (tieneHurto) {
                  // Rojo rosado suave para hurtos
                  bgGradient =
                    "linear-gradient(135deg, #ffffff 0%, #ffcdd2 100%)";
                  borderColor = "#ef9a9a";
                  textColor = "#c62828";
                  shadowColor = "rgba(239, 154, 154, 0.3)";
                } else {
                  // Default (rojo blanquecino)
                  bgGradient =
                    "linear-gradient(135deg, #ffebee 0%, #ef9a9a 100%)";
                  borderColor = "#c62828";
                  textColor = "#b71c1c";
                  shadowColor = "rgba(198, 40, 40, 0.4)";
                }

                // Construir título descriptivo para el hover
                const partes = [];
                if (countRoboAgravado > 0)
                  partes.push(
                    `${countRoboAgravado} Robo${countRoboAgravado > 1 ? "s" : ""} Agravado${countRoboAgravado > 1 ? "s" : ""}`,
                  );
                if (countRobo > 0)
                  partes.push(`${countRobo} Robo${countRobo > 1 ? "s" : ""}`);
                if (countHurto > 0)
                  partes.push(
                    `${countHurto} Hurto${countHurto > 1 ? "s" : ""}`,
                  );
                if (countOtros > 0)
                  partes.push(`${countOtros} Otro${countOtros > 1 ? "s" : ""}`);
                const titulo = partes.join(" + ");

                return L.divIcon({
                  html: `<div style="
                                        background: ${bgGradient};
                                        border: 3px solid ${borderColor};
                                        border-radius: 50%;
                                        width: ${sizeNum}px;
                                        height: ${sizeNum}px;
                                        display: flex;
                                        align-items: center;
                                        justify-content: center;
                                        font-weight: bold;
                                        color: ${textColor};
                                        font-size: ${sizeNum * 0.35}px;
                                        box-shadow: 0 3px 8px ${shadowColor};
                                        cursor: pointer;
                                    " title="${titulo}">${count}</div>`,
                  className: "marker-cluster-custom",
                  iconSize: L.point(sizeNum, sizeNum),
                });
              }}
            >
              {registrosVisibles.map((feature, idx) => {
                const [lng, lat] = feature.geometry.coordinates;
                const props = feature.properties;
                const tipoEsclarecido =
                  props.resuelto === "SI" || props.resuelto === "PARCIALMENTE";
                // En modo cluster individual los marcadores sí necesitan ser L.Marker
                // para que MarkerClusterGroup los pueda agrupar correctamente
                const iconoFinal = crearCirculoIcon(props.tiene_errores);

                return (
                  <Marker
                    key={idx}
                    position={[lat, lng]}
                    icon={iconoFinal}
                    delito_tipo={props.delito}
                  >
                    <Popup
                      maxWidth={500}
                      minWidth={400}
                      closeOnClick={false}
                      autoClose={false}
                    >
                      <PopupEditable
                        props={props}
                        modoEdicion={modoEdicion}
                        onActualizar={async (campo, valor) => {
                          const response = await fetch(
                            "http://localhost:3001/api/mapa/actualizar-registro",
                            {
                              method: "PUT",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                id: props.id,
                                campo,
                                valor,
                              }),
                            },
                          );
                          const data = await response.json();
                          if (data.success) {
                            await cargarRegistros();
                            return true;
                          }
                          return false;
                        }}
                      />
                    </Popup>
                  </Marker>
                );
              })}
            </MarkerClusterGroup>
          ) : (
            registrosVisibles.map((feature, idx) => {
              const [lng, lat] = feature.geometry.coordinates;
              const props = feature.properties;

              // Usar Marker arrastrable en modo edición (requiere L.Marker con draggable)
              // Usar CircleMarker en modo normal → renderiza en canvas, mucho más rápido
              const iconoEdicion = crearCirculoIcon(props.tiene_errores);

              if (modoEdicion) {
                return (
                  <Marker
                    key={idx}
                    position={[lat, lng]}
                    icon={iconoEdicion}
                    draggable={true}
                    eventHandlers={{
                      dragend: (e) => {
                        const newLatLng = e.target.getLatLng();

                        // Guardar en cambios pendientes (sin confirmar aún)
                        setCambiosPendientes((prev) => {
                          // Eliminar cambio anterior del mismo ID si existe
                          const sinDuplicados = prev.filter(
                            (c) => c.id !== props.id,
                          );
                          // Agregar nuevo cambio
                          return [
                            ...sinDuplicados,
                            {
                              id: props.id,
                              lat: newLatLng.lat,
                              lng: newLatLng.lng,
                              originalLat: lat,
                              originalLng: lng,
                            },
                          ];
                        });

                        // Actualizar visualmente el marcador en el estado local
                        setRegistros((prev) => ({
                          ...prev,
                          features: prev.features.map((f) =>
                            f.properties.id === props.id
                              ? {
                                  ...f,
                                  geometry: {
                                    ...f.geometry,
                                    coordinates: [newLatLng.lng, newLatLng.lat],
                                  },
                                }
                              : f,
                          ),
                        }));
                      },
                    }}
                  >
                    <Popup
                      maxWidth={500}
                      minWidth={400}
                      closeOnClick={false}
                      autoClose={false}
                    >
                      <PopupEditable
                        props={props}
                        modoEdicion={modoEdicion}
                        onActualizar={async (campo, valor) => {
                          const response = await fetch(
                            "http://localhost:3001/api/mapa/actualizar-registro",
                            {
                              method: "PUT",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                id: props.id,
                                campo,
                                valor,
                              }),
                            },
                          );
                          const data = await response.json();
                          if (data.success) {
                            await cargarRegistros();
                            return true;
                          }
                          return false;
                        }}
                      />
                    </Popup>
                  </Marker>
                );
              }

              // Sin filtros visuales: CircleMarker en canvas (rápido)
              // Con filtros visuales: Marker con SVG (formas: círculo, triángulo, cuadrado)
              const tipoEsclarecido2 =
                props.resuelto === "SI"
                  ? "SI"
                  : props.resuelto === "PARCIALMENTE"
                    ? "PARCIALMENTE"
                    : null;

              if (usarFiltrosVisuales) {
                // Modo formas: igual que antes, usa SVG con triángulo/cuadrado/círculo
                const iconoPersonalizado = obtenerIconoMarcador(
                  props.delito,
                  props.modus_operandi,
                  tipoEsclarecido2,
                  props.resuelto_por,
                );
                const iconoFinal =
                  iconoPersonalizado || crearCirculoIcon(props.tiene_errores);
                return (
                  <Marker key={idx} position={[lat, lng]} icon={iconoFinal}>
                    <Popup
                      maxWidth={500}
                      minWidth={400}
                      closeOnClick={false}
                      autoClose={false}
                    >
                      <PopupEditable
                        props={props}
                        modoEdicion={modoEdicion}
                        onActualizar={async (campo, valor) => {
                          const resp = await fetch(
                            "http://localhost:3001/api/mapa/actualizar-registro",
                            {
                              method: "PUT",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                id: props.id,
                                campo,
                                valor,
                              }),
                            },
                          );
                          const data = await resp.json();
                          if (data.success) {
                            await cargarRegistros();
                            return true;
                          }
                          return false;
                        }}
                      />
                    </Popup>
                  </Marker>
                );
              }

              // Sin filtros visuales: CircleMarker renderiza en canvas con preferCanvas=true
              const basePathOpts = obtenerPathOptionsMarcador(
                props.tiene_errores,
              );
              const isSelected =
                selectedAtributos && selectedAtributos.has(String(props.id));
              const pathOpts = isSelected
                ? {
                    ...basePathOpts,
                    fillColor: "yellow",
                    color: "#000",
                    weight: 2,
                  }
                : basePathOpts;

              return (
                <CircleMarker
                  key={idx}
                  center={[lat, lng]}
                  radius={6}
                  pathOptions={pathOpts}
                >
                  <Popup
                    maxWidth={500}
                    minWidth={400}
                    closeOnClick={false}
                    autoClose={false}
                  >
                    <PopupEditable
                      props={props}
                      modoEdicion={modoEdicion}
                      onActualizar={async (campo, valor) => {
                        const response = await fetch(
                          "http://localhost:3001/api/mapa/actualizar-registro",
                          {
                            method: "PUT",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              id: props.id,
                              campo,
                              valor,
                            }),
                          },
                        );
                        const data = await response.json();
                        if (data.success) {
                          await cargarRegistros();
                          return true;
                        }
                        return false;
                      }}
                    />
                  </Popup>
                </CircleMarker>
              );
            })
          )}
        </MapContainer>
        <img
          src="http://localhost:3001/public/punto-cardinal.webp"
          alt="Puntos cardinales"
          style={{
            position: "absolute",
            bottom: "30px",
            right: "10px",
            width: "110px",
            height: "110px",
            zIndex: 1000,
            pointerEvents: "none",
            opacity: 0.85,
          }}
        />
      </div>

      {/* ========== PANEL DE CONTROL VISUAL ========== */}
      <div
        className={`panel-visual-lateral ${panelVisualAbierto ? "abierto" : ""}`}
      >
        <div className="panel-visual-header">
          <h3>Control Visual</h3>
          <button
            className="btn-cerrar-panel"
            onClick={() => setPanelVisualAbierto(false)}
          >
            ×
          </button>
        </div>

        <div className="panel-visual-body">
          {/* Botón para habilitar/deshabilitar el sistema visual */}
          <div
            className="panel-visual-activacion"
            style={{
              marginBottom: "20px",
              padding: "15px",
              backgroundColor: usarFiltrosVisuales ? "#e8f5e9" : "#fff3e0",
              borderRadius: "8px",
              border: usarFiltrosVisuales
                ? "2px solid #4caf50"
                : "2px solid #ff9800",
            }}
          >
            <button
              onClick={() => setUsarFiltrosVisuales(!usarFiltrosVisuales)}
              style={{
                width: "100%",
                padding: "12px",
                fontSize: "14px",
                fontWeight: "bold",
                color: "white",
                backgroundColor: usarFiltrosVisuales ? "#4caf50" : "#666",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer",
                transition: "all 0.3s",
              }}
            >
              {usarFiltrosVisuales
                ? "✅ Sistema Visual ACTIVO"
                : "⚪ Activar Sistema Visual"}
            </button>
            <p
              style={{
                margin: "10px 0 0 0",
                fontSize: "12px",
                color: "#666",
                textAlign: "center",
              }}
            >
              {usarFiltrosVisuales
                ? "Los marcadores usan iconos personalizados según los filtros activos"
                : "Activá para usar iconos con forma y color según tipo de delito"}
            </p>
          </div>
          {/* HURTOS */}
          <div className="seccion-delito">
            <div className="seccion-header">
              <label className="checkbox-principal">
                <input
                  type="checkbox"
                  checked={filtrosVisuales.hurtos}
                  onChange={(e) => {
                    const isChecked = e.target.checked;
                    setFiltrosVisuales({
                      ...filtrosVisuales,
                      hurtos: isChecked,
                      modalidadesHurto: Object.keys(
                        DELITOS_CONFIG.HURTO.modalidades,
                      ).reduce((acc, m) => ({ ...acc, [m]: isChecked }), {}),
                    });
                  }}
                />
                <span>⚫ HURTOS</span>
              </label>
              <button
                className="btn-expandir"
                onClick={() =>
                  setSeccionesExpandidas({
                    ...seccionesExpandidas,
                    hurtos: !seccionesExpandidas.hurtos,
                  })
                }
              >
                {seccionesExpandidas.hurtos ? "▼" : "▶"}
              </button>
            </div>
            {seccionesExpandidas.hurtos && (
              <div className="modalidades-lista">
                {Object.entries(DELITOS_CONFIG.HURTO.modalidades).map(
                  ([modalidad, color]) => (
                    <label key={modalidad} className="checkbox-modalidad">
                      <input
                        type="checkbox"
                        checked={filtrosVisuales.modalidadesHurto[modalidad]}
                        onChange={(e) =>
                          setFiltrosVisuales({
                            ...filtrosVisuales,
                            modalidadesHurto: {
                              ...filtrosVisuales.modalidadesHurto,
                              [modalidad]: e.target.checked,
                            },
                          })
                        }
                      />
                      <span
                        className="icono-leyenda"
                        style={{ backgroundColor: color }}
                      ></span>
                      <span className="texto-modalidad">
                        {modalidad.replace(/_/g, " ")}
                      </span>
                    </label>
                  ),
                )}
              </div>
            )}
          </div>

          {/* ROBOS */}
          <div className="seccion-delito">
            <div className="seccion-header">
              <label className="checkbox-principal">
                <input
                  type="checkbox"
                  checked={filtrosVisuales.robos}
                  onChange={(e) => {
                    const isChecked = e.target.checked;
                    setFiltrosVisuales({
                      ...filtrosVisuales,
                      robos: isChecked,
                      modalidadesRobo: Object.keys(
                        DELITOS_CONFIG.ROBO.modalidades,
                      ).reduce((acc, m) => ({ ...acc, [m]: isChecked }), {}),
                    });
                  }}
                />
                <span>▲ ROBOS</span>
              </label>
              <button
                className="btn-expandir"
                onClick={() =>
                  setSeccionesExpandidas({
                    ...seccionesExpandidas,
                    robos: !seccionesExpandidas.robos,
                  })
                }
              >
                {seccionesExpandidas.robos ? "▼" : "▶"}
              </button>
            </div>
            {seccionesExpandidas.robos && (
              <div className="modalidades-lista">
                {Object.entries(DELITOS_CONFIG.ROBO.modalidades).map(
                  ([modalidad, color]) => (
                    <label key={modalidad} className="checkbox-modalidad">
                      <input
                        type="checkbox"
                        checked={filtrosVisuales.modalidadesRobo[modalidad]}
                        onChange={(e) =>
                          setFiltrosVisuales({
                            ...filtrosVisuales,
                            modalidadesRobo: {
                              ...filtrosVisuales.modalidadesRobo,
                              [modalidad]: e.target.checked,
                            },
                          })
                        }
                      />
                      <span
                        className="icono-leyenda triangulo"
                        style={{ borderBottomColor: color }}
                      ></span>
                      <span className="texto-modalidad">
                        {modalidad.replace(/_/g, " ")}
                      </span>
                    </label>
                  ),
                )}
              </div>
            )}
          </div>

          {/* ROBOS AGRAVADOS */}
          <div className="seccion-delito">
            <div className="seccion-header">
              <label className="checkbox-principal">
                <input
                  type="checkbox"
                  checked={filtrosVisuales.robosAgravados}
                  onChange={(e) => {
                    const isChecked = e.target.checked;
                    setFiltrosVisuales({
                      ...filtrosVisuales,
                      robosAgravados: isChecked,
                      modalidadesRoboAgravado: Object.keys(
                        DELITOS_CONFIG.ROBO_AGRAVADO.modalidades,
                      ).reduce((acc, m) => ({ ...acc, [m]: isChecked }), {}),
                    });
                  }}
                />
                <span>▶ ROBOS AGRAVADOS</span>
              </label>
              <button
                className="btn-expandir"
                onClick={() =>
                  setSeccionesExpandidas({
                    ...seccionesExpandidas,
                    robosAgravados: !seccionesExpandidas.robosAgravados,
                  })
                }
              >
                {seccionesExpandidas.robosAgravados ? "▼" : "▶"}
              </button>
            </div>
            {seccionesExpandidas.robosAgravados && (
              <div className="modalidades-lista">
                {Object.entries(DELITOS_CONFIG.ROBO_AGRAVADO.modalidades).map(
                  ([modalidad, color]) => (
                    <label key={modalidad} className="checkbox-modalidad">
                      <input
                        type="checkbox"
                        checked={
                          filtrosVisuales.modalidadesRoboAgravado[modalidad]
                        }
                        onChange={(e) =>
                          setFiltrosVisuales({
                            ...filtrosVisuales,
                            modalidadesRoboAgravado: {
                              ...filtrosVisuales.modalidadesRoboAgravado,
                              [modalidad]: e.target.checked,
                            },
                          })
                        }
                      />
                      <span
                        className="icono-leyenda triangulo-derecha"
                        style={{ borderLeftColor: color }}
                      ></span>
                      <span className="texto-modalidad">
                        {modalidad.replace(/_/g, " ")}
                      </span>
                    </label>
                  ),
                )}
              </div>
            )}
          </div>

          {/* TENTATIVAS DE HURTO */}
          <div className="seccion-delito">
            <div className="seccion-header">
              <label className="checkbox-principal">
                <input
                  type="checkbox"
                  checked={filtrosVisuales.tentativasHurto}
                  onChange={(e) => {
                    const isChecked = e.target.checked;
                    setFiltrosVisuales({
                      ...filtrosVisuales,
                      tentativasHurto: isChecked,
                      modalidadesTentativasHurto: Object.keys(
                        DELITOS_CONFIG.HURTO.modalidades,
                      ).reduce((acc, m) => ({ ...acc, [m]: isChecked }), {}),
                    });
                  }}
                />
                <span>◻ TENTATIVAS DE HURTO</span>
              </label>
              <button
                className="btn-expandir"
                onClick={() =>
                  setSeccionesExpandidas({
                    ...seccionesExpandidas,
                    tentativasHurto: !seccionesExpandidas.tentativasHurto,
                  })
                }
              >
                {seccionesExpandidas.tentativasHurto ? "▼" : "▶"}
              </button>
            </div>
            {seccionesExpandidas.tentativasHurto && (
              <div className="modalidades-lista">
                {Object.entries(DELITOS_CONFIG.HURTO.modalidades).map(
                  ([modalidad, color]) => (
                    <label key={modalidad} className="checkbox-modalidad">
                      <input
                        type="checkbox"
                        checked={
                          filtrosVisuales.modalidadesTentativasHurto[modalidad]
                        }
                        onChange={(e) =>
                          setFiltrosVisuales({
                            ...filtrosVisuales,
                            modalidadesTentativasHurto: {
                              ...filtrosVisuales.modalidadesTentativasHurto,
                              [modalidad]: e.target.checked,
                            },
                          })
                        }
                      />
                      <span
                        className="icono-leyenda"
                        style={{ backgroundColor: color }}
                      ></span>
                      <span>{modalidad}</span>
                    </label>
                  ),
                )}
              </div>
            )}
          </div>

          {/* TENTATIVAS DE ROBO */}
          <div className="seccion-delito">
            <div className="seccion-header">
              <label className="checkbox-principal">
                <input
                  type="checkbox"
                  checked={filtrosVisuales.tentativasRobo}
                  onChange={(e) => {
                    const isChecked = e.target.checked;
                    setFiltrosVisuales({
                      ...filtrosVisuales,
                      tentativasRobo: isChecked,
                      modalidadesTentativasRobo: Object.keys(
                        DELITOS_CONFIG.ROBO.modalidades,
                      ).reduce((acc, m) => ({ ...acc, [m]: isChecked }), {}),
                    });
                  }}
                />
                <span>◻ TENTATIVAS DE ROBO</span>
              </label>
              <button
                className="btn-expandir"
                onClick={() =>
                  setSeccionesExpandidas({
                    ...seccionesExpandidas,
                    tentativasRobo: !seccionesExpandidas.tentativasRobo,
                  })
                }
              >
                {seccionesExpandidas.tentativasRobo ? "▼" : "▶"}
              </button>
            </div>
            {seccionesExpandidas.tentativasRobo && (
              <div className="modalidades-lista">
                {Object.entries(DELITOS_CONFIG.ROBO.modalidades).map(
                  ([modalidad, color]) => (
                    <label key={modalidad} className="checkbox-modalidad">
                      <input
                        type="checkbox"
                        checked={
                          filtrosVisuales.modalidadesTentativasRobo[modalidad]
                        }
                        onChange={(e) =>
                          setFiltrosVisuales({
                            ...filtrosVisuales,
                            modalidadesTentativasRobo: {
                              ...filtrosVisuales.modalidadesTentativasRobo,
                              [modalidad]: e.target.checked,
                            },
                          })
                        }
                      />
                      <span
                        className="icono-leyenda triangulo"
                        style={{ backgroundColor: color }}
                      ></span>
                      <span>{modalidad}</span>
                    </label>
                  ),
                )}
              </div>
            )}
          </div>

          {/* TENTATIVAS DE ROBO AGRAVADO */}
          <div className="seccion-delito">
            <div className="seccion-header">
              <label className="checkbox-principal">
                <input
                  type="checkbox"
                  checked={filtrosVisuales.tentativasRoboAgravado}
                  onChange={(e) => {
                    const isChecked = e.target.checked;
                    setFiltrosVisuales({
                      ...filtrosVisuales,
                      tentativasRoboAgravado: isChecked,
                      modalidadesTentativasRoboAgravado: Object.keys(
                        DELITOS_CONFIG.ROBO_AGRAVADO.modalidades,
                      ).reduce((acc, m) => ({ ...acc, [m]: isChecked }), {}),
                    });
                  }}
                />
                <span>▶ TENTATIVAS DE ROBO AGRAVADO</span>
              </label>
              <button
                className="btn-expandir"
                onClick={() =>
                  setSeccionesExpandidas({
                    ...seccionesExpandidas,
                    tentativasRoboAgravado:
                      !seccionesExpandidas.tentativasRoboAgravado,
                  })
                }
              >
                {seccionesExpandidas.tentativasRoboAgravado ? "▼" : "▶"}
              </button>
            </div>
            {seccionesExpandidas.tentativasRoboAgravado && (
              <div className="modalidades-lista">
                {Object.entries(DELITOS_CONFIG.ROBO_AGRAVADO.modalidades).map(
                  ([modalidad, color]) => (
                    <label key={modalidad} className="checkbox-modalidad">
                      <input
                        type="checkbox"
                        checked={
                          filtrosVisuales.modalidadesTentativasRoboAgravado[
                            modalidad
                          ]
                        }
                        onChange={(e) =>
                          setFiltrosVisuales({
                            ...filtrosVisuales,
                            modalidadesTentativasRoboAgravado: {
                              ...filtrosVisuales.modalidadesTentativasRoboAgravado,
                              [modalidad]: e.target.checked,
                            },
                          })
                        }
                      />
                      <span
                        className="icono-leyenda triangulo-derecha"
                        style={{ borderLeftColor: color }}
                      ></span>
                      <span>{modalidad}</span>
                    </label>
                  ),
                )}
              </div>
            )}
          </div>

          <div className="divider"></div>

          {/* ESCLARECIDOS */}
          <div className="seccion-esclarecidos">
            <h4>⭕ Esclarecidos</h4>
            <p
              style={{
                fontSize: "11px",
                padding: "0 0 10px 0",
                color: "#666",
                fontStyle: "italic",
              }}
            >
              (Mostrar solo casos resueltos)
            </p>
            <label className="checkbox-esclarecido">
              <input
                type="checkbox"
                checked={filtrosVisuales.esclarecidosHurtos}
                onChange={(e) =>
                  setFiltrosVisuales({
                    ...filtrosVisuales,
                    esclarecidosHurtos: e.target.checked,
                  })
                }
              />
              <span>Hurtos esclarecidos</span>
            </label>
            <label className="checkbox-esclarecido">
              <input
                type="checkbox"
                checked={filtrosVisuales.esclarecidosRobos}
                onChange={(e) =>
                  setFiltrosVisuales({
                    ...filtrosVisuales,
                    esclarecidosRobos: e.target.checked,
                  })
                }
              />
              <span>Robos esclarecidos</span>
            </label>
            <label className="checkbox-esclarecido">
              <input
                type="checkbox"
                checked={filtrosVisuales.esclarecidosRobosAgravados}
                onChange={(e) =>
                  setFiltrosVisuales({
                    ...filtrosVisuales,
                    esclarecidosRobosAgravados: e.target.checked,
                  })
                }
              />
              <span>Robos agravados esclarecidos</span>
            </label>
            <label className="checkbox-esclarecido">
              <input
                type="checkbox"
                checked={filtrosVisuales.esclarecidosTentativasHurto}
                onChange={(e) =>
                  setFiltrosVisuales({
                    ...filtrosVisuales,
                    esclarecidosTentativasHurto: e.target.checked,
                  })
                }
              />
              <span>Tentativas de hurto esclarecidas</span>
            </label>
            <label className="checkbox-esclarecido">
              <input
                type="checkbox"
                checked={filtrosVisuales.esclarecidosTentativasRobo}
                onChange={(e) =>
                  setFiltrosVisuales({
                    ...filtrosVisuales,
                    esclarecidosTentativasRobo: e.target.checked,
                  })
                }
              />
              <span>Tentativas de robo esclarecidas</span>
            </label>
            <label className="checkbox-esclarecido">
              <input
                type="checkbox"
                checked={filtrosVisuales.esclarecidosTentativasRoboAgravado}
                onChange={(e) =>
                  setFiltrosVisuales({
                    ...filtrosVisuales,
                    esclarecidosTentativasRoboAgravado: e.target.checked,
                  })
                }
              />
              <span>Tentativas de robo agravado esclarecidas</span>
            </label>
          </div>
        </div>
      </div>

      {/* PANEL DE REGISTROS FILTRADOS */}
      <div
        className={`panel-registros-lateral ${panelRegistrosAbierto ? "abierto" : ""}`}
      >
        <div className="panel-registros-header">
          <h3>📋 Registros Filtrados</h3>
          <button
            className="btn-cerrar-panel"
            onClick={() => setPanelRegistrosAbierto(false)}
          >
            ×
          </button>
        </div>

        <div className="panel-registros-search">
          <input
            type="text"
            placeholder="🔍 Buscar por sumario o allanamiento..."
            value={busquedaRegistros}
            onChange={(e) => setBusquedaRegistros(e.target.value)}
            className="input-busqueda-registros"
          />
        </div>

        <div className="panel-registros-body">
          {registros.features
            .filter((feature) => {
              const props = feature.properties;
              if (busquedaRegistros.trim()) {
                const busqueda = busquedaRegistros.toLowerCase();
                const textoRegistro = JSON.stringify(props).toLowerCase();
                return textoRegistro.includes(busqueda);
              }
              return true;
            })
            .map((feature, idx) => {
              const props = feature.properties;
              const mostrarDescripcionElemento = [
                "ROBO_MOTOVEHICULO",
                "HURTO_MOTOVEHICULO",
                "ROBO_AUTOMOTOR",
                "HURTO_AUTOMOTOR",
              ].includes(props.modus_operandi);
              const esVehiculo =
                props.elemento_sustraido &&
                (props.elemento_sustraido
                  .toUpperCase()
                  .includes("MOTOVEHICULO") ||
                  props.elemento_sustraido.toUpperCase().includes("AUTOMOTOR"));
              const detallesSecuestrados = [
                props.descripcion_elemento,
                props.detalle_elemento_secuestrado_1,
                props.detalle_elemento_secuestrado_2,
                props.detalle_elemento_secuestrado_3,
              ].filter((detalle) => detalle && detalle.trim() !== "");

              return (
                <div key={idx} className="registro-card">
                  <div className="registro-card-header">
                    <span className="registro-delito">
                      {props.delito || "Sin delito"}
                    </span>
                    {props.modus_operandi && (
                      <span className="registro-modalidad">
                        {" "}
                        - {props.modus_operandi}
                      </span>
                    )}
                  </div>
                  <div className="registro-card-body">
                    {props.fecha_registro && (
                      <div className="registro-field">
                        <strong>Fecha registro:</strong>{" "}
                        {new Date(props.fecha_registro).toLocaleDateString(
                          "es-ES",
                        )}
                      </div>
                    )}
                    {props.hecho_resuelto && (
                      <div className="registro-field">
                        <strong>Resuelto:</strong>{" "}
                        <span
                          style={{
                            color:
                              props.hecho_resuelto.toUpperCase() === "SI"
                                ? "#4caf50"
                                : props.hecho_resuelto.toUpperCase() ===
                                    "PARCIALMENTE"
                                  ? "#ff9800"
                                  : "#666",
                          }}
                        >
                          {props.hecho_resuelto}
                        </span>
                      </div>
                    )}
                    {props.resuelto_por && (
                      <div className="registro-field">
                        <strong>Resuelto por:</strong> {props.resuelto_por}
                      </div>
                    )}
                    {props.sumario || props.allanamiento ? (
                      <>
                        {props.sumario && (
                          <div className="registro-field">
                            <strong>Sumario:</strong> {props.sumario}
                          </div>
                        )}
                        {props.allanamiento && (
                          <div className="registro-field">
                            <strong>Allanamiento:</strong> {props.allanamiento}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="registro-field">
                        <em style={{ color: "#999" }}>
                          Sin sumario ni allanamiento
                        </em>
                      </div>
                    )}

                    {props.comisaria && (
                      <div className="registro-field">
                        <strong>Comisaria:</strong> {props.comisaria}
                      </div>
                    )}
                    {props.fecha && (
                      <div className="registro-field">
                        <strong>Fecha hecho:</strong>{" "}
                        {String(props.fecha).slice(0, 10)}
                      </div>
                    )}
                    {props.hora && (
                      <div className="registro-field">
                        <strong>Hora:</strong> {props.hora}
                      </div>
                    )}
                    {props.direccion_hecho && (
                      <div className="registro-field">
                        <strong>Direccion:</strong> {props.direccion_hecho}
                      </div>
                    )}
                    {props.elemento_sustraido && (
                      <div className="registro-field">
                        <strong>Elemento sustraido:</strong>{" "}
                        {String(props.elemento_sustraido).replace(/[{}]/g, "")}
                      </div>
                    )}
                    {mostrarDescripcionElemento &&
                      esVehiculo &&
                      detallesSecuestrados.length > 0 && (
                        <div className="registro-field">
                          <strong>Detalle vehiculo:</strong>{" "}
                          {detallesSecuestrados.join(" | ")}
                        </div>
                      )}
                  </div>
                </div>
              );
            })}
          {registros.features.length === 0 && (
            <div
              style={{ color: "#999", padding: "14px", textAlign: "center" }}
            >
              Sin registros para mostrar
            </div>
          )}
        </div>
      </div>

      {poligonoFijo && (
        <div
          style={{
            position: "fixed",
            left: "50%",
            bottom: "16px",
            transform: "translateX(-50%)",
            zIndex: 1200,
            background: "rgba(0,0,0,0.85)",
            border: "1px solid rgba(30,136,229,0.45)",
            borderRadius: "10px",
            color: "#ddd",
            padding: "8px 10px",
            display: "flex",
            alignItems: "center",
            gap: "10px",
            boxShadow: "0 8px 20px rgba(0,0,0,0.45)",
          }}
        >
          {modoPoligono ? (
            <>
              <span style={{ fontSize: "16px" }}>✏️</span>
              <span style={{ color: "#bdbdbd", fontSize: "13px" }}>
                Dibujando zona de analisis...
              </span>
              <button
                onClick={eliminarPoligono}
                style={{
                  padding: "5px 12px",
                  background: "#2d2d2d",
                  border: "none",
                  color: "#e57373",
                  borderRadius: "7px",
                  cursor: "pointer",
                  fontSize: "12px",
                }}
              >
                Cancelar
              </button>
            </>
          ) : (
            <>
              <span style={{ fontSize: "16px" }}>📐</span>
              <span
                style={{ color: "#1E88E5", fontSize: "13px", fontWeight: 600 }}
              >
                Zona activa — {registrosEnPoligono.length} registro
                {registrosEnPoligono.length !== 1 ? "s" : ""}
              </span>
              <button
                onClick={() => setModalPoligonoAbierto(true)}
                style={{
                  padding: "5px 12px",
                  background: "#1E88E5",
                  border: "none",
                  color: "#fff",
                  borderRadius: "7px",
                  cursor: "pointer",
                  fontSize: "12px",
                  fontWeight: 600,
                }}
              >
                Ver analisis
              </button>
              <button
                onClick={eliminarPoligono}
                style={{
                  padding: "5px 10px",
                  background: "#2d2d2d",
                  border: "none",
                  color: "#e57373",
                  borderRadius: "7px",
                  cursor: "pointer",
                  fontSize: "12px",
                }}
              >
                Eliminar zona
              </button>
            </>
          )}
        </div>
      )}

      {/* Modal análisis de polígono */}
      {modalPoligonoAbierto && (
        <ModalAnalisisPoligono
          registros={registrosEnPoligono}
          onCerrar={() => setModalPoligonoAbierto(false)}
          onOpenRegistro={(rec) => {
            abrirRegistroCompleto(rec);
          }}
          filtroDelito={filtroDelito}
          filtroModus={filtroModus}
          filtroElementoSustraido={filtroElementoSustraido}
        />
      )}

      {/* Modal cuadro de referencia general */}
      {modalCuadroAbierto && (
        <ModalCuadroReferenciaGeneral
          registros={registrosVisibles.map((f) => f.properties)}
          onCerrar={() => setModalCuadroAbierto(false)}
          filtroComisaria={filtroComisaria}
          mostrarIconosComisarias={mostrarIconosComisarias}
          numComisarias={numComisarias}
          numFronterizos={numFronterizos}
          mostrarTrailersGaritas={mostrarTrailersGaritas}
          numTrailers={numTrailers}
          numGaritas={numGaritas}
          registrosExcluidos={registrosExcluidosCuadro}
          onToggleRegistro={toggleRegistroCuadro}
        />
      )}

      {/* Modal registros de comisaría */}
      {modalComisariaData && (
        <ModalAnalisisPoligono
          registros={modalComisariaData.registros}
          titulo={`🏛️ ${modalComisariaData.nombre}`}
          onCerrar={() => setModalComisariaData(null)}
          fechaDesde={modalComisariaData.sinPeriodos ? null : fechaDesde}
          fechaHasta={modalComisariaData.sinPeriodos ? null : fechaHasta}
          poligono={modalComisariaData.poligono ?? null}
          filtroComisaria={
            modalComisariaData.filtroComisaria ?? filtroComisaria
          }
          filtroRegional={filtroRegional}
          numerosZona={modalComisariaData.numerosZona ?? null}
          incluirEstafas={incluirEstafas}
          mostrarRegistros={mostrarRegistros}
          soloErrores={soloErrores}
          onOpenRegistro={(rec) => {
            abrirRegistroCompleto(rec);
          }}
          filtroDelito={filtroDelito}
          filtroModus={filtroModus}
          filtroElementoSustraido={filtroElementoSustraido}
        />
      )}

      {alertaHechoDetalle &&
        ReactDOM.createPortal(
          <div
            onClick={() => {
              setAlertaHechoDetalle(null);
              setAlertaHechoDetalleIndex(0);
            }}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.75)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 99999,
              backdropFilter: "blur(3px)",
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#1a1a1a",
                borderRadius: "14px",
                width: "92%",
                maxWidth: "720px",
                maxHeight: "88vh",
                overflowY: "auto",
                boxShadow: "0 25px 60px rgba(0,0,0,0.7)",
                padding: "20px 22px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  borderBottom: "1px solid #333",
                  paddingBottom: "12px",
                  marginBottom: "14px",
                }}
              >
                <span style={{ fontSize: "20px" }}>⚠️</span>
                <div style={{ flex: 1 }}>
                  {alertaHechoDetalle.multiple ? (
                    <div>
                      <div
                        style={{
                          color: "#ff6b35",
                          fontWeight: 700,
                          fontSize: "15px",
                        }}
                      >
                        Múltiples hechos ({alertaHechoDetalle.registros.length})
                      </div>
                      <div style={{ color: "#888", fontSize: "12px" }}>
                        Seleccioná una pestaña para ver cada hecho
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div
                        style={{
                          color: "#ff6b35",
                          fontWeight: 700,
                          fontSize: "15px",
                        }}
                      >
                        {alertaHechoDetalle.delito || "Sin especificar"}
                      </div>
                      {alertaHechoDetalle.modus && (
                        <div style={{ color: "#888", fontSize: "12px" }}>
                          {alertaHechoDetalle.modus}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => {
                    setAlertaHechoDetalle(null);
                    setAlertaHechoDetalleIndex(0);
                  }}
                  style={{
                    background: "#333",
                    border: "none",
                    color: "#aaa",
                    width: "30px",
                    height: "30px",
                    borderRadius: "8px",
                    cursor: "pointer",
                    fontSize: "15px",
                  }}
                >
                  ✕
                </button>
              </div>

              {alertaHechoDetalle.multiple ? (
                <div>
                  <div
                    style={{
                      display: "flex",
                      gap: "8px",
                      marginBottom: "12px",
                      flexWrap: "wrap",
                    }}
                  >
                    {alertaHechoDetalle.registros.map((r, idx) => (
                      <button
                        key={idx}
                        onClick={() => setAlertaHechoDetalleIndex(idx)}
                        style={{
                          padding: "6px 10px",
                          borderRadius: "8px",
                          border: "none",
                          cursor: "pointer",
                          background:
                            alertaHechoDetalleIndex === idx
                              ? "#1976D2"
                              : "#2a2a2a",
                          color:
                            alertaHechoDetalleIndex === idx ? "#fff" : "#ccc",
                        }}
                      >{`Hecho ${idx + 1}`}</button>
                    ))}
                  </div>
                  {(() => {
                    const current =
                      alertaHechoDetalle.registros[alertaHechoDetalleIndex] ||
                      alertaHechoDetalle.registros[0];
                    return (
                      <div>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: "9px",
                          }}
                        >
                          {[
                            ["Sumario", current.sumario],
                            ["Allanamiento", current.allanamiento],
                            [
                              "Fecha",
                              current.fecha
                                ? String(current.fecha).slice(0, 10)
                                : null,
                            ],
                            ["Hora", current.hora],
                            ["Franja", current.franja],
                            ["Dirección", current.direccion],
                            ["Lugar", current.lugar],
                            ["Detalle Lugar", current.detalle_lugar],
                            ["Comisaría", current.comisaria],
                            ["Resuelto", current.resuelto],
                            [
                              "Resuelto Por",
                              current.resuelto_por &&
                              current.resuelto_por !== "{}"
                                ? current.resuelto_por
                                : null,
                            ],
                            [
                              "Elemento Sustraído",
                              current.elemento
                                ? current.elemento.replace(/[{}]/g, "")
                                : null,
                            ],
                            ["Descripción", current.descripcion_elemento],
                            ["Arma", current.arma],
                            [
                              "Reseña del hecho",
                              current.reseña_hecho ? "Reseña del hecho" : null,
                            ],
                          ]
                            .filter(([, v]) => v)
                            .map(([label, value]) => (
                              <div
                                key={label}
                                style={{
                                  background: "#252525",
                                  borderRadius: "8px",
                                  padding: "8px 10px",
                                }}
                              >
                                <div
                                  style={{
                                    fontSize: "10px",
                                    color: "#555",
                                    textTransform: "uppercase",
                                    letterSpacing: "0.5px",
                                    marginBottom: "2px",
                                  }}
                                >
                                  {label}
                                </div>
                                <div
                                  style={{
                                    fontSize: "13px",
                                    color:
                                      label === "Resuelto"
                                        ? value === "SI"
                                          ? "#4caf50"
                                          : value === "PARCIALMENTE"
                                            ? "#ff9800"
                                            : "#e57373"
                                        : "#ddd",
                                  }}
                                >
                                  {value}
                                </div>
                              </div>
                            ))}
                        </div>
                        {current.reseña_hecho && (
                          <div
                            style={{
                              marginTop: "12px",
                              background: "#252525",
                              borderRadius: "8px",
                              padding: "10px 12px",
                            }}
                          >
                            <div
                              style={{
                                fontSize: "10px",
                                color: "#555",
                                textTransform: "uppercase",
                                letterSpacing: "0.5px",
                                marginBottom: "6px",
                              }}
                            >
                              Relato del hecho
                            </div>
                            <div
                              style={{
                                fontSize: "12px",
                                color: "#ccc",
                                lineHeight: "1.6",
                                whiteSpace: "pre-wrap",
                              }}
                            >
                              {current.reseña_hecho}
                            </div>
                          </div>
                        )}

                        {current.observaciones && (
                          <div
                            style={{
                              marginTop: "12px",
                              background: "#252525",
                              borderRadius: "8px",
                              padding: "10px 12px",
                            }}
                          >
                            <div
                              style={{
                                fontSize: "10px",
                                color: "#555",
                                textTransform: "uppercase",
                                letterSpacing: "0.5px",
                                marginBottom: "6px",
                              }}
                            >
                              Observaciones
                            </div>
                            <div
                              style={{
                                fontSize: "12px",
                                color: "#ccc",
                                lineHeight: "1.6",
                                whiteSpace: "pre-wrap",
                              }}
                            >
                              {current.observaciones}
                            </div>
                          </div>
                        )}

                        {current.causantes &&
                          Array.isArray(current.causantes) &&
                          current.causantes.length > 0 && (
                            <div
                              style={{
                                marginTop: "12px",
                                background: "#252525",
                                borderRadius: "8px",
                                padding: "10px 12px",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: "10px",
                                  color: "#555",
                                  textTransform: "uppercase",
                                  letterSpacing: "0.5px",
                                  marginBottom: "6px",
                                }}
                              >
                                Causantes / Mencionados
                              </div>
                              <div style={{ fontSize: "12px", color: "#ccc" }}>
                                {current.causantes.map((c, ci) => (
                                  <div key={ci} style={{ marginBottom: "6px" }}>
                                    {(c.apellido || "") +
                                      " " +
                                      (c.nombre || "")}{" "}
                                    {c.documento
                                      ? ` (DNI: ${c.documento})`
                                      : ""}{" "}
                                    {c.rol ? `- ${c.rol}` : ""}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                        {(current.victima_nombre || current.victima) && (
                          <div
                            style={{
                              marginTop: "12px",
                              background: "#252525",
                              borderRadius: "8px",
                              padding: "10px 12px",
                            }}
                          >
                            <div
                              style={{
                                fontSize: "10px",
                                color: "#555",
                                textTransform: "uppercase",
                                letterSpacing: "0.5px",
                                marginBottom: "6px",
                              }}
                            >
                              Víctima
                            </div>
                            <div style={{ fontSize: "12px", color: "#ccc" }}>
                              {current.victima_nombre || current.victima}
                            </div>
                          </div>
                        )}

                        {(current.nro_imagen_sumario ||
                          current.id_allanamiento) && (
                          <div
                            style={{
                              marginTop: "12px",
                              background: "#252525",
                              borderRadius: "8px",
                              padding: "10px 12px",
                            }}
                          >
                            <div
                              style={{
                                fontSize: "10px",
                                color: "#555",
                                textTransform: "uppercase",
                                letterSpacing: "0.5px",
                                marginBottom: "6px",
                              }}
                            >
                              Identificador
                            </div>
                            <div style={{ fontSize: "12px", color: "#ccc" }}>
                              {current.nro_imagen_sumario ||
                                current.id_allanamiento}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "9px",
                    }}
                  >
                    {[
                      ["Sumario", alertaHechoDetalle.sumario],
                      ["Allanamiento", alertaHechoDetalle.allanamiento],
                      [
                        "Fecha",
                        alertaHechoDetalle.fecha
                          ? String(alertaHechoDetalle.fecha).slice(0, 10)
                          : null,
                      ],
                      ["Hora", alertaHechoDetalle.hora],
                      ["Franja", alertaHechoDetalle.franja],
                      ["Dirección", alertaHechoDetalle.direccion],
                      ["Lugar", alertaHechoDetalle.lugar],
                      ["Detalle Lugar", alertaHechoDetalle.detalle_lugar],
                      ["Comisaría", alertaHechoDetalle.comisaria],
                      ["Resuelto", alertaHechoDetalle.resuelto],
                      [
                        "Resuelto Por",
                        alertaHechoDetalle.resuelto_por &&
                        alertaHechoDetalle.resuelto_por !== "{}"
                          ? alertaHechoDetalle.resuelto_por
                          : null,
                      ],
                      [
                        "Elemento Sustraído",
                        alertaHechoDetalle.elemento
                          ? alertaHechoDetalle.elemento.replace(/[{}]/g, "")
                          : null,
                      ],
                      ["Descripción", alertaHechoDetalle.descripcion_elemento],
                      ["Arma", alertaHechoDetalle.arma],
                      ["Reseña del hecho", alertaHechoDetalle.reseña_hecho],
                    ]
                      .filter(([, v]) => v)
                      .map(([label, value]) => (
                        <div
                          key={label}
                          style={{
                            background: "#252525",
                            borderRadius: "8px",
                            padding: "8px 10px",
                          }}
                        >
                          <div
                            style={{
                              fontSize: "10px",
                              color: "#555",
                              textTransform: "uppercase",
                              letterSpacing: "0.5px",
                              marginBottom: "2px",
                            }}
                          >
                            {label}
                          </div>
                          <div
                            style={{
                              fontSize: "13px",
                              color:
                                label === "Resuelto"
                                  ? value === "SI"
                                    ? "#4caf50"
                                    : value === "PARCIALMENTE"
                                      ? "#ff9800"
                                      : "#e57373"
                                  : "#ddd",
                            }}
                          >
                            {value}
                          </div>
                        </div>
                      ))}
                  </div>
                  {alertaHechoDetalle.reseña_hecho && (
                    <div
                      style={{
                        marginTop: "12px",
                        background: "#252525",
                        borderRadius: "8px",
                        padding: "10px 12px",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "10px",
                          color: "#555",
                          textTransform: "uppercase",
                          letterSpacing: "0.5px",
                          marginBottom: "6px",
                        }}
                      >
                        Reseña del hecho
                      </div>
                      <div
                        style={{
                          fontSize: "12px",
                          color: "#ccc",
                          lineHeight: "1.6",
                          whiteSpace: "pre-wrap",
                        }}
                      >
                        {alertaHechoDetalle.reseña_hecho}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
