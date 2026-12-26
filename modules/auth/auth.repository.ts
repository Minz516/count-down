import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionRegion,
  isAuthRetryableFetchError,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import { AppError, NetworkError, NotAuthenticatedError, ValidationError } from "@/modules/shared/errors";

export type OAuthProvider = "google" | "discord" | "github";

function toUsernameSignInError(error: unknown): AppError {
  if (error instanceof FunctionsFetchError) return new NetworkError();
  const status = error instanceof FunctionsHttpError ? (error.context as Response).status : 0;
  if (status === 400 || status === 401) return new ValidationError("Invalid username/email or password.");
  if (status === 403) return new AppError("auth_failed", "Email not confirmed");
  if (status === 429) return new ValidationError("Too many attempts. Please wait a few minutes and try again.");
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
   * until the confirmation link is clicked (a Dashboard toggle, not something this
   * codebase controls). */
  async signUp(
    supabase: SupabaseClient,
    email: string,
    password: string,
    username: string,
  ): Promise<{ hasSession: boolean }> {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { username } } });
    if (error) throw new AppError("auth_failed", error.message);
    return { hasSession: data.session !== null };
  },

  /** Browser-only: supabase-js navigates the page to the provider's consent screen itself
   * (window.location.assign) once this resolves without error - no manual redirect needed. */
  async signInWithOAuth(supabase: SupabaseClient, provider: OAuthProvider, redirectTo: string): Promise<void> {
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) throw new AppError("auth_failed", error.message);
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
