Plan: MCP Server para facturas recibidas del SRI (Ecuador)

 Contexto

 La extensión easy-sri-wxt descarga comprobantes del SRI usando el navegador real del usuario: login y búsqueda en una pestaña visible (entrypoints/content.ts), y descarga de cada PDF/XML vía fetch reutilizando las cookies de esa
 pestaña (entrypoints/background.ts).

 El objetivo es exponer esa capacidad como un MCP server standalone en TypeScript, sin la extensión ni el navegador del usuario, con dos tools:
 1. una que recibe credenciales + año/mes/día (mes y día opcionales = "todos") y devuelve el listado de comprobantes recibidos con su clave de acceso;
 2. otra que, dada una clave de acceso, devuelve el documento.

 Decisión de arquitectura (Opción C — híbrida)

 Se evaluaron tres caminos; se eligió el tercero por ser el único que respeta la restricción dura del usuario (no persistir ni cachear documentos, ni en disco ni en memoria) sin caer en un buscador que el portal no ofrece.

 Hechos verificados que la sustentan:
 - El portal de recibidos tiene un link "Descargar reporte" que baja un TXT tab-separado ya con la claveAcceso de 49 dígitos por fila (más comprobante, serie, fechaAutorización, fechaEmisión, montos). Confirmado en content.ts:493 y
 utils/txtParser.ts:7-36. → la tool 1 NO necesita recorrer la tabla ni descargar documentos para listar.
 - El buscador del portal de recibidos NO permite filtrar por clave de acceso, solo por rango de fechas + tipo de comprobante (content.ts:381-437). → la tool 2 no puede "buscar por clave" en el portal.
 - Existe un web service público del SRI, AutorizacionComprobantesOffline, operación autorizacionComprobante(claveAccesoComprobante), que devuelve el comprobante autorizado (el XML) sin login y sin navegador. Confirmado contra el WSDL
 real. → la tool 2 es stateless pura.

 Decisión de formato: la tool 2 devuelve solo el XML autorizado (que en Ecuador es el comprobante tributario legalmente válido; el PDF/RIDE es solo una representación imprimible y queda fuera de alcance).

 Las 2 tools

 Tool 1 — list_received_documents

 Input:
 {
   ruc: string;
   username: string;
   password: string;
   year: number;          // requerido
   month?: number;         // 1-12; si falta = todo el año
   day?: number;            // 1-31; si falta = todo el mes (o año)
 }
 Hace:
 1. Resuelve los meses a consultar a partir de year/month (sri/dateRange.ts). El portal solo permite un mes por consulta (Periodo emisión = Año + Mes + Día, confirmado por el usuario con captura). Por lo tanto: si viene month, es 1
 consulta; si NO viene month (año completo), itera mes a mes (hasta 12 consultas) y une resultados. day opcional acota dentro del mes.
 2. Lanza Playwright headless y hace login una sola vez (puerto de content.ts:295-377, usando page.fill/page.click). Si detecta captcha (selector actual [id*="captcha"], img[src*="captcha"]), aborta con error CAPTCHA_DETECTED — no se
 intenta resolver.
 3. Por cada mes a consultar: llena el formulario de búsqueda de recibidos por período (puerto de content.ts:381-437), hace click en el link "Descargar reporte" (texto Descargar reporte, content.ts:493), captura el TXT y lo parsea
 (puerto de utils/txtParser.ts).
 4. Cierra el browser. No deja sesión viva, no escribe nada a disco.
 5. Devuelve el listado unificado: { claveAcceso, comprobante, serie, fechaAutorizacion, fechaEmision, valorSinImpuestos, iva, importeTotal }[].

 Notas:
 - La tool 1 SÍ necesita login headless porque el listado de comprobantes recibidos es privado del contribuyente — no hay web service público para listar, solo el portal autenticado.
 - El portal también ofrece búsqueda por clave de acceso (radio "Clave de acceso / Nro. autorización"), pero la tool 1 no lo usa: su trabajo es listar por período. Esa capacidad queda descartada para la tool 2 por decisión de diseño
 (ver tool 2).

 Tool 2 — get_received_document_xml

 Input: { claveAcceso: string } (49 dígitos)
 Endpoint: https://cel.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline (producción; celcer.sri.gob.ec para certificación, configurable por env var).
 Hace: hace un POST SOAP a autorizacionComprobante(claveAccesoComprobante) y devuelve el XML autorizado (string + filename <claveAcceso>.xml). Sin login, sin Playwright, sin credenciales, sin estado compartido, sin tocar disco. Si la
 respuesta no está AUTORIZADO o no hay comprobante, devuelve un error claro con el estado/mensajes que reporte el web service (incluido el caso de retención vencida — no hay fallback al portal por decisión de diseño; el usuario
 re-corre la tool 1 si lo necesita).

 Las dos tools son independientes: la tool 2 no depende de que la tool 1 haya corrido en el mismo proceso.

 Forma del request SOAP (namespace a confirmar contra el WSDL en implementación):
 <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
     xmlns:ec="http://ec.gob.sri.ws.autorizacion">
   <soapenv:Body>
     <ec:autorizacionComprobante>
       <claveAccesoComprobante>{clave 49 dígitos}</claveAccesoComprobante>
     </ec:autorizacionComprobante>
   </soapenv:Body>
 </soapenv:Envelope>
 El XML del comprobante viene escapado dentro de <comprobante> en la respuesta → hay que des-escapar las entidades para devolver el XML real.

 Estructura del repo nuevo

 sri-mcp/
   package.json            # deps abajo; scripts con "bun run"
   bun.lockb               # lockfile de Bun
   tsconfig.json
   src/
     index.ts              # bootstrap del server MCP (stdio transport)
     mcpServer.ts           # registro de las 2 tools
     sri/
       login.ts             # puerto de content.ts:295-377 a Playwright
       search.ts             # puerto de content.ts:381-437 (búsqueda por fecha)
       report.ts             # click "Descargar reporte" + captura del TXT
       reportParser.ts        # puerto de utils/txtParser.ts (TXT tab-separado -> registros)
       dateRange.ts            # year/month/day -> rango(s) de fechas (chunking mensual si aplica)
       authorizationWs.ts       # cliente del web service público autorizacionComprobante
     tools/
        listReceivedDocuments.ts
        getReceivedDocumentXml.ts
      types.ts               # SriCredentials, SearchPeriod, DocumentRecord

 No hay carpeta data/ ni caché: nada se persiste.

 Reúso desde la extensión

 Se portan (no se importan, es otro proyecto) tres piezas ya probadas:
 - Selectores y secuencia de login: entrypoints/content.ts:295-377.
     │                                                                                                                                                                                                                                    │
     │ Se portan (no se importan, es otro proyecto) tres piezas ya probadas:                                                                                                                                                              │
     │ - Selectores y secuencia de login: entrypoints/content.ts:295-377.                                                                                                                                                                 │
     │ - Selectores y secuencia de búsqueda por fecha: entrypoints/content.ts:381-437.                                                                                                                                                    │
     │ - Parser del reporte TXT: utils/txtParser.ts (columnas: comprobante, serie, claveAcceso[49], fechaAutorizacion, fechaEmision, valorSinImpuestos, iva, importeTotal).                                                               │
     │                                                                                                                                                                                                                                    │
     │ Manejo de credenciales                                                                                                                                                                                                             │
     │                                                                                                                                                                                                                                    │
     │ A diferencia de la extensión (que cifra credenciales con AES-GCM en utils/crypto.ts y las persiste en chrome.storage), este MCP es stateless respecto a credenciales: se reciben en cada llamada a list_received_documents, no se  │
     │ persisten y no se loguean (cuidar logs/errores/stack traces).                                                                                                                                                                      │
     │                                                                                                                                                                                                                                    │
     │ Runtime y dependencias                                                                                                                                                                                                             │
     │                                                                                                                                                                                                                                    │
     │ Runtime + package manager: Bun. Corre TypeScript nativo (no hace falta tsx/ts-node), trae test runner y bundler propios. Scripts en package.json con bun run. Lockfile bun.lockb.                                                  │
     │                                                                                                                                                                                                                                    │
     │ Dependencias:                                                                                                                                                                                                                      │
     │ - @modelcontextprotocol/sdk — server MCP + transporte stdio                                                                                                                                                                        │
     │ - playwright (chromium headless) — solo para la tool 1                                                                                                                                                                             │
     │ - zod — validación de inputs de las tools                                                                                                                                                                                          │
     │ - fast-xml-parser (o similar) — leer la respuesta SOAP del web service en la tool 2                                                                                                                                                │
     │ - typescript (solo para tipos/tsc --noEmit de chequeo; Bun ejecuta el TS directo)                                                                                                                                                  │
     │                                                                                                                                                                                                                                    │
     │ Nota a validar: Playwright corre bajo Bun, pero la instalación de browsers (bunx playwright install chromium) y algún edge case del driver conviene verificarlos temprano; si apareciera fricción, el fallback es ejecutar solo    │
     │ ese módulo con Node.                                                                                                                                                                                                               │
     │                                                                                                                                                                                                                                    │
     │ Riesgos a validar en implementación (no asumidos como verificados)                                                                                                                                                                 │
     │                                                                                                                                                                                                                                    │
     │ - Disparo del reporte: confirmar que el click en "Descargar reporte" produce una descarga capturable por Playwright (interceptar el evento download del context) y no abre una pestaña/visor — ajustar según el comportamiento     │
     │ real.                                                                                                                                                                                                                              │
     │ - Namespace y forma del web service: confirmar el targetNamespace real del WSDL (...?wsdl), el SOAPAction, y la forma exacta de la respuesta (autorizaciones[].comprobante, XML escapado vs CDATA) y el estado esperado.           │
     │ - Retención del web service: confirmar hasta qué antigüedad de comprobantes responde el web service público. Si no responde docs viejos, la tool 2 devuelve error (decidido: sin fallback al portal).                              │
     │                                                                                                                                                                                                                                    │
     │ Confirmado (ya no es riesgo)                                                                                                                                                                                                       │
     │                                                                                                                                                                                                                                    │
     │ - El portal de recibidos limita cada consulta a un mes (Año+Mes+Día) → la tool 1 itera mes a mes para un año. Confirmado por el usuario (captura).                                                                                 │
     │ - El reporte TXT existe para recibidos y trae claveAcceso de 49 dígitos (content.ts:493, utils/txtParser.ts:7-36).                                                                                                                 │
     │                                                                                                                                                                                                                                    │
     │ Verificación                                                                                                                                                                                                                       │
     │                                                                                                                                                                                                                                    │
     │ Manual (no hay test suite automatizable contra el SRI real sin credenciales):                                                                                                                                                      │
     │ 1. Levantar el server (bun run src/index.ts), conectar con @modelcontextprotocol/inspector o un cliente MCP real.                                                                                                                  │
      │ 2. Llamar list_received_documents con credenciales/año de prueba → confirmar que devuelve filas con claveAcceso de 49 dígitos.                                                                                                     │
      │ 3. Tomar una clave del paso 2 y llamar get_received_document_xml → confirmar que el XML devuelto es un comprobante válido y AUTORIZADO.                                                                                            │
     │ 4. Probar el caso captcha (debe abortar con CAPTCHA_DETECTED) y una clave inválida en la tool 2 (debe devolver error con el estado del web service).       