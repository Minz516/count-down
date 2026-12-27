import { AuthApiError, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { createT } from "@/lib/i18n";
import { authInterface } from "@/modules/auth/auth.interface";

const IN_USE = "That email is already in use. Sign in or reset your password instead.";
const INPUT = { username: "alice", email: "alice@example.com", password: "New-pass1", confirmPassword: "New-pass1" };

const signUp = (answer: { data?: object; error?: Error }) =>
  authInterface.signUp(
    { auth: { signUp: async () => ({ data: { user: null, session: null }, error: null, ...answer }) } } as unknown as SupabaseClient,
    INPUT,
  );

// With "Confirm email" on, Supabase answers a used address with a made-up user that has no
// identities, and sends no email.
test("an address that has an account is refused, not sent to an empty inbox", async () => {
  await expect(signUp({ data: { user: { id: "made-up", identities: [] }, session: null } })).rejects.toThrow(IN_USE);
});

test("the same answer when Supabase says it with an error", async () => {
  await expect(signUp({ error: new AuthApiError("User already registered", 422, "user_already_exists") })).rejects.toThrow(IN_USE);
});

test("a new address waits for the email", async () => {
  const user = { id: "new", identities: [{ provider: "email" }] };
  await expect(signUp({ data: { user, session: null } })).resolves.toEqual({ hasSession: false });
});

test("a taken username is still named as such", async () => {
  await expect(signUp({ error: new AuthApiError("Username already taken", 400, undefined) })).rejects.toThrow(
    "That username is already taken.",
  );
});

test("a username with a listed word is named as the reason, in both languages", async () => {
  const reason = "That username has a word that is not allowed. Choose another one.";
  await expect(signUp({ error: new AuthApiError("Content not allowed", 400, undefined) })).rejects.toThrow(reason);
  expect(createT("vi").text(reason)).toBe("Tên người dùng này có từ không được phép. Hãy chọn tên khác.");
});

test("the message is there in Vietnamese too", () => {
  expect(createT("vi").text(IN_USE)).toBe("Email này đã có người sử dụng. Hãy đăng nhập hoặc đặt lại mật khẩu.");
});
