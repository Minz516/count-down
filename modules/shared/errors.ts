/**
 * Project-wide typed error hierarchy. Repositories/services throw these;
 * nothing else formats a failure - a component's catch block passes it to
 * `lib/errorText.ts`, which decides what a person gets to read.
 */
export class AppError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
  }
}

/** A rule the caller violated before any database call was made (e.g. a missing field). */
export class ValidationError extends AppError {
  constructor(message: string) {
    super("validation_failed", message);
    this.name = "ValidationError";
  }
}

/** The action requires a signed-in user and none was found. */
export class NotAuthenticatedError extends AppError {
  constructor(message = "Your session has ended. Sign in again to continue.") {
    super("not_authenticated", message);
    this.name = "NotAuthenticatedError";
  }
}

/** The link in a password email is too old, was used already, or was copied incompletely. */
export class ResetLinkError extends AppError {
  constructor() {
    super("reset_link_invalid", "This link has expired or was already used.");
    this.name = "ResetLinkError";
  }
}

/** The password is right, but the code from the sign-up email was never typed in. */
export class EmailNotConfirmedError extends AppError {
  constructor() {
    super("email_not_confirmed", "Your email is not confirmed yet. Sign in with the email itself to get a code.");
    this.name = "EmailNotConfirmedError";
  }
}

/** The request never reached the server. */
export class NetworkError extends AppError {
  constructor(message = "Failed to fetch") {
    super("network_error", message);
    this.name = "NetworkError";
  }
}

/** Supabase (or any other data store) rejected the operation. The message is for logs, not for people. */
export class DatabaseError extends AppError {
  constructor(message: string) {
    super("database_error", message);
    this.name = "DatabaseError";
  }
}
