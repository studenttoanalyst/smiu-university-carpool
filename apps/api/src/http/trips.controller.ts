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
  UseGuards,
} from "@nestjs/common";
import {
  TripCreateBodySchema,
  TripSearchQuerySchema,
  TripUpdateBodySchema,
  type TripSearchQuery,
} from "@smiu/contract";
import { API_SERVICES, type ApiServices } from "../app-services";
import { AuthGuard } from "./auth.guard";
import {
  cleanQueryValue,
  parseBooleanQuery,
  parseNumberQuery,
} from "./query";
import type { AuthenticatedRequest } from "./request-types";

@Controller("trips")
@UseGuards(AuthGuard)
export class TripsController {
  constructor(@Inject(API_SERVICES) private readonly services: ApiServices) {}

  @Get()
  search(
    @Req() request: AuthenticatedRequest,
    @Query() raw: Record<string, unknown>,
  ) {
    const input: Record<string, unknown> = {};
    const fromPlaceId = cleanQueryValue(raw.fromPlaceId);
    if (fromPlaceId !== undefined) input.fromPlaceId = fromPlaceId;
    const toPlaceId = cleanQueryValue(raw.toPlaceId);
    if (toPlaceId !== undefined) input.toPlaceId = toPlaceId;
    const dayOfWeek = parseNumberQuery(cleanQueryValue(raw.dayOfWeek));
    if (dayOfWeek !== undefined) input.dayOfWeek = dayOfWeek;
    const vehicleType = cleanQueryValue(raw.vehicleType);
    if (vehicleType !== undefined) input.vehicleType = vehicleType;
    const womenOnly = parseBooleanQuery(cleanQueryValue(raw.womenOnly));
    if (womenOnly !== undefined) input.womenOnly = womenOnly;
    const verifiedOnly = parseBooleanQuery(
      cleanQueryValue(raw.verifiedOnly),
    );
    if (verifiedOnly !== undefined) input.verifiedOnly = verifiedOnly;
    const page = parseNumberQuery(cleanQueryValue(raw.page));
    if (page !== undefined) input.page = page;

    const query: TripSearchQuery = TripSearchQuerySchema.parse(input);
    return this.services.trips.search(request.user!.id, query);
  }

  @Post()
  @HttpCode(201)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const input = TripCreateBodySchema.parse(body);
    return this.services.trips.post(request.user!.id, input);
  }

  @Get("mine")
  listMine(@Req() request: AuthenticatedRequest) {
    return this.services.trips.listMine(request.user!.id);
  }

  @Get(":tripId")
  detail(
    @Req() request: AuthenticatedRequest,
    @Param("tripId") tripId: string,
  ) {
    return this.services.trips.getDetail(request.user!.id, tripId);
  }

  @Patch(":tripId")
  edit(
    @Req() request: AuthenticatedRequest,
    @Param("tripId") tripId: string,
    @Body() body: unknown,
  ) {
    const input = TripUpdateBodySchema.parse(body);
    return this.services.trips.edit(request.user!.id, tripId, input);
  }

  @Delete(":tripId")
  @HttpCode(204)
  async remove(
    @Req() request: AuthenticatedRequest,
    @Param("tripId") tripId: string,
  ): Promise<void> {
    await this.services.trips.remove(request.user!.id, tripId);
  }
}
