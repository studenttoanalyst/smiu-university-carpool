import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { SeatRequestBodySchema } from "@smiu/contract";
import { API_SERVICES, type ApiServices } from "../app-services";
import { AuthGuard } from "./auth.guard";
import type { AuthenticatedRequest } from "./request-types";

@Controller("seat-requests")
@UseGuards(AuthGuard)
export class SeatRequestsController {
  constructor(@Inject(API_SERVICES) private readonly services: ApiServices) {}

  @Post()
  @HttpCode(201)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const input = SeatRequestBodySchema.parse(body);
    return this.services.seatRequests.request(request.user!.id, input);
  }

  @Get("bookings")
  listBookings(@Req() request: AuthenticatedRequest) {
    return this.services.seatRequests.listBookings(request.user!.id);
  }

  @Post(":requestId/accept")
  @HttpCode(200)
  accept(
    @Req() request: AuthenticatedRequest,
    @Param("requestId") requestId: string,
  ) {
    return this.services.seatRequests.accept(request.user!.id, requestId);
  }

  @Post(":requestId/reject")
  @HttpCode(200)
  reject(
    @Req() request: AuthenticatedRequest,
    @Param("requestId") requestId: string,
  ) {
    return this.services.seatRequests.reject(request.user!.id, requestId);
  }

  @Post(":requestId/withdraw")
  @HttpCode(200)
  withdraw(
    @Req() request: AuthenticatedRequest,
    @Param("requestId") requestId: string,
  ) {
    return this.services.seatRequests.withdraw(request.user!.id, requestId);
  }
}
