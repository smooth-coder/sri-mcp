import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  CaptchaDetectedError,
  LoginError,
  PortalError,
  ValidationError,
  WebServiceError,
} from "../errors.ts";

type ToolErrorResultOptions = {
  fallbackPrefix?: string;
};

export function toToolErrorResult(
  err: unknown,
  options: ToolErrorResultOptions = {},
): CallToolResult {
  if (err instanceof WebServiceError) {
    return {
      content: [
        {
          type: "text",
          text: `SRI web service error: estado=${err.estado}, mensajes: ${
            err.mensajes.length > 0 ? err.mensajes.join("; ") : "(none)"
          }`,
        },
      ],
      isError: true,
    };
  }

  if (
    err instanceof CaptchaDetectedError ||
    err instanceof LoginError ||
    err instanceof PortalError
  ) {
    return { content: [{ type: "text", text: err.message }], isError: true };
  }

  if (err instanceof ValidationError) {
    return {
      content: [{ type: "text", text: `Validation error: ${err.message}` }],
      isError: true,
    };
  }

  const prefix = options.fallbackPrefix ?? "Error";
  return {
    content: [
      {
        type: "text",
        text: `${prefix}: ${err instanceof Error ? err.message : String(err)}`,
      },
    ],
    isError: true,
  };
}
