# Guía de uso (web)

La interfaz está guiada en dos pasos para que el recorrido sea claro desde el primer acceso.

## 1. Ingreso (`/login`)

- **Opción rápida:** botón **“Entrar con cuenta demo”** (usa `demo@healthagent.com` / `Demo1234!`).
- **Opción registro:** nombre completo, email y contraseña. Se crea un usuario con rol `usuario`.
- El token JWT y los datos básicos del usuario se guardan en `localStorage` del navegador.

Cuentas demo creadas al arrancar la API:

| Rol | Email | Contraseña |
| --- | --- | --- |
| `usuario` | `demo@healthagent.com` | `Demo1234!` |
| `admin` | `admin@healthagent.com` | `Demo1234!` |

## 2. Inicio (`/dashboard`)

Muestra el flujo guiado **Paso 1 / Paso 2** y, cuando ya hay registros:

- **Tendencia (7 días)**: cantidad de check-ins, intensidad promedio, máximo/mínimo y síntomas frecuentes.
- **Estado del agente**: disponibilidad del mini-LLM.
- Listado de check-ins recientes y acceso directo a **Hacer mi primer check-in**.

## 3. Check-in (`/checkin`) — Paso 1

Campos principales: síntoma principal, intensidad (0–10), duración, síntomas asociados, calidad del sueño, ánimo y notas de contexto.

- Al guardar, el agente evalúa **señales de alarma** (por ejemplo dolor en el pecho, dificultad para respirar, desmayo, confusión súbita) o intensidad 9–10 y muestra una advertencia de atención médica inmediata si aplica.
- Después de guardar, ofrece pasar directamente al resumen de consulta.
- En la misma pantalla se puede **subir un PDF** (máx. 5 MB, hasta 10 páginas) y consultar el **texto extraído** de los documentos ya cargados.

## 4. Resumen consulta (`/consulta`) — Paso 2

- Elige el periodo (días) y pulsa **Generar nuevo resumen**.
- El agente reúne los check-ins del periodo y genera un texto orientativo para llevar a la cita médica.
- **Historial de resúmenes**: cada resumen queda guardado; el botón **Ver** abre el texto completo.

## 5. Probar modelo (`/chat`)

Chat conectado al **mini-LLM entrenado desde cero** (`/api/llm/status` y `/api/llm/generate`).

- Muestra si los pesos están cargados y sugerencias iniciales (organizar síntomas, qué anotar en un check-in, preparar resumen, señales de alarma).
- Las respuestas son breves, del dominio de la app y pasan por guardrails de entrada y salida.
- **Gemini no responde aquí**: solo se usa opcionalmente para generar datos de entrenamiento.

## Reglas de seguridad

- No se registran datos clínicos reales: usa únicamente datos de demostración.
- El asistente **no diagnostica ni receta**; ante señales de alarma indica buscar atención médica inmediata.
- Cada usuario ve exclusivamente sus propios check-ins, resúmenes y documentos.
