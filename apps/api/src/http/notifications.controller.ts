import {
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { API_SERVICES, type ApiServices } from "../app-services";
import { AuthGuard } from "./auth.guard";
import type { AuthenticatedRequest } from "./request-types";

@Controller("notifications")
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(@Inject(API_SERVICES) private readonly services: ApiServices) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.services.notifications.list(request.user!.id);
  }

  @Post(":notificationId/read")
  @HttpCode(204)
  async markRead(
    @Req() request: AuthenticatedRequest,
    @Param("notificationId") notificationId: string,
  ): Promise<void> {
    await this.services.notifications.markRead(
      request.user!.id,
      notificationId,
    );
  }
}
