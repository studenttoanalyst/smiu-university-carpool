import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ProfileUpdateBodySchema,
  type VerificationRequest,
} from "@smiu/contract";
import { badRequest } from "@smiu/platform";
import { API_SERVICES, type ApiServices } from "../app-services";
import { AuthGuard } from "./auth.guard";
import type { AuthenticatedRequest } from "./request-types";

@Controller()
@UseGuards(AuthGuard)
export class ProfileController {
  constructor(@Inject(API_SERVICES) private readonly services: ApiServices) {}

  @Get("profile/me")
  getMe(@Req() request: AuthenticatedRequest) {
    return this.services.identity.getProfile(request.user!.id);
  }

  @Patch("profile/me")
  updateMe(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const input = ProfileUpdateBodySchema.parse(body);
    return this.services.identity.updateProfile(request.user!.id, input);
  }

  @Delete("profile/me")
  @HttpCode(204)
  async deleteMe(@Req() request: AuthenticatedRequest): Promise<void> {
    await this.services.identity.deleteAccount(request.user!.id);
  }

  @Post("verification/card")
  @HttpCode(201)
  @UseInterceptors(
    FileInterceptor("file", { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  async uploadCard(
    @Req() request: AuthenticatedRequest,
    @UploadedFile() file?: { buffer: Buffer; mimetype: string },
  ): Promise<VerificationRequest> {
    if (!file) throw badRequest("Card image is required.");
    const record = await this.services.identity.submitCardUpload(
      request.user!.id,
      { bytes: file.buffer, contentType: file.mimetype },
    );
    const result: VerificationRequest = {
      id: record.id,
      userId: record.userId,
      status:
        record.status === "approved"
          ? "approved"
          : record.status === "rejected" || record.status === "revoked"
            ? "rejected"
            : "pending",
      createdAt: record.createdAt.toISOString(),
    };
    if (record.reason !== null) result.reason = record.reason;
    if (record.decidedAt !== null) {
      result.decidedAt = record.decidedAt.toISOString();
    }
    return result;
  }
}
