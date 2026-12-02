"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export default function CopyRef({ value }: { value: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => { try { await navigator.clipboard.writeText(value); setOk(true); setTimeout(() => setOk(false), 1800); } catch {} }}
      className="mx-auto mt-2 flex items-center gap-3 rounded-lg border-2 border-dashed border-gold bg-gold/[.07] px-5 py-3 font-display text-2xl font-bold tracking-wider sm:text-3xl"
      aria-label={`Copy reference ${value}`}
    >
      {value}
      {ok ? <Check className="size-5 text-emerald-600" /> : <Copy className="size-5 text-steel" />}
    </button>
  );
}
