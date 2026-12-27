# Soledad Nexus · IA para Discord

Prueba `/ia pregunta:¿Cómo uso /welcomeset?` y luego `/ia pregunta:¿Qué permisos necesito?`. Soledad toma las opciones y los permisos del propio bot y conserva el tema de la conversación. `/ai` es un alias.

## Primeros pasos con Nexus

Abre `/nexus inicio` en un servidor. Las respuestas de este comando son privadas en Discord. En `/nexus estado` puedes consultar la insignia que devuelve Discord, los accesos solicitados al conectarse, el almacenamiento y las funciones habilitadas.

| Objetivo | En Discord |
| --- | --- |
| Activar mi perfil en este servidor | `/nexus perfil aceptar:true apodo:Luna tono:tutora extension:breve` |
| Dejar una corrección personal | Pulsa **Corregir** en la última respuesta o usa `/nexus corregir pregunta:¿Cuándo ensayamos? respuesta:Cada martes.` |
| Probarla en privado | `/ia pregunta:¿Cuándo ensayamos? privado:true` |
| Revisar, exportar o eliminar | `/nexus datos`, `/nexus quitar pregunta:¿Cuándo ensayamos?` o `/nexus olvidar confirmar:true` |
| Consultar el tratamiento de los datos | `/nexus privacidad` |

El perfil está desactivado hasta que aceptes. Tu tono y la extensión se aplican a tus conversaciones. El apodo guardado y las correcciones se usan solo en respuestas privadas. **Útil** registra una valoración. **Más breve** y **Más detalle** cambian la extensión preferida de las próximas respuestas del modelo. Puedes elegir un tono cercano, directo, de tutora o ingenioso.

### Acciones con confirmación

Escribe una de estas peticiones en `/ia`, en modo Automático o Local, dentro del canal de texto que quieras modificar. También puedes mencionar a Soledad. Solo la última propuesta de cada persona en un servidor sigue vigente. Puedes cancelarla o confirmarla durante 60 segundos. El bot vuelve a comprobar los permisos de ambos al confirmar, incluso si pediste la vista previa en privado. **El cambio se aplica en el canal**.

| Petición | Permiso específico del usuario y el bot |
| --- | --- |
| `crea una encuesta ¿Cuándo jugamos? \| Hoy \| Mañana` | Enviar encuestas. Dura 24 horas y admite de 2 a 5 opciones. |
| `pon modo lento 15 segundos` | Gestionar canales. Se admite de 0 a 21600 segundos. |
| `cambia el tema del canal a Club de lectura` | Gestionar canales |
| `fija mensaje 123456789012345678` | Fijar mensajes y leer el historial. Sustituye el número por un ID del canal. |

El intérprete usa reglas para estas cuatro acciones. Las respuestas del modelo, los archivos y la voz quedan fuera de la ejecución. Se admiten seis propuestas por minuto por usuario.

### Voz

- **Escuchar** o `/nexus leer texto:Hola, soy Soledad` genera un WAV privado con la voz sintética de Astra Mini. Lee hasta 700 caracteres en el servidor del bot. Omite enlaces y bloques de código.
- `/nexus audio` con una nota de hasta 6 MiB y 90 segundos y `aceptar:true` devuelve una respuesta privada en texto y audio. Se admiten OGG, WAV, MP3, M4A, WebM, FLAC y MP4. FFmpeg extrae el audio en memoria antes de enviarlo a Groq.
- Para `/nexus hablar aceptar:true` entra en un canal de voz normal donde tú y el bot puedan ver el canal, conectarse y hablar. Espera «Habla ahora». Se procesa un turno de tu cuenta de hasta 20 segundos. **Los presentes oirán la respuesta**. Soledad se desconecta al terminar. Usa `/nexus detener` para cancelar.
- Cada nota o turno requiere aceptación y transcripción por Groq. Hay un máximo de 12 solicitudes de transcripción por minuto por servidor. Nexus no guarda grabaciones en su base de datos. El texto de la conversación por voz usa una sesión temporal separada. Los mensajes y archivos entregados a Discord siguen sujetos a su propia conservación.

### Configuración del servidor

Estas opciones requieren **Administrar servidor**. Los valores iniciales son tono cercano, extensión normal, acciones y voz permitidas y acceso a Groq si el alojamiento lo habilita. Las alertas están desactivadas.

- `/nexus configurar tono:directa extension:breve acciones:true voz:true nube:false` ajusta los valores. Cambiarlos reinicia los chats temporales. El interruptor de nube controla Groq en el chat y la voz de Nexus. Wikipedia sigue disponible bajo petición. Los comandos independientes de traducción, entretenimiento y moderación tienen su propia lógica.
- `/nexus panel` abre estos controles en el navegador. El enlace privado sirve una vez durante dos minutos. La sesión dura 15 minutos. Se vuelve a comprobar tu permiso en Discord al consultar o guardar. El panel muestra estadísticas agregadas y ajustes del servidor, sin conversaciones ni perfiles.
- `/nexus seguridad accion:activar canal:#alertas` requiere acceso al contenido de mensajes y un canal de texto oculto para `@everyone` donde el bot pueda escribir. Revisa también los permisos de los demás roles. Las reglas locales detectan indicios de estafa, hostigamiento dirigido, ráfagas y repeticiones entre cuentas. El aviso incluye el motivo, autor, canal y enlace. Revisa el contexto antes de actuar. Las alertas de Nexus no sancionan. Las reglas existentes de AutoMod funcionan por separado. Para detener los avisos usa `/nexus seguridad accion:desactivar`.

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
3. Conserva la aplicación verificada y sus credenciales en el alojamiento. Revisa en el portal de Discord los accesos que requieren tus funciones. El arranque consulta los permisos de la aplicación para contenido de mensajes, miembros y presencias. Si falla la consulta, inicia con los accesos básicos. `/aqui` y las alertas necesitan contenido de mensajes. Las bienvenidas requieren eventos de miembros. Las invitaciones usan `bot` y `applications.commands` con permisos de chat. Concede los permisos adicionales solo en los canales que los necesiten.
4. Inicia o reinicia el proceso con `npm start`. Prueba `/nexus estado` y `/ia pregunta:calcula (3+5)*2 modo:Local`. Los comandos `/nexus`, `/memoria` y `/aqui` se registran por servidor al arrancar y al entrar en un nuevo servidor.
5. Para abrir el panel, expón el puerto HTTP del bot mediante un dominio HTTPS dedicado. Configura `NEXUS_PANEL_URL` con el origen público, por ejemplo `https://panel.example.org`. También se detectan `RAILWAY_PUBLIC_DOMAIN` y `RENDER_EXTERNAL_URL`. Sin dominio el panel queda apagado y se puede administrar desde Discord. Para desarrollo local se admite `http://127.0.0.1:3000`. Usa una sola instancia para que los accesos temporales y los turnos de voz lleguen al mismo proceso.

| Variable opcional | Efecto |
| --- | --- |
| `GROQ_API_KEY` | Habilita la generación con Groq. Sin clave, el chat conserva las herramientas locales. |
| `GROQ_MODEL` | Modelo de texto. Valor inicial `openai/gpt-oss-120b`. |
| `GROQ_VISION_MODEL` | Modelo para imágenes. Valor inicial `qwen/qwen3.8-27b`. Requiere acceso en tu cuenta de Groq. |
| `GROQ_STT_MODEL` | Modelo de transcripción. Valor inicial `whisper-large-v3-turbo`. |
| `NEXUS_PANEL_URL` y `PORT` | Origen público y puerto de escucha del panel. Puerto predeterminado 3000. |
| `NEXUS_PRIVACY_URL` | Política de privacidad HTTPS si Discord no proporciona una URL para la app. |
| `NEXUS_DISABLE_INTENTS` | Excluye accesos opcionales al iniciar. Ejemplo `GuildPresences,GuildMembers,MessageContent`. |
| `IA_LOCAL_ONLY=true` | Deshabilita Groq en el cliente compartido y Wikipedia en el chat. Otros comandos independientes como `/buscar` pueden seguir usando Internet. |
| `IA_LIBRARY_PATH` | Archivo JSONL de conocimiento público para todos los servidores. Carga hasta 10 000 entradas y busca por título. Reinicia para recargarlo. |
| `IA_STORAGE` | `auto` elige el almacenamiento de Nexus al arrancar. `local` usa archivos para Nexus aunque haya `DATABASE_URL`. `postgres` con `DATABASE_URL` exige PostgreSQL. Esta opción es independiente de `IA_LOCAL_ONLY`. |
| `IA_DATA_DIR` | Directorio persistente de Nexus para archivos locales. Por defecto `data/ia/`. Usa una sola instancia en este modo. |

Cada línea de la biblioteca usa este formato. El campo `source` es opcional.

```json
{"title":"Taller de robótica","text":"El taller se reúne en el aula azul los jueves."}
```

## Comprobar el arranque en Bot-Hosting

1. Actualiza desde la rama `main` y usa Node.js 24 con instalación de dependencias habilitada. El archivo inicial es `index.js`. Si la instalación anterior quedó incompleta, usa `npm ci --include=optional` antes de `npm start`. El motor de imágenes se carga cuando se solicita una tarjeta.
2. Comprueba `/nexus estado`. Verás el almacén activo y si se ha configurado una clave. Una clave configurada puede haber caducado o carecer de acceso al modelo.
3. Prueba `/ia pregunta:2+2 modo:Local` y después `/ia pregunta:Explica cómo se forma un arcoíris modo:Estudio`. La primera respuesta debe indicar 4 y la segunda debe indicar Groq si la nube está habilitada y el proveedor responde.

Si PostgreSQL devuelve `42501`, comprueba la base y el rol seleccionados al copiar la conexión de Neon. Usa un rol autorizado para las tablas de Soledad. La inicialización de las tablas del bot se realiza en una transacción. En una base vacía que permite crear esquemas y mantiene la ruta predeterminada `"$user", public`, el bot puede crear el esquema del propio rol si no puede escribir en `public`. El arranque no concede permisos.

En `auto`, si PostgreSQL confirma que no hay tabla `soledad_ia` y deniega crearla, Nexus usa el disco y deja la marca `.memoria-local` en el directorio de datos. Conserva el directorio completo al actualizar. Si hay una tabla que no se puede leer o falla la conexión, el chat limita las respuestas a texto local sin memoria ni envíos a Groq. La economía y la moderación que usan PostgreSQL siguen necesitando acceso a sus tablas.

Cambiar de almacén no migra los datos. Antes de hacerlo, respalda los perfiles, lecciones y ajustes del servidor. Para volver a PostgreSQL después de usar disco, configura `IA_STORAGE=postgres` con una conexión válida una vez transferidos y revisados los datos.

## Datos y límites

- **Privado** controla quién ve la respuesta en Discord. **Local** controla el envío al modelo. Combínalos para trabajar con texto de forma privada sin Groq. El bot sigue usando Discord para recibir y entregar los mensajes y descargar los adjuntos.
- El contexto se guarda en RAM por servidor, canal, usuario y visibilidad. El modo local tiene su propia sesión. Se conservan hasta seis intercambios abreviados del modelo durante 30 minutos de inactividad. Se borran al reiniciar. Olvidar el chat no elimina mensajes ya publicados.
- La memoria persistente contiene el canal elegido y hasta 500 preguntas y respuestas enseñadas por servidor. Se usa la tabla `soledad_ia` de PostgreSQL o los archivos locales según el modo de almacenamiento. Las lecciones se consultan localmente. El bot no entrena un modelo con los mensajes.
- Los perfiles voluntarios se guardan por servidor y usuario hasta su eliminación. Incluyen la fecha de aceptación, preferencias, valoraciones y hasta 30 correcciones. `/memoria pausar` suspende el uso de perfiles. `/memoria borrar` conserva los perfiles personales. `/nexus olvidar confirmar:true` elimina tu perfil y contexto de Nexus de ese servidor, sin borrar mensajes de Discord ni respuestas compartidas.
- La configuración del servidor conserva el canal de alertas y las preferencias de Nexus. Los contadores de detección y huellas de mensajes para alertas son temporales y se limpian en memoria. El equipo del servidor gestiona la conservación de los avisos ya publicados en Discord.
- Se aceptan PNG, JPEG y WebP de hasta 2 MiB y archivos de texto UTF-8 de hasta 24 000 bytes. Al consultar con Groq, la pregunta, el historial reciente del modelo y el adjunto actual se envían al proveedor. Los adjuntos no se guardan en la memoria de conversación. Oculta credenciales y datos personales antes de enviar documentos o capturas.
- Se permiten 12 consultas por minuto por persona y 35 llamadas de chat a Groq por minuto por servidor. Los otros comandos del bot mantienen sus límites propios.

### Preguntar por alguien y aprender su nombre

En el canal de `/aqui` o mediante `/ia`, mantén el mismo usuario, canal, modo y privacidad durante la conversación.

- Prueba «oye qn es Sasha». Si falta la cuenta, menciona al miembro de Discord o indica su ID seguido de una descripción pública breve, por ejemplo «@usuario coordina torneos». Revisa la propuesta y responde «guardar» o «cancelar» en cinco minutos. Si ya aparece la cuenta, puedes responder «dato: coordina torneos».
- Cada persona puede publicar su propia ficha con su nombre de Discord. Para vincular otro apodo o editar la ficha de otra persona se requiere **Administrar servidor**. Una ficha confirmada queda visible para el servidor aunque se haya creado desde un chat privado. Evita información personal. Se admite una ficha por cuenta y hasta 500 por servidor.
- Soledad verifica la pertenencia al servidor antes de mostrar una ficha. Si el miembro sale, la ficha permanece almacenada y se oculta. Para retirarla di «borra mi ficha» o, con permisos, «borra la ficha de Sasha». La pausa y el borrado de `/memoria` también afectan a estas fichas.
- Si «Taylor» admite varias interpretaciones, contesta «la cantante» o «la de aquí». En Automático puedes pedir «buscar en Wikipedia» para ampliar una consulta pública. La búsqueda envía el nombre elegido a Wikipedia. Los ID y las fichas se resuelven localmente en el bot con verificación en Discord.
- Prueba «q es fotosintseis» y luego «dame un ejemplo». Los temas con ejemplos y las biografías están incluidos en el código. Guardar una ficha actualiza la memoria del servidor sin entrenar el modelo neuronal.

### Astra Mini local para todos

Extrae la carpeta privada `astra-local/` junto a `index.js` en Linux x86-64 con glibc 2.36 o superior. No subas el paquete a GitHub. La carpeta contiene la representación neuronal de la voz y permite reproducirla. Mantenla fuera de cualquier directorio web.

El inicio detecta el binario, recupera su permiso de ejecución y asigna `ASTRA_LOCAL_EXEC` en el proceso. La instalación también puede validarse con `sh scripts/install-astra.sh` después de extraer el ZIP, o pasando la ruta del ZIP como argumento en una instalación nueva. No se necesita un archivo .env de voz, Python, un equipo externo ni una clave de síntesis. Una ruta personalizada puede usarse si falta la carpeta integrada.

Reinicia Soledad y prueba `/nexus estado`, `/nexus leer` y Escuchar. Todos los usuarios con acceso a las funciones de voz habilitadas en su servidor usan la misma voz sintética. Se procesa una lectura a la vez en un hilo de CPU. Al terminar se libera el motor. Si falta la voz se muestra un error. La transcripción de entrada para notas y canales sigue usando Groq con consentimiento.

El paquete incluye ONNX Runtime 1.21, SentencePiece y cuatro grafos con pesos INT8 y operaciones de precisión mixta. El estado de la voz se calcula una vez con el codificador original y el modelo principal cuantizado. La instalación de producción prescinde del WAV y del codificador. No modifiques el orden de los tensores ni mezcles estados de otros modelos.

Para reconstruir los recursos, usa en un entorno de preparación con RAM suficiente `python3 scripts/prepare-astra.py archivo.zip original` y luego `python3 scripts/quantize-astra.py original preparado`. Para compilar el ejecutable consulta `scripts/build-astra.sh`. El diagnóstico `node scripts/measure-astra.cjs` lee una lista JSON de textos por la entrada estándar y carga el bot con el inicio de Discord simulado. No realiza una conexión real al servidor.
