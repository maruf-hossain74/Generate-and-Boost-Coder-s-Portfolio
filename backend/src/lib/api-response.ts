import { Response, Request, NextFunction } from "express";
import { z } from "zod";

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  [key: string]: any;
}

export function successResponse<T>(data: T): ApiResponse<T> {
  return { success: true, data };
}

export function errorResponse(message: string, error?: string): ApiResponse<null> {
  return { success: false, error: error || message, message };
}

export function sendResponse<T>(res: Response, response: ApiResponse<T>, statusCode = 200): Response {
  return res.status(statusCode).json(response);
}

export function sendError(res: Response, message: string, statusCode = 500, error?: string): Response {
  return res.status(statusCode).json(errorResponse(message, error));
}

export function validateBody<T>(schema: z.ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      sendError(res, "Validation failed", 400, result.error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join(", "));
      return;
    }
    req.validatedBody = result.data;
    next();
  };
}

export function validateQuery<T>(schema: z.ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      sendError(res, "Invalid query parameters", 400, result.error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join(", "));
      return;
    }
    req.validatedQuery = result.data;
    next();
  };
}

export function validateParams<T>(schema: z.ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      sendError(res, "Invalid route parameters", 400, result.error.errors.map(e => `${e.path.join(".")}: ${e.message}`).join(", "));
      return;
    }
    req.validatedParams = result.data;
    next();
  };
}

declare global {
  // Express's Request augmentation is declared as a namespace by design.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      validatedBody?: any;
      validatedQuery?: any;
      validatedParams?: any;
    }
  }
}