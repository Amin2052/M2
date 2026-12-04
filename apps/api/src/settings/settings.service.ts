import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import type { StaffActor } from "@bd/contracts";

import { AUDIT_ACTIONS } from "../audit/audit.types.js";
import { AuditService } from "../audit/audit.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  defaultSettings,
  isSettingKey,
  parseSettingValue,
  SETTING_KEYS,
  type SettingKey,
  type SettingsShape,
} from "./settings.registry.js";
import { toFieldErrors } from "../common/validation.js";

export interface SettingsUpdateResult {
  settings: SettingsShape;
  changed: SettingKey[];
}

/**
 * Reads and writes the typed settings store.
 *
 * A stored value that no longer matches its schema is ignored and the default is
 * returned instead, so a hand-edited row degrades to documented behaviour rather
 * than breaking a page.
 */
@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getAll(): Promise<SettingsShape> {
    return (await this.readAll()).settings;
  }

  async get<K extends SettingKey>(key: K): Promise<SettingsShape[K]> {
    return (await this.readAll()).settings[key];
  }

  async update(actor: StaffActor, patch: Record<string, unknown>): Promise<SettingsUpdateResult> {
    const unknownKeys = Object.keys(patch).filter((key) => !isSettingKey(key));
    if (unknownKeys.length > 0) {
      throw new HttpException(
        {
          code: "UNKNOWN_SETTING",
          message: "Some settings are not recognised.",
          fieldErrors: Object.fromEntries(
            unknownKeys.map((key) => [key, ["This setting does not exist."]]),
          ),
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    const keys = Object.keys(patch) as SettingKey[];
    const errors: Record<string, string[]> = {};
    const next: Partial<Record<SettingKey, unknown>> = {};

    for (const key of keys) {
      const parsed = safeParse(key, patch[key]);
      if (parsed.ok) {
        next[key] = parsed.value;
      } else {
        errors[key] = parsed.messages;
      }
    }

    if (Object.keys(errors).length > 0) {
      throw new HttpException(
        {
          code: "VALIDATION_FAILED",
          message: "Check the highlighted fields.",
          fieldErrors: errors,
        },
        HttpStatus.BAD_REQUEST,
      );
    }

    const before = (await this.readAll()).settings;

    for (const key of keys) {
      const value = next[key] as object;
      await this.prisma.setting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      });
    }

    const after = (await this.readAll()).settings;
    const changed = keys.filter(
      (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
    );

    if (changed.length > 0) {
      await this.audit.recordStaffAction(
        {
          employeeId: actor.employeeId,
          employeeCode: actor.employeeCode,
          email: actor.email,
          sessionId: actor.sessionId,
        },
        {
          action: AUDIT_ACTIONS.settingsChanged,
          entityType: "settings",
          entityId: null,
          summary: `Updated ${changed.join(", ")}`,
          before: Object.fromEntries(changed.map((key) => [key, before[key]])),
          after: Object.fromEntries(changed.map((key) => [key, after[key]])),
        },
      );
    }

    return { settings: after, changed };
  }

  private async readAll(): Promise<{ settings: SettingsShape }> {
    const defaults = defaultSettings();
    const rows = await this.prisma.setting.findMany({
      where: { key: { in: SETTING_KEYS as string[] } },
    });

    const settings = { ...defaults } as Record<SettingKey, unknown>;
    for (const row of rows) {
      if (!isSettingKey(row.key)) continue;
      const parsed = safeParse(row.key, row.value);
      if (parsed.ok) settings[row.key] = parsed.value;
    }

    return { settings: settings as SettingsShape };
  }
}

function safeParse(
  key: SettingKey,
  value: unknown,
): { ok: true; value: unknown } | { ok: false; messages: string[] } {
  try {
    return { ok: true, value: parseSettingValue(key, value) };
  } catch (error) {
    const issues =
      typeof error === "object" && error !== null && "issues" in error
        ? (error as { issues: Array<{ path: PropertyKey[]; message: string }> }).issues
        : null;
    if (issues) {
      return { ok: false, messages: Object.values(toFieldErrors(issues)).flat() };
    }
    return { ok: false, messages: ["This value is not valid."] };
  }
}
