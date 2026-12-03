import { Global, Module } from "@nestjs/common";

import { PrismaService } from "./prisma.service.js";

/** One Prisma client per process, injectable from any module. */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
