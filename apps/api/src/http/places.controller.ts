import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { PlaceSuggestionBodySchema } from "@smiu/contract";
import { API_SERVICES, type ApiServices } from "../app-services";
import { AuthGuard } from "./auth.guard";
import type { AuthenticatedRequest } from "./request-types";

@Controller("places")
@UseGuards(AuthGuard)
export class PlacesController {
  constructor(@Inject(API_SERVICES) private readonly services: ApiServices) {}

  @Get()
  list(@Query("q") q?: string) {
    return this.services.places.findPlaces(q ? { q } : undefined);
  }

  @Post("suggestions")
  @HttpCode(201)
  suggest(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const input = PlaceSuggestionBodySchema.parse(body);
    return this.services.places.suggestPlace(input, request.user!.id);
  }
}
