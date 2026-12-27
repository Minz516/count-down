import { expect, test } from "@playwright/test";
import { errorText } from "../lib/errorText";
import { createT } from "../lib/i18n";
import { AppError, DatabaseError, NetworkError, NotAuthenticatedError, ValidationError } from "../modules/shared/errors";

const en = createT("en");
const vi = createT("vi");

test.describe("errorText: what a person reads when something fails", () => {
  test("messages written for people are shown, in the language of the interface", () => {
    expect(errorText(new ValidationError("Group name is required."), en)).toBe("Group name is required.");
    expect(errorText(new ValidationError("Group name is required."), vi)).toBe("Vui lòng nhập tên nhóm.");
    expect(errorText(new NotAuthenticatedError(), en)).toBe("Your session has ended. Sign in again to continue.");
    expect(errorText(new AppError("auth_failed", "Invalid login credentials"), vi)).toBe(
      "Tên người dùng/email hoặc mật khẩu không đúng.",
    );
  });

  test("a request that never arrived asks to check the connection, whatever the browser calls it", () => {
    const raw = [
      new TypeError("Failed to fetch"),
      new TypeError("NetworkError when attempting to fetch resource."),
      new TypeError("Load failed"),
      new DatabaseError("TypeError: Failed to fetch"),
      new AppError("auth_failed", "Failed to fetch"),
      new NetworkError(),
    ];
    for (const error of raw) expect(errorText(error, en, "error.addItem"), error.message).toBe(en("error.network"));
  });

  test("a listed word is named as the reason, whichever way the refusal arrives", () => {
    const raw = [
      new DatabaseError("Content not allowed"),
      new AppError("auth_failed", "Content not allowed"),
    ];
    for (const error of raw) {
      expect(errorText(error, en, "error.addItem")).toBe("This has a word that is not allowed. Change it and try again.");
      expect(errorText(error, vi)).toBe("Nội dung có từ không phù hợp. Hãy sửa rồi thử lại.");
    }
  });

  test("text from the database, the file store or JavaScript never reaches the screen", () => {
    const raw = [
      new DatabaseError('new row violates row-level security policy for table "events"'),
      new AppError("avatar_upload_failed", "new row violates row-level security policy"),
      new AppError("auth_failed", "Database error saving new user"),
      new TypeError("Cannot read properties of undefined (reading 'id')"),
      "a thrown string",
      undefined,
    ];
    for (const error of raw) expect(errorText(error, en), String(error)).toBe(en("error.generic"));
    expect(errorText(raw[0], vi, "error.addItem")).toBe(vi("error.addItem"));
  });
});
