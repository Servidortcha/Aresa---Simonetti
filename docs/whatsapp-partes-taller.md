# Partes diarios del Taller + WhatsApp (Cloud API)

Los encargados le escriben **al número de WhatsApp de la empresa** (texto o audio).
El sistema guarda esos mensajes, transcribe los audios con IA y arma el **parte diario
del taller** como borrador. Una persona lo revisa y recién ahí lo guarda.

No hace falta grupo de WhatsApp ni API no oficial: es la **Cloud API oficial de Meta**.

## 1. Base de datos

Supabase → SQL Editor → pegar y ejecutar `supabase/migrations/0047_partes_taller_whatsapp.sql`.

Crea `partes_taller`, `whatsapp_mensajes` y el bucket privado `whatsapp-media`.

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

## 4. Uso diario

1. Los encargados mandan al número de la empresa lo que se hizo, por texto o audio.
2. En el ERP, menú **Producción → Partes de Taller**.
3. Elegís la fecha y tocás **Armar parte con IA**.
4. Se abre el borrador con tareas, novedades y personal/horas. Lo corregís.
5. **Guardar parte**. Los mensajes usados quedan marcados para no compilarlos dos veces.

La carga manual (**Nuevo parte**) funciona siempre, aunque WhatsApp o la IA fallen.

## 5. Costos y límites

- Los mensajes que **inicia el usuario** (el encargado escribe primero) entran como
  conversación de servicio; Meta no las cobra. Lo que se cobra son las plantillas
  que inicia la empresa. Revisá la tabla vigente de precios de Meta antes de activar
  respuestas automáticas.
- El webhook guarda audios y fotos en Supabase Storage (bucket privado).
- La transcripción de audios usa Gemini: si está saturada, el mensaje queda guardado
  igual, solo sin transcripción.
