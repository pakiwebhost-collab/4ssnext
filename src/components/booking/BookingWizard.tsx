"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  ArrowLeft, ArrowRight, Building2, CalendarDays, Car, Cctv, Check, CirclePlus, Crosshair, Crown, Factory, FileText, House, Loader2,
  Lock, Paperclip, Pencil, Send, Shield, TriangleAlert, UserCheck, X,
} from "lucide-react";
import { submitBooking } from "@/app/booking-actions";
import {
  DURATIONS, DUTY_HOURS, EVENT_TYPES, FILE_TYPES, MAX_FILE_MB, MAX_FILES, SERVICES, SITE_TYPES, SYSTEM_OPTIONS, TRAVEL_OPTIONS,
} from "@/lib/booking/constants";
import { type BookingData, STEPS, emptyBooking, needsGuards, validateBooking } from "@/lib/booking/schema";
import { summarise } from "@/lib/booking/summary";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  guards: Shield, armed: Crosshair, unarmed: UserCheck, corporate: Building2, residential: House, event: CalendarDays, vip: Crown,
  industrial: Factory, patrol: Car, cctv: Cctv, other: CirclePlus,
};
const DRAFT_KEY = "4ss-booking-draft-v1";
/** Today's date in Pakistan time (YYYY-MM-DD), used as the minimum for date pickers. */
const pkToday = () => new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10);

/* ---------- Small form primitives ---------- */

function FieldShell({ id, label, error, hint, required, children, className = "" }: { id: string; label: string; error?: string; hint?: string; required?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">
        {label} {required && <span className="text-gold-dark" aria-hidden="true">*</span>}
        {hint && <span className="ml-1 text-xs font-normal text-steel">{hint}</span>}
      </label>
      {children}
      {error && <p id={`${id}-err`} className="mt-1.5 flex items-center gap-1 text-xs font-medium text-red-600"><TriangleAlert className="size-3.5" />{error}</p>}
    </div>
  );
}

function Choice({ name, value, options, onChange, error, columns = 4 }: { name: string; value: string; options: { id: string; label: string }[]; onChange: (v: string) => void; error?: string; columns?: number }) {
  return (
    <div role="radiogroup" aria-labelledby={`${name}-label`} aria-invalid={!!error} aria-describedby={error ? `${name}-err` : undefined}
      className={`grid gap-2 ${columns === 2 ? "grid-cols-2" : columns === 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4"}`}>
      {options.map((o) => {
        const on = value === o.id;
        return (
          <label key={o.id} className={`flex cursor-pointer items-center justify-center rounded-md border px-3 py-2.5 text-center text-sm font-semibold transition focus-within:ring-2 focus-within:ring-gold/40 ${on ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-gold"}`}>
            <input type="radio" name={name} value={o.id} checked={on} onChange={() => onChange(o.id)} className="sr-only" />
            {o.label}
          </label>
        );
      })}
    </div>
  );
}

function Checks({ value, options, onChange }: { value: string[]; options: readonly { id: string; label: string }[]; onChange: (v: string[]) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <label key={o.id} className={`flex cursor-pointer items-center gap-3 rounded-md border px-3.5 py-3 text-sm font-medium transition focus-within:ring-2 focus-within:ring-gold/40 ${on ? "border-gold bg-gold/10" : "border-line bg-white hover:border-gold"}`}>
            <input type="checkbox" checked={on} onChange={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])} className="sr-only" />
            <span className={`grid size-5 shrink-0 place-items-center rounded border ${on ? "border-gold bg-gold text-ink" : "border-line"}`}>{on && <Check className="size-3.5" />}</span>
            {o.label}
          </label>
        );
      })}
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon?: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-lg border border-line bg-paper/60 p-4 sm:p-6">
      <legend className="flex items-center gap-2 rounded bg-ink px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
        {Icon && <Icon className="size-3.5 text-gold" />}{title}
      </legend>
      <div className="mt-2 grid gap-5 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/* ---------- Wizard ---------- */

export default function BookingWizard({ initialServices = [] }: { initialServices?: string[] }) {
  const router = useRouter();
  const [data, setData] = useState<BookingData>(() => ({ ...emptyBooking(), services: initialServices }));
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [token, setToken] = useState("");
  const [serverError, setServerError] = useState("");
  const [restored, setRestored] = useState(false);
  const [pending, start] = useTransition();
  const topRef = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Restore an unfinished draft (files are not stored) and create a one-time submission token.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      if (saved?.data && saved.data.services) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setData({ ...emptyBooking(), ...saved.data, services: initialServices.length && !saved.data.services.length ? initialServices : saved.data.services, acceptTerms: false });
        setRestored(true);
      }
      setToken(saved?.token || crypto.randomUUID());
    } catch {
      setToken(crypto.randomUUID());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save the draft only once the visitor has actually changed something.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!token || !touched) return;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ data, token })); } catch {}
  }, [data, token, touched]);

  const set = <K extends keyof BookingData>(k: K, v: BookingData[K]) => {
    setTouched(true);
    setData((d) => ({ ...d, [k]: v }));
    if (errors[k as string]) setErrors((e) => { const n = { ...e }; delete n[k as string]; return n; });
  };
  const has = (id: string) => data.services.includes(id);
  const stepId = STEPS[step].id;

  const scrollTop = () => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  const focusFirstError = (errs: Record<string, string>) => {
    requestAnimationFrame(() => {
      const first = Object.keys(errs)[0];
      const el = document.getElementById(`bk-${first}`) || document.querySelector<HTMLElement>(`[aria-invalid="true"]`);
      el?.focus({ preventScroll: false });
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const next = () => {
    const errs = validateBooking(data, stepId);
    setErrors(errs);
    if (Object.keys(errs).length) return focusFirstError(errs);
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    scrollTop();
  };
  const back = () => { setErrors({}); setStep((s) => Math.max(0, s - 1)); scrollTop(); };
  const goTo = (i: number) => {
    // Allow jumping back freely; forward only through validated steps.
    if (i <= step) { setErrors({}); setStep(i); scrollTop(); return; }
    for (let s = step; s < i; s++) {
      const errs = validateBooking(data, STEPS[s].id);
      if (Object.keys(errs).length) { setStep(s); setErrors(errs); focusFirstError(errs); return; }
    }
    setStep(i); scrollTop();
  };

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setFileError("");
    const incoming = Array.from(list);
    const merged = [...files, ...incoming].slice(0, MAX_FILES);
    if (files.length + incoming.length > MAX_FILES) setFileError(`You can attach up to ${MAX_FILES} files.`);
    for (const f of incoming) {
      if (!(FILE_TYPES as readonly string[]).includes(f.type)) { setFileError(`${f.name}: only PDF, JPG, PNG or WebP allowed.`); return; }
      if (f.size > MAX_FILE_MB * 1024 * 1024) { setFileError(`${f.name} is larger than ${MAX_FILE_MB} MB.`); return; }
    }
    setFiles(merged);
  };

  const submit = () => {
    const errs = validateBooking(data, "all");
    setErrors(errs);
    if (Object.keys(errs).length) {
      const s = STEPS.findIndex((st) => Object.keys(validateBooking(data, st.id)).length);
      if (s >= 0 && s !== step) setStep(s);
      return focusFirstError(errs);
    }
    setServerError("");
    const fd = new FormData();
    fd.set("payload", JSON.stringify(data));
    fd.set("token", token);
    fd.set("website", (document.getElementById("bk-website") as HTMLInputElement | null)?.value ?? "");
    files.forEach((f) => fd.append("files", f));
    start(async () => {
      try {
        const r = await submitBooking(fd);
        if (r.ok && r.ref) {
          try { localStorage.removeItem(DRAFT_KEY); } catch {}
          router.push(`/book-security-services/confirmation/?ref=${encodeURIComponent(r.ref)}`);
          return;
        }
        setServerError(r.message);
        if (r.errors) setErrors(r.errors);
        if (typeof r.step === "number" && r.step !== step) setStep(r.step);
        scrollTop();
      } catch {
        setServerError("Network error. Please check your connection and try again.");
      }
    });
  };

  const resetDraft = () => {
    try { localStorage.removeItem(DRAFT_KEY); } catch {}
    setTouched(false);
    setData({ ...emptyBooking(), services: initialServices });
    setFiles([]); setErrors({}); setStep(0); setRestored(false); setToken(crypto.randomUUID());
  };

  const input = (k: keyof BookingData) => ({
    id: `bk-${k}`,
    value: String(data[k] ?? ""),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value as never),
    "aria-invalid": !!errors[k as string],
    "aria-describedby": errors[k as string] ? `bk-${k}-err` : undefined,
    className: `field ${errors[k as string] ? "border-red-400 focus:border-red-500" : ""}`,
  });
  const [today] = useState(pkToday);
  const guardsNeeded = needsGuards(data.services);
  const pct = Math.round((step / (STEPS.length - 1)) * 100);

  return (
    <div ref={topRef} className="scroll-mt-28">
      {/* Progress */}
      <nav aria-label="Booking progress" className="mb-6">
        <div className="flex items-center justify-between text-sm sm:hidden">
          <span className="font-semibold">Step {step + 1} of {STEPS.length}: {STEPS[step].title}</span>
          <span className="text-steel">{pct}%</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line sm:hidden"><div className="h-full bg-gold transition-all" style={{ width: `${Math.max(pct, 6)}%` }} /></div>
        <ol className="hidden grid-cols-6 gap-2 sm:grid">
          {STEPS.map((s, i) => {
            const done = i < step, active = i === step;
            return (
              <li key={s.id}>
                <button type="button" onClick={() => goTo(i)} aria-current={active ? "step" : undefined} className="group flex w-full flex-col items-start text-left">
                  <span className={`h-1.5 w-full rounded-full transition ${done || active ? "bg-gold" : "bg-line group-hover:bg-gold/40"}`} />
                  <span className="mt-2.5 flex items-center gap-2">
                    <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${done ? "bg-gold text-ink" : active ? "bg-ink text-white" : "bg-line text-steel"}`}>{done ? <Check className="size-3.5" /> : i + 1}</span>
                    <span className={`text-sm font-semibold ${active ? "text-ink" : "text-steel"}`}>{s.title}</span>
                  </span>
                  <span className="mt-0.5 hidden pl-8 text-xs text-steel lg:block">{s.hint}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="rounded-xl border border-line bg-white shadow-[0_30px_80px_-40px_rgba(10,12,16,.35)]">
        <div className="border-b border-line px-5 py-5 sm:px-8">
          <p className="eyebrow">Step {step + 1} of {STEPS.length}</p>
          <h2 className="h-display mt-2 text-2xl sm:text-3xl" aria-live="polite">{
            ["Select security services", "Security requirements", "Location details", "Additional requirements", "Your contact information", "Review & submit"][step]
          }</h2>
          {restored && step === 0 && (
            <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-steel">We restored your unfinished request. <button type="button" onClick={resetDraft} className="font-semibold text-gold-dark underline">Start over</button></p>
          )}
        </div>

        {serverError && (
          <div role="alert" className="mx-5 mt-5 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:mx-8">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />{serverError}
          </div>
        )}

        <div className="px-5 py-6 sm:px-8 sm:py-8">
          {/* Honeypot */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input id="bk-website" type="text" tabIndex={-1} autoComplete="off" /></label></div>

          {stepId === "services" && (
            <div>
              <p className="mb-5 text-steel">Choose one or more services. You can describe the details in the next steps.</p>
              <div id="bk-services" tabIndex={-1} role="group" aria-label="Security services" aria-describedby={errors.services ? "bk-services-err" : undefined} className="grid gap-3 outline-none sm:grid-cols-2 lg:grid-cols-3">
                {SERVICES.map((s) => {
                  const Icon = ICONS[s.id];
                  const on = has(s.id);
                  return (
                    <label key={s.id} className={`group relative flex cursor-pointer items-start gap-3.5 rounded-lg border-2 p-4 transition focus-within:ring-2 focus-within:ring-gold/50 ${on ? "border-gold bg-gold/[.07] shadow-sm" : "border-line hover:border-gold/60 hover:bg-paper/60"}`}>
                      <input type="checkbox" className="sr-only" checked={on} onChange={() => set("services", on ? data.services.filter((x) => x !== s.id) : [...data.services, s.id])} />
                      <span className={`grid size-11 shrink-0 place-items-center rounded-md transition ${on ? "bg-gold text-ink" : "bg-ink text-gold"}`}><Icon className="size-5" /></span>
                      <span className="min-w-0 flex-1 pr-6">
                        <span className="block font-display text-lg font-bold uppercase leading-tight">{s.label}</span>
                        <span className="mt-0.5 block text-xs text-steel">{s.desc}</span>
                      </span>
                      <span className={`absolute right-3 top-3 grid size-5 place-items-center rounded-full border-2 transition ${on ? "border-gold bg-gold text-ink" : "border-line"}`}>{on && <Check className="size-3" />}</span>
                    </label>
                  );
                })}
              </div>
              {errors.services && <p id="bk-services-err" role="alert" className="mt-3 flex items-center gap-1 text-sm font-medium text-red-600"><TriangleAlert className="size-4" />{errors.services}</p>}
              {has("other") && (
                <FieldShell id="bk-otherService" label="Describe the service you need" required error={errors.otherService} className="mt-6">
                  <textarea rows={3} {...input("otherService")} placeholder="e.g. Bouncers for a nightclub, lady searchers for a school…" />
                </FieldShell>
              )}
            </div>
          )}

          {stepId === "requirements" && (
            <div className="space-y-7">
              <Section title="General requirements" icon={Shield}>
                {guardsNeeded && (
                  <>
                    <FieldShell id="bk-guards" label="Number of guards required" required error={errors.guards}>
                      <input type="number" inputMode="numeric" min={1} max={500} {...input("guards")} placeholder="e.g. 4" />
                    </FieldShell>
                    <FieldShell id="bk-shifts" label="Number of shifts per day" required error={errors.shifts}>
                      <input type="number" inputMode="numeric" min={1} max={4} {...input("shifts")} />
                    </FieldShell>
                    <div className="sm:col-span-2">
                      <p id="armedPreference-label" className="mb-1.5 text-sm font-semibold">Armed / unarmed preference <span className="text-gold-dark">*</span></p>
                      <Choice name="armedPreference" value={data.armedPreference} onChange={(v) => set("armedPreference", v)} error={errors.armedPreference}
                        options={[{ id: "armed", label: "Armed" }, { id: "unarmed", label: "Unarmed" }, { id: "mixed", label: "Mixed" }, { id: "no-preference", label: "Advise me" }]} />
                      {errors.armedPreference && <p id="armedPreference-err" className="mt-1.5 text-xs font-medium text-red-600">{errors.armedPreference}</p>}
                    </div>
                    <div className="sm:col-span-2">
                      <p id="dutyHours-label" className="mb-1.5 text-sm font-semibold">Duty hours per guard <span className="text-gold-dark">*</span></p>
                      <Choice name="dutyHours" value={data.dutyHours} onChange={(v) => set("dutyHours", v)} options={DUTY_HOURS.map((h) => ({ id: h, label: `${h} hours` }))} error={errors.dutyHours} />
                    </div>
                  </>
                )}
                <FieldShell id="bk-startDate" label="Required start date" required error={errors.startDate}>
                  <input type="date" min={today} {...input("startDate")} />
                </FieldShell>
                <div>
                  <p id="duration-label" className="mb-1.5 text-sm font-semibold">Contract duration <span className="text-gold-dark">*</span></p>
                  <select {...input("duration")}>{DURATIONS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select>
                </div>
                {data.duration === "custom" && (
                  <FieldShell id="bk-customDuration" label="Custom duration" required error={errors.customDuration} className="sm:col-span-2">
                    <input {...input("customDuration")} placeholder="e.g. 3 months, or 15 – 30 December" />
                  </FieldShell>
                )}
                {guardsNeeded && (
                  <div className="sm:col-span-2">
                    <p id="gender-label" className="mb-1.5 text-sm font-semibold">Gender preference</p>
                    <Choice name="gender" value={data.gender} onChange={(v) => set("gender", v)} options={[{ id: "any", label: "No preference" }, { id: "male", label: "Male" }, { id: "female", label: "Female" }, { id: "mixed", label: "Mixed" }]} />
                  </div>
                )}
                <FieldShell id="bk-special" label="Special requirements" hint="(optional)" error={errors.special} className="sm:col-span-2">
                  <textarea rows={3} {...input("special")} placeholder="Uniform, language, experience, equipment, timing restrictions…" />
                </FieldShell>
              </Section>

              {has("event") && (
                <Section title="Event security details" icon={CalendarDays}>
                  <FieldShell id="bk-eventName" label="Event name" required error={errors.eventName}><input {...input("eventName")} /></FieldShell>
                  <FieldShell id="bk-eventType" label="Event type" required error={errors.eventType}>
                    <select {...input("eventType")}><option value="">Select…</option>{EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
                  </FieldShell>
                  <FieldShell id="bk-expectedVisitors" label="Expected visitors" required error={errors.expectedVisitors}><input type="number" inputMode="numeric" min={1} {...input("expectedVisitors")} /></FieldShell>
                  <FieldShell id="bk-eventDate" label="Event date" required error={errors.eventDate}><input type="date" min={today} {...input("eventDate")} /></FieldShell>
                  <FieldShell id="bk-eventStart" label="Start time" required error={errors.eventStart}><input type="time" {...input("eventStart")} /></FieldShell>
                  <FieldShell id="bk-eventEnd" label="End time" required error={errors.eventEnd}><input type="time" {...input("eventEnd")} /></FieldShell>
                  <div className="sm:col-span-2">
                    <p id="venueType-label" className="mb-1.5 text-sm font-semibold">Venue type <span className="text-gold-dark">*</span></p>
                    <Choice name="venueType" value={data.venueType} onChange={(v) => set("venueType", v)} columns={3} error={errors.venueType} options={[{ id: "indoor", label: "Indoor" }, { id: "outdoor", label: "Outdoor" }, { id: "both", label: "Both" }]} />
                    {errors.venueType && <p className="mt-1.5 text-xs font-medium text-red-600">{errors.venueType}</p>}
                  </div>
                  <div>
                    <p id="vipGuests-label" className="mb-1.5 text-sm font-semibold">VIP guests attending?</p>
                    <Choice name="vipGuests" value={data.vipGuests} onChange={(v) => set("vipGuests", v)} columns={2} options={[{ id: "yes", label: "Yes" }, { id: "no", label: "No" }]} />
                  </div>
                  {data.vipGuests === "yes" && (
                    <FieldShell id="bk-vipGuestCount" label="Number of VIP guests" required error={errors.vipGuestCount}><input type="number" inputMode="numeric" min={1} {...input("vipGuestCount")} /></FieldShell>
                  )}
                </Section>
              )}

              {has("vip") && (
                <Section title="VIP & executive protection" icon={Crown}>
                  <FieldShell id="bk-vipDuration" label="Protection duration" required error={errors.vipDuration}><input {...input("vipDuration")} placeholder="e.g. 3 days, 2 weeks, ongoing" /></FieldShell>
                  <FieldShell id="bk-executives" label="Number of executives / principals" required error={errors.executives}><input type="number" inputMode="numeric" min={1} max={50} {...input("executives")} /></FieldShell>
                  <div className="sm:col-span-2"><p className="mb-1.5 text-sm font-semibold">Travel requirements</p><Checks value={data.travel} options={TRAVEL_OPTIONS} onChange={(v) => set("travel", v)} /></div>
                  <div>
                    <p id="armoredVehicle-label" className="mb-1.5 text-sm font-semibold">Bulletproof / armoured vehicle needed?</p>
                    <Choice name="armoredVehicle" value={data.armoredVehicle} onChange={(v) => set("armoredVehicle", v)} columns={2} options={[{ id: "yes", label: "Yes" }, { id: "no", label: "No" }]} />
                  </div>
                  <FieldShell id="bk-vipNotes" label="Other details" hint="(optional)" error={errors.vipNotes} className="sm:col-span-2"><textarea rows={3} {...input("vipNotes")} placeholder="Itinerary, threat level, escort vehicles…" /></FieldShell>
                </Section>
              )}

              {has("cctv") && (
                <Section title="CCTV & surveillance" icon={Cctv}>
                  <FieldShell id="bk-cameras" label="Approx. number of cameras" required error={errors.cameras}><input type="number" inputMode="numeric" min={1} {...input("cameras")} /></FieldShell>
                  <div>
                    <p id="existingCctv-label" className="mb-1.5 text-sm font-semibold">Existing CCTV system on site?</p>
                    <Choice name="existingCctv" value={data.existingCctv} onChange={(v) => set("existingCctv", v)} columns={2} options={[{ id: "yes", label: "Yes" }, { id: "no", label: "No" }]} />
                  </div>
                  <div className="sm:col-span-2">
                    <p id="monitoring-label" className="mb-1.5 text-sm font-semibold">Monitoring requirements <span className="text-gold-dark">*</span></p>
                    <Choice name="monitoring" value={data.monitoring} onChange={(v) => set("monitoring", v)} error={errors.monitoring} options={[{ id: "none", label: "Recording only" }, { id: "onsite", label: "On-site" }, { id: "remote", label: "Remote" }, { id: "both", label: "Both" }]} />
                    {errors.monitoring && <p className="mt-1.5 text-xs font-medium text-red-600">{errors.monitoring}</p>}
                  </div>
                  <FieldShell id="bk-coverage" label="Site coverage" required error={errors.coverage} className="sm:col-span-2"><textarea rows={3} {...input("coverage")} placeholder="Gates, perimeter, parking, warehouse floor, cash counter…" /></FieldShell>
                </Section>
              )}
            </div>
          )}

          {stepId === "location" && (
            <div className="grid gap-5 sm:grid-cols-2">
              <FieldShell id="bk-country" label="Country" required error={errors.country}><input {...input("country")} autoComplete="country-name" /></FieldShell>
              <FieldShell id="bk-city" label="City" required error={errors.city}><input {...input("city")} list="bk-cities" autoComplete="address-level2" />
                <datalist id="bk-cities">{["Karachi", "Hyderabad", "Islamabad", "Rawalpindi", "Peshawar", "Quetta", "Lahore", "Multan", "Faisalabad"].map((c) => <option key={c} value={c} />)}</datalist>
              </FieldShell>
              <FieldShell id="bk-area" label="Area / locality" required error={errors.area}><input {...input("area")} placeholder="e.g. DHA Phase 6, SITE Area" /></FieldShell>
              <FieldShell id="bk-siteType" label="Site type" required error={errors.siteType}>
                <select {...input("siteType")}><option value="">Select…</option>{SITE_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
              </FieldShell>
              <FieldShell id="bk-address" label="Complete address" required error={errors.address} className="sm:col-span-2"><textarea rows={2} {...input("address")} autoComplete="street-address" /></FieldShell>
              <FieldShell id="bk-locations" label="Number of locations / sites" required error={errors.locations}><input type="number" inputMode="numeric" min={1} max={100} {...input("locations")} /></FieldShell>
              <FieldShell id="bk-mapsUrl" label="Google Maps link" hint="(optional)" error={errors.mapsUrl}><input type="url" inputMode="url" {...input("mapsUrl")} placeholder="https://maps.app.goo.gl/…" /></FieldShell>
              <div className="sm:col-span-2">
                <p id="inspection-label" className="mb-1.5 text-sm font-semibold">Is a site inspection required?</p>
                <Choice name="inspection" value={data.inspection} onChange={(v) => set("inspection", v)} columns={2} options={[{ id: "yes", label: "Yes, please inspect the site" }, { id: "no", label: "Not required" }]} />
              </div>
            </div>
          )}

          {stepId === "additional" && (
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <p id="hasTeam-label" className="mb-1.5 text-sm font-semibold">Do you currently have a security team?</p>
                <Choice name="hasTeam" value={data.hasTeam} onChange={(v) => set("hasTeam", v)} columns={2} options={[{ id: "yes", label: "Yes" }, { id: "no", label: "No" }]} />
              </div>
              <div>
                <p id="contractType-label" className="mb-1.5 text-sm font-semibold">Is this a new contract?</p>
                <Choice name="contractType" value={data.contractType} onChange={(v) => set("contractType", v)} columns={2} options={[{ id: "new", label: "New contract" }, { id: "replacement", label: "Replacement" }]} />
              </div>
              {(data.hasTeam === "yes" || data.contractType === "replacement") && (
                <FieldShell id="bk-currentProvider" label="Current security provider" hint="(optional)" error={errors.currentProvider} className="sm:col-span-2"><input {...input("currentProvider")} /></FieldShell>
              )}
              <div className="sm:col-span-2"><p className="mb-1.5 text-sm font-semibold">CCTV / access control requirements</p><Checks value={data.systems} options={SYSTEM_OPTIONS} onChange={(v) => set("systems", v)} /></div>
              <div className="sm:col-span-2">
                <p id="reporting-label" className="mb-1.5 text-sm font-semibold">Regular security reporting</p>
                <Choice name="reporting" value={data.reporting} onChange={(v) => set("reporting", v)} options={[{ id: "daily", label: "Daily" }, { id: "weekly", label: "Weekly" }, { id: "monthly", label: "Monthly" }, { id: "none", label: "Not needed" }]} />
              </div>
              <FieldShell id="bk-concerns" label="Specific security concerns" hint="(optional)" error={errors.concerns} className="sm:col-span-2">
                <textarea rows={4} {...input("concerns")} placeholder="Recent incidents, theft, trespassing, sensitive areas, cash handling…" />
              </FieldShell>
              <div className="sm:col-span-2">
                <p className="mb-1.5 text-sm font-semibold">Attachments <span className="font-normal text-steel">(optional: site plans, photos, tender documents)</span></p>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
                  className="flex flex-col items-center gap-2 rounded-lg border-2 border-dashed border-line bg-paper/50 px-4 py-6 text-center"
                >
                  <Paperclip className="size-6 text-steel" />
                  <p className="text-sm text-steel">Drag files here or <button type="button" onClick={() => fileInput.current?.click()} className="font-semibold text-gold-dark underline">browse</button></p>
                  <p className="text-xs text-steel">Up to {MAX_FILES} files · PDF, JPG, PNG or WebP · max {MAX_FILE_MB} MB each · kept private</p>
                  <input ref={fileInput} type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp" className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
                </div>
                {(fileError || errors.files) && <p role="alert" className="mt-2 text-xs font-medium text-red-600">{fileError || errors.files}</p>}
                {files.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {files.map((f, i) => (
                      <li key={f.name + i} className="flex items-center gap-3 rounded-md border border-line px-3 py-2 text-sm">
                        <FileText className="size-4 shrink-0 text-gold-dark" /><span className="min-w-0 flex-1 truncate">{f.name}</span>
                        <span className="text-xs text-steel">{(f.size / 1048576).toFixed(1)} MB</span>
                        <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`} className="grid size-7 place-items-center rounded hover:bg-paper"><X className="size-4" /></button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {stepId === "client" && (
            <div className="grid gap-5 sm:grid-cols-2">
              <FieldShell id="bk-fullName" label="Full name" required error={errors.fullName}><input {...input("fullName")} autoComplete="name" /></FieldShell>
              <FieldShell id="bk-company" label="Company name" hint="(optional)" error={errors.company}><input {...input("company")} autoComplete="organization" /></FieldShell>
              <FieldShell id="bk-designation" label="Designation" hint="(optional)" error={errors.designation}><input {...input("designation")} autoComplete="organization-title" /></FieldShell>
              <FieldShell id="bk-email" label="Email address" required error={errors.email}><input type="email" inputMode="email" {...input("email")} autoComplete="email" placeholder="you@company.com" /></FieldShell>
              <FieldShell id="bk-phone" label="Contact number" required error={errors.phone}><input type="tel" inputMode="tel" {...input("phone")} autoComplete="tel" placeholder="+92 3XX XXXXXXX" /></FieldShell>
              <FieldShell id="bk-whatsapp" label="WhatsApp number" hint="(optional)" error={errors.whatsapp}>
                <input type="tel" inputMode="tel" {...input("whatsapp")} placeholder="Same as contact number?" />
                {data.phone && !data.whatsapp && <button type="button" onClick={() => set("whatsapp", data.phone)} className="mt-1 text-xs font-semibold text-gold-dark underline">Use contact number</button>}
              </FieldShell>
              <FieldShell id="bk-clientCountry" label="Country" required error={errors.clientCountry}><input {...input("clientCountry")} autoComplete="country-name" /></FieldShell>
              <p className="flex items-start gap-2 self-end text-xs text-steel sm:col-span-2"><Lock className="mt-0.5 size-3.5 shrink-0" />Your details are used only to respond to this request and are never shared or published.</p>
            </div>
          )}

          {stepId === "review" && (
            <div className="space-y-5">
              <p className="text-steel">Please check your details. Use <strong className="text-ink">Edit</strong> to change any section.</p>
              {summarise(data).map((s) => (
                <section key={s.title} className="overflow-hidden rounded-lg border border-line">
                  <div className="flex items-center justify-between bg-paper px-4 py-2.5">
                    <h3 className="font-display text-base font-bold uppercase tracking-wide">{s.title}</h3>
                    <button type="button" onClick={() => goTo(STEPS.findIndex((x) => x.id === s.step))} className="inline-flex items-center gap-1 text-sm font-semibold text-gold-dark hover:text-ink"><Pencil className="size-3.5" />Edit</button>
                  </div>
                  <dl className="divide-y divide-line">
                    {s.rows.map(([k, v]) => (
                      <div key={k} className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[200px_1fr]"><dt className="text-steel">{k}</dt><dd className="whitespace-pre-wrap break-words font-medium">{v}</dd></div>
                    ))}
                  </dl>
                </section>
              ))}
              {files.length > 0 && <p className="text-sm text-steel"><Paperclip className="mr-1 inline size-4" />{files.length} attachment(s): {files.map((f) => f.name).join(", ")}</p>}
              <div className="rounded-lg border border-gold/40 bg-gold/[.06] p-4 text-sm leading-relaxed">
                Submitting this form is a <strong>request for service</strong>, not a confirmed booking. Our team will review your requirements, may arrange a site inspection, and will send a formal quotation. Service is confirmed only after mutual written approval.
              </div>
              <label className={`flex cursor-pointer items-start gap-3 rounded-md border p-4 text-sm ${errors.acceptTerms ? "border-red-400 bg-red-50" : "border-line"}`}>
                <input id="bk-acceptTerms" type="checkbox" checked={data.acceptTerms} onChange={(e) => set("acceptTerms", e.target.checked)} className="mt-0.5 size-4 accent-[#d59628]" aria-invalid={!!errors.acceptTerms} />
                <span>I agree to the <Link href="/terms-and-conditions/" target="_blank" className="font-semibold text-gold-dark underline">Terms &amp; Conditions</Link> and <Link href="/privacy-policy/" target="_blank" className="font-semibold text-gold-dark underline">Privacy Policy</Link>, and confirm the information above is accurate.</span>
              </label>
              {errors.acceptTerms && <p role="alert" className="-mt-3 text-xs font-medium text-red-600">{errors.acceptTerms}</p>}
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          {step > 0 ? (
            <button type="button" onClick={back} disabled={pending} className="btn btn-outline justify-center"><ArrowLeft className="size-4" />Back</button>
          ) : <span className="hidden sm:block" />}
          {stepId !== "review" ? (
            <button type="button" onClick={next} className="btn btn-dark justify-center">Continue<ArrowRight className="size-4" /></button>
          ) : (
            <button type="button" onClick={submit} disabled={pending} className="btn btn-gold justify-center disabled:opacity-70">
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {pending ? "Submitting…" : "Submit Booking Request"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
