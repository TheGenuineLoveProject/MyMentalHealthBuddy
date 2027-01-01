import { useState } from "react";
import { sendAIMessage } from "../lib/aiChat";
import AiRateLimitNotice from "./AiRateLimitNotice.jsx";
import { readAiChatLimit, readAiChatQuotaMessage, readAiRateLimit } from "../lib/aiRateLimit";

export default function AIChat() {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [rateLimit, setRateLimit] = useState(null);

  async function sendMessage(e) {
    e.preventDefault();

    const trimmed = text.trim();
    if (!trimmed) return;

    const userMsg = { role: "user", content: trimmed };
    setMessages((m) => [...m, userMsg]);
    setText("");

    try {
      const data = await sendAIMessage(trimmed);
      const crisis = data?.response?.isCrisis === true || data?.outcome === "crisis";
      const burstLimit = crisis ? null : readAiChatLimit(200, data);
      if (burstLimit) {
        setRateLimit(burstLimit);
        return;
      }
      if (!data?.response?.reply && !data?.reply && !data?.message) throw new Error("Missing chat reply");

      const botMsg = {
        role: "assistant",
        content: data.response?.reply || data.reply || data.message,
      };

      setMessages((m) => [...m, botMsg]);
    } catch (error) {
      console.error("[AIChat] send failed", error);
      const limited = readAiRateLimit(error);
      if (limited) {
        setRateLimit(limited);
        return;
      }
      const quotaReply = readAiChatQuotaMessage(error?.body);
      if (quotaReply) {
        setMessages((m) => [...m, { role: "assistant", content: quotaReply }]);
        return;
      }

      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content:
            "I’m having trouble connecting right now. Please try again in a moment.",
        },
      ]);
    }
  }

  return (
    <div className="chat-box">
      {rateLimit ? <AiRateLimitNotice {...rateLimit} /> : null}
      <div className="messages">
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.content}
          </div>
        ))}
      </div>

      <form onSubmit={sendMessage}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Say something..."
        />
        <button type="submit">Send</button>
      </form>
    </div>
  );
}