import { Global, Module } from "@nestjs/common";

import { PrismaModule } from "../prisma/prisma.module.js";
import { NotificationService } from "./notification.service.js";

/** Global so every feature can queue a notification without extra imports. */
@Global()
@Module({
  imports: [PrismaModule],
  providers: [NotificationService],
  exports: [NotificationService],
})
export class NotificationsModule {}
