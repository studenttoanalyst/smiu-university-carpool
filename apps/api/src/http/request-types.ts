import type { Request } from "express";
import type {
  SessionRecord,
  UserProfileView,
} from "../modules/identity-access";

export interface AuthenticatedRequest extends Request {
  user?: UserProfileView;
  session?: SessionRecord;
  authToken?: string;
}
