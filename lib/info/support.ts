import type { InfoPage } from "./types";
import type { Locale } from "@/lib/i18n";

export const support: Record<Locale, InfoPage> = {
  en: {
    title: "Support",
    intro: ["Need help with the Countdown web site or the Tempity app? Write to tempity516@gmail.com. Tell us what you tapped and what you saw, with a picture if you can. Never send a password or a confirmation code; we will not ask for one."],
    sections: [
      {
        title: "Report something offensive",
        body: [
          "In the app, open the group → Group settings → Report this group. Nobody in the group is told. We look at it within 48 hours, and may remove content or close an account. If you only use the web, report it by email.",
        ],
      },
      {
        title: "Block someone",
        body: [
          "In the app, open the group → Group settings, tap their name → Block.",
        ],
      },
      {
        title: "A reminder did not come",
        body: [
          "In the app, open Settings → Reminders and send a test notification. If nothing comes, look at Focus and at the notification settings of the iPhone. After you sign out, the iPhone stops reminding you until you sign in again.",
        ],
      },
      {
        title: "An event has disappeared",
        body: [
          "Past events delete themselves after about a day. Weekly events move on to the next week.",
        ],
      },
      {
        title: "Forgot your password",
        body: [
          "Choose Forgot password where you sign in.",
        ],
      },
      {
        title: "Delete your account",
        body: [
          "In the app: Settings → Delete account. If you only use the web, write to us from the email of your account.",
        ],
      },
    ],
  },
  vi: {
    title: "Hỗ trợ",
    intro: ["Cần giúp với web Countdown hoặc app Tempity? Viết cho tempity516@gmail.com. Hãy kể bạn đã bấm gì và thấy gì, kèm ảnh chụp nếu được. Đừng gửi mật khẩu hay mã xác nhận; chúng tôi không bao giờ hỏi."],
    sections: [
      {
        title: "Báo nội dung xấu",
        body: [
          "Trong app, mở nhóm → Cài đặt nhóm → Báo cáo nhóm. Không ai trong nhóm biết. Chúng tôi xem trong vòng 48 giờ và có thể xóa nội dung hoặc khóa tài khoản. Nếu chỉ dùng web, hãy báo qua email.",
        ],
      },
      {
        title: "Chặn một người",
        body: [
          "Trong app, mở nhóm → Cài đặt nhóm, chạm vào tên người đó → Chặn.",
        ],
      },
      {
        title: "Không thấy nhắc hẹn",
        body: [
          "Trong app, vào Cài đặt → Nhắc hẹn và gửi thử một thông báo. Nếu không thấy gì, hãy xem chế độ Tập trung và cài đặt thông báo của iPhone. Khi đăng xuất, iPhone ngừng nhắc cho tới khi bạn đăng nhập lại.",
        ],
      },
      {
        title: "Sự kiện biến mất",
        body: [
          "Sự kiện đã qua tự xóa sau khoảng một ngày. Sự kiện hằng tuần chuyển sang tuần sau.",
        ],
      },
      {
        title: "Quên mật khẩu",
        body: [
          "Chọn Quên mật khẩu ở màn đăng nhập.",
        ],
      },
      {
        title: "Xóa tài khoản",
        body: [
          "Trong app: Cài đặt → Xóa tài khoản. Nếu chỉ dùng web, hãy viết cho chúng tôi từ email của tài khoản.",
        ],
      },
    ],
  },
};
