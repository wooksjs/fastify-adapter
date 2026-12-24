# @wooksjs/fastify-adapter

<p align="center">
<a  href="https://github.com/wooksjs/fastify-adapter/blob/main/LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" />
</a>
</p>

Use [Wooks](https://wooks.moost.org) route handlers and composables in an existing [Fastify](https://fastify.dev) app. Requests without a Wooks route go on to Fastify.

## Install

```bash
npm install @wooksjs/fastify-adapter @wooksjs/event-core @wooksjs/event-http wooks fastify
```

## Quick start

```ts
import Fastify from "fastify";
import { WooksFastify } from "@wooksjs/fastify-adapter";
import { HttpError, useRequest, useRouteParams } from "@wooksjs/event-http";

const app = Fastify();
const wooks = new WooksFastify(app);

wooks.get("/hello/:name", () => {
    const { get } = useRouteParams();
    return { hello: get("name") };
});

wooks.post("/upload", async () => {
    const body = await useRequest().rawBody();
    return { received: body.length };
});

wooks.get("/protected", () => {
    throw new HttpError(403, "Forbidden");
});

await wooks.listen({ port: 3000 });
```

A handler takes no arguments: it reads the request through [composables](https://wooks.moost.org/webapp/composables/) and returns the response body.

## Next to Fastify routes

`WooksFastify` registers itself as an `onRequest` hook. A request with a Wooks route is answered by Wooks; any other goes on to the routes of Fastify.

```ts
import cors from "@fastify/cors";
import Fastify from "fastify";
import { WooksFastify } from "@wooksjs/fastify-adapter";

const app = Fastify();
await app.register(cors, { origin: true }); // applies to Wooks routes too

const wooks = new WooksFastify(app);
wooks.get("/api/users", () => [{ id: 1, name: "Alice" }]);

// handled by Fastify, with its own body parser
app.post("/legacy", (request) => ({ received: request.body }));

await wooks.listen({ port: 3000 });
```

Register plugins that set headers (CORS, security headers) **before** you create `WooksFastify`: only then are their headers part of the answers of Wooks. Hooks after `onRequest` (`preHandler`, `onSend`, …) do not run for Wooks routes. When both have a route for a path, Wooks answers.

## Options

`new WooksFastify(app, options?, wooks?)`

`options` takes everything that [`createHttpApp()`](https://wooks.moost.org/webapp/) takes (`trustProxy`, `compression`, `requestLimits`, `defaultHeaders`, `transformErrorBody`, `onNotFound`, `logger`, …), and:

| Option     | Default | Meaning                                                                                                                                    |
| ---------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `raise404` | `false` | Wooks answers 404 when neither has a route, instead of the not-found handler of Fastify. `onNotFound` does the same with your own handler. |

`wooks` is a `Wooks` instance of your own. Without it all adapters in the process share one set of routes; pass `new Wooks()` when you create several apps, for example in tests.

## WebSockets

Create the WebSocket app before the server starts:

```ts
import { createWsApp } from "@wooksjs/event-ws";

const ws = createWsApp(wooks);
wooks.upgrade("/ws", () => ws.upgrade());
ws.onMessage("echo", "/", () => "hello");

await wooks.listen({ port: 3000 });
```

## Start and stop

```ts
await wooks.listen({ port: 3000 });
await wooks.close();
```

Takes the options of `app.listen()`. `app.listen()` works too, WebSockets included.

## Development

```bash
pnpm install
pnpm test
pnpm build
```

## License

[MIT](./LICENSE)
