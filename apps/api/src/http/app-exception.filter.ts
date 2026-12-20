import {
  Catch,
  HttpException,
  type ArgumentsHost,
  type ExceptionFilter,
} from "@nestjs/common";
import type { Response } from "express";
import { ZodError } from "zod";
import { AppError, type ErrorCode } from "@smiu/platform";

function codeForStatus(status: number): ErrorCode {
  switch (status) {
    case 400:
      return "BAD_REQUEST";
    case 401:
      return "UNAUTHORIZED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 409:
      return "CONFLICT";
    case 429:
      return "TOO_MANY_REQUESTS";
    default:
      return status >= 500 ? "INTERNAL" : "BAD_REQUEST";
  }
}

/**
 * Maps domain AppErrors, contract Zod errors and framework HTTP exceptions to
 * the shared ErrorResponse shape. Hidden resources already arrive as 404.
 */
@Catch()
export class AppExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof AppError) {
      const body: Record<string, unknown> = {
        code: exception.code,
        message: exception.message,
      };
      if (exception.details !== undefined) body.details = exception.details;
      response.status(exception.statusCode).json(body);
      return;
    }

    if (exception instanceof ZodError) {
      response.status(400).json({
        code: "BAD_REQUEST",
        message: "Invalid request.",
        details: { issues: exception.issues },
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();
      let message: string = exception.message;
      if (typeof payload === "string") {
        message = payload;
      } else if (payload && typeof payload === "object") {
        const raw = (payload as { message?: unknown }).message;
        if (Array.isArray(raw)) message = raw.map(String).join("; ");
        else if (typeof raw === "string") message = raw;
      }
      response.status(status).json({
        code: codeForStatus(status),
        message,
      });
      return;
    }

    console.error("[api] unhandled error", exception);
    response.status(500).json({
      code: "INTERNAL",
      message: "Internal server error.",
    });
  }
}
