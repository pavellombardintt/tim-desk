import { Calendar, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { useMemo, useState } from "react";

import styles from "./DateTimeRangePicker.module.css";

export interface DateRangeValue {
  from: Date;
  to: Date;
}

interface DateTimeRangePickerProps {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
}

const MONTHS_FULL = [
  "Gennaio",
  "Febbraio",
  "Marzo",
  "Aprile",
  "Maggio",
  "Giugno",
  "Luglio",
  "Agosto",
  "Settembre",
  "Ottobre",
  "Novembre",
  "Dicembre",
];

const MONTHS_SHORT = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const WEEKDAYS = ["Lu", "Ma", "Me", "Gi", "Ve", "Sa", "Do"];
const TIME_PRESETS = ["00:00", "09:00", "13:00", "18:00", "23:59"];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function formatSummary(d: Date): string {
  return `${pad(d.getDate())} ${MONTHS_SHORT[d.getMonth()]} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function buildMonthGrid(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  // Monday = 0 ... Sunday = 6
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(new Date(year, month, day));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function DateTimeRangePicker({ value, onChange }: DateTimeRangePickerProps) {
  const [editing, setEditing] = useState<"from" | "to" | null>("from");
  const [viewYear, setViewYear] = useState(() => value.from.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => value.from.getMonth());

  const today = useMemo(() => new Date(), []);
  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const activeDate = editing === "to" ? value.to : value.from;

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const applyShortcut = (kind: "today" | "yesterday" | "3d" | "week") => {
    const now = new Date();
    let from: Date;
    let to: Date;
    if (kind === "today") {
      from = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0);
      to = now;
    } else if (kind === "yesterday") {
      const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      from = new Date(y.getFullYear(), y.getMonth(), y.getDate(), 0, 0);
      to = new Date(y.getFullYear(), y.getMonth(), y.getDate(), 23, 59);
    } else if (kind === "3d") {
      from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2, 0, 0);
      to = now;
    } else {
      from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0);
      to = now;
    }
    setViewYear(from.getFullYear());
    setViewMonth(from.getMonth());
    onChange({ from, to });
  };

  const pickDay = (day: Date) => {
    if (editing === "from" || editing === null) {
      const nextFrom = new Date(day.getFullYear(), day.getMonth(), day.getDate(), value.from.getHours(), value.from.getMinutes());
      const nextTo = nextFrom > value.to ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59) : value.to;
      onChange({ from: nextFrom, to: nextTo });
      setEditing("to");
    } else {
      const nextTo = new Date(day.getFullYear(), day.getMonth(), day.getDate(), value.to.getHours(), value.to.getMinutes());
      if (nextTo < value.from) {
        onChange({
          from: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0),
          to: value.from,
        });
      } else {
        onChange({ from: value.from, to: nextTo });
      }
    }
  };

  const setTime = (hh: number, mm: number) => {
    const h = Math.max(0, Math.min(23, Number.isNaN(hh) ? 0 : hh));
    const m = Math.max(0, Math.min(59, Number.isNaN(mm) ? 0 : mm));
    if (editing === "to") {
      const nextTo = new Date(value.to.getFullYear(), value.to.getMonth(), value.to.getDate(), h, m);
      onChange({ from: value.from, to: nextTo < value.from ? value.from : nextTo });
    } else {
      const nextFrom = new Date(value.from.getFullYear(), value.from.getMonth(), value.from.getDate(), h, m);
      onChange({ from: nextFrom, to: nextFrom > value.to ? nextFrom : value.to });
    }
  };

  const fromDayStart = startOfDay(value.from).getTime();
  const toDayStart = startOfDay(value.to).getTime();

  return (
    <div className={styles.picker}>
      {/* Two crisp clickable Dal / Al summary pills */}
      <div className={styles.endsGrid}>
        <button
          type="button"
          className={`${styles.endBtn} ${editing === "from" ? styles.endBtnActive : ""}`}
          onClick={() => {
            setEditing(editing === "from" ? null : "from");
            setViewYear(value.from.getFullYear());
            setViewMonth(value.from.getMonth());
          }}
        >
          <span className={styles.endLabel}>Dal</span>
          <span className={styles.endVal}>
            <Calendar size={12} aria-hidden="true" />
            {formatSummary(value.from)}
          </span>
        </button>

        <button
          type="button"
          className={`${styles.endBtn} ${editing === "to" ? styles.endBtnActive : ""}`}
          onClick={() => {
            setEditing(editing === "to" ? null : "to");
            setViewYear(value.to.getFullYear());
            setViewMonth(value.to.getMonth());
          }}
        >
          <span className={styles.endLabel}>Al</span>
          <span className={styles.endVal}>
            <Calendar size={12} aria-hidden="true" />
            {formatSummary(value.to)}
          </span>
        </button>
      </div>

      {/* Quick shortcuts */}
      <div className={styles.shortcuts}>
        <button type="button" className={styles.shortcutBtn} onClick={() => applyShortcut("today")}>
          Oggi
        </button>
        <button type="button" className={styles.shortcutBtn} onClick={() => applyShortcut("yesterday")}>
          Ieri
        </button>
        <button type="button" className={styles.shortcutBtn} onClick={() => applyShortcut("3d")}>
          3 giorni
        </button>
        <button type="button" className={styles.shortcutBtn} onClick={() => applyShortcut("week")}>
          7 giorni
        </button>
      </div>

      {/* Custom TIM-brand inline calendar + time picker */}
      {editing !== null ? (
        <div className={styles.calBox} role="region" aria-label={`Scegli data e ora (${editing === "from" ? "Dal" : "Al"})`}>
          <div className={styles.calHead}>
            <button
              type="button"
              className={styles.navBtn}
              aria-label="Mese precedente"
              onClick={() => shiftMonth(-1)}
            >
              <ChevronLeft size={14} aria-hidden="true" />
            </button>
            <span className={styles.monthLabel}>
              {MONTHS_FULL[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              className={styles.navBtn}
              aria-label="Mese successivo"
              onClick={() => shiftMonth(1)}
            >
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>

          <div className={styles.weekdays} aria-hidden="true">
            {WEEKDAYS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className={styles.daysGrid}>
            {cells.map((day, idx) => {
              if (!day) {
                return <span key={`empty-${idx}`} className={styles.dayEmpty} />;
              }
              const t = day.getTime();
              const isStart = sameDay(day, value.from);
              const isEnd = sameDay(day, value.to);
              const inRange = t > fromDayStart && t < toDayStart;
              const isToday = sameDay(day, today);
              return (
                <button
                  key={t}
                  type="button"
                  className={`${styles.dayBtn} ${isStart || isEnd ? styles.dayEndpoint : ""} ${
                    inRange ? styles.dayInRange : ""
                  } ${isToday ? styles.dayToday : ""}`}
                  aria-pressed={isStart || isEnd}
                  onClick={() => pickDay(day)}
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>

          {/* Clean time row */}
          <div className={styles.timeRow}>
            <span className={styles.timeLabel}>
              <Clock size={12} aria-hidden="true" />
              Ora ({editing === "from" ? "Dal" : "Al"})
            </span>
            <div className={styles.timeInputs}>
              <input
                type="number"
                min={0}
                max={23}
                className={styles.numInput}
                aria-label="Ore"
                value={pad(activeDate.getHours())}
                onChange={(e) => setTime(Number(e.target.value), activeDate.getMinutes())}
              />
              <span className={styles.colon}>:</span>
              <input
                type="number"
                min={0}
                max={59}
                className={styles.numInput}
                aria-label="Minuti"
                value={pad(activeDate.getMinutes())}
                onChange={(e) => setTime(activeDate.getHours(), Number(e.target.value))}
              />
            </div>
          </div>

          <div className={styles.timePresets}>
            {TIME_PRESETS.map((tp) => {
              const [h, m] = tp.split(":").map(Number);
              const active = activeDate.getHours() === h && activeDate.getMinutes() === m;
              return (
                <button
                  key={tp}
                  type="button"
                  className={`${styles.tpBtn} ${active ? styles.tpBtnActive : ""}`}
                  onClick={() => setTime(h, m)}
                >
                  {tp}
                </button>
              );
            })}
            <button type="button" className={styles.doneBtn} onClick={() => setEditing(null)}>
              Ok
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
