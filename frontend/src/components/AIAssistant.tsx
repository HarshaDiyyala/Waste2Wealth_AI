import React, { useState } from 'react';
import { Bot, X, Send, Sparkles, ArrowUpRight } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { NavTab } from '../types';

interface Props {
  onNavigate: (tab: NavTab) => void;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
  suggestedTab?: NavTab;
  engine?: string;
}

const QUICK_PROMPTS = [
  'What cotton waste is available?',
  'Show rice husk transformation options',
  'Which buyers need materials right now?',
  'How does the profitability simulator work?',
];

export const AIAssistant: React.FC<Props> = ({ onNavigate }) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      text: 'Hi! I am the Waste2Wealth AI Assistant. I answer using live platform listings, buyer demand, and transformation records.',
      engine: 'platform-grounded',
    },
  ]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || loading) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setLoading(true);
    try {
      const res = await apiRequest('/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: res.answer, suggestedTab: res.suggested_tab, engine: res.engine },
      ]);
    } catch (e: any) {
      setMessages((prev) => [...prev, { role: 'assistant', text: `Error: ${e.message}` }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="no-print fixed bottom-5 right-5 z-40">
      {open && (
        <div className="mb-3 flex h-[460px] w-[340px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-[380px]">
          <div className="flex items-center justify-between bg-navy-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold">AI Waste Assistant</div>
                <div className="text-[11px] text-emerald-300">Grounded in live database records</div>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="rounded-lg p-1 text-slate-300 hover:bg-white/10" aria-label="Close assistant">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-sm">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[88%] rounded-xl px-3 py-2 leading-relaxed ${
                    m.role === 'user' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  {m.text}
                </div>
                {m.suggestedTab && (
                  <button
                    onClick={() => { onNavigate(m.suggestedTab!); setOpen(false); }}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                  >
                    Open {m.suggestedTab} module <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
            {loading && <div className="text-xs text-slate-400">Checking live platform records...</div>}
          </div>

          <div className="border-t border-slate-100 bg-slate-50 px-3 py-2">
            <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  onClick={() => ask(qp)}
                  className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 hover:border-emerald-400 hover:text-emerald-700"
                >
                  {qp}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                ask(input);
              }}
              className="flex gap-2"
            >
              <input
                className="w2w-input py-1.5 text-xs"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about materials, buyers, impact..."
              />
              <button type="submit" disabled={loading} className="w2w-btn-primary px-3 py-1.5" aria-label="Send message">
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full bg-navy-900 px-4 py-3 text-sm font-semibold text-white shadow-lg ring-1 ring-emerald-500/40 transition hover:bg-navy-800"
      >
        <Sparkles className="h-4 w-4 text-emerald-400" />
        AI Assistant
      </button>
    </div>
  );
};
