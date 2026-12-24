import type { AddressInfo } from "net";
import { Readable } from "stream";

import { HttpError, useRequest } from "@wooksjs/event-http";
import { createWsApp, useWsMessage } from "@wooksjs/event-ws";
import cors from "@fastify/cors";
import Fastify from "fastify";
import { Wooks } from "wooks";
import { afterEach, describe, expect, it } from "vitest";

import { WooksFastify } from "./wooks-fastify";
import type { TWooksFastifyOptions } from "./wooks-fastify";
const quiet = { log() {}, info() {}, warn() {}, error() {}, debug() {} } as never;
let stop: (() => Promise<unknown>) | undefined;
afterEach(async () => {
    await stop?.();
    stop = undefined;
});

/** Starts the framework with a native route, CORS for all routes, and the given Wooks options. */
async function start(opts: TWooksFastifyOptions, routes: (wooks: WooksFastify) => void) {
    const app = Fastify();
    app.register(cors, { origin: "https://a.example" });
    const wooks = new WooksFastify(app, { logger: quiet, ...opts }, new Wooks());
    app.post("/native", (request) => ({ hello: (request.body as { name: string }).name }));
    routes(wooks);
    await wooks.listen({ port: 0, host: "127.0.0.1" });
    stop = () => wooks.close();
    const { port } = wooks.getServer()!.address() as AddressInfo;
    return { port, wooks, url: (path: string) => `http://127.0.0.1:${port}${path}` };
}

describe("options of createHttpApp()", () => {
    it("trustProxy gives the address of the client", async () => {
        const { url } = await start({ trustProxy: 1 }, (wooks) => {
            wooks.get("/ip", () => useRequest().getIp());
        });
        const response = await fetch(url("/ip"), { headers: { "x-forwarded-for": "203.0.113.7" } });
        expect(await response.text()).toBe("203.0.113.7");
    });

    it("compression", async () => {
        const { url } = await start({ compression: true }, (wooks) => {
            wooks.get("/big", () => ({ text: "x".repeat(5000) }));
        });
        const response = await fetch(url("/big"), { headers: { "accept-encoding": "gzip" } });
        expect(response.headers.get("content-encoding")).toBe("gzip");
        expect(((await response.json()) as { text: string }).text).toHaveLength(5000);
    });

    it("transformErrorBody; the text of an unexpected error stays on the server", async () => {
        const { url } = await start(
            { transformErrorBody: (body) => ({ ...body, seen: true }) as typeof body },
            (wooks) => {
                wooks.get("/fail", async () => {
                    throw new Error("secret");
                });
            },
        );
        const response = await fetch(url("/fail"), { headers: { accept: "application/json" } });
        expect(response.status).toBe(500);
        expect(await response.json()).toMatchObject({
            message: "Internal Server Error",
            seen: true,
        });
    });

    it("defaultHeaders and requestLimits", async () => {
        const { url } = await start(
            { defaultHeaders: { "x-app": "one" }, requestLimits: { maxInflated: 100 } },
            (wooks) => {
                wooks.post("/body", async () => (await useRequest().rawBody()).length);
            },
        );
        const small = await fetch(url("/body"), { method: "POST", body: "x".repeat(100) });
        expect(await small.text()).toBe("100");
        expect(small.headers.get("x-app")).toBe("one");
        const large = await fetch(url("/body"), { method: "POST", body: "x".repeat(101) });
        expect(large.status).toBe(413);
    });
});

describe("next to the routes of the framework", () => {
    it("a body of 3 MB reaches Wooks, JSON reaches the native route", async () => {
        const { url } = await start({}, (wooks) => {
            wooks.post("/body", async () => (await useRequest().rawBody()).length);
        });
        const body = "x".repeat(3_000_000);
        expect(await (await fetch(url("/body"), { method: "POST", body })).text()).toBe("3000000");
        const native = await fetch(url("/native"), {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ name: "Ada" }),
        });
        expect(await native.json()).toEqual({ hello: "Ada" });
    });

    it("headers set by a plugin of the framework reach the answers of Wooks, once", async () => {
        const { url } = await start({}, (wooks) => {
            wooks.get("/cors", () => "ok");
        });
        const options = { headers: { origin: "https://a.example" } };
        const response = await fetch(url("/cors"), options);
        expect(await response.text()).toBe("ok");
        expect(response.headers.get("access-control-allow-origin")).toBe("https://a.example");
        const missing = await fetch(url("/nowhere"), options);
        expect(missing.status).toBe(404);
        expect(missing.headers.get("access-control-allow-origin")).toBe("https://a.example");
    });

    it("Wooks answers a path that both have a route for", async () => {
        const { url } = await start({}, (wooks) => {
            wooks.post("/native", () => "wooks");
        });
        expect(await (await fetch(url("/native"), { method: "POST" })).text()).toBe("wooks");
    });

    it("raise404 leaves the routes of Fastify alone", async () => {
        const { url } = await start({ raise404: true }, () => {});
        const native = { method: "POST", body: '{"name":"Ada"}' };
        const headers = { "content-type": "application/json" };
        expect(await (await fetch(url("/native"), { ...native, headers })).json()).toEqual({
            hello: "Ada",
        });
        const missing = await fetch(url("/nowhere"), { headers: { accept: "application/json" } });
        expect(await missing.json()).toMatchObject({ statusCode: 404, error: "Not Found" });
    });

    it("a streamed answer arrives whole, a stream that fails cuts the connection", async () => {
        const { url } = await start({}, (wooks) => {
            wooks.get("/stream", () => Readable.from(["one ", "two ", "three"]));
            wooks.get("/broken", () =>
                Readable.from(
                    (async function* () {
                        yield "one";
                        throw new Error("gone");
                    })(),
                ),
            );
        });
        expect(await (await fetch(url("/stream"))).text()).toBe("one two three");
        await expect(fetch(url("/broken")).then((r) => r.text())).rejects.toThrow();
        expect(await (await fetch(url("/stream"))).text()).toBe("one two three");
    });
});

describe("server", () => {
    it("WebSockets: a message is answered, a refused upgrade gets its status", async () => {
        const { port } = await start({}, (wooks) => {
            const ws = createWsApp(wooks, { logger: quiet });
            wooks.upgrade("/ws", () => ws.upgrade());
            wooks.upgrade("/closed", () => {
                throw new HttpError(401);
            });
            ws.onMessage("echo", "/", () => useWsMessage().data);
        });
        const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
        const answer = await new Promise((resolve, reject) => {
            socket.addEventListener("error", reject);
            socket.addEventListener("message", ({ data }) => resolve(JSON.parse(String(data))));
            socket.addEventListener("open", () =>
                socket.send(JSON.stringify({ event: "echo", path: "/", id: 1, data: "hi" })),
            );
        });
        expect(answer).toMatchObject({ id: 1, data: "hi" });
        socket.close();
        const refused = new WebSocket(`ws://127.0.0.1:${port}/closed`);
        expect(
            await new Promise((resolve) =>
                refused.addEventListener("error", () => resolve("refused")),
            ),
        ).toBe("refused");
    });

    it("close() frees the port; two apps with their own Wooks do not share routes", async () => {
        const first = await start({}, (wooks) => {
            wooks.get("/only-first", () => "first");
        });
        expect(await (await fetch(first.url("/only-first"))).text()).toBe("first");
        await stop!();
        await expect(fetch(first.url("/only-first"))).rejects.toThrow();
        const second = await start({}, () => {});
        expect((await fetch(second.url("/only-first"))).status).toBe(404);
    });
});
