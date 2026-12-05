# El Bote · Apuestas deportivas con pool compartido

Una plataforma de apuestas de fútbol **con bote común**, en euros:

- **El admin** crea partidos (equipo local contra visitante), puede cerrar
  las apuestas antes de la hora, **declara el resultado** (lo que dispara el
  reparto) o **anula** un partido suspendido.
- **El apostador** entra con un **enlace mágico**, apuesta a **1, X o 2**
  pagando con **REDSYS** (entorno de pruebas), y ve su historial y su
  **saldo**: lo ganado y lo devuelto, cada importe junto a la apuesta que lo
  generó.

Todo lo apostado en un partido forma un bote. Con el resultado, el bote
entero se reparte entre quienes acertaron, **en proporción a lo que apostó
cada uno**, sin comisión y céntimo a céntimo. Si nadie acierta, cada uno
recupera lo suyo.

El diseño es sobrio, al estilo de una app financiera: fondo blanco, mucho
aire, una sola tipografía (Inter) y las cifras grandes como protagonistas.
Lo único con color es el reparto del bote: **1**, **X** y **2** tienen cada
uno su color, y una barra por opción muestra cuánto se apostó a cada una.

Es un sitio de práctica: los equipos son inventados, los pagos son de prueba
y no hay dinero real. El enunciado original está en
[README-enunciado.md](README-enunciado.md).

## Demo

**https://el-bote-apuestas.onrender.com** (Render gratis: si estuvo un rato sin
visitas, la primera carga tarda cerca de un minuto en despertar).

| Para entrar como | Email |
|------------------|-------|
| Admin | `admin@demo.test` |
| Apostadora con un premio cobrado | `ana@el-bote.test` |
| Otros apostadores | `beto@el-bote.test`, `carla@el-bote.test` |
| Apostador nuevo | cualquier otro, por ejemplo `tu-nombre@demo.test` |

La demo no envía correos de verdad: el enlace para entrar y los avisos
aparecen en la **bandeja de demo** (`/bandeja`). Para pagar en el TPV de
pruebas de REDSYS, la tarjeta de pruebas de su documentación:
`4548 8100 0000 0003`, caducidad `12/49`, CVV `123`.

## Stack

| Capa | Tecnología |
|------|------------|
| Frontend | Next.js 16 (App Router, Cache Components) + TypeScript + Tailwind 4, `GlobalContext` con el usuario y su rol |
| Base de datos | MongoDB, driver nativo con un singleton en `lib/db.ts`, base `apuestas`, dinero en céntimos |
| Pagos | REDSYS por redirección, firma HMAC_SHA256_V1, notificación + retorno |
| Auth | Enlace mágico + JWT (`jose`) en una cookie `httpOnly`, con el rol |
| Rutas | `proxy.ts` por rol, y el rol se vuelve a comprobar en el servidor |
| Correo | Nodemailer a MailHog en local; bandeja en la base en la demo |
| Tests | **Jest** (lógica crítica, con la base en memoria) + **Playwright** (de punta a punta) |
| Tipografía | Inter (variable), servida desde el propio sitio (licencia OFL) |

## Cómo funciona

```
Apostador          API (Next.js)                         REDSYS (pruebas)          MongoDB
  │ marca X, 10 € ─► /api/matches/:id/bets
  │                  ¿abierto? (hora del servidor)
  │                  apuesta PENDIENTE + pedido 1234ABCD5678 ─────────────────────► bets
  │ ◄──────────────  formulario firmado (HMAC-SHA256, clave 3DES por pedido)
  │ POST del formulario ─────────────────────────────► TPV: paga con tarjeta
  │                  /api/redsys/notificacion ◄────────── notificación firmada (servidor a servidor)
  │                  ¿firma válida? ¿importe igual? ─────────────────────────────► bets: paid
  │ ◄─────────────────────────────────────────────────── vuelta a URLOK con la respuesta firmada
  │ /pago/resultado: verifica la firma y confirma si la notificación no llegó (localhost)

Admin: cerrar (o la hora del partido) → declarar 1/X/2 →
  bote = Σ apuestas PAGADAS → reparto proporcional (mayor resto) → settlement en cada apuesta
  Apostador: saldo = Σ settlement (ganado + devuelto)
```

### Modelo de datos

| Colección | Qué guarda | Índices |
|-----------|------------|---------|
| `users` | `email`, `name`, `role` (`user` \| `admin`) | `email` único |
| `magic_links` | `email`, el hash del token, `expiresAt`, `used` | hash único; TTL sobre `expiresAt` |
| `matches` | `team1`, `team2`, `startsAt`, `status` (`open` \| `closed` \| `resolved` \| `void`), `result` (`1` \| `X` \| `2`), fechas de cierre y resolución | `status` + `startsAt` |
| `bets` | `matchId`, `userId`, `pick`, `amountCents`, el pedido de REDSYS (`order`), **`paymentStatus`** (`pending` \| `paid` \| `failed`) y el pago, y **`settlement`**: lo ganado o devuelto (`win` \| `lose` \| `refund`, importe, motivo) | `order` único; `matchId` + `paymentStatus`; `userId` |
| `outbox` | los correos de la demo (se borran solos a los 3 días) | TTL |

### Las pantallas

| Ruta | Quién | Qué hay |
|------|-------|---------|
| `/` | todos | el boleto del próximo partido, los abiertos, los que esperan resultado y los últimos resultados |
| `/partidos/[id]` | todos | el bote con una barra por opción, lo apostado y la **cuota en vivo**; elegir 1, X o 2, importe, cuánto cobrarías, y a pagar |
| `/pago/resultado` | apostador | la vuelta de REDSYS: apuesta confirmada, pago no realizado o esperando la confirmación |
| `/mi-cuenta` | apostador | saldo (ganado + devuelto) e historial, con lo que generó cada apuesta |
| `/admin` | admin | todos los partidos con su bote, y el formulario para crear uno |
| `/admin/partidos/[id]` | admin | las apuestas (también las no pagadas), cerrar, declarar el resultado y anular |

## Cómo ejecutar

1. **MongoDB y MailHog** en Docker: `docker compose up -d` (si ya los tienes
   funcionando por otro proyecto, no hace falta).
2. **`.env.local`** a partir de [`.env.example`](.env.example):

   ```env
   MONGODB_URI=mongodb://localhost:27017
   MONGODB_DB=apuestas
   ADMIN_EMAILS=admin@el-bote.test
   APP_URL=http://localhost:3000
   MAILHOG_HOST=localhost
   MAILHOG_PORT=1025
   ```

   Los datos de REDSYS no hacen falta: si `REDSYS_*` no está, se usan los
   **datos de prueba públicos** de la documentación de REDSYS (comercio
   `999008881`, terminal `1`, su clave SHA-256 de pruebas y el TPV
   `sis-t.redsys.es`). No son secretos; en producción irían los del banco.
3. Instalar, sembrar y arrancar:

   ```bash
   npm install
   npx tsx scripts/seed.ts      # o: npm run seed
   npm run dev
   ```

4. Entrar en http://localhost:3000 con **`admin@el-bote.test`** (o con
   `ana@el-bote.test`) y abrir el enlace desde MailHog (http://localhost:8025).
   Para pagar, la tarjeta de pruebas `4548 8100 0000 0003`, `12/49`, CVV `123`.

En local, **la notificación de REDSYS no llega**, porque REDSYS no ve
`localhost`: el pago lo confirma la página de retorno (decisión 3).

El seed crea:

- el admin y tres apostadores (Ana, Beto y Carla);
- dos partidos **abiertos** con apuestas pagadas (uno empieza en unas horas);
- **Deportivo Laguna – SD Olmedo**, que ya empezó: apuestas cerradas,
  **listo para declarar el resultado**;
- **CF Vallejo – Unión Brezal**, resuelto: salió el 2, y Ana (25 €) y Carla
  (15 €) se repartieron el bote de 80 € (50 € y 30 €).

Las apuestas de ejemplo se cargan ya pagadas, sin pasar por REDSYS. Se puede
correr las veces que haga falta: rehace solo esos partidos.

### Tests

```bash
npx jest                 # unitarios: 50 tests (npm test)
npx jest --coverage      # con el informe en coverage/ (npm run test:coverage)
npx playwright test      # de punta a punta (npm run test:e2e)
```

Las pruebas de **Playwright** usan la `MONGODB_URI` de `.env.local` (o
MongoDB en `localhost` si no existe), con su propia base, `apuestas_e2e`. Compilan y arrancan la app solas en el puerto 3100,
leen los enlaces mágicos de la bandeja de demo y pagan en el **simulador de
REDSYS** de la propia app (decisión 8).

### Scripts

| Comando | Qué hace |
|---------|----------|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Compilar y servir en producción (pide `JWT_SECRET`) |
| `npm test` / `npm run test:coverage` | Jest (con cobertura) |
| `npm run test:e2e` | Playwright |
| `npm run lint` / `npm run typecheck` | ESLint y TypeScript |
| `npm run seed` | Datos de ejemplo |

## Despliegue

La demo va en **Render** (plan gratuito), con la base en **MongoDB Atlas** y
REDSYS en su entorno de pruebas. La configuración está en
[`render.yaml`](render.yaml).

| Pieza | Servicio | Plan |
|-------|----------|------|
| App Next.js | Render, servicio web (Virginia) | Free |
| Base de datos | MongoDB Atlas, AWS N. Virginia | Free (M0) |
| Pagos | REDSYS, entorno de pruebas (datos públicos) | Sin coste |
| Correo | Bandeja de demo en la propia base (`MAIL_TRANSPORT=outbox`) | Sin coste |

1. **Base.** El clúster de Atlas de otros proyectos sirve: esta app usa la
   base `apuestas`.
2. **Código en GitHub**, porque Render no se conecta al GitLab de la academia.
3. **Servicio.** En Render, *New → Blueprint* con ese repositorio. Render
   inventa `JWT_SECRET` y pide solo `MONGODB_URI`. `ADMIN_EMAILS=admin@demo.test`
   ya viene en el `render.yaml`, y la URL pública (para la notificación y la
   vuelta de REDSYS) la toma de `RENDER_EXTERNAL_URL`.
4. **Datos de ejemplo**, desde tu máquina. La cadena de Atlas se pide sin
   mostrarla:

   ```bash
   read -rs -p "Cadena de Atlas: " ATLAS; echo
   MONGODB_URI="$ATLAS" SEED_ADMIN_EMAIL=admin@demo.test ADMIN_EMAILS=admin@demo.test npm run seed; unset ATLAS
   ```

En Render, a diferencia de `localhost`, **la notificación de REDSYS sí
llega**, porque la URL es pública.

Lo que implica el plan gratuito:

- **Render duerme a los 15 minutos sin visitas** (la primera visita tarda
  unos 50 segundos). Si duerme cuando llega la notificación, el retorno
  confirma igual.
- **Atlas pausa el clúster tras 30 días sin conexiones.**

## Tests y cobertura

| Archivo | Qué prueba |
|---------|------------|
| `pool.test.ts` | **El reparto**: el ejemplo de 60 € (15 € y 45 €); el reparto exacto al céntimo con el mayor resto (100 € entre tres: 33,34 + 33,33 + 33,33); **300 rondas al azar** en las que nunca se pierde ni se inventa un céntimo; quien apuesta el doble cobra el doble; nadie acierta → se devuelve; todos aciertan; cuotas en vivo |
| `redsys.test.ts` | **La firma contra ejemplos publicados** (una petición y una respuesta calculadas con la clave de pruebas de REDSYS); una firma alterada, otra clave o un importe cambiado no pasan; el formulario de pago; códigos 0000-0099 = autorizado; el número de pedido |
| `betting.test.ts` | **El flujo del dinero** con la base en memoria: la apuesta cuenta solo con el pago confirmado; notificación y retorno juntos confirman una sola vez; pago denegado o por otro importe no cuenta; cierre a la hora; el ejemplo completo hasta el saldo; nadie acierta; anular; pago que llega con el partido ya resuelto → se devuelve; resolver una sola vez; cada uno ve solo lo suyo |
| `notificacion.test.ts` | La URL de notificación: sin firma o con una falsa, 400 y nada confirmado; con la firma, confirma; si falla, 500 para que REDSYS reintente |
| `rules.test.ts` | Qué se puede hacer en cada estado y según la hora; euros a céntimos sin coma flotante; validación de partidos, apuestas (1 € a 500 €) y resultado |
| `auth.test.ts` | Roles por `ADMIN_EMAILS`, JWT con rol, `proxy.ts` por rol, redirección segura; fechas en hora de Madrid con horario de verano |
| `mail.test.ts` | SMTP y bandeja de demo |
| `e2e/apuestas.spec.ts` (Playwright) | **Registro → login → apuesta → pago → resolución → saldo**: el admin crea el partido; tres personas se registran con el enlace mágico y apuestan (a una le deniegan la tarjeta, otra paga sin que llegue la notificación); el bote es 60 € con cuotas 1,50 y 3,00; el admin cierra y declara el 1; los saldos son 15 €, 45 € y 0 €. Además: la notificación sin firma da 400 y un apostador no entra a `/admin` |

La cobertura de Jest es **97,6 % de líneas** y 91 % de ramas, sobre la
lógica, `lib/store/` y la notificación. El pipeline (`.gitlab-ci.yml`) corre
lint, tipos y Jest con cobertura en cada cambio. Playwright se corre en local,
porque necesita MongoDB y un navegador.

## Decisiones de diseño

### 1. Reparto proporcional en céntimos, con el método del mayor resto

**Contexto.** El enunciado pide repartir el bote entre los ganadores en
proporción a su apuesta, en céntimos. La proporción casi nunca da céntimos
exactos: 100 € entre tres apuestas iguales son 33,333… €.

**Decisión.** Cada ganador recibe la parte entera de
`bote × su apuesta / total de ganadores`, calculada con enteros. Los céntimos
que sobran van, de a uno, a los de **mayor resto**; a igual resto, a la apuesta
más antigua. Sin comisión de la casa.

**Consecuencias.** Lo repartido es **siempre exactamente el bote**: un test
lo comprueba en 300 rondas al azar, con hasta 40 apuestas y los tres
resultados posibles. La diferencia entre dos apostadores proporcionales es,
como mucho, un céntimo. Con enteros no hay error de coma flotante: el caso
peor (500 € × 100 000 apuestas) son 5·10⁹ céntimos, lejos del límite de 2⁵³.

### 2. Si nadie acierta, se devuelve; anular también devuelve

**Contexto.** El enunciado no dice qué pasa con el bote si nadie acierta.

**Decisión.** Cada apostador recupera lo que apostó, en su saldo. Lo mismo al
**anular** un partido suspendido.

**Consecuencias.** Nadie pierde dinero por un partido sin ganadores, y la
casa no se queda con nada (no hay comisión).

### 3. REDSYS: notificación firmada, con el retorno como respaldo

**Contexto.** REDSYS confirma el pago de dos formas: una notificación
servidor a servidor (`DS_MERCHANT_MERCHANTURL`) y la vuelta del usuario a
`URLOK`, con la misma respuesta firmada. La notificación no llega a
`localhost`.

**Decisión.** Las dos llaman a la misma función, **después de comprobar la
firma**. Se recalcula el HMAC con la clave diversificada por pedido y se
compara en tiempo constante, aceptando la Base64 «URL» de la respuesta. Se
exige además que el importe pagado sea el de la apuesta. La apuesta pasa de
`pending` a `paid` con un update condicionado: si llegan las dos, solo una la
procesa (un solo correo, sin duplicados). Sin firma válida, la URL de vuelta
sola no confirma nada.

**Consecuencias.** En local se puede pagar de verdad en el TPV de pruebas, y
en Render la notificación confirma aunque el usuario cierre el navegador.

### 4. La apuesta cuenta solo con el pago confirmado

**Contexto.** El enunciado lo pide: el reparto ignora las apuestas no pagadas.

**Decisión.** El estado del pago vive en la apuesta (`paymentStatus`). El
bote, las cuotas y el reparto se calculan **solo con las pagadas**. Una
pendiente o denegada se ve en el panel del admin, pero no suma.

**Consecuencias.** Un pago que se confirma con el partido **ya resuelto** no
entró en el reparto: se le devuelve lo apostado (test incluido).

### 5. Cierre a la hora del partido, en el servidor

**Decisión.** Un partido abierto se considera cerrado a partir de `startsAt`
(`effectiveStatus`), con la hora del servidor: no hace falta que el admin lo
cierre ni un proceso programado. El admin puede cerrarlo antes. Declarar el
resultado exige que esté cerrado, y se hace **una sola vez**: el update está
condicionado al estado anterior.

### 6. Cuotas en vivo

**Decisión.** Cada opción muestra `bote / lo apostado a esa opción`: lo que
cobraría cada euro si acierta, con lo apostado hasta ahora. Al elegir, la
página calcula cuánto cobrarías con tu apuesta incluida.

**Consecuencias.** Es honesto con el modelo de bote común: la cuota no es una
promesa, porque cambia con cada apuesta hasta el cierre. La página lo dice.

### 7. El saldo es la suma de lo que generó cada apuesta

**Contexto.** El enunciado pide acumular los importes ganados «junto con la
apuesta que los generó».

**Decisión.** Cada apuesta guarda su `settlement` (ganado, perdido o
devuelto, con el importe y el motivo). El saldo se calcula sumándolos; no
hay un número suelto en el usuario que se pueda desincronizar. El reparto
escribe cada `settlement` solo si no lo tenía, así que repetir no paga dos
veces.

### 8. Simulador de REDSYS para las pruebas de punta a punta

**Contexto.** Playwright tiene que recorrer el pago sin depender de la red
ni de un TPV externo.

**Decisión.** Con `REDSYS_SIMULATOR=1` (y solo así), la app sirve en
`/api/redsys-sim` una página que hace de TPV. **Verifica la firma de la
petición igual que REDSYS**, y al pagar manda la notificación firmada y
vuelve a `URLOK`. Tiene tres botones: pagar, pagar sin notificación (como en
`localhost`) y denegar.

**Consecuencias.** Las pruebas cubren los tres caminos. En producción el
simulador responde 404.

### 9. Roles por variable de entorno, enlace mágico y correo de demo

Igual que en los proyectos anteriores:

- **Roles:** `ADMIN_EMAILS` define los admins; el rol se recalcula al entrar
  y se vuelve a leer de la base en cada petición.
- **Enlace mágico:** se guarda solo el hash del enlace; vence a los **15
  minutos**, sirve **una vez**, con un botón «Entrar» (los antivirus de correo
  abren los enlaces) y un límite de **3 enlaces cada 10 minutos**.
- **Correo:** en Render, que bloquea SMTP, los correos van a `/bandeja`.

### 10. Euros y hora de Madrid

**Decisión.** REDSYS es una pasarela española y su entorno de pruebas cobra
en euros (moneda `978`). Los importes se escriben y se leen en formato
español («1.234,50 €») y se convierten a céntimos con texto, no con
`parseFloat`. Las fechas se muestran en hora de Madrid, con el horario de
verano resuelto por `Intl` (test incluido).

## Uso de IA

El proyecto se desarrolló con Claude como asistente de programación. Antes
de escribir código decidí:

- el estilo: España y euros, coherente con REDSYS;
- devolver lo apostado si nadie acierta;
- los extras: cuotas en vivo, cierre a la hora del partido, avisos por
  correo y anular un partido;
- publicar como los proyectos anteriores.

Lo que se revisó y cambió sobre lo generado:

- **La firma de REDSYS se comprobó contra ejemplos publicados** antes de
  usarla: una petición y una respuesta calculadas con la clave de pruebas
  coinciden byte a byte. La respuesta viene en Base64 «URL» y sin el `=`
  final, un detalle que se ve en esos ejemplos.
- **El reparto se probó con 300 rondas al azar**, además de los casos
  puntuales, para asegurar que nunca se pierde ni se inventa un céntimo.
- **Jest y los módulos ES:** `jose` y `mingo` solo se publican como módulos
  ES, y la configuración de `next/jest` no compila nada de `node_modules`. Se
  ajustó la configuración para compilarlos.
- **La base en memoria de los tests usaba `instanceof Date`**, que falla en
  Jest (cada archivo corre en su propio contexto). Se cambió por una
  comprobación que no depende del contexto.
- **El importe se verifica en la respuesta:** un pago autorizado por otro
  importe no confirma la apuesta.
- **Rediseño.** La primera versión imitaba un boleto de quiniela y se
  parecía demasiado a los proyectos anteriores. Se rehízo con un estilo de
  app financiera (blanco, Inter, cifras grandes y barras por opción); la
  lógica y los tests no cambiaron.
- **Playwright no leía `.env.local`** y fallaba contra Atlas ("requires
  authentication"). La configuración ahora carga ese archivo, igual que la app.
- **Los equipos son inventados** y todas las páginas dicen que es un sitio de
  práctica con pagos de prueba.

## Estructura

```
app/
  page.tsx                          portada: el próximo partido, abiertos, esperando, resultados
  partidos/[id]/                    el boleto 1 · X · 2, cuotas en vivo y apostar
  pago/resultado/                   la vuelta de REDSYS (confirma si trae la firma)
  mi-cuenta/                        saldo e historial
  admin/                            partidos, crear, cerrar, resolver, anular
  login/, auth/verify/, bandeja/    ingreso con enlace mágico y bandeja de demo
  api/                              auth, matches (+ bets, close, resolve, void), bets/mine,
                                    redsys/notificacion, redsys-sim (solo pruebas), outbox
components/                         barras del bote, panel de apuesta, formularios…
lib/
  pool.ts                           el reparto y las cuotas (sin base de datos)
  redsys.ts                         firma HMAC_SHA256_V1, formulario y verificación
  match.ts                          estados y reglas por la hora
  money.ts, format.ts               euros en céntimos, hora de Madrid
  store/                            MongoDB: partidos, apuestas y pagos, avisos por correo
  db.ts                             el cliente único, las colecciones y los índices
  auth.ts, jwt.ts, roles.ts         sesión con rol
  context/GlobalContext.tsx         el usuario y su rol para el navegador
proxy.ts                            /mi-cuenta para apostadores; /admin para el admin
scripts/seed.ts                     datos de ejemplo
tests/                              Jest (helpers/memory-db.ts: la base en memoria)
e2e/                                Playwright
```
