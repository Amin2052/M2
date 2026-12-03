import { Global, Module } from "@nestjs/common";

import { loadEnv } from "./env.js";

export const ENV = Symbol("APP_ENV");

@Global()
@Module({
  providers: [{ provide: ENV, useFactory: () => loadEnv() }],
  exports: [ENV],
})
export class EnvModule {}
