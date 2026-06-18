export class CaptchaDetectedError extends Error {
  readonly code = "CAPTCHA_DETECTED" as const;
  constructor(message = "SRI portal captcha detected; login aborted") {
    super(message);
    this.name = "CaptchaDetectedError";
  }
}

export class LoginError extends Error {
  readonly code = "LOGIN_ERROR" as const;
  constructor(message = "SRI portal login failed") {
    super(message);
    this.name = "LoginError";
  }
}

export class PortalError extends Error {
  readonly code = "PORTAL_ERROR" as const;
  constructor(message = "SRI portal error") {
    super(message);
    this.name = "PortalError";
  }
}

export class WebServiceError extends Error {
  readonly code = "WEBSERVICE_ERROR" as const;
  constructor(
    public estado: string,
    public mensajes: string[],
  ) {
    super(`SRI web service error: estado=${estado}`);
    this.name = "WebServiceError";
  }
}

export class ValidationError extends Error {
  readonly code = "VALIDATION_ERROR" as const;
  constructor(message = "Invalid input") {
    super(message);
    this.name = "ValidationError";
  }
}
