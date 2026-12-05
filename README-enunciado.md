# ⚽ Apuestas Deportivas — Next.js + REDSYS + MongoDB

## 🎯 Objetivo del proyecto

Construir una plataforma de **apuestas deportivas con pool compartido**: el administrador define partidos (equipo1 vs equipo2), los participantes apuestan a 1, 2 o empate, y el dinero del pool se reparte entre los ganadores.

Con este proyecto el alumno aprende:

- A integrar **REDSYS**, la pasarela de pago dominante en España, en modo de pruebas (firma HMAC, formulario de redirección, callback).
- A implementar la **lógica de reparto de un pool** entre los ganadores de forma proporcional.
- Testing serio: **Playwright** para E2E (registro, apuesta, pago, reparto) y **Jest** para la lógica crítica.
- El patrón ya conocido del curso: magic link + MongoDB + MailHog + `proxy.ts` + `GlobalContext`.

## 🏗️ Arquitectura

```
┌────────────┐        ┌───────────────────┐        ┌──────────┐
│  Next.js   │ ─────► │   API Routes      │ ─────► │ MongoDB  │
│ user/admin │        │  apuestas, pagos, │        └──────────┘
└────────────┘        │  resolución       │        ┌──────────┐
                      │      │  ▲         │ ─────► │ MailHog  │
            redirect  ▼      │  │ callback└──────► └──────────┘
                  ┌──────────────────┐
                  │  REDSYS (test)   │
                  └──────────────────┘
```

| Capa | Tecnología |
|------|------------|
| Frontend | Next.js 16 + TypeScript + Tailwind, `GlobalContext`, `proxy.ts` |
| Base de datos | MongoDB driver nativo (singleton `lib/db.ts`), dinero en céntimos |
| Pagos | REDSYS con datos de prueba |
| Auth | Magic link (JWT `jose`) vía MailHog |
| Tests | Playwright (E2E) + Jest (unitarios de `lib/`) |

## ⚙️ Funcionalidades

**Admin**: crear apuestas (equipo1 vs equipo2), cerrar la apuesta y declarar el resultado, lo que dispara el reparto.

**Usuario**: login con magic link, apostar por equipo1 / equipo2 / empate pagando con REDSYS, ver su historial de apuestas y los importes ganados acumulados en su cuenta.

## 💡 Solución

1. **Reparto del pool**: al resolverse el partido, se suma todo lo apostado y se reparte entre quienes acertaron, proporcionalmente a su apuesta. Los importes ganados se acumulan en la cuenta del usuario junto con la apuesta que los generó. El cálculo se hace en céntimos, con tests unitarios en Jest.
2. **REDSYS funciona por redirección**: el servidor construye un formulario con los parámetros del pedido firmados con **HMAC-SHA256** y la clave de comercio de pruebas; el usuario paga en la página de REDSYS y vuelve. La notificación server-to-server no llega a `localhost`, así que la URL de retorno confirma el pago como respaldo (misma lección que en el proyecto de subastas).
3. **Una apuesta solo cuenta si su pago está confirmado** — el estado de pago vive junto a la apuesta y el reparto ignora apuestas no pagadas.
4. **E2E con Playwright**: los tests recorren el flujo completo registro → login → apuesta → pago simulado → resolución → comprobación del saldo, lo que protege la parte más delicada (el dinero) ante regresiones.

## 🚀 Cómo ejecutar

1. Arranca MongoDB local y MailHog en Docker.
2. Crea `.env.local` con `MONGODB_URI`, los datos de comercio de prueba de REDSYS (código de comercio, terminal y clave SHA-256 de test) y MailHog.
3. Instala, siembra y arranca:

```bash
npm install
npx tsx scripts/seed.ts
npm run dev
```

4. Tests:

```bash
npx jest                 # unitarios
npx playwright test      # end-to-end
```

<!-- BEGIN cc:que-se-valora -->
¡Hola! Ya casi tienes tu proyecto de "Apuestas" listo, ¿verdad? Sé que a veces da un poco de nervios pensar en la corrección, así que quiero contarte un poco en qué nos fijamos cuando lo revisamos. Así puedes estar más tranquilo y saber qué aspectos son los que más valoramos.

## 📋 Qué se valora

Cuando revisemos tu proyecto, **lo que más pesa** es que todo funcione como se pide en el enunciado y que cumpla con todos los requisitos que se especifican. También le damos un **peso importante** a cómo está escrito tu código, que sea claro, organizado y que la estructura general de tu solución tenga sentido. La forma en que explicas tus decisiones y la documentación que incluyes tienen un **peso menor**, pero nos ayuda mucho a entender tu trabajo. Y, por supuesto, el vídeo demo es también de **peso importante**, ya que nos permite ver tu proyecto en acción y cómo lo presentas.

Recuerda que el detalle del enunciado es lo que manda, y la evaluación no penaliza por cosas que el enunciado no te ha pedido. ¡Mucho ánimo con la entrega!
<!-- END cc:que-se-valora -->
