import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionRegion,
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
  type AuthError,
  type Session,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import {
  AppError,
  EmailNotConfirmedError,
  NetworkError,
  NotAuthenticatedError,
  ResetLinkError,
  ValidationError,
} from "@/modules/shared/errors";
import { PASSWORD_RULE } from "@/lib/passwordStrength";

export type OAuthProvider = "google" | "discord" | "github";

const EMAIL_IN_USE = "That email is already in use. Sign in or reset your password instead.";
const TOO_MANY_ATTEMPTS = "Too many attempts. Please wait a few minutes and try again.";
const WRONG_CODE = "That code is wrong or has expired.";
const CODE_JUST_SENT = "A code was sent less than a minute ago. Please wait a moment and try again.";

function toAuthError(error: AuthError): AppError {
  if (error.code === "over_request_rate_limit") return new ValidationError(TOO_MANY_ATTEMPTS);
  return new AppError("auth_failed", error.message);
}

function toUsernameSignInError(error: unknown): AppError {
  if (error instanceof FunctionsFetchError) return new NetworkError();
  const status = error instanceof FunctionsHttpError ? (error.context as Response).status : 0;
  if (status === 400 || status === 401) return new ValidationError("Invalid username/email or password.");
  if (status === 403) return new EmailNotConfirmedError();
  if (status === 429) return new ValidationError(TOO_MANY_ATTEMPTS);
  return new AppError("database_error", "The username-sign-in function failed.");
}

/**
 * All Supabase Auth calls live here - nothing outside this module calls
 * `supabase.auth.*` or the `username-sign-in` Edge Function directly.
 * Business rules (username/password validation, username-or-email sign-in)
 * live in `auth.service.ts` - this file is data access only.
 */
export const authRepository = {
  async signInWithPassword(supabase: SupabaseClient, email: string, password: string): Promise<void> {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error?.code === "email_not_confirmed") throw new EmailNotConfirmedError();
    if (error) throw new AppError("auth_failed", error.message);
  },

  /** Goes through the username-sign-in Edge Function: the browser never learns the email of a
   * username, and a wrong name and a wrong password get the same answer. */
  async signInWithUsername(supabase: SupabaseClient, username: string, password: string): Promise<void> {
    const { data, error } = await supabase.functions.invoke<{ access_token: string; refresh_token: string }>(
      "username-sign-in",
      // Next to the database. Left alone, Supabase picks the region nearest to the visitor, and the
      // two requests the function makes then cross the sea.
      { body: { username, password }, region: FunctionRegion.ApSoutheast1 },
    );
    if (error || !data) throw toUsernameSignInError(error);

    const { error: sessionError } = await supabase.auth.setSession(data);
    if (sessionError) throw new AppError("auth_failed", sessionError.message);
  },

  /** Returns whether a session was issued immediately - false when Supabase Auth's
   * "Confirm email" setting is on, since signUp() then returns a user but no session
   * until the code from the email is typed in (a Dashboard toggle, not something this
   * codebase controls). */
  async signUp(
    supabase: SupabaseClient,
    email: string,
    password: string,
    username: string,
  ): Promise<{ hasSession: boolean }> {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { username } } });
    if (error?.code === "user_already_exists") throw new ValidationError(EMAIL_IN_USE);
    if (error) throw new AppError("auth_failed", error.message);
    // With "Confirm email" on, Supabase hides that the address has an account: it answers with a
    // made-up user without identities and sends no email. Saying so is a choice of this site,
    // because people waited for an email that never came.
    if (data.user?.identities?.length === 0) throw new ValidationError(EMAIL_IN_USE);
    return { hasSession: data.session !== null };
  },

  /** Confirms the address of a new account and signs the person in. */
  async confirmEmail(supabase: SupabaseClient, email: string, code: string): Promise<void> {
    const { error } = await supabase.auth.verifyOtp({ type: "email", email, token: code });
    // Supabase gives the same answer for a wrong code and for an old one.
    if (error) throw error.code === "otp_expired" ? new ValidationError(WRONG_CODE) : toAuthError(error);
  },

  /** The code sent before stops working. */
  async sendNewCode(supabase: SupabaseClient, email: string): Promise<void> {
    const { error } = await supabase.auth.resend({ type: "signup", email });
    if (error?.code === "over_email_send_rate_limit") throw new ValidationError(CODE_JUST_SENT);
    if (error) throw toAuthError(error);
  },

  /** Browser-only: supabase-js navigates the page to the provider's consent screen itself
   * (window.location.assign) once this resolves without error - no manual redirect needed. */
  async signInWithOAuth(supabase: SupabaseClient, provider: OAuthProvider, redirectTo: string): Promise<void> {
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) throw new AppError("auth_failed", error.message);
  },

  /** Resolves the same way whether or not the address has an account. The link in the email is set
   * in the Supabase email template (supabase/templates/recovery.html), not here. */
  async sendPasswordReset(supabase: SupabaseClient, email: string): Promise<void> {
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    // Supabase only sends to an address that has an account, so "asked too often" and a mail server
    // that fails (status 500, see the Auth logs) would tell a stranger that this one does.
    if (!error || error.code === "over_email_send_rate_limit" || error.status === 500) return;
    throw toAuthError(error);
  },

  /** Works once, and signs the person in. */
  async acceptResetLink(supabase: SupabaseClient, tokenHash: string): Promise<void> {
    const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
    if (error) throw error.code === "otp_expired" ? new ResetLinkError() : toAuthError(error);
  },

  /** Supabase Auth ends every other session of the account when its password changes. */
  async updatePassword(supabase: SupabaseClient, password: string): Promise<void> {
    const { error } = await supabase.auth.updateUser({ password });
    if (!error) return;
    if (error.code === "same_password") {
      // The account already has this password, so nothing changed and the other sessions still run.
      const { error: signOutError } = await supabase.auth.signOut({ scope: "others" });
      if (signOutError) throw toAuthError(signOutError);
      return;
    }
    if (error.code === "weak_password") throw new ValidationError(PASSWORD_RULE);
    throw isAuthSessionMissingError(error) ? new ResetLinkError() : toAuthError(error);
  },

  async getSession(supabase: SupabaseClient): Promise<Session | null> {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw toAuthError(error);
    return data.session;
  },

  async startSession(supabase: SupabaseClient, { access_token, refresh_token }: Session): Promise<void> {
    const { error } = await supabase.auth.setSession({ access_token, refresh_token });
    if (error) throw toAuthError(error);
  },

  async signOut(supabase: SupabaseClient): Promise<void> {
    const { error } = await supabase.auth.signOut();
    if (error) throw new AppError("auth_failed", error.message);
  },

  async getCurrentUser(supabase: SupabaseClient): Promise<User | null> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user;
  },

  /** For actions: throws instead of returning `null`, so a form can say why nothing was saved. */
  async requireUser(supabase: SupabaseClient): Promise<User> {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (user) return user;
    throw isAuthRetryableFetchError(error) ? new NetworkError() : new NotAuthenticatedError();
  },
};
