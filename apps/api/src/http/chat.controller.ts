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
  UseGuards,
} from "@nestjs/common";
import { ChatMessageBodySchema } from "@smiu/contract";
import { badRequest } from "@smiu/platform";
import { API_SERVICES, type ApiServices } from "../app-services";
import { AuthGuard } from "./auth.guard";
import { cleanQueryValue } from "./query";
import type { AuthenticatedRequest } from "./request-types";

@Controller("conversations")
@UseGuards(AuthGuard)
export class ChatController {
  constructor(@Inject(API_SERVICES) private readonly services: ApiServices) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.services.chat.listConversations(request.user!.id);
  }

  @Get(":conversationId/messages")
  messages(
    @Req() request: AuthenticatedRequest,
    @Param("conversationId") conversationId: string,
    @Query() raw: Record<string, unknown>,
  ) {
    const afterRaw = cleanQueryValue(raw.afterSeq);
    let afterSeq = 0;
    if (afterRaw !== undefined) {
      afterSeq = Number(afterRaw);
      if (!Number.isInteger(afterSeq) || afterSeq < 0) {
        throw badRequest("Invalid afterSeq.");
      }
    }
    return this.services.chat.messagesAfter(
      request.user!.id,
      conversationId,
      { afterSeq },
    );
  }

  @Post(":conversationId/messages")
  @HttpCode(201)
  send(
    @Req() request: AuthenticatedRequest,
    @Param("conversationId") conversationId: string,
    @Body() body: unknown,
  ) {
    const input = ChatMessageBodySchema.parse(body);
    return this.services.chat.send(request.user!.id, conversationId, input);
  }
}
