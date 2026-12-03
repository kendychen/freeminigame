"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Dices, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { levelQuota } from "@/lib/tc/rules";

function splitNames(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((n) => n.trim())
    .filter(Boolean);
}

export default function NewTcPage() {
  const router = useRouter();
  const [title, setTitle] = useState("Pickleball Team Challenge");
  const [teamCount, setTeamCount] = useState(8);
  const [malePerTeam, setMalePerTeam] = useState(2);
  const [femalePerTeam, setFemalePerTeam] = useState(2);
  const [maleAText, setMaleAText] = useState("");
  const [maleBText, setMaleBText] = useState("");
  const [femaleAText, setFemaleAText] = useState("");
  const [femaleBText, setFemaleBText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const maleA = splitNames(maleAText);
  const maleB = splitNames(maleBText);
  const femaleA = splitNames(femaleAText);
  const femaleB = splitNames(femaleBText);
  const qM = levelQuota(malePerTeam);
  const qF = levelQuota(femalePerTeam);
  const needMaleA = teamCount * qM.a;
  const needMaleB = teamCount * qM.b;
  const needFemaleA = teamCount * qF.a;
  const needFemaleB = teamCount * qF.b;
  const enough =
    maleA.length >= needMaleA &&
    maleB.length >= needMaleB &&
    femaleA.length >= needFemaleA &&
    femaleB.length >= needFemaleB;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enough) {
      toast({
        title: "Chưa đủ VĐV",
        description: `Cần ${needMaleA} Nam A, ${needMaleB} Nam B, ${needFemaleA} Nữ A, ${needFemaleB} Nữ B`,
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    try {
      const players = [
        ...maleA.map((name) => ({ name, gender: "M", level: "A" })),
        ...maleB.map((name) => ({ name, gender: "M", level: "B" })),
        ...femaleA.map((name) => ({ name, gender: "F", level: "A" })),
        ...femaleB.map((name) => ({ name, gender: "F", level: "B" })),
      ];
      const res = await fetch("/api/tc/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          teamCount,
          malePerTeam,
          femalePerTeam,
          players,
        }),
      });
      const json = (await res.json()) as {
        code?: string;
        host_token?: string;
        error?: string;
      };
      if (!res.ok || !json.code || !json.host_token) {
        toast({
          title: "Không tạo được giải",
          description: json.error ?? "Lỗi không xác định",
          variant: "destructive",
        });
        return;
      }
      localStorage.setItem(`tc-host-${json.code}`, json.host_token);
      router.push(`/tc/${json.code}?host=${json.host_token}`);
    } catch (err) {
      toast({
        title: "Lỗi mạng",
        description: err instanceof Error ? err.message : "Unknown",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col flex-1">
      <header className="border-b">
        <div className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <Trophy className="size-5 text-primary" />
            Hội Nhóm Pickleball
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <Link
          href="/tc"
          className="mb-4 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-1 size-3" /> Thể lệ
        </Link>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Dices className="size-5 text-primary" /> Tạo giải Team Challenge
            </CardTitle>
            <CardDescription>
              Nhập sẵn danh sách VĐV (mỗi dòng một tên) rồi bấm quay để chia đội
              ngẫu nhiên trên trang live.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="tc-title">Tên giải</Label>
                <Input
                  id="tc-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={100}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="tc-teams">Số đội</Label>
                  <Input
                    id="tc-teams"
                    type="number"
                    min={2}
                    max={16}
                    value={teamCount}
                    onChange={(e) =>
                      setTeamCount(
                        Math.max(2, Math.min(16, Number(e.target.value) || 2)),
                      )
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tc-male">Nam/đội</Label>
                  <Input
                    id="tc-male"
                    type="number"
                    min={1}
                    max={6}
                    value={malePerTeam}
                    onChange={(e) =>
                      setMalePerTeam(
                        Math.max(1, Math.min(6, Number(e.target.value) || 1)),
                      )
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tc-female">Nữ/đội</Label>
                  <Input
                    id="tc-female"
                    type="number"
                    min={1}
                    max={6}
                    value={femalePerTeam}
                    onChange={(e) =>
                      setFemalePerTeam(
                        Math.max(1, Math.min(6, Number(e.target.value) || 1)),
                      )
                    }
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="tc-male-a">
                    Nam trình A ({maleA.length}/{needMaleA})
                  </Label>
                  <textarea
                    id="tc-male-a"
                    value={maleAText}
                    onChange={(e) => setMaleAText(e.target.value)}
                    rows={8}
                    className="w-full rounded-md border bg-background p-3 font-mono text-sm"
                    placeholder={"Nguyễn Văn A\nTrần Văn B\n..."}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tc-male-b">
                    Nam trình B ({maleB.length}/{needMaleB})
                  </Label>
                  <textarea
                    id="tc-male-b"
                    value={maleBText}
                    onChange={(e) => setMaleBText(e.target.value)}
                    rows={8}
                    className="w-full rounded-md border bg-background p-3 font-mono text-sm"
                    placeholder={"Lê Văn C\nPhạm Văn D\n..."}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tc-female-a">
                    Nữ trình A ({femaleA.length}/{needFemaleA})
                  </Label>
                  <textarea
                    id="tc-female-a"
                    value={femaleAText}
                    onChange={(e) => setFemaleAText(e.target.value)}
                    rows={8}
                    className="w-full rounded-md border bg-background p-3 font-mono text-sm"
                    placeholder={"Nguyễn Thị C\nLê Thị D\n..."}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tc-female-b">
                    Nữ trình B ({femaleB.length}/{needFemaleB})
                  </Label>
                  <textarea
                    id="tc-female-b"
                    value={femaleBText}
                    onChange={(e) => setFemaleBText(e.target.value)}
                    rows={8}
                    className="w-full rounded-md border bg-background p-3 font-mono text-sm"
                    placeholder={"Phạm Thị E\nVũ Thị F\n..."}
                  />
                </div>
              </div>

              <div className="rounded-md border bg-secondary/30 p-3 text-sm">
                <p className="font-medium">
                  {enough
                    ? `Đủ ${teamCount} đội × (1 Nam A + 1 Nam B + 1 Nữ A + 1 Nữ B)`
                    : `Còn thiếu: Nam A ${Math.max(0, needMaleA - maleA.length)}, Nam B ${Math.max(0, needMaleB - maleB.length)}, Nữ A ${Math.max(0, needFemaleA - femaleA.length)}, Nữ B ${Math.max(0, needFemaleB - femaleB.length)}`}
                </p>
                <p className="text-muted-foreground">
                  Chia đội: mỗi đội luôn nhận 1 Nam A + 1 Nam B + 1 Nữ A + 1 Nữ B.
                  Ai vào link cũng bấm quay được. Mỗi trận 30 phút, 3 nội dung × 10
                  phút.
                </p>
              </div>

              <Button type="submit" size="lg" disabled={submitting || !enough}>
                {submitting ? "Đang tạo…" : "Tạo giải & vào phòng quay"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
