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

  db.forEach((item, index) => {
    const li = document.createElement("li");
    li.className = "reg-item";

    const nombreCompleto =
      item.nombreCompleto ||
      `${item.nombre || ""} ${item.apellido || ""}`.trim() ||
      `Usuario ${index + 1}`;

    const medidasHtml = Array.isArray(item.vector)
      ? item.vector
          .map(
            (v, i) =>
              `<div class="reg-medida-fila"><span>${NOMBRES_MEDIDAS[i]}</span><strong>${Number(v).toFixed(3)}</strong></div>`
          )
          .join("")
      : "<div>Sin medidas guardadas</div>";

    li.innerHTML = `
      <button type="button" class="reg-toggle" aria-expanded="false">
        <span class="nombre-reg">${nombreCompleto}</span>
        <span class="meta-reg">${Array.isArray(item.vector) ? item.vector.length : 0} medidas ▾</span>
      </button>
      <div class="reg-contenido" hidden>
        ${medidasHtml}
      </div>
    `;

    const btnToggle = li.querySelector(".reg-toggle");
    const contenido = li.querySelector(".reg-contenido");

    btnToggle.addEventListener("click", () => {
      const estaAbierto = !contenido.hidden;
      contenido.hidden = estaAbierto;
      btnToggle.setAttribute("aria-expanded", String(!estaAbierto));
      li.classList.toggle("abierto", !estaAbierto);
    });

    listaEl.appendChild(li);
  });
}
