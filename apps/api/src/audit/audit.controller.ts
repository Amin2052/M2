import { Controller, Get, Query } from "@nestjs/common";
import type { PaginatedResponse } from "@bd/contracts";
import { auditQuerySchema } from "@bd/validation";

import { parseInput } from "../common/validation.js";
import { RequirePermissions } from "../identity/rbac/auth.decorators.js";
import { AuditService } from "./audit.service.js";
import type { AuditEventRecord } from "./audit.types.js";

@Controller("audit-events")
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @RequirePermissions("audit.view")
  async list(
    @Query() query: unknown,
  ): Promise<PaginatedResponse<Omit<AuditEventRecord, "occurredAt"> & { occurredAt: string }>> {
    const input = parseInput(auditQuerySchema, query);
    const page = await this.auditService.list(input);

    return {
      items: page.items.map((item) => ({ ...item, occurredAt: item.occurredAt.toISOString() })),
      nextCursor: page.nextCursor,
    };
  }
}
