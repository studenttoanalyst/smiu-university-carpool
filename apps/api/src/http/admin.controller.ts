import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import {
  AdminLoginBodySchema,
  AdminPlaceCreateBodySchema,
  AdminPlaceSuggestionDecisionBodySchema,
  AdminPlaceUpdateBodySchema,
  AdminReportDecisionBodySchema,
  AdminSettingsUpdateBodySchema,
  AdminTripTakedownBodySchema,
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

  @Get("reports/:reportId/evidence")
  @UseGuards(AdminGuard)
  listReportEvidence(
    @Req() request: AuthenticatedRequest,
    @Param("reportId") reportId: string,
  ) {
    return this.services.safetyAdmin.listReportEvidence(
      request.user!.id,
      reportId,
    );
  }

  @Post("reports/:reportId/decision")
  @UseGuards(AdminGuard)
  @HttpCode(200)
  decideReport(
    @Req() request: AuthenticatedRequest,
    @Param("reportId") reportId: string,
    @Body() body: unknown,
  ) {
    const input = AdminReportDecisionBodySchema.parse(body);
    return this.services.safetyAdmin.decideReport(
      request.user!.id,
      reportId,
      input,
    );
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

  @Post("trips/:tripId/takedown")
  @UseGuards(AdminGuard)
  @HttpCode(200)
  takedownTrip(
    @Req() request: AuthenticatedRequest,
    @Param("tripId") tripId: string,
    @Body() body: unknown,
  ) {
    const input = AdminTripTakedownBodySchema.parse(body ?? {});
    return this.services.safetyAdmin.takedownTrip(
      request.user!.id,
      tripId,
      input,
    );
  }

  @Get("places")
  @UseGuards(AdminGuard)
  listPlaces(@Req() request: AuthenticatedRequest) {
    return this.services.safetyAdmin.listPlacesAdmin(request.user!.id);
  }

  @Post("places")
  @UseGuards(AdminGuard)
  @HttpCode(201)
  createPlace(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const input = AdminPlaceCreateBodySchema.parse(body);
    return this.services.safetyAdmin.createPlaceAdmin(request.user!.id, input);
  }

  @Patch("places/:placeId")
  @UseGuards(AdminGuard)
  updatePlace(
    @Req() request: AuthenticatedRequest,
    @Param("placeId") placeId: string,
    @Body() body: unknown,
  ) {
    const input = AdminPlaceUpdateBodySchema.parse(body);
    return this.services.safetyAdmin.updatePlaceAdmin(
      request.user!.id,
      placeId,
      input,
    );
  }

  @Delete("places/:placeId")
  @UseGuards(AdminGuard)
  @HttpCode(204)
  async deletePlace(
    @Req() request: AuthenticatedRequest,
    @Param("placeId") placeId: string,
  ): Promise<void> {
    await this.services.safetyAdmin.deletePlaceAdmin(request.user!.id, placeId);
  }

  @Get("places/suggestions")
  @UseGuards(AdminGuard)
  listPlaceSuggestions(@Req() request: AuthenticatedRequest) {
    return this.services.safetyAdmin.listPlaceSuggestionsAdmin(
      request.user!.id,
    );
  }

  @Post("places/suggestions/:suggestionId/decision")
  @UseGuards(AdminGuard)
  @HttpCode(200)
  decidePlaceSuggestion(
    @Req() request: AuthenticatedRequest,
    @Param("suggestionId") suggestionId: string,
    @Body() body: unknown,
  ) {
    const input = AdminPlaceSuggestionDecisionBodySchema.parse(body);
    return this.services.safetyAdmin.decidePlaceSuggestionAdmin(
      request.user!.id,
      suggestionId,
      input,
    );
  }

  @Get("settings")
  @UseGuards(AdminGuard)
  getSettings(@Req() request: AuthenticatedRequest) {
    return this.services.safetyAdmin.getSettings(request.user!.id);
  }

  @Patch("settings")
  @UseGuards(AdminGuard)
  updateSettings(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const input = AdminSettingsUpdateBodySchema.parse(body);
    return this.services.safetyAdmin.updateSettings(request.user!.id, input);
  }

  @Get("stats")
  @UseGuards(AdminGuard)
  getStats(@Req() request: AuthenticatedRequest) {
    return this.services.safetyAdmin.getWeeklyStats(request.user!.id);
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
