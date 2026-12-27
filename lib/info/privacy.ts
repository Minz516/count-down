import type { InfoPage } from "./types";
import type { Locale } from "@/lib/i18n";

/** Change the date when the text changes. */
export const privacy: Record<Locale, InfoPage> = {
  en: {
    title: "Privacy",
    updated: "Updated: December 27, 2026",
    intro: ["This page covers the Countdown web site and the Tempity app for iPhone. Both are run by Tempity and share one account. Contact: tempity516@gmail.com."],
    sections: [
      {
        title: "What we keep",
        body: [
          [
            { label: "Account:", text: "your email, username, a picture if you add one, and your password in hashed form. If you sign in with Google, Discord or GitHub, they send us your email and basic profile details, never your password." },
            { label: "Your content:", text: "events, descriptions, checklists, the groups you are in and the people you have blocked." },
            { label: "Web settings, if you use them:", text: "the address for Discord messages, and access tokens for other tools. Tokens are only kept in hashed form." },
            { label: "Reports:", text: "the reason you give and what the group contained at that moment." },
            { label: "Against abuse:", text: "the times of attempts to join a group and to sign in with a username." },
          ],
        ],
      },
      {
        title: "What we use it for",
        body: [
          "To show the same dates on the web and on your iPhone, to send account emails and the digests you turned on, to deal with reports, and to keep the service safe. We do not sell data, show ads, or follow you across other apps and web sites.",
        ],
      },
      {
        title: "Who can see it",
        body: [
          [
            { text: "Your own events and all your checklists are only shown to you." },
            { text: "Members of a group see its dates, and the names and pictures of the others." },
            { text: "Profile pictures have a public address: anyone who has the exact address can open one." },
            { text: "We only look at content to deal with a report, when you ask us for help, or when the law requires it." },
          ],
        ],
      },
      {
        title: "Who processes data for us",
        body: [
          "We use providers for the following:",
          [
            { label: "Database:", text: "keeps accounts, content and pictures, in Singapore." },
            { label: "Web server:", text: "runs the web site." },
            { label: "Email service:", text: "sends the emails that confirm an account or reset a password." },
            { label: "Error tracking:", text: "receives errors from the web site, without IP addresses or cookies. The iPhone app does not use it." },
            { label: "Backup storage:", text: "keeps the encrypted backups." },
          ],
          "They may process data outside your country, and may only use it to provide their service to us, and have to protect it at least as well as this page promises. Write to us if you want to know who they are.",
          "If you turn on a Discord digest yourself, your dates are sent to the Discord channel you choose.",
        ],
      },
      {
        title: "What stays on your iPhone",
        body: [
          "Your reminders, your settings and the entries of your other calendars. An entry only leaves the iPhone when you add it to your events, or write it into the calendar \"Tempity\" while syncing is on. You can turn off access to Calendar, Photos and Notifications in the settings of the iPhone at any time.",
        ],
      },
      {
        title: "How long we keep it",
        body: [
          [
            { text: "Past events delete themselves after about a day. Weekly events stay until you delete them." },
            { text: "Your account and everything else stay until you delete them." },
            { text: "A report keeps a copy of the group at that moment: its dates, and the names and picture addresses of its members. It is deleted 180 days after it has been dealt with, also when an account was deleted before." },
            { text: "Encrypted backups are deleted after at most 90 days." },
          ],
        ],
      },
      {
        title: "Deleting your account, and your rights",
        body: [
          "In the app: Settings → Delete account. Your profile, picture, own events and checklists are deleted from the live service at once. Dates you added to a group stay with the group and no longer carry your name. Backups expire after at most 90 days.",
          "You can also write to us to get a copy of your data, correct it, withdraw your consent or have your account deleted.",
        ],
      },
      {
        title: "Cookies on the web",
        body: [
          "Only to keep you signed in and to remember your language.",
        ],
      },
      {
        title: "Children",
        body: [
          "The service is not meant for people under 13. If you know of a younger child using it, tell us and we will delete the account.",
        ],
      },
      {
        title: "Changes to this page",
        body: [
          "We change the date at the top, and tell you in the app or by email when a change is important.",
        ],
      },
    ],
  },
  vi: {
    title: "Quyền riêng tư",
    updated: "Cập nhật: 27/12/2026",
    intro: ["Trang này áp dụng cho web Countdown và app Tempity trên iPhone. Cả hai do Tempity vận hành và dùng chung một tài khoản. Liên hệ: tempity516@gmail.com."],
    sections: [
      {
        title: "Chúng tôi lưu những gì",
        body: [
          [
            { label: "Tài khoản:", text: "email, tên người dùng, ảnh đại diện nếu bạn thêm, và mật khẩu ở dạng đã băm. Nếu bạn đăng nhập bằng Google, Discord hoặc GitHub, chúng tôi nhận email và thông tin hồ sơ cơ bản từ họ, không nhận mật khẩu." },
            { label: "Nội dung của bạn:", text: "sự kiện, mô tả, việc cần làm, nhóm bạn tham gia và danh sách người bạn đã chặn." },
            { label: "Cài đặt trên web nếu bạn dùng:", text: "địa chỉ gửi tin Discord và mã truy cập cho công cụ khác. Mã chỉ được lưu ở dạng băm." },
            { label: "Báo cáo:", text: "lý do bạn viết và nội dung nhóm lúc đó." },
            { label: "Để chống lạm dụng:", text: "thời điểm thử vào nhóm và thử đăng nhập bằng tên người dùng." },
          ],
        ],
      },
      {
        title: "Chúng tôi dùng để làm gì",
        body: [
          "Để hiện cùng các ngày trên web và iPhone, gửi thư về tài khoản, gửi bản tin bạn đã bật, xử lý báo cáo và giữ dịch vụ an toàn. Chúng tôi không bán dữ liệu, không có quảng cáo và không theo dõi bạn qua các app hay web khác.",
        ],
      },
      {
        title: "Ai thấy được",
        body: [
          [
            { text: "Sự kiện cá nhân và việc cần làm chỉ hiện với bạn." },
            { text: "Thành viên trong nhóm thấy các ngày của nhóm, cùng tên và ảnh của nhau." },
            { text: "Ảnh đại diện nằm ở một địa chỉ công khai: ai có đúng địa chỉ thì mở được." },
            { text: "Người vận hành chỉ xem nội dung khi xử lý báo cáo, khi bạn nhờ hỗ trợ hoặc khi luật yêu cầu." },
          ],
        ],
      },
      {
        title: "Bên nào xử lý dữ liệu thay chúng tôi",
        body: [
          "Chúng tôi thuê các nhà cung cấp cho những việc sau:",
          [
            { label: "Cơ sở dữ liệu:", text: "giữ tài khoản, nội dung và ảnh, đặt tại Singapore." },
            { label: "Máy chủ web:", text: "chạy trang web." },
            { label: "Dịch vụ gửi thư:", text: "gửi thư xác nhận và đặt lại mật khẩu." },
            { label: "Dịch vụ theo dõi lỗi:", text: "nhận báo lỗi từ trang web, không kèm địa chỉ IP hay cookie. App iPhone không dùng." },
            { label: "Nơi lưu bản sao lưu:", text: "giữ bản sao lưu đã mã hóa." },
          ],
          "Các bên này có thể xử lý dữ liệu ở ngoài nước bạn. Họ chỉ được dùng dữ liệu để cung cấp dịch vụ cho chúng tôi, và phải bảo vệ dữ liệu ít nhất như trang này đã hứa. Muốn biết tên từng bên, hãy viết cho chúng tôi.",
          "Nếu bạn tự bật bản tin Discord, các ngày của bạn được gửi tới kênh Discord mà bạn chọn.",
        ],
      },
      {
        title: "Những gì chỉ nằm trên iPhone",
        body: [
          "Nhắc hẹn, cài đặt, và nội dung các bộ lịch khác của bạn. Một mục trong Lịch chỉ rời iPhone khi bạn thêm nó vào sự kiện, hoặc viết nó vào bộ lịch \"Tempity\" lúc đang bật đồng bộ. Bạn có thể tắt quyền Lịch, Ảnh và Thông báo trong Cài đặt của iPhone bất cứ lúc nào.",
        ],
      },
      {
        title: "Giữ bao lâu",
        body: [
          [
            { text: "Sự kiện đã qua tự xóa sau khoảng một ngày. Sự kiện hằng tuần ở lại tới khi bạn xóa." },
            { text: "Tài khoản và nội dung còn lại được giữ tới khi bạn xóa." },
            { text: "Báo cáo giữ một bản sao của nhóm lúc đó: các ngày, tên và địa chỉ ảnh của thành viên. Báo cáo được xóa 180 ngày sau khi xử lý xong, kể cả khi tài khoản đã bị xóa trước đó." },
            { text: "Bản sao lưu đã mã hóa tự xóa sau tối đa 90 ngày." },
          ],
        ],
      },
      {
        title: "Xóa tài khoản và các quyền của bạn",
        body: [
          "Trong app: Cài đặt → Xóa tài khoản. Hồ sơ, ảnh, sự kiện cá nhân và việc cần làm được xóa khỏi hệ thống đang chạy ngay lúc đó. Sự kiện bạn đã thêm vào nhóm ở lại với nhóm và không còn mang tên bạn. Bản sao lưu hết hạn sau tối đa 90 ngày.",
          "Bạn cũng có thể viết cho chúng tôi để xin bản sao dữ liệu, sửa dữ liệu, rút lại đồng ý hoặc xóa tài khoản.",
        ],
      },
      {
        title: "Cookie trên web",
        body: [
          "Chỉ dùng cookie để giữ bạn đăng nhập và nhớ ngôn ngữ.",
        ],
      },
      {
        title: "Trẻ em",
        body: [
          "Dịch vụ không dành cho người dưới 13 tuổi. Nếu bạn biết có trẻ nhỏ hơn đang dùng, hãy báo để chúng tôi xóa tài khoản.",
        ],
      },
      {
        title: "Khi trang này thay đổi",
        body: [
          "Chúng tôi đổi ngày ở đầu trang, và báo trong app hoặc qua thư nếu thay đổi quan trọng.",
        ],
      },
    ],
  },
};
