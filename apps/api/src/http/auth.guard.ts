import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { unauthorized } from "@smiu/platform";
import { API_SERVICES, type ApiServices } from "../app-services";
import type { AuthenticatedRequest } from "./request-types";

export const ADMIN_COOKIE_NAME = "smiu_admin_session";

export function readCookie(
  cookieHeader: string | undefined,
  name: string,
): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    if (key !== name) continue;
    const value = part.slice(index + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(API_SERVICES) private readonly services: ApiServices) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const token =
      typeof header === "string" && header.startsWith("Bearer ")
        ? header.slice(7).trim()
        : null;
    if (!token) throw unauthorized("Authentication required.");
    const result = await this.services.identity.validateSession(token);
    request.user = result.user;
    request.session = result.session;
    request.authToken = token;
    return true;
  }
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(@Inject(API_SERVICES) private readonly services: ApiServices) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();
    const token = readCookie(
      request.headers.cookie,
      ADMIN_COOKIE_NAME,
    );
    if (!token) throw unauthorized("Admin session required.");
    const result = await this.services.identity.validateSession(token);
    if (result.session.kind !== "admin") {
      throw unauthorized("Admin session required.");
    }
    request.user = result.user;
    request.session = result.session;
    request.authToken = token;
    return true;
  }
}
