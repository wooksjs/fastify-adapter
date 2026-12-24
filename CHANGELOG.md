# 0.8.0 (2026-12-24)

- Works with wooks 0.8; all options of `createHttpApp()` take effect (`trustProxy`, `compression`, `transformErrorBody`, `resolveLocale` and `exposeErrors` were ignored).
- WebSockets work through `listen()`.
- A `Wooks` instance can be passed as the third argument.
- The text of unexpected errors is not sent to the client.
- Wooks runs as an `onRequest` hook: Fastify routes keep their body parsers, `@fastify/cors` and other plugins with a catch-all route work, headers set by plugins reach the answers of Wooks, bodies are not limited to 1 MB and can be streamed. When both have a route for a path, Wooks answers.

# [0.3.0](https://github.com/wooksjs/fastify-adapter/compare/v0.2.1...v0.3.0) (2023-05-28)


### Bug Fixes

* supply default host :: ([2db9269](https://github.com/wooksjs/fastify-adapter/commit/2db9269c5768378dd98aa4998526a43249c31332))



## [0.2.1](https://github.com/wooksjs/fastify-adapter/compare/v0.2.0...v0.2.1) (2023-05-28)


### Bug Fixes

* fix fastify adapter ([1eeb775](https://github.com/wooksjs/fastify-adapter/commit/1eeb775c2322da7e2aaa776414b8fd97d80632c0))



# [0.2.0](https://github.com/wooksjs/fastify-adapter/compare/v0.1.0...v0.2.0) (2023-05-28)


### Features

* add WooksFastify ([61eb624](https://github.com/wooksjs/fastify-adapter/commit/61eb624738842ba433c751db69d968a6da4ece60))



# [0.1.0](https://github.com/wooksjs/fastify-adapter/compare/v0.0.1-alpha.1...v0.1.0) (2022-11-23)



## [0.0.1-alpha.1](https://github.com/wooksjs/fastify-adapter/compare/v0.0.1-alpha.0...v0.0.1-alpha.1) (2022-11-09)


### Bug Fixes

* decorate route fn ([e3199cd](https://github.com/wooksjs/fastify-adapter/commit/e3199cdcbb2c9460369fb988983c673b3c36a935))



## 0.0.1-alpha.0 (2022-11-08)


### Features

* fastify adapter ([08e9da2](https://github.com/wooksjs/fastify-adapter/commit/08e9da232626febe822f92cfd26222d3abbe4d4c))



