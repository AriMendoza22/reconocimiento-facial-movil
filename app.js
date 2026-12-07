import { FaceLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";

const video = document.getElementById("video");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
const btnCamara = document.getElementById("btnCamara");
const btnRegistrar = document.getElementById("btnRegistrar");
const btnBorrar = document.getElementById("btnBorrar");
const nombreInput = document.getElementById("nombreInput");
const apellidoInput = document.getElementById("apellidoInput");
const estadoEl = document.getElementById("estado");
const mensajeExitoEl = document.getElementById("mensajeExito");
const medidasDetalleEl = document.getElementById("medidasDetalle");
const listaEl = document.getElementById("listaRostros");

const RASGOS = {
  cejas: [70, 63, 105, 66, 107, 336, 296, 334, 293, 300],
  ojos: [33, 160, 158, 133, 153, 144, 362, 385, 387, 263, 373, 380],
  nariz: [168, 6, 197, 195, 5, 4, 1, 19, 94, 2, 98, 327],
  boca: [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]
};

const NOMBRES_MEDIDAS = [
  "Ojo izq. ancho",
  "Ojo izq. apertura",
  "Ojo der. ancho",
  "Ojo der. apertura",
  "Ceja izq. altura",
  "Ceja der. altura",
  "Nariz ancho",
  "Nariz largo",
  "Boca ancho",
  "Boca apertura",
  "Nariz a boca",
  "Rostro alto"
];

let landmarker = null;
let stream = null;
let corriendo = false;
let ultimoVector = null;

const leerDB = () => JSON.parse(localStorage.getItem("db_rostros_movil") || "[]");
const guardarDB = (items) => localStorage.setItem("db_rostros_movil", JSON.stringify(items));

function mostrarExito(texto) {
  mensajeExitoEl.textContent = texto;
  mensajeExitoEl.hidden = false;
}

function ocultarExito() {
  mensajeExitoEl.textContent = "";
  mensajeExitoEl.hidden = true;
}

function renderLista() {
  const db = leerDB();
  listaEl.innerHTML = "";

  if (!db.length) {
    const vacio = document.createElement("li");
    vacio.className = "lista-vacia";
    vacio.textContent = "Aún no hay datos registrados.";
    listaEl.appendChild(vacio);
    return;
  }

  for (const item of db) {
    const li = document.createElement("li");
    const nombreCompleto = item.nombreCompleto || `${item.nombre || ""} ${item.apellido || ""}`.trim();
    li.innerHTML = `
      <span class="nombre-reg">${nombreCompleto}</span>
      <span class="meta-reg">${item.vector.length} medidas</span>
    `;
    listaEl.appendChild(li);
  }
}

function renderMedidasEnVivo(vec) {
  if (!vec) {
    medidasDetalleEl.innerHTML = NOMBRES_MEDIDAS
      .map((nombre) => `<div class="medida-item"><span>${nombre}</span><strong>--</strong></div>`)
      .join("");
    return;
  }

  medidasDetalleEl.innerHTML = NOMBRES_MEDIDAS
    .map((nombre, i) => `<div class="medida-item"><span>${nombre}</span><strong>${vec[i].toFixed(3)}</strong></div>`)
    .join("");
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
}

function extraerVector(lm) {
  const escala = Math.max(dist(lm[33], lm[263]), 1e-5);
  const pares = [
    [33, 133], [159, 145], [362, 263], [386, 374],
    [105, 159], [334, 386], [98, 327], [168, 2],
    [61, 291], [13, 14], [1, 13], [10, 152]
  ];
  return pares.map(([i, j]) => dist(lm[i], lm[j]) / escala);
}

function buscarMatch(vec) {
  const db = leerDB();
  if (!db.length || !vec) return null;
  let mejor = null, minD = Infinity;
  for (const reg of db) {
    const d = Math.sqrt(reg.vector.reduce((acc, val, idx) => acc + (val - vec[idx]) ** 2, 0));
    if (d < minD) { minD = d; mejor = reg; }
  }
  const etiqueta = mejor ? (mejor.nombreCompleto || `${mejor.nombre || ""} ${mejor.apellido || ""}`.trim()) : "";
  return minD < 0.35 ? { nombre: etiqueta, d: minD } : null;
}

function dibujarTodo(lm, w, h) {
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  for (const p of lm) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  ctx.strokeStyle = "#acfd00";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(minX * w, minY * h, (maxX - minX) * w, (maxY - minY) * h);

  const paleta = { cejas: "#facc15", ojos: "#00e5ff", nariz: "#fb923c", boca: "#f43f5e" };
  for (const [grupo, indices] of Object.entries(RASGOS)) {
    ctx.fillStyle = paleta[grupo];
    for (const i of indices) {
      const p = lm[i];
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

async function iniciarCamara() {
  if (corriendo) return;
  ocultarExito();
  estadoEl.textContent = "Cargando modelo y solicitando cámara...";

  if (!landmarker) {
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );
    landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        delegate: "CPU"
      },
      runningMode: "VIDEO",
      numFaces: 1
    });
  }

  stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "user" },
    audio: false
  });
  video.srcObject = stream;
  await video.play();
  corriendo = true;
  btnCamara.textContent = "Cámara activa";
  estadoEl.textContent = "Rostro en encuadre: escribe nombre y apellido y pulsa Registrar.";
  requestAnimationFrame(procesarFrame);
}

function procesarFrame() {
  if (!corriendo) return;
  if (video.readyState >= 2) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const res = landmarker.detectForVideo(video, performance.now());
    if (res.faceLandmarks && res.faceLandmarks.length > 0) {
      const lm = res.faceLandmarks[0];
      dibujarTodo(lm, canvas.width, canvas.height);
      ultimoVector = extraerVector(lm);
      renderMedidasEnVivo(ultimoVector);

      const match = buscarMatch(ultimoVector);
      estadoEl.textContent = match
        ? `Reconocido: ${match.nombre} (dist: ${match.d.toFixed(2)})`
        : `Rostro detectado (${leerDB().length} registrados).`;
    } else {
      ultimoVector = null;
      renderMedidasEnVivo(null);
      estadoEl.textContent = "Alinea tu rostro dentro del recuadro.";
    }
  }
  requestAnimationFrame(procesarFrame);
}

btnCamara.addEventListener("click", () => {
  iniciarCamara().catch((err) => {
    estadoEl.textContent = "No se pudo abrir la cámara: " + err.message;
  });
});

btnRegistrar.addEventListener("click", () => {
  const nombre = nombreInput.value.trim();
  const apellido = apellidoInput.value.trim();

  if (!nombre || !apellido) {
    ocultarExito();
    estadoEl.textContent = "Escribe tu nombre y apellido para registrar.";
    return;
  }
  if (!ultimoVector) {
    ocultarExito();
    estadoEl.textContent = "Primero inicia la cámara y enfoca un rostro.";
    return;
  }

  const nombreCompleto = `${nombre} ${apellido}`;
  const db = leerDB();
  db.push({ nombre, apellido, nombreCompleto, vector: ultimoVector });
  guardarDB(db);

  nombreInput.value = "";
  apellidoInput.value = "";
  renderLista();
  mostrarExito(`Se han registrado exitosamente los datos del usuario: ${nombreCompleto}.`);
  estadoEl.textContent = `Registro guardado para ${nombreCompleto}.`;
});

btnBorrar.addEventListener("click", () => {
  localStorage.removeItem("db_rostros_movil");
  renderLista();
  ocultarExito();
  estadoEl.textContent = "Registros eliminados.";
});

renderMedidasEnVivo(null);
renderLista();
