# Partes diarios del Taller + WhatsApp (Cloud API)

Los encargados le escriben **al número de WhatsApp de la empresa** (texto o audio).
El sistema guarda esos mensajes, transcribe los audios con IA y arma el **parte diario
del taller** como borrador. Una persona lo revisa y recién ahí lo guarda.

No hace falta grupo de WhatsApp ni API no oficial: es la **Cloud API oficial de Meta**.

## 1. Base de datos

Supabase → SQL Editor → pegar y ejecutar, en este orden:

1. `supabase/migrations/0047_partes_taller_whatsapp.sql`
2. `supabase/migrations/0048_whatsapp_eventos.sql` (bitácora técnica del webhook)

Crea `partes_taller`, `whatsapp_mensajes`, `whatsapp_eventos` y el bucket privado `whatsapp-media`.

## 2. Variables de entorno (Vercel → Settings → Environment Variables)

| Variable | De dónde sale |
| --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → `service_role` (secreta, solo servidor) |
| `WHATSAPP_TOKEN` | Token permanente de la app de Meta (paso 3.4) |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta → WhatsApp → API Setup → *Phone number ID* |
| `WHATSAPP_VERIFY_TOKEN` | La inventás vos, ej. `simonetti-partes-2026` |
| `WHATSAPP_APP_SECRET` | Meta → App settings → Basic → *App secret* |
| `WHATSAPP_RESPONDER` | Opcional. `true` para contestar "Recibido 👍" a cada mensaje |
| `META_GRAPH_VERSION` | Opcional. Por defecto `v24.0` |

`GEMINI_API_KEY` ya está configurada: se usa para transcribir audios y armar el parte.

Después de cargar las variables, **redeploy**.

## 3. Configuración en Meta for Developers

1. Entrá a <https://developers.facebook.com/apps> → **Create app** → tipo **Business**.
2. Agregá el producto **WhatsApp**. En **API Setup** vas a ver el *Phone number ID*
   y un número de prueba con el que podés probar sin gastar.
3. **Probar**: en *API Setup → To* agregá tu propio celular como destinatario de prueba
   y mandale un WhatsApp al número de prueba.
4. **Token permanente**: en *Business Settings → Users → System Users* creá un usuario
   de sistema, asignale la cuenta de WhatsApp y generá un token con el permiso
   `whatsapp_business_messaging`. Ese token es `WHATSAPP_TOKEN`.
5. **Webhook**: en *WhatsApp → Configuration → Webhook*:
   - **Callback URL**: `https://inventario-erp-eight.vercel.app/api/whatsapp/webhook`
   - **Verify token**: el mismo valor de `WHATSAPP_VERIFY_TOKEN`
   - Guardar y verificar (Meta hace un GET; tiene que responder 200).
   - En **Webhook fields**, suscribite a **`messages`**.
6. Para salir a producción, verificá el negocio en Meta y cambiá la app a modo *Live*.

7. **Suscribir la app a la cuenta de WhatsApp Business (paso clave).**
   Configurar el webhook **no alcanza**: la cuenta de WhatsApp Business tiene que
   quedar suscripta a la app. Sin esto, el botón *Probar* funciona pero **los
   mensajes reales no llegan**.
   - Abrí <https://developers.facebook.com/tools/explorer/>.
   - Elegí la app, pegá el token permanente y usá la ruta
     `{WHATSAPP_BUSINESS_ACCOUNT_ID}/subscribed_apps` (en nuestro caso,
     `2419447275460739/subscribed_apps`).
   - Con **GET** se listan las apps suscriptas. Si solo aparece
     `WA DevX Webhook Events 1P App` (la app interna de Meta para las pruebas),
     falta la nuestra.
   - Con **POST** a esa misma ruta se suscribe la app: responde `{"success": true}`.
   - Repetí el **GET** para confirmar que ahora figuran las dos.

## 4. Uso diario

1. Los encargados mandan al número de la empresa lo que se hizo, por texto o audio.
2. En el ERP, menú **Producción → Partes de Taller**.
3. Elegís la fecha y tocás **Armar parte con IA**.
4. Se abre el borrador con tareas, novedades y personal/horas. Lo corregís.
5. **Guardar parte**. Los mensajes usados quedan marcados para no compilarlos dos veces.

La carga manual (**Nuevo parte**) funciona siempre, aunque WhatsApp o la IA fallen.

### Partes de otros frentes (sucursales), con fotos

En **Producción → Partes diarios** hay un botón **Importar WhatsApp** (admin/subadmin):

1. Elegís la **fecha** y el **frente** al que pertenece el parte.
2. Marcás los mensajes de ese encargado (vienen con nombre, hora, texto o audio
   transcrito y las fotos que mandó).
3. **Armar parte con IA** precarga el formulario de siempre: tareas, novedades,
   horas por persona y **las fotos como adjuntos del parte**.
4. Revisás y guardás. Los adjuntos se copian al bucket `partes-diarios`, así se
   ven en el historial y salen en la impresión como cualquier otro parte.

La ruta es `POST /api/ai/parte-frente` con `{ fecha, frente_id, mensajes: [ids] }`.

## 5. Costos y límites

- Los mensajes que **inicia el usuario** (el encargado escribe primero) entran como
  conversación de servicio; Meta no las cobra. Lo que se cobra son las plantillas
  que inicia la empresa. Revisá la tabla vigente de precios de Meta antes de activar
  respuestas automáticas.
- El webhook guarda audios y fotos en Supabase Storage (bucket privado).
- La transcripción de audios usa Gemini: si está saturada, el mensaje queda guardado
  igual, solo sin transcripción.

## 6. Diagnóstico

El webhook deja una **bitácora propia** en la tabla `whatsapp_eventos`
(tipo, resumen y detalle), así no hace falta depender de los logs de Vercel.

| Síntoma | Causa y solución |
| --- | --- |
| La verificación del webhook falla en Meta | `WHATSAPP_VERIFY_TOKEN` no coincide o falta redeploy. Probar a mano: `.../api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=TOKEN&hub.challenge=123` tiene que devolver `123`. |
| `firma_invalida` en la bitácora | `WHATSAPP_APP_SECRET` no coincide con el de *Configuración de la app → Básica*. |
| El botón *Probar* llega pero los mensajes reales no | Falta suscribir la app a la WABA: paso 3.7 (`subscribed_apps`). |
| La app está *sin publicar* | Solo llegan webhooks de prueba. Hay que publicarla en **Publicar**. |
| Pide URL de política de privacidad | Ya existe una página pública: `https://inventario-erp-eight.vercel.app/privacidad`. |
| `Falta SUPABASE_SERVICE_ROLE_KEY` | Cargar la clave `sb_secret_...` de Supabase en Vercel y redeploy. |
| `relation "whatsapp_mensajes" does not exist` | Falta ejecutar la migración `0047`. |
| Llega el texto pero el audio no tiene transcripción | Revisar `WHATSAPP_TOKEN` (descarga de medios) y `GEMINI_API_KEY`. El mensaje queda guardado igual. |

La bitácora se puede vaciar desde Supabase cuando crece demasiado; solo admin/subadmin
pueden leerla y borrarla.
