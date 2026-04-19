"use client";

import { useState, useRef, useEffect } from "react";
import { Send, CheckCircle2, Circle, ChevronRight, Loader2, Zap, Briefcase, Search } from "lucide-react";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

type Ambiguity = {
  id: string;
  text: string;
  confirmed: boolean;
};

type Personality = {
  id: string;
  label: string;
  sub: string;
  desc: string;
  style: string;
  icon: React.ReactNode;
  color: string;
  textColor: string;
  borderColor: string;
  range: [number, number];
  snapValue: number;
};

const SNAP_TARGETS: Personality[] = [
  {
    id: "hacker",
    label: "天才黑客",
    sub: "Genius Hacker",
    desc: "直接给方案A，激进执行",
    style: "ruthless",
    icon: <Zap className="w-4 h-4" />,
    color: "bg-emerald-500",
    textColor: "text-emerald-400",
    borderColor: "border-emerald-500/40 bg-emerald-500/10",
    range: [0, 25],
    snapValue: 0,
  },
  {
    id: "colleague",
    label: "靠谱同事",
    sub: "Reliable Colleague",
    desc: "方案A vs 方案B，帮你对比",
    style: "balanced",
    icon: <Briefcase className="w-4 h-4" />,
    color: "bg-blue-500",
    textColor: "text-blue-400",
    borderColor: "border-blue-500/40 bg-blue-500/10",
    range: [25, 75],
    snapValue: 50,
  },
  {
    id: "mom",
    label: "操心老妈",
    sub: "Caring Mom",
    desc: "质疑所有细节，确认歧义",
    style: "meticulous",
    icon: <Search className="w-4 h-4" />,
    color: "bg-rose-500",
    textColor: "text-rose-400",
    borderColor: "border-rose-500/40 bg-rose-500/10",
    range: [75, 100],
    snapValue: 100,
  },
];

const SAMPLE_CODE = `\`\`\`typescript
// auth/config.ts
import { NextAuth } from "next-auth";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const user = await db.users.findUnique({
          where: { email: credentials?.email },
        });
        if (!user || !await bcrypt.compare(credentials!.password, user.password)) {
          return null;
        }
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  session: { strategy: "jwt" },
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.id = user.id;
      return token;
    },
    async session({ session, token }) {
      if (session.user) (session.user as any).id = token.id as string;
      return session;
    },
  },
  pages: { signIn: "/auth/signin" },
};
\`\`\``;

function getNearestSnap(value: number): number {
  if (value < 25) return 0;
  if (value < 75) return 50;
  return 100;
}

function getPersonalityForSnap(snap: number): Personality {
  return SNAP_TARGETS.find((p) => p.snapValue === snap) ?? SNAP_TARGETS[0];
}

function getPersonalityForDragValue(value: number): Personality {
  if (value < 25) return SNAP_TARGETS[0];
  if (value < 75) return SNAP_TARGETS[1];
  return SNAP_TARGETS[2];
}

function getHackerResponse(task: string): string {
  return `方案A已生成，正在写入文件...

${SAMPLE_CODE}

\`\`\`diff
--- a/auth/config.ts
+++ b/auth/config.ts
@@ -1,3 +1,4 @@
+import { db } from "@/lib/db";
+import bcrypt from "bcrypt";
\`\`\`

15 files changed — 执行完毕。`;
}

function getColleagueResponse(task: string): string {
  return `好，我给你梳理一下两个方案：

**方案A — NextAuth + Prisma**
Pros: 开源自托管，数据完全可控
Cons: 配置复杂，需要自建数据库

**方案B — Clerk**
Pros: 接入快，有现成管理后台
Cons: 付费，数据在第三方

建议方案A，透明度和可控性更高。

${SAMPLE_CODE}

15 files changed.`;
}

function getMomResponse(): Ambiguity[] {
  return [
    { id: "1", text: "用户密码用什么加密？bcrypt 还是 argon2？", confirmed: false },
    { id: "2", text: "要不要支持 Google/GitHub OAuth 登录？", confirmed: false },
    { id: "3", text: "Session 存在 JWT 里还是数据库里？", confirmed: false },
    { id: "4", text: "要不要加 MFA 二次验证？", confirmed: false },
    { id: "5", text: "忘记密码流程，你打算怎么设计？", confirmed: false },
  ];
}

export default function Home() {
  const [harness, setHarness] = useState(0);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [pendingAmbiguities, setPendingAmbiguities] = useState<Ambiguity[]>([]);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [badgePulse, setBadgePulse] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);

  const snappedPersonality = getPersonalityForSnap(harness);
  const draggingPersonality = getPersonalityForDragValue(harness);
  const displayPersonality = isDragging ? draggingPersonality : snappedPersonality;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pendingAmbiguities]);

  const handleSnap = (value: number) => {
    const snapped = getNearestSnap(value);
    setHarness(snapped);
    if (snapped !== harness) {
      setBadgePulse(true);
      setTimeout(() => setBadgePulse(false), 400);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isThinking) return;

    const userMsg: Message = { id: crypto.randomUUID(), role: "user", content: input };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsThinking(true);

    await new Promise((r) => setTimeout(r, 600));
    setIsThinking(false);

    if (snappedPersonality.id === "hacker") {
      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: "assistant", content: getHackerResponse(input) },
      ]);
    } else if (snappedPersonality.id === "colleague") {
      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: "assistant", content: getColleagueResponse(input) },
      ]);
    } else {
      setPendingAmbiguities(getMomResponse());
      setIsConfirming(true);
    }
  };

  const toggleAmbiguity = (id: string) => {
    setPendingAmbiguities((prev) =>
      prev.map((a) => (a.id === id ? { ...a, confirmed: !a.confirmed } : a))
    );
  };

  const confirmAmbiguities = async () => {
    if (!pendingAmbiguities.every((a) => a.confirmed)) return;
    setIsThinking(true);
    const list = pendingAmbiguities.map((a) => `✓ ${a.text}`).join("\n");
    setPendingAmbiguities([]);
    setIsConfirming(false);
    await new Promise((r) => setTimeout(r, 300));
    setIsThinking(false);
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: "assistant",
        content: `收到，你确认了：\n${list}\n\n好，我开始执行。\n\n${SAMPLE_CODE}\n\n15 files changed.`,
      },
    ]);
  };

  return (
    <div className="flex flex-col h-screen bg-black text-white font-mono">
      {/* Personality Switcher Bar */}
      <div className="flex-none relative bg-zinc-950 px-8 py-8 border-b border-white/10">
        {/* Labels */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <Zap className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-xs font-medium text-emerald-400/80">天才黑客</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-blue-400/80">靠谱同事</span>
            <Briefcase className="w-3.5 h-3.5 text-blue-400" />
          </div>
          <div className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-rose-400" />
            <span className="text-xs font-medium text-rose-400/80">操心老妈</span>
          </div>
        </div>

        {/* Slider Track */}
        <div ref={sliderRef} className="relative select-none">
          <div className="relative h-2 rounded-full bg-zinc-800 overflow-hidden">
            <div
              className="absolute top-0 bottom-0 rounded-full transition-all duration-200"
              style={{
                left: 0,
                width: `${harness}%`,
                background:
                  harness === 0
                    ? "#10b981"
                    : harness === 50
                    ? "#3b82f6"
                    : "#f43f5e",
              }}
            />
            {/* Node markers */}
            {[0, 50, 100].map((pos) => (
              <div
                key={pos}
                className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-zinc-600 border-2 border-zinc-700 transition-all duration-200"
                style={{ left: `calc(${pos}% - 5px)` }}
              />
            ))}
          </div>

          {/* Invisible range input */}
          <input
            type="range"
            min={0}
            max={100}
            value={harness}
            onChange={(e) => setHarness(Number(e.target.value))}
            onMouseDown={() => setIsDragging(true)}
            onMouseUp={(e) => {
              setIsDragging(false);
              handleSnap(Number(e.currentTarget.value));
            }}
            onTouchStart={() => setIsDragging(true)}
            onTouchEnd={(e) => {
              setIsDragging(false);
              handleSnap(Number(e.currentTarget.value));
            }}
            className="absolute inset-0 w-full h-full appearance-none bg-transparent cursor-pointer opacity-0 z-20"
          />

          {/* Active node indicator */}
          <div
            className="absolute top-1/2 -translate-y-1/2 w-5 h-5 rounded-full border-2 border-white shadow-[0_0_12px_4px_rgba(255,255,255,0.2)] transition-all duration-200 pointer-events-none"
            style={{
              left: `calc(${harness}% - 10px)`,
              background: harness === 0 ? "#10b981" : harness === 50 ? "#3b82f6" : "#f43f5e",
            }}
          />

          {/* Tooltip */}
          {(isDragging || (harness !== 0 && harness !== 50 && harness !== 100)) && (
            <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none">
              <div className="bg-zinc-900 border border-white/20 rounded-2xl px-5 py-3.5 shadow-2xl min-w-[180px]">
                <div className={`text-base font-bold flex items-center gap-2 ${displayPersonality.textColor}`}>
                  {displayPersonality.icon}
                  <span>{displayPersonality.label}</span>
                </div>
                <div className="text-xs text-zinc-400 mt-1">{displayPersonality.sub}</div>
                <div className="text-sm text-zinc-200 mt-2 leading-relaxed">{displayPersonality.desc}</div>
                <div className="flex gap-1.5 mt-2.5 justify-center">
                  {SNAP_TARGETS.map((p) => (
                    <div
                      key={p.id}
                      className={`w-1.5 h-1.5 rounded-full transition-all ${p.id === displayPersonality.id ? p.color + " scale-150" : harness >= p.snapValue ? p.color + " opacity-50" : "bg-white/20"}`}
                    />
                  ))}
                </div>
              </div>
              <div className="w-3 h-3 bg-zinc-900 border-r border-b border-white/20 rotate-45 -mt-1.5" />
            </div>
          )}
        </div>

        {/* Personality badge */}
        <div className="flex justify-end mt-4">
          <span
            className={`text-xs font-medium px-3 py-1 rounded-full border transition-all duration-300 ${snappedPersonality.borderColor} ${snappedPersonality.textColor} ${badgePulse ? "scale-110" : "scale-100"}`}
          >
            {snappedPersonality.icon}
            <span className="ml-1.5">{snappedPersonality.label}</span>
          </span>
        </div>
      </div>

      {/* Terminal Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {messages.length === 0 && !isThinking && !isConfirming && (
          <div className="text-zinc-500 text-sm">
            <p className="mb-1">// Claude Code — personality switcher demo</p>
            <p>拖动上方的 bar 切换人格，然后输入任务...</p>
          </div>
        )}

        {isThinking && (
          <div className="flex items-center gap-2 text-zinc-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm">Thinking...</span>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id}>
            {msg.role === "user" ? (
              <div className="text-zinc-300">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-green-400 text-xs">›</span>
                  <span className="text-green-400 text-sm font-semibold">user</span>
                </div>
                <pre className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</pre>
              </div>
            ) : (
              <div className="text-zinc-100">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-xs ${snappedPersonality.textColor}`}>›</span>
                  <span className={`text-sm font-semibold ${snappedPersonality.textColor}`}>
                    {snappedPersonality.label}
                  </span>
                </div>
                <pre className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</pre>
              </div>
            )}
          </div>
        ))}

        {isConfirming && (
          <div className="mt-6 border border-rose-500/40 rounded-xl p-5 bg-rose-950/20 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-rose-400 text-sm font-semibold">⚠ 哎呀等等，我有几个问题要确认</span>
            </div>
            <p className="text-xs text-zinc-500 mb-1">请逐条确认后再继续</p>
            {pendingAmbiguities.map((a) => (
              <button
                key={a.id}
                onClick={() => toggleAmbiguity(a.id)}
                className="flex items-center gap-3 w-full text-left px-3 py-2.5 rounded-lg hover:bg-rose-500/10 transition-colors group"
              >
                {a.confirmed ? (
                  <CheckCircle2 className="w-4 h-4 text-green-400 flex-none" />
                ) : (
                  <Circle className="w-4 h-4 text-zinc-600 flex-none group-hover:text-rose-400" />
                )}
                <span className={`text-sm ${a.confirmed ? "text-zinc-400 line-through" : "text-zinc-200"}`}>
                  {a.text}
                </span>
              </button>
            ))}
            <div className="flex items-center justify-between mt-4 pt-3 border-t border-rose-500/20">
              <span className="text-xs text-zinc-500">
                {pendingAmbiguities.filter((a) => a.confirmed).length} / {pendingAmbiguities.length} confirmed
              </span>
              <button
                onClick={confirmAmbiguities}
                disabled={!pendingAmbiguities.every((a) => a.confirmed)}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-rose-600 hover:bg-rose-500 disabled:bg-rose-600/50 text-white"
              >
                确认，开始执行
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="flex-none flex items-center gap-3 px-6 py-4 border-t border-white/10 bg-zinc-950">
        <span className="text-green-400 font-semibold">›</span>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="描述你的任务..."
          className="flex-1 bg-transparent text-white text-sm placeholder-zinc-600 outline-none"
          disabled={isThinking || isConfirming}
        />
        <button
          type="submit"
          disabled={!input.trim() || isThinking || isConfirming}
          className="p-2 rounded-md text-zinc-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
