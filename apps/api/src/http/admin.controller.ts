import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import {
  AdminLoginBodySchema,
  ModerationBodySchema,
  VerificationDecisionBodySchema,
} from "@smiu/contract";
import { badRequest } from "@smiu/platform";
import { API_SERVICES, type ApiServices } from "../app-services";
import { ADMIN_COOKIE_NAME, AdminGuard } from "./auth.guard";
import type { AuthenticatedRequest } from "./request-types";

const ADMIN_COOKIE_MAX_AGE_MS = 8 * 60 * 60 * 1000;

@Controller("admin")
export class AdminController {
  constructor(@Inject(API_SERVICES) private readonly services: ApiServices) {}

  @Post("auth/login")
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ) {
    const input = AdminLoginBodySchema.parse(body);
    const session = await this.services.identity.adminLogin(input);
    response.cookie(ADMIN_COOKIE_NAME, session.token, {
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: ADMIN_COOKIE_MAX_AGE_MS,
    });
    return { user: session.user };
  }

  @Get("verifications")
  @UseGuards(AdminGuard)
  listVerifications(@Req() request: AuthenticatedRequest) {
    return this.services.safetyAdmin.listPendingVerifications(
      request.user!.id,
    );
  }

  @Get("verifications/:verificationId/card")
  @UseGuards(AdminGuard)
  async viewCard(
    @Req() request: AuthenticatedRequest,
    @Param("verificationId") verificationId: string,
    @Res() response: Response,
  ): Promise<void> {
    const image = await this.services.safetyAdmin.viewCard(
      request.user!.id,
      verificationId,
    );
    response.setHeader("Content-Type", image.contentType);
    response.setHeader("Cache-Control", "no-store");
    response.send(image.bytes);
  }

  @Post("verifications/:verificationId/decision")
  @UseGuards(AdminGuard)
  @HttpCode(200)
  decide(
    @Req() request: AuthenticatedRequest,
    @Param("verificationId") verificationId: string,
    @Body() body: unknown,
  ) {
    const input = VerificationDecisionBodySchema.parse(body);
    return this.services.safetyAdmin.decideVerification(
      request.user!.id,
      verificationId,
      input,
    );
  }

  @Get("reports")
  @UseGuards(AdminGuard)
  listReports(@Req() request: AuthenticatedRequest) {
    return this.services.safetyAdmin.listReports(request.user!.id);
  }

  @Post("users/:userId/moderate")
  @UseGuards(AdminGuard)
  @HttpCode(200)
  moderate(
    @Req() request: AuthenticatedRequest,
    @Param("userId") userId: string,
    @Body() body: unknown,
  ) {
    const input = ModerationBodySchema.parse(body);
    return this.services.safetyAdmin.moderate(
      request.user!.id,
      userId,
      input,
    );
  }

  @Get("audit-log")
  @UseGuards(AdminGuard)
  auditLog(
    @Req() request: AuthenticatedRequest,
    @Query("limit") limit?: string,
  ) {
    let limitValue: number | undefined;
    if (limit !== undefined && limit.length > 0) {
      const parsed = Number(limit);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw badRequest("Invalid limit.");
      }
      limitValue = parsed;
    }
    return this.services.safetyAdmin.listAuditLog(
      request.user!.id,
      limitValue !== undefined ? { limit: limitValue } : undefined,
    );
  }
}
