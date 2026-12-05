import Link from "next/link";
import { Trophy, Users, Clock, Dices, Shuffle, ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AuthNavLink } from "@/components/nav/AuthNavLink";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata = {
  title: "Pickleball Team Challenge — điều lệ chung",
  description:
    "Điều lệ chung: đội 4 VĐV (2 Nam + 2 Nữ), mỗi trận 3 nội dung × 10 phút, điểm cộng dồn, tie-break Nam Nữ 5 điểm. Bốc thăm chia đội online bằng link riêng.",
};

const RULES = [
  {
    icon: Users,
    title: "Đội hình",
    lines: [
      "Mỗi đội 04 VĐV: 02 Nam + 02 Nữ (host có thể đổi số người/đội khi tạo giải).",
      "Chia trình A/B: mỗi đội đúng 1 Nam A + 1 Nam B + 1 Nữ A + 1 Nữ B.",
      "Mỗi trận 03 nội dung: Đôi Nam → Đôi Nữ → Đôi Nam Nữ.",
      "Đôi Nam Nữ: đội tự chọn 01 Nam + 01 Nữ trong đội hình.",
    ],
  },
  {
    icon: Clock,
    title: "Thể thức thi đấu",
    lines: [
      "Mỗi nội dung 10 phút, tổng 30 phút/trận.",
      "Điểm cộng dồn qua cả 3 nội dung — không reset khi sang nội dung mới.",
      "Hết 30 phút: đánh hết rally đang diễn ra rồi chốt điểm.",
      "Bằng điểm sau 30 phút → tie-break Đôi Nam Nữ 5 điểm.",
    ],
  },
  {
    icon: Dices,
    title: "Bốc thăm chia đội (online)",
    lines: [
      "Host nhập sẵn danh sách VĐV kèm giới tính và trình A/B.",
      "Host gửi mỗi VĐV một link riêng — mở link chỉ bốc được cho chính mình.",
      "Bấm bốc: quay ngẫu nhiên ~5 giây rồi công bố đội.",
      "Kết quả hiện realtime cho tất cả; đã vào đội thì không đổi được.",
      "Host có nút bốc hộ những người chưa bấm.",
    ],
  },
  {
    icon: Shuffle,
    title: "Bốc bảng A/B (link riêng từng đội)",
    lines: [
      "Chia đội xong, mỗi đội có 1 link riêng gửi cho đại diện đội.",
      "Đại diện mở link, bấm 1 lần → đội vào Bảng A hoặc Bảng B; đã bốc thì không đổi.",
      "Host theo dõi tiến độ và bốc hộ được cho từng đội hoặc tất cả đội còn lại.",
      "Bốc xong TẤT CẢ đội, hệ thống mới sinh lịch vòng bảng + nhánh loại trực tiếp.",
      "Bảng luôn chia đều (nửa A, nửa B) nhưng thứ tự vào bảng là ngẫu nhiên.",
    ],
  },
  {
    icon: Trophy,
    title: "Vòng bảng & loại trực tiếp",
    lines: [
      "Chia 2 bảng, đấu vòng tròn 1 lượt. Thắng 3 điểm, thua 0.",
      "Nhất & Nhì mỗi bảng vào bán kết (Series A).",
      "Hạng 3 bảng A gặp hạng 3 bảng B → tranh Series B.",
      "Xếp hạng bằng điểm: đối đầu → hiệu số → tổng điểm ghi được.",
    ],
  },
];

export default function TcLandingPage() {
  return (
    <div className="flex flex-col flex-1">
      <header className="border-b">
        <div className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <Trophy className="size-5 text-primary" />
            Hội Nhóm Pickleball
          </Link>
          <div className="flex items-center gap-2">
            <AuthNavLink />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        <Link
          href="/"
          className="mb-4 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-1 size-3" /> Trang chủ
        </Link>

        <div className="mb-6 space-y-2">
          <h1 className="text-3xl font-black tracking-tight">
            Pickleball Team Challenge
          </h1>
          <p className="text-muted-foreground">
            Điều lệ chung · số đội tuỳ giải · mỗi trận 3 nội dung × 10 phút
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <Link
              href="/tc/new"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-base font-medium text-primary-foreground shadow-sm transition-all hover:bg-primary/90 active:scale-[0.98]"
            >
              <Dices className="size-4" /> Tạo giải &amp; bốc thăm
            </Link>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {RULES.map((r) => (
            <Card key={r.title}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <r.icon className="size-4 text-primary" /> {r.title}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm text-muted-foreground">
                  {r.lines.map((l) => (
                    <li key={l}>· {l}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">Quy định khi đội thiếu VĐV</CardTitle>
            <CardDescription>
              Áp dụng khi một đội không đủ người — BTC công bố trước khi thi đấu
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-muted-foreground">
            <p>
              · Thiếu 1 Nam hoặc 1 Nữ và không có người thay: vẫn đá các nội dung
              còn đủ người; nội dung thiếu người tính là <strong>thua</strong>,
              đối phương được <strong>cộng 5 điểm</strong>.
            </p>
            <p>
              · Đội thiếu người không được cộng điểm trong chặng đó. Nếu còn đủ
              01 Nam + 01 Nữ thì tiếp tục đá nội dung Đôi Nam Nữ.
            </p>
            <p>
              · Không đủ đội hình cho 2/3 nội dung → đội xác định thua trận.
            </p>
          </CardContent>
        </Card>

        <p className="mt-4 text-xs text-muted-foreground">
          Điều lệ chung — BTC từng giải có thể điều chỉnh số đội, số người/đội và
          thời lượng, miễn công bố trước khi bốc thăm.
        </p>
      </main>
    </div>
  );
}
