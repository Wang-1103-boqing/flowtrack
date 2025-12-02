import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Plus,
  Trash2,
  BarChart3,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Frown,
  Minus,
  Smile,
  Calendar,
} from "lucide-react";
import confetti from "canvas-confetti";

// ==========================================
// 1. CONSTANTS & UTILS
// ==========================================

const STORAGE_KEY = "neonflow_data_v3";
const DAY_START_TIME = "07:00";

// Enum simulation
const Nature = {
  BAD: "bad",
  NORMAL: "normal",
  GOOD: "good",
};

// Audio Feedback (Haptic Sound)
const playTick = () => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;

    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    // High-pitched, crisp "tech" click (Sine wave)
    osc.type = "sine";
    osc.frequency.setValueAtTime(800, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.05);

    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);

    osc.start();
    osc.stop(ctx.currentTime + 0.06);
  } catch (e) {
    // Silent fail if interaction not allowed yet
  }
};

// Time Helpers
const addMinutes = (time, minsToAdd) => {
  const [hours, minutes] = time.split(":").map(Number);
  const date = new Date();
  date.setHours(hours);
  date.setMinutes(minutes);
  date.setMinutes(date.getMinutes() + minsToAdd);
  return `${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes()
  ).padStart(2, "0")}`;
};

const isSameDay = (d1, d2) => {
  return (
    d1.getDate() === d2.getDate() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getFullYear() === d2.getFullYear()
  );
};

const getWeekNumber = (d) => {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
};

// ==========================================
// 2. SUB-COMPONENTS
// ==========================================

// --- Nature Selection Button ---
const NatureButton = ({
  type,
  selected,
  onClick,
  Icon,
  label,
  colorClass,
  borderColor,
}) => {
  const isSelected = selected === type;

  return (
    <button
      type="button"
      onClick={() => {
        playTick();
        onClick(type);
      }}
      className={`
        flex-1 flex flex-col items-center justify-center py-4 rounded-2xl border-2 transition-all duration-200 active:scale-95 touch-manipulation
        ${
          isSelected
            ? `${colorClass} ${borderColor} bg-opacity-10 shadow-[0_0_20px_rgba(0,0,0,0.5)] bg-white/5`
            : "bg-zinc-900 border-zinc-800 text-zinc-600 hover:bg-zinc-800"
        }
      `}
    >
      <Icon
        size={28}
        strokeWidth={3}
        className={`mb-2 transition-transform duration-300 ${
          isSelected ? "scale-110" : ""
        }`}
      />
      <span className="text-[10px] font-black uppercase tracking-widest">
        {label}
      </span>
    </button>
  );
};

// --- Timeline Card (History Item) ---
const TimelineCard = ({ record }) => {
  const getColors = () => {
    switch (record.nature) {
      case Nature.BAD:
        return {
          text: "text-rose-500",
          border: "border-rose-500",
          shadow: "shadow-rose-500/20",
        };
      case Nature.GOOD:
        return {
          text: "text-emerald-400",
          border: "border-emerald-400",
          shadow: "shadow-emerald-400/20",
        };
      default:
        return {
          text: "text-cyan-400",
          border: "border-cyan-400",
          shadow: "shadow-cyan-400/20",
        };
    }
  };

  const colors = getColors();

  return (
    <div
      className={`
      relative bg-zinc-900 p-4 rounded-2xl border-l-4 ${colors.border} 
      mb-3 animate-fade-in flex flex-col gap-2 overflow-hidden
    `}
    >
      {/* Background Glow */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-white/5 to-transparent rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none"></div>

      <div className="flex justify-between items-start z-10">
        <div>
          <div className="flex items-center gap-2 mb-1 opacity-70">
            <span className="font-mono text-xs text-zinc-400 font-bold tracking-wider">
              {record.startTime} ➔ {record.endTime}
            </span>
          </div>
          <h3 className="text-white font-bold text-lg leading-tight">
            {record.activity}
          </h3>
        </div>
        <div
          className={`flex flex-col items-center justify-center w-10 h-10 rounded-lg bg-black/40 border border-white/10 ${colors.text}`}
        >
          <span className="text-lg font-black">{record.score}</span>
        </div>
      </div>

      <div className="flex items-center justify-between z-10 mt-1">
        <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-600 bg-black/30 px-2 py-1 rounded">
          {record.duration} min
        </span>
        {record.remarks && (
          <span className="text-xs text-zinc-500 italic max-w-[150px] truncate text-right">
            {record.remarks}
          </span>
        )}
      </div>
    </div>
  );
};

// --- Summary View ---
const SummaryView = ({ records, onBack }) => {
  const [scope, setScope] = useState("day"); // day, week, month
  const [viewDate, setViewDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());

  const stats = useMemo(() => {
    const filtered = records.filter((r) => {
      const d = new Date(r.timestamp);
      if (scope === "day") return isSameDay(d, selectedDate);
      if (scope === "week") {
        return (
          getWeekNumber(d) === getWeekNumber(selectedDate) &&
          d.getFullYear() === selectedDate.getFullYear()
        );
      }
      return (
        d.getMonth() === selectedDate.getMonth() &&
        d.getFullYear() === selectedDate.getFullYear()
      );
    });

    const totalMins = filtered.reduce((acc, r) => acc + r.duration, 0);
    const activityMap = {};

    filtered.forEach((r) => {
      const key = r.activity.toLowerCase();
      if (!activityMap[key])
        activityMap[key] = { name: r.activity, count: 0, duration: 0 };
      activityMap[key].count++;
      activityMap[key].duration += r.duration;
    });

    const sortedActivities = Object.values(activityMap).sort(
      (a, b) => b.duration - a.duration
    );

    return { filtered, totalMins, sortedActivities };
  }, [records, scope, selectedDate]);

  const handlePrev = () => {
    const d = new Date(viewDate);
    if (scope === "day") d.setMonth(d.getMonth() - 1);
    else d.setFullYear(d.getFullYear() - 1);
    setViewDate(d);
  };

  const handleNext = () => {
    const d = new Date(viewDate);
    if (scope === "day") d.setMonth(d.getMonth() + 1);
    else d.setFullYear(d.getFullYear() + 1);
    setViewDate(d);
  };

  const getDayColor = (date) => {
    const dayRecords = records.filter((r) =>
      isSameDay(new Date(r.timestamp), date)
    );
    if (dayRecords.length === 0) return "bg-zinc-900";

    const bad = dayRecords.filter((r) => r.nature === Nature.BAD).length;
    const good = dayRecords.filter((r) => r.nature === Nature.GOOD).length;
    if (bad > good) return "bg-rose-600";
    if (good > bad) return "bg-emerald-500";
    return "bg-cyan-500";
  };

  const renderCalendar = () => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDay = new Date(year, month, 1).getDay();

    const days = [];
    for (let i = 0; i < firstDay; i++) days.push(null);
    for (let i = 1; i <= daysInMonth; i++) days.push(new Date(year, month, i));

    return (
      <div className="grid grid-cols-7 gap-2 mb-6">
        {["S", "M", "T", "W", "T", "F", "S"].map((d) => (
          <div
            key={d}
            className="text-center text-[10px] text-zinc-600 font-bold"
          >
            {d}
          </div>
        ))}
        {days.map((date, i) => {
          if (!date) return <div key={i}></div>;
          const isSelected = isSameDay(date, selectedDate);
          return (
            <button
              key={i}
              onClick={() => {
                playTick();
                setSelectedDate(date);
              }}
              className={`
                aspect-square rounded-md transition-all relative
                ${getDayColor(date)}
                ${
                  isSelected
                    ? "ring-2 ring-white z-10 scale-110 shadow-xl"
                    : "opacity-80 hover:opacity-100"
                }
              `}
            >
              {isSelected && (
                <div className="absolute inset-0 border-2 border-white rounded-md animate-pulse"></div>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-black text-white p-4 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6 sticky top-0 bg-black/80 backdrop-blur-md py-2 z-20">
        <button
          onClick={onBack}
          className="p-2 bg-zinc-900 rounded-full text-zinc-400"
        >
          <ArrowLeft size={20} />
        </button>
        <div>
          <h2 className="text-2xl font-black italic">Analytics</h2>
          <span className="text-[10px] uppercase font-bold text-zinc-500 tracking-widest">
            {scope.toUpperCase()} VIEW
          </span>
        </div>
      </div>

      {/* Scope Toggles */}
      <div className="flex bg-zinc-900 p-1 rounded-xl mb-6">
        {["day", "week", "month"].map((s) => (
          <button
            key={s}
            onClick={() => {
              playTick();
              setScope(s);
            }}
            className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-colors ${
              scope === s ? "bg-zinc-800 text-white" : "text-zinc-600"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Calendar Controls */}
      <div className="flex justify-between items-center mb-4">
        <button onClick={handlePrev}>
          <ChevronLeft className="text-zinc-500" />
        </button>
        <span className="font-bold uppercase tracking-widest text-sm text-zinc-300">
          {viewDate.toLocaleString("default", {
            month: "long",
            year: "numeric",
          })}
        </span>
        <button onClick={handleNext}>
          <ChevronRight className="text-zinc-500" />
        </button>
      </div>

      {scope === "day" && renderCalendar()}
      {scope !== "day" && (
        <div className="p-10 text-center text-zinc-600 text-xs font-bold uppercase bg-zinc-900 rounded-2xl mb-6">
          Grid available in Day View
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-zinc-900 p-5 rounded-2xl border border-zinc-800">
          <div className="text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-1">
            Time Logged
          </div>
          <div className="text-3xl font-black text-white">
            {Math.floor(stats.totalMins / 60)}
            <span className="text-base text-zinc-500">h</span>{" "}
            {stats.totalMins % 60}
            <span className="text-base text-zinc-500">m</span>
          </div>
        </div>
        <div className="bg-zinc-900 p-5 rounded-2xl border border-zinc-800">
          <div className="text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-1">
            Records
          </div>
          <div className="text-3xl font-black text-white">
            {stats.filtered.length}
          </div>
        </div>
      </div>

      {/* Breakdown */}
      <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-500 mb-3">
        Activities Breakdown
      </h3>
      <div className="flex flex-col gap-2 pb-20">
        {stats.sortedActivities.length === 0 ? (
          <div className="text-zinc-700 text-center py-8 text-xs font-bold uppercase">
            No data for this period
          </div>
        ) : (
          stats.sortedActivities.map((act, i) => (
            <div
              key={i}
              className="flex justify-between items-center bg-zinc-900 p-4 rounded-xl border border-zinc-800"
            >
              <span className="font-bold text-zinc-200">{act.name}</span>
              <div className="text-right">
                <div className="font-black text-white">{act.duration}m</div>
                <div className="text-[9px] font-bold uppercase text-zinc-600">
                  {act.count} sessions
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// ==========================================
// 3. MAIN APP
// ==========================================

const App = () => {
  // --- STATE ---
  const [view, setView] = useState("tracker");
  const [records, setRecords] = useState([]);

  // Form State
  const [activity, setActivity] = useState("");
  const [duration, setDuration] = useState(30);
  const [nature, setNature] = useState(Nature.NORMAL);
  const [score, setScore] = useState(5);
  const [remarks, setRemarks] = useState("");

  // Interaction State
  const [isDragging, setIsDragging] = useState(false);
  const progressBarRef = useRef(null);

  // --- LIFECYCLE ---
  // Load data once on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setRecords(JSON.parse(saved));
    } catch (e) {
      console.error("Failed to load records");
    }
  }, []);

  // Save data on change
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  }, [records]);

  // --- TIME LOGIC ---
  const startTime = useMemo(() => {
    const today = new Date().setHours(0, 0, 0, 0);
    // Sort chronologically to find the last end time
    const todays = records
      .filter((r) => r.timestamp >= today)
      .sort((a, b) => a.timestamp - b.timestamp);

    if (todays.length === 0) return DAY_START_TIME;
    return todays[todays.length - 1].endTime;
  }, [records]);

  const endTime = useMemo(
    () => addMinutes(startTime, duration),
    [startTime, duration]
  );

  // --- HANDLERS ---
  const handleDrag = (clientX) => {
    if (!progressBarRef.current) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const percentage = x / rect.width;

    // Map to 5-120 mins, snap to 5
    let mins = Math.round(percentage * 120);
    mins = Math.max(5, Math.min(120, Math.round(mins / 5) * 5));

    if (mins !== duration) {
      playTick();
      setDuration(mins);
    }
  };

  // Global Drag Events
  useEffect(() => {
    const onMove = (e) => {
      if (!isDragging) return;
      let clientX;
      if (e.touches) {
        clientX = e.touches[0].clientX;
      } else {
        clientX = e.clientX;
      }
      handleDrag(clientX);
    };
    const onUp = () => setIsDragging(false);

    if (isDragging) {
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
      window.addEventListener("touchmove", onMove, { passive: false });
      window.addEventListener("touchend", onUp);
    }
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onUp);
    };
  }, [isDragging, duration]);

  const triggerConfetti = () => {
    if (nature === Nature.BAD) {
      // Rain effect
      confetti({
        particleCount: 20,
        angle: 270,
        spread: 100,
        origin: { y: 0 },
        colors: ["#ef4444"],
        shapes: ["square"],
        gravity: 2,
        drift: 0,
        ticks: 100,
      });
    } else {
      // Explosion
      confetti({
        particleCount: nature === Nature.GOOD ? 150 : 60,
        spread: nature === Nature.GOOD ? 100 : 50,
        origin: { y: 0.7 },
        colors:
          nature === Nature.GOOD
            ? ["#10b981", "#34d399"]
            : ["#22d3ee", "#a78bfa"],
      });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!activity.trim()) return;

    triggerConfetti();

    const newRecord = {
      id: crypto.randomUUID(),
      activity: activity.trim(),
      startTime,
      endTime,
      duration,
      nature,
      score,
      remarks: remarks.trim(),
      timestamp: Date.now(),
    };

    setRecords((prev) => [...prev, newRecord]);

    // Reset defaults
    setActivity("");
    setDuration(30);
    setNature(Nature.NORMAL);
    setScore(5);
    setRemarks("");

    // Smooth scroll to history
    setTimeout(() => {
      const historyEl = document.getElementById("history-section");
      if (historyEl) historyEl.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  const handleClear = () => {
    if (confirm("Delete all history?")) setRecords([]);
  };

  // --- RENDER HELPERS ---
  const getGlow = () => {
    if (nature === Nature.BAD)
      return "shadow-[0_0_50px_rgba(220,38,38,0.2)] bg-rose-950/20";
    if (nature === Nature.GOOD)
      return "shadow-[0_0_50px_rgba(16,185,129,0.2)] bg-emerald-950/20";
    return "shadow-[0_0_50px_rgba(6,182,212,0.2)] bg-cyan-950/20";
  };

  // Sort for History List (Newest First)
  const todaysRecords = useMemo(() => {
    const today = new Date().setHours(0, 0, 0, 0);
    return records
      .filter((r) => r.timestamp >= today)
      .sort((a, b) => b.timestamp - a.timestamp); // Reverse chronological for list view
  }, [records]);

  if (view === "summary") {
    return <SummaryView records={records} onBack={() => setView("tracker")} />;
  }

  return (
    <div className="flex flex-col h-[100dvh] bg-black text-white overflow-hidden font-sans selection:bg-cyan-500/30">
      <style>{`
        body { margin: 0; background: #000; overscroll-behavior: none; }
        ::-webkit-scrollbar { width: 0px; background: transparent; }
      `}</style>

      {/* 1. HEADER (Fixed) */}
      <header className="flex-none flex justify-between items-center p-5 pt-8 bg-black z-20 border-b border-zinc-900/50">
        <div>
          <h1 className="text-3xl font-black italic tracking-tighter text-white">
            NEON<span className="text-zinc-600">FLOW</span>
          </h1>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">
            Chain: {todaysRecords.length} Links
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setView("summary")}
            className="p-3 rounded-full bg-zinc-900 text-zinc-400 hover:text-cyan-400 border border-zinc-800 transition-colors"
          >
            <BarChart3 size={20} />
          </button>
          <button
            onClick={handleClear}
            className="p-3 rounded-full bg-zinc-900 text-zinc-600 hover:text-red-500 border border-zinc-800 transition-colors"
          >
            <Trash2 size={20} />
          </button>
        </div>
      </header>

      {/* 2. MAIN SCROLLABLE AREA */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 pb-24 touch-pan-y">
        <div className="w-full max-w-md mx-auto flex flex-col gap-6 transition-colors duration-500">
          {/* TIME CARD */}
          <div
            className={`relative p-6 rounded-3xl border border-white/5 transition-all duration-500 ${getGlow()}`}
          >
            {/* Header Info */}
            <div className="flex justify-between items-end mb-6">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-1">
                  Current Block
                </div>
                <div className="flex items-center gap-3 font-mono text-xl text-zinc-300">
                  <span className="bg-black/40 px-2 py-1 rounded-md">
                    {startTime}
                  </span>
                  <span className="text-zinc-600">➔</span>
                  <span className="text-white font-bold bg-white/10 px-2 py-1 rounded-md border border-white/10">
                    {endTime}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-5xl font-black text-white leading-none tracking-tighter">
                  {duration}
                </div>
                <div className="text-[9px] font-bold uppercase tracking-widest text-zinc-500 mt-1">
                  Minutes
                </div>
              </div>
            </div>

            {/* Interactive Slider */}
            <div
              ref={progressBarRef}
              onMouseDown={(e) => {
                setIsDragging(true);
                handleDrag(e.clientX);
              }}
              onTouchStart={(e) => {
                setIsDragging(true);
                handleDrag(e.touches[0].clientX);
              }}
              className="group relative w-full h-14 bg-black/40 rounded-xl border border-white/10 overflow-hidden cursor-ew-resize touch-none"
            >
              {/* Progress Fill */}
              <div
                className={`h-full transition-all duration-75 ease-out opacity-80 ${
                  nature === Nature.BAD
                    ? "bg-rose-500"
                    : nature === Nature.GOOD
                    ? "bg-emerald-500"
                    : "bg-cyan-500"
                }`}
                style={{ width: `${(duration / 120) * 100}%` }}
              />

              {/* Drag Handle */}
              <div
                className="absolute top-0 bottom-0 w-1 bg-white shadow-[0_0_15px_white] z-10 pointer-events-none"
                style={{ left: `${(duration / 120) * 100}%` }}
              />

              {/* Ticks */}
              <div className="absolute inset-0 flex justify-between items-center px-4 pointer-events-none opacity-30">
                {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <div
                    key={i}
                    className="w-0.5 h-2 bg-white/50 rounded-full"
                  ></div>
                ))}
              </div>

              {/* Hint */}
              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                <span className="bg-black/80 px-2 py-1 rounded text-[10px] font-bold uppercase">
                  Slide
                </span>
              </div>
            </div>

            {/* Presets */}
            <div className="flex justify-between mt-4 gap-2">
              {[15, 30, 60, 90].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    playTick();
                    setDuration(m);
                  }}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold border ${
                    duration === m
                      ? "bg-white text-black border-white"
                      : "bg-transparent text-zinc-500 border-zinc-800 hover:border-zinc-600"
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          {/* INPUT FORM */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {/* Activity Name */}
            <input
              type="text"
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
              placeholder="What did you do?"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-5 text-lg font-bold text-white placeholder-zinc-600 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/50 transition-all"
            />

            {/* Nature Selector */}
            <div className="flex gap-3">
              <NatureButton
                type={Nature.BAD}
                selected={nature}
                onClick={setNature}
                Icon={Frown}
                label="Bad"
                colorClass="text-rose-500 border-rose-500"
                borderColor="border-rose-500"
              />
              <NatureButton
                type={Nature.NORMAL}
                selected={nature}
                onClick={setNature}
                Icon={Minus}
                label="Normal"
                colorClass="text-cyan-400 border-cyan-400"
                borderColor="border-cyan-400"
              />
              <NatureButton
                type={Nature.GOOD}
                selected={nature}
                onClick={setNature}
                Icon={Smile}
                label="Good"
                colorClass="text-emerald-400 border-emerald-400"
                borderColor="border-emerald-400"
              />
            </div>

            {/* Quality Slider */}
            <div className="bg-zinc-900 p-5 rounded-2xl border border-zinc-800">
              <div className="flex justify-between mb-4">
                <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                  Intensity / Score
                </span>
                <span
                  className={`text-xl font-black ${
                    score > 7
                      ? "text-emerald-400"
                      : score < 4
                      ? "text-rose-500"
                      : "text-cyan-400"
                  }`}
                >
                  {score}/10
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="10"
                value={score}
                onChange={(e) => {
                  playTick();
                  setScore(Number(e.target.value));
                }}
                className="w-full h-2 bg-zinc-800 rounded-full appearance-none accent-white cursor-pointer"
              />
            </div>

            {/* Remarks */}
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Notes..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm text-zinc-300 focus:outline-none min-h-[80px] resize-none"
            />

            {/* Submit Button */}
            <button
              type="submit"
              disabled={!activity.trim()}
              className={`
                  w-full py-5 rounded-2xl mt-2 font-black text-lg uppercase tracking-wider flex items-center justify-center gap-2
                  transition-all active:scale-[0.98] shadow-2xl
                  ${
                    !activity.trim()
                      ? "bg-zinc-800 text-zinc-600"
                      : nature === Nature.BAD
                      ? "bg-gradient-to-r from-rose-600 to-red-600 text-white shadow-rose-900/50"
                      : nature === Nature.GOOD
                      ? "bg-gradient-to-r from-emerald-500 to-green-500 text-black shadow-emerald-900/50"
                      : "bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-cyan-900/50"
                  }
                `}
            >
              <Plus strokeWidth={4} size={20} />
              Track
            </button>
          </form>

          {/* HISTORY TIMELINE SECTION */}
          <div id="history-section" className="mt-8">
            <div className="flex items-center gap-4 mb-4">
              <div className="h-[1px] bg-zinc-800 flex-1"></div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-600">
                Today's Timeline
              </span>
              <div className="h-[1px] bg-zinc-800 flex-1"></div>
            </div>

            {todaysRecords.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 opacity-30">
                <Calendar size={48} className="text-zinc-500 mb-2" />
                <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">
                  No records yet today
                </p>
              </div>
            ) : (
              <div className="flex flex-col">
                {todaysRecords.map((record) => (
                  <TimelineCard key={record.id} record={record} />
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
