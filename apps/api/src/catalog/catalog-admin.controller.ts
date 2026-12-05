import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type {
  CatalogStatus,
  ProductChangeRequestSummary,
  ProductUpdateResult,
  StaffActor,
} from "@bd/contracts";
import {
  adminCatalogListQuerySchema,
  brandInputSchema,
  catalogStatusSchema,
  categoryInputSchema,
  changeRequestApproveSchema,
  changeRequestListQuerySchema,
  changeRequestRejectSchema,
  productCreateSchema,
  productMediaInputSchema,
  productUpdateSchema,
} from "@bd/validation";

import { parseInput } from "../common/validation.js";
import { CurrentStaff, RequirePermissions } from "../identity/rbac/auth.decorators.js";
import { CatalogAdminService } from "./catalog.admin.service.js";

/**
 * Staff catalog management. Read access is `catalog.view`; creating and editing
 * need the matching permission and publishing needs `catalog.publish`, so a
 * content editor can prepare a product without being able to put it live.
 */
@Controller("admin/catalog")
export class CatalogAdminController {
  constructor(private readonly catalog: CatalogAdminService) {}

  @Get("categories")
  @RequirePermissions("catalog.view")
  async categories(): Promise<{
    items: Awaited<ReturnType<CatalogAdminService["listCategories"]>>;
  }> {
    return { items: await this.catalog.listCategories() };
  }

  @Post("categories")
  @RequirePermissions("catalog.create")
  async createCategory(
    @CurrentStaff() staff: StaffActor,
    @Body() body: unknown,
  ): Promise<{ id: string; status: CatalogStatus }> {
    return this.catalog.createCategory(staff, parseInput(categoryInputSchema, body));
  }

  @Patch("categories/:id")
  @RequirePermissions("catalog.edit")
  async updateCategory(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<{ id: string; status: CatalogStatus }> {
    return this.catalog.updateCategory(staff, id, parseInput(categoryInputSchema.partial(), body));
  }

  @Post("categories/:id/status")
  @RequirePermissions("catalog.publish")
  async categoryStatus(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<{ id: string; status: CatalogStatus }> {
    return this.catalog.setCategoryStatus(staff, id, parseInput(catalogStatusSchema, body));
  }

  @Delete("categories/:id")
  @RequirePermissions("catalog.delete")
  async deleteCategory(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
  ): Promise<{ id: string }> {
    return this.catalog.deleteCategory(staff, id);
  }

  @Get("brands")
  @RequirePermissions("catalog.view")
  async brands(): Promise<{ items: Awaited<ReturnType<CatalogAdminService["listBrands"]>> }> {
    return { items: await this.catalog.listBrands() };
  }

  @Post("brands")
  @RequirePermissions("catalog.create")
  async createBrand(
    @CurrentStaff() staff: StaffActor,
    @Body() body: unknown,
  ): Promise<{ id: string }> {
    return this.catalog.createBrand(staff, parseInput(brandInputSchema, body));
  }

  @Patch("brands/:id")
  @RequirePermissions("catalog.edit")
  async updateBrand(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<{ id: string }> {
    return this.catalog.updateBrand(staff, id, parseInput(brandInputSchema.partial(), body));
  }

  @Post("brands/:id/status")
  @RequirePermissions("catalog.publish")
  async brandStatus(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<{ id: string; status: CatalogStatus }> {
    return this.catalog.setBrandStatus(staff, id, parseInput(catalogStatusSchema, body));
  }

  @Delete("brands/:id")
  @RequirePermissions("catalog.delete")
  async deleteBrand(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
  ): Promise<{ id: string }> {
    return this.catalog.deleteBrand(staff, id);
  }

  @Get("products")
  @RequirePermissions("catalog.view")
  async products(
    @Query() query: unknown,
  ): Promise<{ items: unknown[]; nextCursor: string | null }> {
    return this.catalog.listProducts(parseInput(adminCatalogListQuerySchema, query));
  }

  @Get("products/:id")
  @RequirePermissions("catalog.view")
  async product(@Param("id") id: string) {
    return this.catalog.getProduct(id);
  }

  @Post("products")
  @RequirePermissions("catalog.create")
  async createProduct(
    @CurrentStaff() staff: StaffActor,
    @Body() body: unknown,
  ): Promise<{ id: string; status: CatalogStatus }> {
    return this.catalog.createProduct(staff, parseInput(productCreateSchema, body));
  }

  /**
   * Editing a published product queues the change instead of applying it; the
   * response's `applied` flag tells the editor which happened.
   */
  @Patch("products/:id")
  @RequirePermissions("catalog.edit")
  async updateProduct(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<ProductUpdateResult> {
    return this.catalog.updateProduct(staff, id, parseInput(productUpdateSchema, body));
  }

  @Post("products/:id/status")
  @RequirePermissions("catalog.publish")
  async productStatus(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<{ id: string; status: CatalogStatus }> {
    return this.catalog.setProductStatus(staff, id, parseInput(catalogStatusSchema, body));
  }

  @Delete("products/:id")
  @RequirePermissions("catalog.delete")
  async deleteProduct(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
  ): Promise<{ id: string }> {
    return this.catalog.deleteProduct(staff, id);
  }

  @Post("products/:id/media")
  @RequirePermissions("catalog.edit")
  async addMedia(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<{ id: string }> {
    return this.catalog.addMedia(staff, id, parseInput(productMediaInputSchema, body));
  }

  @Delete("products/:id/media/:mediaId")
  @RequirePermissions("catalog.edit")
  async removeMedia(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
    @Param("mediaId") mediaId: string,
  ): Promise<{ id: string }> {
    return this.catalog.removeMedia(staff, id, mediaId);
  }

  // --- Significant-edit approvals (P3-15) ---------------------------------

  @Get("change-requests")
  @RequirePermissions("catalog.view")
  async changeRequests(@Query() query: unknown): Promise<{
    items: ProductChangeRequestSummary[];
    nextCursor: string | null;
  }> {
    return this.catalog.listChangeRequests(parseInput(changeRequestListQuerySchema, query));
  }

  @Post("change-requests/:id/approve")
  @RequirePermissions("catalog.publish")
  async approveChangeRequest(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<{ id: string; status: "APPROVED" }> {
    const { note } = parseInput(changeRequestApproveSchema, body ?? {});
    return this.catalog.approveChangeRequest(staff, id, note);
  }

  @Post("change-requests/:id/reject")
  @RequirePermissions("catalog.publish")
  async rejectChangeRequest(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<{ id: string; status: "REJECTED" }> {
    const { note } = parseInput(changeRequestRejectSchema, body ?? {});
    return this.catalog.rejectChangeRequest(staff, id, note);
  }
}
