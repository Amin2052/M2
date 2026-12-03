import { Body, Controller, Get, Patch } from "@nestjs/common";
import type { StaffActor } from "@bd/contracts";
import { z } from "zod";

import { parseInput } from "../common/validation.js";
import { CurrentStaff, RequirePermissions } from "../identity/rbac/auth.decorators.js";
import { SettingsService } from "./settings.service.js";
import type { SettingsShape } from "./settings.registry.js";

const settingsPatchSchema = z.object({
  settings: z.record(z.string().min(1).max(80), z.unknown()),
});

@Controller("settings")
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @RequirePermissions("settings.view")
  async getAll(): Promise<{ settings: SettingsShape }> {
    return { settings: await this.settingsService.getAll() };
  }

  @Patch()
  @RequirePermissions("settings.edit")
  async update(
    @CurrentStaff() staff: StaffActor,
    @Body() body: unknown,
  ): Promise<{ settings: SettingsShape; changed: string[] }> {
    const input = parseInput(settingsPatchSchema, body);
    return this.settingsService.update(staff, input.settings);
  }
}
