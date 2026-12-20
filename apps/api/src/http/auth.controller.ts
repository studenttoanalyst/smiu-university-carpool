import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  OtpRequestBodySchema,
  OtpVerifyBodySchema,
} from "@smiu/contract";
import { API_SERVICES, type ApiServices } from "../app-services";
import { AuthGuard } from "./auth.guard";
import type { AuthenticatedRequest } from "./request-types";

@Controller("auth")
export class AuthController {
  constructor(@Inject(API_SERVICES) private readonly services: ApiServices) {}

  @Post("otp/request")
  @HttpCode(200)
  requestOtp(@Body() body: unknown) {
    const input = OtpRequestBodySchema.parse(body);
    return this.services.identity.requestOtp(input);
  }

  @Post("otp/verify")
  @HttpCode(200)
  verifyOtp(@Body() body: unknown) {
    const input = OtpVerifyBodySchema.parse(body);
    return this.services.identity.verifyOtp(input);
  }

  @Post("logout")
  @UseGuards(AuthGuard)
  @HttpCode(204)
  async logout(@Req() request: AuthenticatedRequest): Promise<void> {
    await this.services.identity.logout(request.authToken);
  }
}
