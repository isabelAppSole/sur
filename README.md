# Soledad ❣ · IA para Discord

Prueba `/ia pregunta:¿Cómo uso /welcomeset?` y luego `/ia pregunta:¿Qué permisos necesito?`. Soledad toma las opciones y los permisos del propio bot y conserva el tema de la conversación. `/ai` es un alias.

## Conversar

| Quiero | Qué escribir o seleccionar |
| --- | --- |
| Preguntar sin compartir el resultado en el canal | `/ia pregunta:Explícame las promesas de JavaScript privado:true modo:Estudio` |
| Revisar código o una captura | `/ia` → **Programación** → **archivo** y una pregunta concreta |
| Obtener fragmentos de un archivo sin enviarlo al modelo | `/ia` → **Local** → **archivo** de texto → escribe «resume» o «busca usuario» |
| Consultar una fuente | Selecciona **Investigar en Wikipedia con fuentes** y escribe el tema |
| Analizar una postura | Selecciona **Análisis profundo** y pide una comparación u objeciones |
| Empezar de nuevo | Usa **Olvidar chat**, escribe «olvida la conversación» o marca **nuevo** en la siguiente pregunta |
| Hablar por mención | `@Soledad tira 2d6`, `@Soledad ¿cuántos miembros hay?` o `@Soledad ia explica un eclipse` |
| Crear una tarjeta de cita | `@Soledad frase Tu texto` |

En **Automático**, Soledad intenta resolver localmente saludos, operaciones, instrucciones del bot, preguntas aprendidas y búsquedas en su biblioteca. Si necesita generar texto usa Groq cuando está habilitado. **Programación**, **Estudio**, **Análisis profundo** y **Escritura creativa** orientan las respuestas del modelo. Wikipedia trae extractos con enlaces sin pasar por Groq. En una mención fuera del canal de conversación, escribe `@Soledad ia` seguido de tu pregunta para solicitar el modo automático. Las demás menciones usan el modo local.

Los botones de la última respuesta permiten ampliar, pedir otro ejemplo o resumir las respuestas generadas sin archivos. El botón **Ver permisos** consulta los requisitos predeterminados de un comando. Solo quien preguntó puede usar los controles. Para conservar el formato, las respuestas de más de 2000 caracteres se entregan completas como archivo Markdown.

## Administrar un servidor

Estos dos comandos requieren **Administrar servidor**. Se registran al arrancar y cuando el bot entra en un servidor.

- `/aqui` activa la conversación sin mención en el canal actual. Elige **canal** para usar otro. Solo puede haber uno por servidor. Empieza en modo local. Si eliges **Automático**, el bot avisa en el canal antes de activarlo. Los mensajes que atienda podrán enviarse a Groq. Se ignoran los adjuntos espontáneos del canal.
- `/aqui accion:estado` muestra el canal. Con **pausar**, **reanudar** y **eliminar** controlas la escucha sin deshabilitar el comando `/ia`.
- `/memoria ensenar pregunta:¿Cuándo es el torneo? respuesta:Cada sábado a las cinco.` añade una respuesta pública. Repite la misma pregunta para actualizarla. La búsqueda tolera tildes y pequeños errores. Si hay varias preguntas parecidas, elige una por número.
- `/memoria lista` admite paginación. `/memoria quitar` borra una sola pregunta. `/memoria estado` muestra el almacenamiento, la cantidad de respuestas y las estadísticas públicas de la sesión.
- `/memoria pausar` suspende el uso de las respuestas enseñadas y el contexto temporal. `/memoria reanudar` los habilita. `/memoria borrar confirmar:BORRAR` borra las lecciones y el contexto del servidor. Mantiene el canal configurado.
- Prueba «¿Qué comandos son los más consultados?». Los recuentos agregados de consultas públicas se reinician al arrancar. Los comandos de moderación se explican sin aplicar sanciones desde el chat.

## Instalación

1. Usa Node.js 22.12 o posterior. Instala las dependencias con `npm ci`. Ejecuta `npm test` antes de desplegar.
2. Configura las variables en el alojamiento o copia `.env.example` a `.env` solo en tu entorno local. Establece `DISCORD_TOKEN` y `CLIENT_ID`. El resto del bot usa `DATABASE_URL` para PostgreSQL, incluidas las funciones de economía y moderación. Usa un volumen persistente si guardas datos en disco.
3. En la aplicación de Discord activa los intents de contenido de mensajes, miembros y presencias usados por el bot. Invítalo con los ámbitos `bot` y `applications.commands`. Permite ver el canal, enviar mensajes y adjuntar archivos.
4. Inicia o reinicia el proceso con `npm start`. Prueba primero `/ia pregunta:calcula (3+5)*2 modo:Local`. Activa `/aqui` en un canal de pruebas si quieres conversación sin comandos.

| Variable opcional | Efecto |
| --- | --- |
| `GROQ_API_KEY` | Habilita la generación con Groq. Sin clave, el chat conserva las herramientas locales. |
| `GROQ_MODEL` | Modelo de texto. Valor inicial `openai/gpt-oss-120b`. |
| `GROQ_VISION_MODEL` | Modelo para imágenes. Valor inicial `qwen/qwen3.8-27b`. Requiere acceso en tu cuenta de Groq. |
| `IA_LOCAL_ONLY=true` | Deshabilita Groq en el cliente compartido y Wikipedia en el chat. Otros comandos independientes como `/buscar` pueden seguir usando Internet. |
| `IA_LIBRARY_PATH` | Archivo JSONL de conocimiento público para todos los servidores. Carga hasta 10 000 entradas y busca por título. Reinicia para recargarlo. |
| `IA_DATA_DIR` | Carpeta de archivos por servidor si no existe `DATABASE_URL`. Por defecto `data/ia/`. Usa una sola instancia en este modo. |

Cada línea de la biblioteca usa este formato. El campo `source` es opcional.

```json
{"title":"Taller de robótica","text":"El taller se reúne en el aula azul los jueves."}
```

## Datos y límites

- **Privado** controla quién ve la respuesta en Discord. **Local** controla el envío al modelo. Combínalos para trabajar con texto de forma privada sin Groq. El bot sigue usando Discord para recibir y entregar los mensajes y descargar los adjuntos.
- El contexto se guarda en RAM por servidor, canal, usuario y visibilidad. El modo local tiene su propia sesión. Se conservan hasta seis intercambios abreviados del modelo durante 30 minutos de inactividad. Se borran al reiniciar. Olvidar el chat no elimina mensajes ya publicados.
- La memoria persistente contiene el canal elegido y hasta 500 preguntas y respuestas enseñadas por servidor. Se usa la tabla `soledad_ia` de PostgreSQL o, en ausencia de conexión configurada, archivos locales. Las lecciones se consultan localmente. El bot no entrena un modelo con los mensajes.
- Se aceptan PNG, JPEG y WebP de hasta 2 MiB y archivos de texto UTF-8 de hasta 24 000 bytes. Al consultar con Groq, la pregunta, el historial reciente del modelo y el adjunto actual se envían al proveedor. Los adjuntos no se guardan en la memoria de conversación. Oculta credenciales y datos personales antes de enviar documentos o capturas.
- Se permiten 12 consultas por minuto por persona y 35 llamadas de chat a Groq por minuto por servidor. Los otros comandos del bot mantienen sus límites propios.
