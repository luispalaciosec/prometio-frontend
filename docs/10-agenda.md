# 10 · Mi día y agenda: actividades, calendario y alertas

> Revisado contra el código el 13/10/2026.

La agenda es todo lo que le dice a un vendedor **qué hacer y cuándo**: las actividades que programó o
reportó, el calendario del período, las oportunidades que se enfriaron, los cumpleaños de sus
contactos y, al entrar, **Mi día**: una sola cosa por hacer a la vez.

Todas estas pantallas son del área de Ventas (`administrativo` y `ventas`). Un vendedor ve lo suyo;
`administrativo` y supervisores ven al equipo.

| Pantalla | Ruta | Para qué |
|---|---|---|
| Mi día | `/` | Qué toca ahora, con quién y por qué; registrar cómo fue y dejar lista la tarea siguiente |
| Actividades | `/agenda/actividades` | A quién contactar y cuándo, y lo ya hecho |
| Calendario | `/agenda/calendario` | Actividades, cumpleaños y vencimientos por día, semana, mes o agenda |
| Timeline | `/agenda/timeline` | Feed de lo que pasó en el equipo |
| Alertas | `/alertas` | Oportunidades estancadas |
| Cumpleaños | `/cumpleanos` | Próximos cumpleaños de contactos |

## Actividades

Una actividad es un contacto comercial con un cliente: algo que se va a hacer (**programada**) o que ya
se hizo (**reportada**).

### Tipos

| Tipo | Sincroniza con Google Calendar |
|---|---|
| Llamada | No |
| WhatsApp | No |
| Visita | Sí |
| Videollamada | Sí, con link de Meet |
| Correo | No |
| Tarea interna | No |
| Atender lead | No |

**Atender lead** (`atender_lead`) la crea el sistema cuando entra un lead nuevo por el formulario: no se ofrece al
crear una actividad a mano y no se le puede cambiar el tipo. Se cierra sola cuando el responsable reporta una
actividad real con ese contacto, o al reportarla directamente. Ver [Reloj de respuesta a
leads](./07-bandeja-formulario.md#reloj-de-respuesta-a-leads).

El ícono y el color de cada tipo se definen en un único catálogo (`src/lib/actividad-visual.ts`).

### Validación

El backend exige:

- **Al menos uno de** contacto u oportunidad.
- **Al menos una de** fecha programada o fecha reportada.
- **Una respuesta o una nota si hay fecha reportada.** Una actividad hecha sin nada que contar no
  aporta al seguimiento; con la respuesta («Le interesa», «Pidió tiempo», «No contestó», «No le interesa») la nota es opcional.

El responsable es siempre quien la crea. Un vendedor solo puede registrar actividades sobre
oportunidades propias, y solo ve, edita o borra las suyas.

### Programar y reportar

Se hacen desde Mi día, la ficha de la oportunidad, Actividades y el Calendario.

| Acción | Qué guarda |
|---|---|
| **Programar** | Tipo y fecha programada |
| **Reportar** («Ya lo hice») | Fecha reportada, respuesta y, si se quiere, una nota. Se puede reportar una programada o registrar una directamente como hecha |

Reportar tiene efectos:

- Actualiza `oportunidad.fecha_ultima_actividad` (solo hacia adelante: una actividad reportada con fecha
  anterior no la hace retroceder). Esa fecha es la que miden las [alertas](#alertas) y el
  [dashboard](./06-dashboard.md).
- Registra `actividad_reportada` en el [Timeline](#timeline), solo la primera vez que pasa de no
  reportada a reportada.

Al borrar una actividad, la fecha de última actividad de la oportunidad se recalcula con las que quedan.

### Pantalla Actividades

**Por hacer** (`?tab=` ausente) agrupa lo pendiente en Atrasadas, Hoy y Próximas. Cada tarjeta dice qué hacer, con quién,
cuándo y para qué, con «Ya lo hice», «Cambiar fecha» (menos en un cliente nuevo), Llamar, WhatsApp y, en una videollamada con
enlace, «Unirse». Si es de otra persona, dice de quién es. Lo atrasado se cuenta por día de la empresa, igual que en Mi día: lo de
hoy sigue en «Hoy» con «Ya pasó la hora». El teléfono viene en
`GET /actividades` (`contacto_telefono`): no se pide un contacto por tarjeta.

**Hechas** (`?tab=hechas`; el antiguo `?tab=todas` sigue funcionando) lista lo que se hizo en el período, con la respuesta.
Arranca en el **mes actual**, con flechas y «Todos los meses», o un rango Desde / Hasta que se aplica con «Aplicar». El
backend también devuelve lo que estaba programado para ese período; la pantalla deja solo lo que se hizo en él, por el día
de la empresa. En el teléfono, parte de los filtros está en «Más filtros».

«Nueva actividad» abre `AgendarDialog`: contacto (o alguien nuevo), qué, día, hora y «¿Para qué?» (opcional). Día y hora son siempre los de
la empresa (`instanteEmpresa()` en `src/lib/regional.ts`) y viajan con su desfase.

### Google Calendar y Meet

Cada vendedor conecta **su propio** Google Calendar desde **Cuenta** (`/cuenta`). No hay una cuenta de
servicio de la empresa: el evento se crea en el calendario de quien es responsable de la actividad.

Cuando una actividad de tipo **visita** o **videollamada** tiene fecha programada y su responsable tiene
Calendar conectado:

- se crea un evento de 60 minutos en su calendario principal, titulado con el tipo de actividad;
- si es videollamada, Google genera un link de **Meet**, que queda guardado en la actividad;
- si después se cambia la fecha programada, se mueve el evento.

La sincronización es **best-effort**: si Google falla, la actividad se guarda igual y queda con el error
de sincronización visible. Desde la lista se puede reintentar con **Sincronizar**. Si el responsable no
conectó Calendar, no es un error: la actividad simplemente no se sincroniza.

Si no lo tiene conectado, `AgendarDialog` lo avisa solo al elegir visita o videollamada.

Detalle técnico del permiso en [Integraciones](./11-integraciones.md#google-calendar-y-meet).

## Calendario

`/agenda/calendario` junta en un mismo período tres tipos de evento:

| Evento | Origen | Fecha que usa |
|---|---|---|
| Actividad | Las actividades del usuario (mismo alcance y criterio de rango que Actividades) | La reportada si existe; si no, la programada |
| Cumpleaños | Contactos activos con fecha de nacimiento | El próximo cumpleaños (29 de febrero cae el 28 en años no bisiestos) |
| Vencimiento de cotización | Cotizaciones en estado `enviada` | `valido_hasta` |

Cuatro vistas: **Día**, **Semana**, **Mes** y **Agenda** (lista del mes). Vista y fecha van siempre en la dirección
(`?vista=semana&fecha=2026-03-25`), así un enlace compartido abre lo mismo otro día. En el teléfono abre en Día; en pantallas grandes, en Mes. Cada evento cae en el día de la
empresa y dice con quién es. Tocar un día del mes agenda ahí; uno que ya pasó solo se mira. En Día y Agenda cada actividad
tiene los mismos botones que en «Por hacer» y, si es de otra persona, dice de quién es.

En el calendario la ventana de cumpleaños es el propio rango visible, no los días de anticipación
configurados.

## Timeline

`/agenda/timeline` es el feed del equipo, los últimos 100 eventos, agrupados por día y filtrables por tipo
y por persona.

| Evento | Cuándo se registra |
|---|---|
| `actividad_reportada` | Una actividad pasa a reportada |
| `oportunidad_cierre_ganado` | Una oportunidad pasa a cierre ganado (incluida la que crea un contrato) |
| `oportunidad_cierre_perdido` | Una oportunidad pasa a cierre perdido |
| `cotizacion_aprobada` | Una cotización se marca aprobada |
| `lead_convertido` | Una conversación de la bandeja se convierte en contacto |
| `oportunidad_asignada_automatica` | Una conversión crea una oportunidad con asignación automática |
| `formulario_web_enviado` | Un contacto envía el formulario web. Se muestra «Entró por el formulario web» o, si ya existía, «Volvió a entrar por el formulario» |
| `lead_reasignado` | Un lead pendiente pasa a otra persona: a mano (supervisor o admin) o porque se desactivó a su responsable |

Los eventos que genera el sistema no tienen persona: `perfil_id` llega nulo y `perfil_nombre` como «Sistema». La ficha
de cada contacto muestra los suyos en el bloque **Recorrido** (`GET /timeline?entidad_id=<contacto_id>`).

**Montos.** Los eventos de cierre ganado y cotización aprobada llevan un monto. Un vendedor ve el feed
del equipo, pero el monto solo aparece en los eventos de sus propias oportunidades: el timeline no puede
mostrar un dato que el resto del sistema le restringe.

El mismo feed alimenta "Actividad reciente" del [Panel TV](./06-dashboard.md#panel-tv).

## Alertas

`/alertas` lista las oportunidades activas que llevan demasiado tiempo sin movimiento para su etapa.

```
horas sin movimiento = ahora − (fecha_ultima_actividad, o created_at si nunca tuvo actividad)
```

| Estado | Condición |
|---|---|
| `alerta` | horas ≥ umbral de la etapa |
| `escalada` | horas ≥ umbral × multiplicador de escalamiento |

El umbral es por etapa (`etapa_pipeline.umbral_alerta_horas`, editable en Configuración → Etapas). Una
etapa sin umbral nunca genera alertas. El multiplicador es `configuracion_general.multiplicador_escalamiento_supervisor`.

Lo que cuenta como movimiento es una **actividad reportada**, no un cambio de etapa ni una edición. Así
la alerta mide contacto real con el cliente.

## Cumpleaños

`/cumpleanos` lista los contactos activos cuyo próximo cumpleaños cae dentro de los días de anticipación
configurados (`configuracion_general.dias_anticipacion_cumpleanos`, 7 por defecto), ordenados por
cercanía, con la edad que cumplen. El "hoy" se calcula en la hora de la empresa, no en la del
servidor.

## Mi día {#mi-dia}

Es la pantalla de inicio para `administrativo` y `ventas` (`/`, `GET /mi-dia`). Siempre es de una sola persona, también para
administración; el día de otra se mira desde [Equipo hoy](./06-dashboard.md#equipo-hoy).

### Qué se ve

| Bloque | Contenido |
|---|---|
| **Ahora** | Una tarjeta con lo primero: qué hacer, con quién, por qué y «Falta: …» con los datos que pide la etapa |
| **Después** | Lo demás de hoy |
| **Mañana** (o «Lunes», un viernes) | Lo del próximo día de lunes a viernes |
| «Tienes N de antes» | Lo atrasado más de 14 días, que no va en la lista. «Repásalas» las muestra una por una |
| Tu meta y Tu semana | El avance en dinero y el de las [metas por semana](./06-dashboard.md#equipo-hoy), si tiene |
| Debajo | Cotizaciones por vencer y [sugerencias](#sugerencias) |

**El orden.** Clientes nuevos que ya esperaron de más, lo atrasado, clientes nuevos dentro del plazo, lo de hoy y, al final,
hasta tres ventas al día sin nada agendado (una cotización sin respuesta o sin próximo paso). Una venta sale una sola vez. Lo
decide el backend (`app/core/mi_dia.py`), sin IA.

La pantalla se pone al día sola cada minuto, sin cambiar la tarjeta mientras su tarea siga pendiente.

### Qué se puede hacer

- **Llamar** y **WhatsApp**, o **Agregar teléfono** si no lo tiene.
- **Ya lo hice** abre el registro.
- **Mañana** («Pasar al lunes», un viernes) la mueve al próximo día hábil a la misma hora, con «Deshacer». Si ya se pasó dos
  veces, pregunta «¿Todavía vale la pena?» y deja borrarla con «Ya no hace falta». Un cliente nuevo no se pasa ni se borra.
- **Anotar algo que hice** registra algo que no estaba agendado, también con alguien nuevo.

### ¿Cómo te fue? {#registro}

Una respuesta basta y se guarda al tocarla (`POST /mi-dia/registrar`, `src/components/registro/`). El backend deja lista la
tarea siguiente:

| Respuesta | Lo que sigue |
|---|---|
| Le interesa | El próximo día hábil a las 9:00, según lo que falte: conocer qué necesita, agendar la reunión, enviar la cotización o darle seguimiento |
| Pidió tiempo | Volver a llamar en 3 días hábiles, a las 10:00 |
| No contestó («No asistió» en una visita o videollamada) | Intentar otra vez el próximo día hábil a las 11:00. Desde la tercera vez seguida cambia de llamada a WhatsApp, o al revés |
| No le interesa | Nada; ofrece cerrar la venta como perdida |

Una tarea interna, o una sin persona ni venta, no pregunta cómo te fue: muestra lo que dice la tarea y basta «Ya quedó» (se envía sin
`resultado`).

Las horas se ajustan al horario de atención. Si ya hay algo agendado con esa venta no se crea otra, y una respuesta nueva retira
la tarea anterior que nadie tocó.

Después se puede cambiar la fecha, agregar una nota, decir «Fue otro día» o «Cambiar respuesta». Con «Le interesa» o «Pidió tiempo», si falta
un dato de la etapa, hace **una** pregunta (la del [campo propio](./09-servicios-configuracion.md#campos-propios-y-preguntas-guiadas),
con «No sé aún» y «Ahora no») y, si la empresa lo encendió, ofrece pasar de etapa. Si la persona no tiene venta, ofrece «Crear
su venta».

### Sugerencias

El bloque «Además, podrías…», con hasta **5 sugerencias**. La pantalla deja fuera las de una venta, persona o actividad que ya está
en el día, y sin ninguna no aparece. Siguen la regla de toda la app: **las
reglas deciden los candidatos, la IA solo elige y redacta**.

Candidatos y su puntaje de urgencia:

| Candidato | Condición | Puntaje |
|---|---|---|
| Cotización por vencer | Enviada que vence en ≤ 7 días | 95 si ≤ 2 días, 85 si ≤ 4, 70 si más |
| Oportunidad estancada | Está en Alertas | 90 escalada, 75 alerta |
| Actividad vencida | Programada en los últimos 30 días y sin reportar | 80 + días de atraso, máximo 88 |
| Oportunidad caliente | Abierta, lead score ≥ 70 y 3 días o más sin actividad | 72 |
| Lead de LinkedIn prioritario | Los 3 leads nuevos con mayor prioridad | 60 + prioridad / 2, máximo 92 |
| Cotización por aprobar | Solo equipo: en `preparacion` | 88 |
| Documento por aprobar | Solo equipo: documento de alcance pendiente de aprobación | 82 |
| Meta atrasada | Avance de la meta más de 15 puntos por debajo del % del período transcurrido | 60 |

Se queda a lo sumo un candidato por oportunidad (el de mayor puntaje). Los 12 más urgentes van al modelo,
que elige hasta 5 y escribe título, motivo, acción y, si corresponde contactar al cliente, un mensaje
sugerido en "usted". El backend descarta cualquier sugerencia que no corresponda a un candidato real.

**Si la IA falla**, se muestran los candidatos con textos de plantilla y la tarjeta lo indica. Ese
resultado no se guarda, así que el próximo refresco vuelve a intentar con IA.

**Caché.** Las sugerencias se guardan por usuario. Si se generaron hoy hace menos de 30 minutos, se
sirven sin recalcular nada. Si los candidatos no cambiaron, se reutilizan hasta 8 horas. **Actualizar**
fuerza una nueva generación. La fecha forma parte de la huella porque los textos dicen "vence en 3 días":
al cambiar el día se regeneran.

Las sugerencias se piden aparte del resto de Mi día para que la espera de la IA no frene la
pantalla.
