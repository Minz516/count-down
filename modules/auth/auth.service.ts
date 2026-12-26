import type { SupabaseClient } from "@supabase/supabase-js";
import { authRepository, type OAuthProvider } from "./auth.repository";
import { ValidationError } from "@/modules/shared/errors";
import { isPasswordStrong } from "@/lib/passwordStrength";

export interface SignUpInput {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export const authService = {
  /**
   * Validates the signup form's rules before ever
   * calling Supabase - mirrors `events.service.ts`'s `assertValidInput` shape.
   */
  async signUp(supabase: SupabaseClient, input: SignUpInput): Promise<{ hasSession: boolean }> {
    const username = input.username.trim();
    const email = input.email.trim();

    if (!username) {
      throw new ValidationError("Username is required.");
    }
    if (!email) {
      throw new ValidationError("Email is required.");
    }
    if (input.password !== input.confirmPassword) {
      throw new ValidationError("Passwords do not match.");
    }
    // Re-checked here, not just in AuthForm.tsx's live checklist - the service layer is
    // the boundary that must not trust its caller blindly (events.service.ts's
    // assertValidInput follows the same rule).
    if (!isPasswordStrong(input.password)) {
      throw new ValidationError(
        "Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number, and a special character.",
      );
    }

    try {
      return await authRepository.signUp(supabase, email, input.password, username);
    } catch (err) {
      // Translates handle_new_user()'s raised Postgres exception (supabase/schema.sql)
      // into a friendly message - same pattern as groups.service.ts's joinGroup.
      const message = err instanceof Error ? err.message : "";
      if (message.includes("Username already taken")) {
        throw new ValidationError("That username is already taken.");
      }
      throw err;
    }
  },

  /**
   * Signs in with either an email or a username - an
   * "@" is treated as an email; anything else is a username, which only the server can
   * match to an account (supabase/functions/username-sign-in).
   */
  async signInWithIdentifier(supabase: SupabaseClient, identifier: string, password: string): Promise<void> {
    const trimmed = identifier.trim();
    if (!trimmed) {
      throw new ValidationError("Enter your username or email.");
    }

    if (trimmed.includes("@")) {
      await authRepository.signInWithPassword(supabase, trimmed, password);
      return;
    }

    await authRepository.signInWithUsername(supabase, trimmed, password);
  },

  /** `redirectTo` is supplied by the caller rather than constructed here, keeping this
   * module free of `window` references like the rest of it. */
  signInWithOAuth(supabase: SupabaseClient, provider: OAuthProvider, redirectTo: string): Promise<void> {
    return authRepository.signInWithOAuth(supabase, provider, redirectTo);
  },

  signOut(supabase: SupabaseClient): Promise<void> {
    return authRepository.signOut(supabase);
  },

  getCurrentUser: authRepository.getCurrentUser,
  requireUser: authRepository.requireUser,
};
