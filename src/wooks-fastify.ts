import type { TWooksHttpOptions } from "@wooksjs/event-http";
import { WooksHttp } from "@wooksjs/event-http";
import type { FastifyInstance } from "fastify";
import type { Wooks, WooksAdapterBase } from "wooks";

export interface TWooksFastifyOptions extends TWooksHttpOptions {
    /**
     * When true, Wooks answers 404 when neither Wooks nor Fastify has a route,
     * instead of Fastify's not-found handler.
     * @default false
     */
    raise404?: boolean;
}

/**
 * Fastify adapter for Wooks.
 *
 * Uses Wooks routing and composables on top of a Fastify application.
 * Registers itself as an `onRequest` hook — requests matching Wooks routes
 * are handled by Wooks; unmatched requests go on to the routes of Fastify.
 * Takes all options of `createHttpApp()`.
 *
 * @example
 * ```ts
 * import Fastify from 'fastify'
 * import { WooksFastify } from '@wooksjs/fastify-adapter'
 * import { useRouteParams } from '@wooksjs/event-http'
 *
 * const app = Fastify()
 * const wooks = new WooksFastify(app)
 *
 * wooks.get('/hello/:name', () => {
 *     const { get } = useRouteParams()
 *     return { hello: get('name') }
 * })
 *
 * wooks.listen({ port: 3000 })
 * ```
 */
export class WooksFastify extends WooksHttp {
    constructor(
        protected fastifyApp: FastifyInstance,
        protected fastifyOpts: TWooksFastifyOptions = {},
        wooks?: Wooks | WooksAdapterBase,
    ) {
        super(fastifyOpts, wooks);
        this.registerHooks();
    }

    /**
     * Start the Fastify server and return a promise that resolves when listening.
     */
    override async listen(...args: unknown[]): Promise<void> {
        // Fastify 5 takes one options object
        const [port, host] = args;
        const options =
            typeof port === "number"
                ? { port, host: typeof host === "string" ? host : undefined }
                : port;
        await this.fastifyApp.listen(options as { port?: number });
    }

    /**
     * Stop the Fastify server.
     */
    override async close(): Promise<unknown> {
        await this.fastifyApp.close();
        return undefined;
    }

    private registerHooks() {
        const { raise404, onNotFound } = this.fastifyOpts;
        const answerAll = raise404 || onNotFound ? this.getServerCb() : undefined;

        this.fastifyApp.addHook("onReady", (done) => {
            this.attachServer(this.fastifyApp.server);
            if (this.hasUpgradeHandler()) {
                this.fastifyApp.server.on("upgrade", this.getUpgradeCb());
            }
            done();
        });

        // before Fastify reads the body: the body composables read it, with their own limits
        this.fastifyApp.addHook("onRequest", (request, reply, done) => {
            const { raw } = reply;
            // set by Fastify plugins before this one (CORS, security headers)
            const headers = Object.entries(reply.getHeaders());
            for (const [name, value] of headers) {
                if (value !== undefined) {
                    raw.setHeader(name, value);
                }
            }
            let passed = false;
            const handle =
                answerAll && request.is404
                    ? answerAll
                    : this.getServerCb(() => {
                          passed = true;
                      });
            handle(request.raw, raw);
            if (passed) {
                for (const [name] of headers) {
                    raw.removeHeader(name);
                }
                done();
            } else {
                // Fastify leaves the answer to Wooks
                reply.hijack();
            }
        });
    }
}
