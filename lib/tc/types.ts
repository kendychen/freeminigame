/** Kiểu dữ liệu cho thể loại Pickleball Team Challenge (/tc). */

export type TcGender = "M" | "F";

/** Trình độ: A = mạnh, B = còn lại. Mỗi đội cần 1 Nam A + 1 Nam B + 1 Nữ A + 1 Nữ B. */
export type TcLevel = "A" | "B";

export type TcStatus = "lobby" | "drawn" | "live" | "done" | "closed";

export interface TcPlayer {
  id: string;
  name: string;
  gender: TcGender;
  level: TcLevel;
  /** Link riêng: chỉ người cầm token này mới bốc được cho chính mình. */
  token?: string;
  joinedAt: number;
}

export interface TcTeam {
  /** Số đội, 1..teamCount */
  no: number;
  name: string;
  /** Player ids — luôn đúng malePerTeam M + femalePerTeam F */
  members: string[];
  /** Bảng đấu sau khi bốc bảng (A/B). Chưa bốc thì undefined. */
  group?: "A" | "B";
  /** Link riêng cho đại diện đội bốc bảng. */
  token?: string;
}

export type TcStage = "group" | "semi" | "third" | "final";

export type TcMatchStatus = "pending" | "live" | "done";

export interface TcSegmentScore {
  a: number;
  b: number;
}

export interface TcMatchLive {
  /** Nội dung đang đá: 0 = Đôi Nam, 1 = Đôi Nữ, 2 = Đôi Nam Nữ. */
  segIdx?: number;
  startedAt: string | null;
  accumMs?: number;
  pausedAt?: string | null;
  tiebreak: boolean;
}

export interface TcMatch {
  id: string;
  stage: TcStage;
  /** Chỉ có ở vòng bảng. */
  group: "A" | "B" | null;
  round: number;
  /** 0 = chưa xác định (chờ kết quả vòng bảng). */
  teamA: number;
  teamB: number;
  /** Điểm cộng dồn cả trận. */
  scoreA: number;
  scoreB: number;
  /** Điểm tie-break Đôi Nam Nữ (5 điểm) — chỉ có khi hoà sau 30 phút. */
  tb: TcSegmentScore | null;
  /** Ảnh chụp điểm luỹ kế tại thời điểm chốt từng nội dung. */
  segments: TcSegmentScore[];
  status: TcMatchStatus;
  winner: number | null;
  /** Ghi chú: W.O., thiếu VĐV, tie-break… */
  note: string | null;
  /** Đồng hồ riêng của trận này — cho phép nhiều trận chạy song song. */
  live?: TcMatchLive | null;
}

export interface TcLive {
  matchId: string | null;
  /** Nội dung đang thi đấu: 0 = Đôi Nam, 1 = Đôi Nữ, 2 = Đôi Nam Nữ. */
  segIdx?: number;
  /** ISO — mốc bắt đầu (hoặc tiếp tục) của NỘI DUNG hiện tại; null khi tạm dừng. */
  startedAt: string | null;
  /** Thời gian đã chạy của nội dung hiện tại trước lần tạm dừng gần nhất. */
  accumMs?: number;
  /** ISO lúc tạm dừng; null/undefined nghĩa là đang chạy. */
  pausedAt?: string | null;
  /** Đang đá tie-break Đôi Nam Nữ (5 điểm). */
  tiebreak: boolean;
}

export interface TcDrawInfo {
  at: string;
  seed: number;
  /** Đội vừa quay ra ở lượt gần nhất — dùng cho animation. */
  lastTeam: number | null;
  done: boolean;
}

export interface TcEventState {
  code: string;
  title: string;
  status: TcStatus;
  team_count: number;
  male_per_team: number;
  female_per_team: number;
  team_names: string[];
  players: TcPlayer[];
  teams: TcTeam[];
  draw: TcDrawInfo | null;
  matches: TcMatch[];
  live: TcLive | null;
  /** Chỉ host nhận được field này (link gửi trọng tài). */
  referee_token?: string;
  isHost?: boolean;
  created_at: string;
  updated_at: string;
  expires_at: string;
}

export const SEGMENT_LABELS = ["Đôi Nam", "Đôi Nữ", "Đôi Nam Nữ"] as const;
export const SEGMENT_MS = 10 * 60 * 1000;
export const MATCH_MS = SEGMENT_MS * SEGMENT_LABELS.length;
export const TIEBREAK_TARGET = 5;
