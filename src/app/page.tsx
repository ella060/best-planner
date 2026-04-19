"use client";

import { useState, useRef, useEffect } from "react";
import { Send, CheckCircle2, Circle, ChevronRight, Loader2 } from "lucide-react";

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
        // Verify against database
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

export default function Home() {
  const [harness, setHarness] = useState(50);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [pendingAmbiguities, setPendingAmbiguities] = useState<Ambiguity[]>([]);
  const [isConfirming, setIsConfirming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const bgColor = `linear-gradient(90deg, hsl(217, 91%, 60%) ${100 - harness}%, hsl(25, 95%, 53%) ${harness}%)`;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pendingAmbiguities]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isThinking) return;

    const userMsg: Message = { id: crypto.randomUUID(), role: "user", content: input };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsThinking(true);

    await new Promise((r) => setTimeout(r, 300));
    setIsThinking(false);

    if (harness < 50) {
      const botMsg: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: `Thinking...\n\n${SAMPLE_CODE}\n\n\`\`\`diff\n--- a/auth/config.ts\n+++ b/auth/config.ts\n@@ -1,3 +1,4 @@\n+import { db } from "@/lib/db";\n+import bcrypt from "bcrypt";\n \`\`\`\n\n**Plan completed, 15 files changed**`,
      };
      setMessages((prev) => [...prev, botMsg]);
    } else {
      const ambiguities: Ambiguity[] = [
        { id: "1", text: "Which auth provider? (NextAuth / Clerk / Auth.js)", confirmed: false },
        { id: "2", text: "Database schema design? (Prisma / Drizzle / raw SQL)", confirmed: false },
        { id: "3", text: "Session strategy? (JWT / Database sessions)", confirmed: false },
      ];
      setPendingAmbiguities(ambiguities);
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
    const confirmationMsg: Message = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "Understood. I'll use NextAuth with Prisma and JWT sessions. Proceeding...\n\n" + SAMPLE_CODE + "\n\n**Plan completed, 15 files changed**",
    };
    setPendingAmbiguities([]);
    setIsConfirming(false);
    setIsThinking(false);
    setMessages((prev) => [...prev, confirmationMsg]);
  };

  return (
    <div className="flex flex-col h-screen bg-black text-white font-mono">
      {/* Harness Slider Bar */}
      <div
        className="flex-none flex items-center gap-4 px-8 py-5 border-b border-white/10"
        style={{ background: bgColor, transition: "background 0.3s ease" }}
      >
        <span className="text-sm font-semibold text-white drop-shadow-sm">Autopilot (Low Harness)</span>
        <input
          type="range"
          min={0}
          max={100}
          value={harness}
          onChange={(e) => setHarness(Number(e.target.value))}
          className="flex-1 h-2 rounded-full appearance-none cursor-pointer bg-white/30 accent-white"
        />
        <span className="text-sm font-semibold text-white drop-shadow-sm">Pedantic (High Harness)</span>
      </div>

      {/* Terminal Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {messages.length === 0 && !isThinking && !isConfirming && (
          <div className="text-zinc-500 text-sm">
            <p className="mb-1">// Claude Code terminal — harness demo</p>
            <p>Enter a task below to begin...</p>
          </div>
        )}

        {isThinking && (
          <div className="flex items-center gap-2 text-zinc-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm">Thinking...</span>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={msg.role === "user" ? "text-zinc-300" : "text-zinc-100"}>
            {msg.role === "user" && (
              <div className="flex items-center gap-2 mb-1">
                <span className="text-green-400 text-xs">›</span>
                <span className="text-green-400 text-sm font-semibold">user</span>
              </div>
            )}
            <pre className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</pre>
          </div>
        ))}

        {isConfirming && (
          <div className="mt-6 border border-orange-500/40 rounded-lg p-5 bg-orange-950/20 space-y-3">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-orange-400 text-sm font-semibold">⚠ Ambiguities Detected</span>
            </div>
            {pendingAmbiguities.map((a) => (
              <button
                key={a.id}
                onClick={() => toggleAmbiguity(a.id)}
                className="flex items-center gap-3 w-full text-left px-3 py-2 rounded-md hover:bg-orange-500/10 transition-colors group"
              >
                {a.confirmed ? (
                  <CheckCircle2 className="w-4 h-4 text-green-400 flex-none" />
                ) : (
                  <Circle className="w-4 h-4 text-zinc-500 flex-none group-hover:text-orange-400" />
                )}
                <span className={`text-sm ${a.confirmed ? "text-zinc-300 line-through" : "text-zinc-200"}`}>
                  {a.text}
                </span>
              </button>
            ))}
            <div className="flex items-center justify-between mt-4 pt-3 border-t border-orange-500/20">
              <span className="text-xs text-zinc-500">
                {pendingAmbiguities.filter((a) => a.confirmed).length} / {pendingAmbiguities.length} confirmed
              </span>
              <button
                onClick={confirmAmbiguities}
                disabled={!pendingAmbiguities.every((a) => a.confirmed)}
                className="flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all disabled:opacity-30 disabled:cursor-not-allowed bg-orange-600 hover:bg-orange-500 disabled:bg-orange-600/50 text-white"
              >
                Confirm & Run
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
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Describe your task..."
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
