import { Inject, Module, type OnModuleInit } from "@nestjs/common";
import { API_SERVICES, createApiServices, type ApiServices } from "./app-services";
import { AdminController } from "./http/admin.controller";
import { AuthController } from "./http/auth.controller";
import { AdminGuard, AuthGuard } from "./http/auth.guard";
import { ChatController } from "./http/chat.controller";
import { NotificationsController } from "./http/notifications.controller";
import { PlacesController } from "./http/places.controller";
import { ProfileController } from "./http/profile.controller";
import { SafetyController } from "./http/safety.controller";
import { SeatRequestsController } from "./http/seat-requests.controller";
import { TripsController } from "./http/trips.controller";
import {
  registerSeatRequestEventListeners,
  registerSeatRequestModerationListeners,
} from "./modules/seat-requests";
import {
  registerNotificationEventListeners,
} from "./modules/notifications";
import { registerChatEventListeners } from "./modules/chat";
import { registerTripsModerationListeners } from "./modules/trips";

@Module({
  controllers: [
    AuthController,
    ProfileController,
    PlacesController,
    TripsController,
    SeatRequestsController,
    ChatController,
    NotificationsController,
    SafetyController,
    AdminController,
  ],
  providers: [
    {
      provide: API_SERVICES,
      useFactory: createApiServices,
    },
    AuthGuard,
    AdminGuard,
  ],
})
export class AppModule implements OnModuleInit {
  constructor(@Inject(API_SERVICES) private readonly services: ApiServices) {}

  onModuleInit(): void {
    registerSeatRequestEventListeners(
      this.services.eventBus,
      this.services.seatRequests,
    );
    registerSeatRequestModerationListeners(
      this.services.eventBus,
      this.services.seatRequests,
    );
    registerChatEventListeners(
      this.services.eventBus,
      this.services.chat,
    );
    registerNotificationEventListeners(
      this.services.eventBus,
      this.services.notifications,
    );
    registerTripsModerationListeners(
      this.services.eventBus,
      this.services.trips,
    );
  }
}
