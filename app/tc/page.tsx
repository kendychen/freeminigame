import Link from "next/link";
import { Trophy, Users, Clock, Dices, ArrowLeft } from "lucide-react";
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
  title: "Pickleball Team Challenge — thể lệ & bốc thăm",
  description:
    "8 đội × 4 VĐV (2 Nam + 2 Nữ). Mỗi trận 3 nội dung × 10 phút, điểm cộng dồn, tie-break Nam Nữ 5 điểm.",
};

const RULES = [
  {
    icon: Users,
    title: "Đội hình",
    lines: [
      "Mỗi Team 04 VĐV: 02 Nam + 02 Nữ.",
      "Mỗi trận 03 nội dung: Đôi Nam → Đôi Nữ → Đôi Nam Nữ.",
      "Đôi Nam Nữ: Team tự chọn 01 Nam + 01 Nữ trong đội hình.",
    ],
  },
  {
    icon: Clock,
    title: "Thể thức",
    lines: [
      "Mỗi nội dung 10 phút, tổng 30 phút/trận.",
      "Điểm cộng dồn qua cả 3 nội dung — không reset.",
      "Hết 30 phút: đánh hết rally đang diễn ra rồi chốt điểm.",
      "Bằng điểm sau 30 phút → tie-break Đôi Nam Nữ 5 điểm.",
    ],
  },
  {
    icon: Dices,
    title: "Bốc thăm online",
    lines: [
      "VĐV vào link, tự nhập tên + giới tính.",
      "Host bấm quay: mỗi lượt bốc 2 Nam + 2 Nữ vào một đội.",
      "Tất cả cùng thấy kết quả realtime, không ai đọc trước được.",
    ],
  },
  {
    icon: Trophy,
    title: "Vòng bảng & loại",
    lines: [
      "8 đội chia 2 bảng, vòng tròn 1 lượt. Thắng 3 điểm, thua 0.",
      "Nhất & Nhì mỗi bảng vào bán kết Series A.",
      "Hạng 3 bảng A vs hạng 3 bảng B → tranh Series B.",
      "Bằng điểm: đối đầu → hiệu số → tổng điểm.",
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
            8 đội × 4 VĐV · 3 nội dung × 10 phút · bốc thăm chia đội online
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
            <CardTitle className="text-base">Quy định thiếu VĐV</CardTitle>
            <CardDescription>Như thể lệ CLB HappyPic</CardDescription>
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
      </main>
    </div>
  );
}
