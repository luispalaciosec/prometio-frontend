(function () {
  if (customElements.get("prometio-formulario")) {
    return;
  }

  /** Respaldo (clave de la primera instancia): se usa si la marca pública no trae `hcaptcha_site_key` o no carga. */
  const HCAPTCHA_SITE_KEY_RESPALDO = "0f7cabfa-c2ba-414e-ade0-2b2472222c96";
  /** Señal que aborta a los `ms`; sin soporte (navegadores viejos) devuelve undefined y el fetch no tiene tope. */
  function senalConTimeout(ms) {
    if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
      return AbortSignal.timeout(ms);
    }
    return undefined;
  }
  const HCAPTCHA_SCRIPT = "https://js.hcaptcha.com/1/api.js";

  // Atribución: de qué anuncio o página vino la persona. Se captura al cargar el script en CUALQUIER página del sitio
  // (no solo donde está el formulario) y se recuerda 90 días en el navegador. Solo identificadores de campaña: nunca
  // datos personales.
  const CLAVE_ALMACEN = "prometio_atribucion_v1";
  const VIGENCIA_MS = 90 * 24 * 60 * 60 * 1000;
  const MAX_VALOR = 500;
  const CLAVES_UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
  // `fbclid` es el que agrega Meta; `fclid` queda por enlaces armados a mano (si llegan los dos, la API se queda con
  // `fclid`). wbraid/gbraid: iOS de Google; ttclid: TikTok.
  const CLAVES_CLIC = ["fbclid", "fclid", "gclid", "wbraid", "gbraid", "ttclid"];

  /** Claves que van sueltas en el body del POST (no en campos_custom). */
  const TOP_LEVEL_KEYS = new Set([
    "nombre_completo",
    "email_trabajo",
    "telefono_movil",
    "empresa",
    "producto_interes",
    "ciudad",
    "provincia",
    "cargo",
  ]);

  const HEX6 = /^#[0-9A-Fa-f]{6}$/;

  const TIPOGRAFIA = {
    sistema: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    inter: '"Inter", ui-sans-serif, system-ui, sans-serif',
    poppins: '"Poppins", ui-sans-serif, system-ui, sans-serif',
    outfit: '"Outfit", ui-sans-serif, system-ui, sans-serif',
    dm_sans: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  };

  const FONT_LINKS = {
    inter: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap",
    poppins: "https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600&display=swap",
    outfit: "https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600&display=swap",
    dm_sans: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&display=swap",
  };

  const CSS = `
    :host {
      display: block;
      max-width: var(--pf-ancho-max, 26rem);
      font-family: var(--pf-font-family, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif);
      color: var(--pf-texto, #06080b);
      line-height: 1.45;
      --pf-primario: #05729f;
      --pf-acento: #05c7e8;
      --pf-radio: 0.5rem;
      --pf-fondo: #ffffff;
      --pf-fondo-input: #ffffff;
      --pf-texto: #06080b;
      --pf-texto-muted: #5c6b78;
      --pf-borde: #e4eaed;
      --pf-borde-input: #e4eaed;
    }
    :host([data-tema="oscuro"]) {
      color-scheme: dark;
      --pf-fondo: #0a0a0a;
      --pf-fondo-input: #000000;
      --pf-texto: #f5f5f4;
      --pf-texto-muted: #a1a1aa;
      --pf-borde: color-mix(in srgb, var(--pf-acento) 22%, #27272a);
      --pf-borde-input: #3f3f46;
    }
    * { box-sizing: border-box; }
    .loading, form, .ok {
      margin: 0;
      padding: 1.35rem 1.25rem;
      background: var(--pf-fondo);
      border: 1px solid var(--pf-borde);
      border-radius: var(--pf-radio);
    }
    .loading {
      color: var(--pf-texto-muted);
      font-size: 0.9rem;
    }
    .titulo {
      margin: 0 0 0.35rem;
      font-size: 1.35rem;
      font-weight: 600;
      letter-spacing: -0.02em;
      color: var(--pf-acento);
    }
    .subtitulo {
      margin: 0 0 1.1rem;
      font-size: 0.85rem;
      color: var(--pf-texto-muted);
    }
    .logo-wrap {
      margin: 0 0 1rem;
    }
    .logo-wrap[hidden] { display: none; }
    .logo {
      display: block;
      max-height: 2.5rem;
      max-width: 11rem;
      object-fit: contain;
    }
    .campo { margin: 0 0 0.85rem; }
    label {
      display: block;
      margin-bottom: 0.35rem;
      font-size: 0.8125rem;
      font-weight: 500;
      color: var(--pf-texto);
    }
    .req { color: var(--pf-acento); }
    input, select, textarea {
      width: 100%;
      padding: 0 0.7rem;
      border: 1px solid var(--pf-borde-input);
      border-radius: var(--pf-radio);
      background: var(--pf-fondo-input);
      color: var(--pf-texto);
      font: inherit;
      font-size: 0.9rem;
      outline: none;
    }
    input::placeholder, textarea::placeholder {
      color: var(--pf-texto-muted);
      opacity: 0.85;
    }
    input, select {
      height: 2.25rem;
    }
    textarea {
      min-height: 5rem;
      padding-top: 0.55rem;
      padding-bottom: 0.55rem;
      resize: vertical;
    }
    input:focus, select:focus, textarea:focus {
      border-color: var(--pf-acento);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--pf-acento) 35%, transparent);
    }
    .consent { margin: 0 0 0.85rem; }
    .consent label {
      display: flex;
      align-items: flex-start;
      gap: 0.6rem;
      min-height: 2.75rem;
      margin: 0;
      padding: 0.35rem 0;
      font-weight: 400;
      line-height: 1.4;
      cursor: pointer;
    }
    .consent input[type="checkbox"] {
      flex: none;
      inline-size: 1.25rem;
      block-size: 1.25rem;
      height: 1.25rem;
      margin: 0.1rem 0 0;
      padding: 0;
      accent-color: var(--pf-primario);
      cursor: pointer;
    }
    .consent input[type="checkbox"]:focus-visible {
      outline: 2px solid var(--pf-acento);
      outline-offset: 2px;
      box-shadow: none;
    }
    .consent a { color: inherit; text-decoration: underline; }
    .sr {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .hp {
      position: absolute;
      left: -10000px;
      top: auto;
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
    ::slotted(.hcaptcha-wrap) {
      display: block;
      margin: 0.15rem 0 0.85rem;
    }
    button[type="submit"] {
      width: 100%;
      margin-top: 0.35rem;
      height: 2.35rem;
      border: 0;
      border-radius: var(--pf-radio);
      background: var(--pf-primario);
      color: #ffffff;
      font: inherit;
      font-size: 0.9rem;
      font-weight: 500;
      cursor: pointer;
    }
    button[type="submit"]:hover:not(:disabled) {
      background: color-mix(in srgb, var(--pf-primario) 88%, #000000);
    }
    button[type="submit"]:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .ok, .err, .fatal {
      margin: 0;
      padding: 1.25rem;
      border-radius: var(--pf-radio);
      font-size: 0.9rem;
    }
    .ok {
      background: color-mix(in srgb, var(--pf-acento) 8%, var(--pf-fondo));
      color: var(--pf-texto);
      border: 1px solid var(--pf-borde);
    }
    .fatal {
      background: color-mix(in srgb, #c0392b 10%, var(--pf-fondo));
      color: #fca5a5;
      border: 1px solid var(--pf-borde);
    }
    .err {
      margin: 0 0 0.85rem;
      padding: 0.55rem 0.7rem;
      background: color-mix(in srgb, #c0392b 12%, var(--pf-fondo));
      color: #fca5a5;
      font-size: 0.8rem;
      border-radius: calc(var(--pf-radio) * 0.75);
    }
    :host([data-tema="claro"]) .err {
      color: #9b2c2c;
    }
    :host([data-tema="claro"]) .fatal {
      color: #9b2c2c;
    }
  `;

  function temaEfectivo(element, marca) {
    const attr = element.getAttribute("tema");
    if (attr === "claro" || attr === "oscuro") {
      return attr;
    }
    if (marca?.formulario_tema === "oscuro") {
      return "oscuro";
    }
    return "claro";
  }

  function anchoMaxRem(marca) {
    const rem = marca?.formulario_ancho_max_rem;
    if (typeof rem === "number" && Number.isFinite(rem) && rem >= 16 && rem <= 48) {
      return `${rem}rem`;
    }
    return null;
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function limpio(valor) {
    const texto = typeof valor === "string" ? valor.trim() : "";
    return texto ? texto.slice(0, MAX_VALOR) : null;
  }

  /** URL sin parámetros ni #: ahí pueden viajar correos u otros datos personales. */
  function urlSinConsulta(valor) {
    try {
      const url = new URL(valor);
      return `${url.origin}${url.pathname}`.slice(0, 1000);
    } catch {
      return null;
    }
  }

  /** Deja solo las claves conocidas y valores de texto acotados (el almacenamiento del navegador no es de fiar). */
  function normalizarToque(crudo) {
    if (!crudo || typeof crudo !== "object") {
      return null;
    }
    const toque = {};
    for (const clave of [...CLAVES_UTM, ...CLAVES_CLIC]) {
      const valor = limpio(crudo[clave]);
      if (valor) {
        toque[clave] = valor;
      }
    }
    const pagina = urlSinConsulta(crudo.pagina_entrada);
    const referente = urlSinConsulta(crudo.referente);
    if (pagina) toque.pagina_entrada = pagina;
    if (referente) toque.referente = referente;
    const cuando = Date.parse(crudo.ocurrido_en);
    if (!Number.isFinite(cuando)) {
      return null;
    }
    toque.ocurrido_en = new Date(cuando).toISOString();
    return toque;
  }

  function toqueVigente(crudo) {
    const toque = normalizarToque(crudo);
    return toque && Date.now() - Date.parse(toque.ocurrido_en) < VIGENCIA_MS ? toque : null;
  }

  function leerAlmacen() {
    try {
      const crudo = window.localStorage.getItem(CLAVE_ALMACEN);
      const dato = crudo ? JSON.parse(crudo) : null;
      return dato && typeof dato === "object" ? dato : {};
    } catch {
      return {};
    }
  }

  function guardarAlmacen(estado) {
    try {
      window.localStorage.setItem(CLAVE_ALMACEN, JSON.stringify(estado));
    } catch {
      /* sin almacenamiento (modo privado, bloqueado): la atribución vive solo en memoria en esta página */
    }
  }

  let atribucion = { primero: null, ultimo: null };

  /** Se llama al cargar el script. Un clic de anuncio actualiza el "último toque"; el "primero" no se pisa mientras
   *  esté vigente. Una visita desde un buscador o una red social (sin parámetros) cuenta como primer toque si no hay
   *  otro, pero nunca reemplaza a un anuncio como último toque. El tráfico directo no se registra. */
  function capturarAtribucion() {
    const guardado = leerAlmacen();
    let primero = toqueVigente(guardado.primero);
    let ultimo = toqueVigente(guardado.ultimo);

    const params = new URLSearchParams(window.location.search);
    const campana = {};
    for (const clave of [...CLAVES_UTM, ...CLAVES_CLIC]) {
      const valor = limpio(params.get(clave));
      if (valor) {
        campana[clave] = valor;
      }
    }
    let referente = null;
    try {
      if (document.referrer && new URL(document.referrer).host !== window.location.host) {
        referente = urlSinConsulta(document.referrer);
      }
    } catch {
      referente = null;
    }
    const hayCampana = Object.keys(campana).length > 0;

    if (hayCampana || referente) {
      const toque = normalizarToque({
        ...campana,
        pagina_entrada: window.location.href,
        referente,
        ocurrido_en: new Date().toISOString(),
      });
      if (hayCampana) {
        ultimo = toque;
      } else if (!ultimo) {
        ultimo = toque;
      }
      if (!primero) {
        primero = toque;
      }
    }

    atribucion = { primero, ultimo };
    guardarAlmacen(atribucion);
  }

  function camposDeToque(toque) {
    const out = {};
    for (const clave of [...CLAVES_UTM, ...CLAVES_CLIC]) {
      if (toque?.[clave]) {
        out[clave] = toque[clave];
      }
    }
    return out;
  }

  function leerCookie(nombre) {
    try {
      const par = document.cookie.split("; ").find((c) => c.startsWith(`${nombre}=`));
      return par ? decodeURIComponent(par.slice(nombre.length + 1)) : null;
    } catch {
      return null;
    }
  }

  /** Lo que se suma al POST: el último toque a nivel superior, más _fbp/_fbc y el primer toque aparte. */
  function atribucionParaEnviar() {
    const { primero, ultimo } = atribucion;
    const body = { ...camposDeToque(ultimo) };
    if (ultimo?.pagina_entrada) body.pagina_entrada = ultimo.pagina_entrada;
    if (ultimo?.referente) body.referente = ultimo.referente;
    const fbp = limpio(leerCookie("_fbp"));
    if (fbp) body.fbp = fbp;
    // Sin cookie _fbc pero con clic de Meta: se arma con el formato que Meta documenta (fb.1.<ms>.<fbclid>).
    const fbc = limpio(leerCookie("_fbc")) ?? (ultimo?.fbclid ? `fb.1.${Date.parse(ultimo.ocurrido_en)}.${ultimo.fbclid}` : null);
    if (fbc) body.fbc = fbc;
    if (primero) {
      body.primer_toque = {
        ...camposDeToque(primero),
        ...(primero.pagina_entrada ? { pagina_entrada: primero.pagina_entrada } : {}),
        ...(primero.referente ? { referente: primero.referente } : {}),
        ocurrido_en: primero.ocurrido_en,
      };
    }
    return body;
  }

  /** Solo redirige a https:// absoluto (mismo criterio que la API al guardar la URL). */
  function urlRedireccionValida(value) {
    if (typeof value !== "string" || !value.trim()) {
      return null;
    }
    try {
      const url = new URL(value.trim());
      return url.protocol === "https:" && url.hostname ? url.toString() : null;
    } catch {
      return null;
    }
  }

  function vacioANull(value) {
    const trimmed = String(value ?? "").trim();
    return trimmed ? trimmed : null;
  }

  function esHex(value) {
    return typeof value === "string" && HEX6.test(value.trim());
  }

  function cargarTipografia(tipo) {
    const key = typeof tipo === "string" ? tipo.trim().toLowerCase() : "sistema";
    if (key === "inter" || key === "poppins" || key === "outfit" || key === "dm_sans") {
      const id = `prometio-font-${key}`;
      if (!document.getElementById(id)) {
        const link = document.createElement("link");
        link.id = id;
        link.rel = "stylesheet";
        link.href = FONT_LINKS[key];
        document.head.appendChild(link);
      }
    }
    return TIPOGRAFIA[key] ?? TIPOGRAFIA.sistema;
  }

  function radioBordesPx(marca) {
    const px = marca?.formulario_radio_bordes_px;
    if (typeof px === "number" && Number.isFinite(px) && px >= 0) {
      return `${px}px`;
    }
    return null;
  }

  function esUrlHttp(value) {
    if (typeof value !== "string" || !value.trim()) {
      return false;
    }
    try {
      const parsed = new URL(value.trim());
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  function urlDerivada(api, suffix) {
    if (!api) {
      return null;
    }
    try {
      const parsed = new URL(api, window.location.href);
      const path = parsed.pathname.replace(/\/+$/, "");
      if (path.endsWith("/formulario")) {
        parsed.pathname = `${path}${suffix}`;
      } else {
        parsed.pathname = `${path}/formulario${suffix}`;
      }
      parsed.search = "";
      parsed.hash = "";
      return parsed.toString();
    } catch {
      return null;
    }
  }

  function urlMarca(api) {
    return urlDerivada(api, "/marca");
  }

  function urlCampos(api) {
    return urlDerivada(api, "/campos");
  }

  function autocompletePara(clave) {
    switch (clave) {
      case "nombre_completo":
        return "name";
      case "email_trabajo":
        return "email";
      case "telefono_movil":
        return "tel";
      case "ciudad":
        return "address-level2";
      case "provincia":
        return "address-level1";
      default:
        return "off";
    }
  }

  function inputTypePara(def) {
    switch (def.tipo) {
      case "email":
        return "email";
      case "telefono":
        return "tel";
      default:
        return "text";
    }
  }

  function htmlNombreCompleto() {
    return `
      <div class="campo">
        <label for="pf-nombre_completo">Nombre completo <span class="req">*</span></label>
        <input id="pf-nombre_completo" name="nombre_completo" type="text" required autocomplete="name" />
      </div>`;
  }

  /** Casilla de consentimiento: nativa, sin marcar, no obligatoria. Atributos del elemento: `texto-consentimiento`,
   *  `politica-url` (https) y `sin-consentimiento` para ocultarla. */
  function htmlConsentimiento(elemento) {
    if (elemento.hasAttribute("sin-consentimiento")) {
      return "";
    }
    const texto = vacioANull(elemento.getAttribute("texto-consentimiento")) ?? "Acepto recibir comunicaciones comerciales.";
    const politica = urlRedireccionValida(elemento.getAttribute("politica-url"));
    const enlace = politica
      ? ` <a href="${escapeHtml(politica)}" target="_blank" rel="noopener noreferrer">Política de privacidad<span class="sr"> (se abre en una pestaña nueva)</span></a>`
      : "";
    return `
      <div class="consent">
        <label for="pf-consentimiento">
          <input id="pf-consentimiento" name="consentimiento_marketing" type="checkbox" />
          <span>${escapeHtml(texto)}${enlace}</span>
        </label>
      </div>`;
  }

  function htmlCampo(def) {
    const id = `pf-${def.clave}`;
    const reqAttr = def.requerido ? " required" : "";
    const reqLabel = def.requerido ? ' <span class="req">*</span>' : "";
    const placeholder = def.placeholder ? ` placeholder="${escapeHtml(def.placeholder)}"` : "";
    const autocomplete = ` autocomplete="${autocompletePara(def.clave)}"`;

    if (def.tipo === "textarea") {
      return `
        <div class="campo">
          <label for="${id}">${escapeHtml(def.etiqueta)}${reqLabel}</label>
          <textarea id="${id}" name="${escapeHtml(def.clave)}" rows="3"${placeholder}${reqAttr}${autocomplete}></textarea>
        </div>`;
    }

    if (def.tipo === "select") {
      const opciones = Array.isArray(def.opciones) ? def.opciones : [];
      if (opciones.length === 0) {
        return "";
      }
      const opts = opciones
        .map((opt) => `<option value="${escapeHtml(opt)}">${escapeHtml(opt)}</option>`)
        .join("");
      return `
        <div class="campo">
          <label for="${id}">${escapeHtml(def.etiqueta)}${reqLabel}</label>
          <select id="${id}" name="${escapeHtml(def.clave)}"${reqAttr}${autocomplete}>
            <option value="">Seleccionar…</option>
            ${opts}
          </select>
        </div>`;
    }

    return `
      <div class="campo">
        <label for="${id}">${escapeHtml(def.etiqueta)}${reqLabel}</label>
        <input id="${id}" name="${escapeHtml(def.clave)}" type="${inputTypePara(def)}"${placeholder}${reqAttr}${autocomplete} />
      </div>`;
  }

  function armarPayload(form, campos, hcaptchaToken) {
    const body = {
      honeypot: vacioANull(form.elements.namedItem("honeypot")?.value),
      hcaptcha_token: hcaptchaToken,
      nombre_completo: vacioANull(form.elements.namedItem("nombre_completo")?.value),
      ...atribucionParaEnviar(),
    };
    const camposCustom = {};

    for (const def of campos) {
      if (def.clave === "nombre_completo") {
        continue;
      }
      const el = form.elements.namedItem(def.clave);
      if (!el) {
        continue;
      }
      const value = vacioANull(el.value);
      if (TOP_LEVEL_KEYS.has(def.clave)) {
        body[def.clave] = value;
      } else if (value !== null) {
        camposCustom[def.clave] = value;
      }
    }

    if (Object.keys(camposCustom).length > 0) {
      body.campos_custom = camposCustom;
    }

    // Solo si la persona marcó la casilla; nunca se asume.
    if (form.elements.namedItem("consentimiento_marketing")?.checked) {
      body.consentimiento_marketing = true;
    }

    return body;
  }

  async function leerDetail(res) {
    try {
      const data = await res.json();
      if (data && typeof data.detail === "string" && data.detail.trim()) {
        return data.detail.trim();
      }
      if (data && Array.isArray(data.detail) && data.detail.length > 0) {
        const first = data.detail[0];
        if (first && typeof first.msg === "string" && first.msg.trim()) {
          return first.msg.trim();
        }
      }
    } catch {
      /* cuerpo no JSON */
    }
    return null;
  }

  let hcaptchaScriptPromise = null;

  function cargarHcaptchaScript() {
    if (window.hcaptcha) {
      return Promise.resolve();
    }
    if (hcaptchaScriptPromise) {
      return hcaptchaScriptPromise;
    }
    hcaptchaScriptPromise = new Promise((resolve, reject) => {
      const existente = document.querySelector(`script[src="${HCAPTCHA_SCRIPT}"]`);
      if (existente) {
        existente.addEventListener("load", () => resolve(), { once: true });
        existente.addEventListener("error", () => reject(new Error("hcaptcha")), { once: true });
        if (window.hcaptcha) {
          resolve();
        }
        return;
      }
      const script = document.createElement("script");
      script.src = HCAPTCHA_SCRIPT;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("hcaptcha"));
      document.head.appendChild(script);
    });
    return hcaptchaScriptPromise;
  }

  function tokenHcaptcha(widgetId) {
    if (widgetId === null || widgetId === undefined || !window.hcaptcha) {
      return "";
    }
    try {
      return String(window.hcaptcha.getResponse(widgetId) ?? "").trim();
    } catch {
      return "";
    }
  }

  function resetHcaptcha(widgetId) {
    if (widgetId === null || widgetId === undefined || !window.hcaptcha) {
      return;
    }
    try {
      window.hcaptcha.reset(widgetId);
    } catch {
      /* widget ya removido */
    }
  }

  class PrometioFormulario extends HTMLElement {
    static get observedAttributes() {
      return ["api"];
    }

    constructor() {
      super();
      this.enviando = false;
      this.campos = [];
      this.marca = {};
      this.captchaWidgetId = null;
      this.attachShadow({ mode: "open" });
    }

    connectedCallback() {
      void this.bootstrap();
    }

    attributeChangedCallback(name, prev, next) {
      if (name === "api" && next && next !== prev) {
        void this.bootstrap();
      }
    }

    renderLoading() {
      this.destruirCaptcha();
      this.shadowRoot.innerHTML = `<style>${CSS}</style><p class="loading">Cargando formulario…</p>`;
    }

    renderFatal(message) {
      this.destruirCaptcha();
      this.shadowRoot.innerHTML = `<style>${CSS}</style><p class="fatal">${escapeHtml(message)}</p>`;
    }

    destruirCaptcha() {
      const wrap = this.querySelector(".hcaptcha-wrap");
      if (wrap) {
        wrap.remove();
      }
      if (this.captchaWidgetId !== null) {
        resetHcaptcha(this.captchaWidgetId);
        if (window.hcaptcha) {
          try {
            window.hcaptcha.remove(this.captchaWidgetId);
          } catch {
            /* ya removido */
          }
        }
      }
      this.captchaWidgetId = null;
    }

    asegurarContenedorCaptcha() {
      let wrap = this.querySelector(".hcaptcha-wrap");
      if (!wrap) {
        wrap = document.createElement("div");
        wrap.className = "hcaptcha-wrap";
        wrap.setAttribute("slot", "hcaptcha");
        this.appendChild(wrap);
      }
      return wrap;
    }

    async montarCaptcha() {
      const siteKey =
        typeof this.marca?.hcaptcha_site_key === "string" && this.marca.hcaptcha_site_key.trim()
          ? this.marca.hcaptcha_site_key.trim()
          : HCAPTCHA_SITE_KEY_RESPALDO;
      const wrap = this.asegurarContenedorCaptcha();
      wrap.replaceChildren();
      if (this.captchaWidgetId !== null) {
        if (window.hcaptcha) {
          try {
            window.hcaptcha.remove(this.captchaWidgetId);
          } catch {
            /* noop */
          }
        }
        this.captchaWidgetId = null;
      }

      await cargarHcaptchaScript();
      if (!window.hcaptcha) {
        throw new Error("hcaptcha");
      }

      this.captchaWidgetId = window.hcaptcha.render(wrap, {
        sitekey: siteKey,
      });
    }

    async bootstrap() {
      const api = this.getAttribute("api");
      if (!api) {
        this.renderFatal("Falta el atributo api del widget.");
        return;
      }

      this.renderLoading();

      const marcaUrl = urlMarca(api);
      const camposUrl = urlCampos(api);

      const [marcaResult, camposResult, hcaptchaResult] = await Promise.allSettled([
        marcaUrl
          ? fetch(marcaUrl, { headers: { Accept: "application/json" }, signal: senalConTimeout(8000) })
          : Promise.reject(),
        camposUrl ? fetch(camposUrl, { headers: { Accept: "application/json" } }) : Promise.reject(),
        cargarHcaptchaScript(),
      ]);

      if (camposResult.status !== "fulfilled" || !camposResult.value.ok) {
        this.renderFatal("No se pudo cargar el formulario.");
        return;
      }

      let campos = [];
      try {
        campos = await camposResult.value.json();
      } catch {
        this.renderFatal("No se pudo cargar el formulario.");
        return;
      }

      if (!Array.isArray(campos) || campos.length === 0) {
        this.renderFatal("No hay campos configurados para este formulario.");
        return;
      }

      this.campos = campos
        .filter((def) => def.clave !== "nombre_completo")
        .slice()
        .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));

      // Si la marca no llegó (error o más de 8 s), `this.marca` queda vacío y el captcha usa la clave de respaldo.
      this.marca = {};
      if (marcaResult.status === "fulfilled" && marcaResult.value.ok) {
        try {
          this.marca = await marcaResult.value.json();
        } catch {
          this.marca = {};
        }
      }

      this.renderForm();
      this.pintarMarca(this.marca);

      if (hcaptchaResult.status === "rejected") {
        const err = this.shadowRoot.querySelector(".err");
        if (err) {
          err.textContent = "No se pudo cargar el captcha. Recarga la página.";
          err.hidden = false;
        }
        return;
      }

      try {
        await this.montarCaptcha();
      } catch {
        const err = this.shadowRoot.querySelector(".err");
        if (err) {
          err.textContent = "No se pudo cargar el captcha. Recarga la página.";
          err.hidden = false;
        }
      }
    }

    renderForm() {
      const camposHtml = this.campos.map((def) => htmlCampo(def)).join("");
      const textoBoton =
        typeof this.marca.formulario_texto_boton === "string" && this.marca.formulario_texto_boton.trim()
          ? escapeHtml(this.marca.formulario_texto_boton.trim())
          : "Enviar";
      const tituloHtml =
        typeof this.marca.formulario_titulo === "string" && this.marca.formulario_titulo.trim()
          ? `<h2 class="titulo">${escapeHtml(this.marca.formulario_titulo.trim())}</h2>`
          : "";
      const subtituloHtml =
        typeof this.marca.formulario_subtitulo === "string" && this.marca.formulario_subtitulo.trim()
          ? `<p class="subtitulo">${escapeHtml(this.marca.formulario_subtitulo.trim())}</p>`
          : "";

      this.shadowRoot.innerHTML = `
        <style>${CSS}</style>
        <form novalidate>
          <div class="logo-wrap" hidden>
            <img class="logo" alt="" />
          </div>
          ${tituloHtml}
          ${subtituloHtml}
          <p class="err" hidden></p>
          ${htmlNombreCompleto()}
          ${camposHtml}
          ${htmlConsentimiento(this)}
          <div class="hp" aria-hidden="true">
            <label for="prometio-hp">Sitio web</label>
            <input id="prometio-hp" name="honeypot" type="text" tabindex="-1" autocomplete="off" />
          </div>
          <slot name="hcaptcha"></slot>
          <button type="submit">${textoBoton}</button>
        </form>
      `;

      this.shadowRoot.querySelector("form").addEventListener("submit", (event) => {
        void this.onSubmit(event);
      });

      this.asegurarContenedorCaptcha();
    }

    pintarMarca(marca) {
      const tema = temaEfectivo(this, marca);
      this.setAttribute("data-tema", tema);

      if (esHex(marca.color_primario)) {
        this.style.setProperty("--pf-primario", marca.color_primario.trim());
      }
      const acento = esHex(marca.color_terciario)
        ? marca.color_terciario.trim()
        : esHex(marca.color_secundario)
          ? marca.color_secundario.trim()
          : esHex(marca.color_primario)
            ? marca.color_primario.trim()
            : null;
      if (acento) {
        this.style.setProperty("--pf-acento", acento);
      }

      if (tema === "oscuro" && esHex(marca.color_cuaternario)) {
        this.style.setProperty("--pf-fondo", marca.color_cuaternario.trim());
      }

      const radio = radioBordesPx(marca);
      if (radio) {
        this.style.setProperty("--pf-radio", radio);
      }

      const ancho = anchoMaxRem(marca);
      if (ancho) {
        this.style.setProperty("--pf-ancho-max", ancho);
      }

      const fontFamily = cargarTipografia(marca.formulario_tipografia);
      this.style.setProperty("--pf-font-family", fontFamily);

      const wrap = this.shadowRoot.querySelector(".logo-wrap");
      const img = this.shadowRoot.querySelector(".logo");
      if (wrap && img) {
        const logoOscuro = esUrlHttp(marca.logo_url_oscuro) ? marca.logo_url_oscuro.trim() : null;
        const logoClaro = esUrlHttp(marca.logo_url) ? marca.logo_url.trim() : null;
        const src = tema === "oscuro" ? logoOscuro ?? logoClaro : logoClaro ?? logoOscuro;
        if (src) {
          img.src = src;
          wrap.hidden = false;
        } else {
          img.removeAttribute("src");
          wrap.hidden = true;
        }
      }
    }

    validarRequeridos(form) {
      const nombre = form.elements.namedItem("nombre_completo");
      if (!nombre || !String(nombre.value ?? "").trim()) {
        return "El nombre completo es obligatorio.";
      }

      for (const def of this.campos) {
        if (!def.requerido) {
          continue;
        }
        const el = form.elements.namedItem(def.clave);
        if (!el || !String(el.value ?? "").trim()) {
          return `"${def.etiqueta}" es obligatorio.`;
        }
      }
      return null;
    }

    async onSubmit(event) {
      event.preventDefault();
      if (this.enviando) {
        return;
      }

      const form = event.currentTarget;
      const err = form.querySelector(".err");
      const btn = form.querySelector('button[type="submit"]');
      err.hidden = true;

      const api = this.getAttribute("api");
      if (!api) {
        err.textContent = "Falta el atributo api del widget.";
        err.hidden = false;
        return;
      }

      const validacion = this.validarRequeridos(form);
      if (validacion) {
        err.textContent = validacion;
        err.hidden = false;
        return;
      }

      const captchaToken = tokenHcaptcha(this.captchaWidgetId);
      if (!captchaToken) {
        err.textContent = "Completa el captcha.";
        err.hidden = false;
        return;
      }

      const payload = armarPayload(form, this.campos, captchaToken);

      this.enviando = true;
      btn.disabled = true;

      try {
        const res = await fetch(api, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(payload),
        });

        if (res.status === 422) {
          const detail = await leerDetail(res);
          err.textContent = detail ?? "Revisa los datos e intenta de nuevo.";
          err.hidden = false;
          resetHcaptcha(this.captchaWidgetId);
          this.enviando = false;
          btn.disabled = false;
          return;
        }

        // 429: límite de envíos. 503: hCaptcha no respondió del lado del servidor.
        // En los dos el token de captcha ya se gastó: se reinicia para poder reintentar.
        if (res.status === 429 || res.status === 503) {
          err.textContent =
            res.status === 429
              ? "Recibimos muchos envíos seguidos. Espera un minuto y vuelve a intentar."
              : "No pudimos verificar el captcha en este momento. Resuélvelo de nuevo e intenta otra vez.";
          err.hidden = false;
          resetHcaptcha(this.captchaWidgetId);
          this.enviando = false;
          btn.disabled = false;
          return;
        }

        if (!res.ok) {
          throw new Error("http");
        }

        this.destruirCaptcha();
        const exito =
          typeof this.marca.formulario_texto_exito === "string" && this.marca.formulario_texto_exito.trim()
            ? escapeHtml(this.marca.formulario_texto_exito.trim())
            : "Recibimos tus datos. Te contactaremos pronto.";
        this.shadowRoot.innerHTML = `<style>${CSS}</style><p class="ok">${exito}</p>`;
        // Redirección post-envío configurada en prometIO → Formulario web → Apariencia: se muestra el mensaje de
        // éxito y ~400 ms después se navega.
        const destino = urlRedireccionValida(this.marca.formulario_redirect_url);
        if (destino) {
          window.setTimeout(() => window.location.assign(destino), 400);
        }
      } catch {
        resetHcaptcha(this.captchaWidgetId);
        this.enviando = false;
        btn.disabled = false;
        err.textContent = "No se pudo enviar. Resuelve el captcha de nuevo e intenta otra vez.";
        err.hidden = false;
      }
    }
  }

  capturarAtribucion();
  customElements.define("prometio-formulario", PrometioFormulario);
})();
