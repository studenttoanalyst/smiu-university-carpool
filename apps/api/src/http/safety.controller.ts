import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { BlockBodySchema, ReportBodySchema } from "@smiu/contract";
import { API_SERVICES, type ApiServices } from "../app-services";
import { AuthGuard } from "./auth.guard";
import type { AuthenticatedRequest } from "./request-types";

@Controller()
@UseGuards(AuthGuard)
export class SafetyController {
  constructor(@Inject(API_SERVICES) private readonly services: ApiServices) {}

  @Get("blocks")
  listBlocks(@Req() request: AuthenticatedRequest) {
    return this.services.identity.listBlockedUsers(request.user!.id);
  }

  @Post("blocks")
  @HttpCode(201)
  async block(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const input = BlockBodySchema.parse(body);
    const record = await this.services.identity.blockUser(
      request.user!.id,
      input.targetUserId,
    );
    return {
      id: record.id,
      blockerId: record.blockerId,
      blockedId: record.blockedId,
    };
  }

  @Delete("blocks/:targetUserId")
  @HttpCode(204)
  async unblock(
    @Req() request: AuthenticatedRequest,
    @Param("targetUserId") targetUserId: string,
  ): Promise<void> {
    await this.services.identity.unblockUser(request.user!.id, targetUserId);
  }

  @Post("reports")
  @HttpCode(201)
  report(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const input = ReportBodySchema.parse(body);
    return this.services.safetyAdmin.fileReport(request.user!.id, input);
  }
}
