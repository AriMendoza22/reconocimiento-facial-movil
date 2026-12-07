const video = document.getElementById('video');
const estado = document.getElementById('estado');
const btnRegistrar = document.getElementById('btnRegistrar');
const btnReconocer = document.getElementById('btnReconocer');
const listaDatos = document.getElementById('lista-datos');
const contador = document.getElementById('contador');

const MODEL_URL = 'https://github.io';

// 1. Iniciar modelos y cámara al cargar
window.addEventListener('load', async () => {
  try {
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
    ]);
    iniciarCamara();
    mostrarDatosGuardados();
  } catch (error) {
    estado.innerText = 'Error al cargar modelos: ' + error.message;
  }
});

async function iniciarCamara() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user' }
    });
    video.srcObject = stream;
    estado.style.color = '#28a745';
    estado.innerText = 'Sistema listo';
    btnRegistrar.disabled = false;
    btnReconocer.disabled = false;
  } catch (err) {
    estado.innerText = 'Permiso de cámara denegado o requiere HTTPS.';
  }
}

// 2. Registrar rostro y guardar solo datos + descriptor
btnRegistrar.addEventListener('click', async () => {
  const nombre = document.getElementById('nombre').value.trim();
  const cedula = document.getElementById('cedula').value.trim();

  if (!nombre || !cedula) {
    alert('Escribe el nombre y la cédula antes de registrar.');
    return;
  }

  estado.innerText = 'Detectando rostro...';
  const deteccion = await faceapi
    .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!deteccion) {
    alert('No se detectó ningún rostro. Mira de frente a la cámara.');
    estado.innerText = 'Sistema listo';
    return;
  }

  const registros = JSON.parse(localStorage.getItem('usuarios_faciales')) || [];

  registros.push({
    nombre: nombre,
    cedula: cedula,
    fecha: new Date().toLocaleString(),
    descriptor: Array.from(deteccion.descriptor)
  });

  localStorage.setItem('usuarios_faciales', JSON.stringify(registros));

  document.getElementById('nombre').value = '';
  document.getElementById('cedula').value = '';
  estado.innerText = '¡Usuario registrado!';
  mostrarDatosGuardados();
});

// 3. Reconocer rostro frente a la cámara
btnReconocer.addEventListener('click', async () => {
  const registros = JSON.parse(localStorage.getItem('usuarios_faciales')) || [];
  if (registros.length === 0) {
    alert('No hay usuarios registrados en la base de datos.');
    return;
  }

  estado.innerText = 'Buscando coincidencia...';
  const deteccion = await faceapi
    .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!deteccion) {
    alert('No se detecta ningún rostro en cámara.');
    estado.innerText = 'Sistema listo';
    return;
  }

  const labeledDescriptors = registros.map(reg => {
    const descriptorFloat32 = new Float32Array(reg.descriptor);
    return new faceapi.LabeledFaceDescriptors(`${reg.nombre} (ID: ${reg.cedula})`, [descriptorFloat32]);
  });

  const faceMatcher = new faceapi.FaceMatcher(labeledDescriptors, 0.6);
  const mejorCoincidencia = faceMatcher.findBestMatch(deteccion.descriptor);

  if (mejorCoincidencia.label === 'unknown') {
    alert('Rostro NO reconocido.');
  } else {
    alert('Acceso concedido a: ' + mejorCoincidencia.label);
  }
  estado.innerText = 'Sistema listo';
});

// 4. Mostrar ÚNICAMENTE los datos en pantalla
function mostrarDatosGuardados() {
  const registros = JSON.parse(localStorage.getItem('usuarios_faciales')) || [];
  contador.innerText = registros.length;
  listaDatos.innerHTML = '';

  if (registros.length === 0) {
    listaDatos.innerHTML = '<li>No hay registros guardados.</li>';
    return;
  }

  registros.forEach((item, index) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <div>
        <strong>${item.nombre}</strong><br>
        <span>ID: ${item.cedula}</span><br>
        <small class="fecha-registro">Reg: ${item.fecha}</small>
      </div>
      <button class="btn-borrar" onclick="eliminarRegistro(${index})">Borrar</button>
    `;
    listaDatos.appendChild(li);
  });
}

// 5. Eliminar un registro específico
function eliminarRegistro(index) {
  const registros = JSON.parse(localStorage.getItem('usuarios_faciales')) || [];
  registros.splice(index, 1);
  localStorage.setItem('usuarios_faciales', JSON.stringify(registros));
  mostrarDatosGuardados();
}