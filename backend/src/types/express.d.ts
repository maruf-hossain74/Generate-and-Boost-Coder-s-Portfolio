import { User, UserStats, PlatformConnection } from "@cpfolio/shared-types/models";
import { Auth } from "@clerk/clerk-sdk-node";

declare global {
  namespace Express {
    interface Request {
      user: User;
      auth: Auth;
    }
  }
}

export {};