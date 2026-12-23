import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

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

const WEEKDAYS = ["Lu", "Ma", "Me", "Gi", "Ve", "Sa", "Do"];
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function formatField(d: Date): string {
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}  ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function buildMonthGrid(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(new Date(year, month, day));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function DateTimeRangePicker({ value, onChange }: DateTimeRangePickerProps) {
  const [openSide, setOpenSide] = useState<"from" | "to" | null>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const [viewYear, setViewYear] = useState(() => value.from.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => value.from.getMonth());

  const fromBtnRef = useRef<HTMLButtonElement | null>(null);
  const toBtnRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const hoursRef = useRef<HTMLDivElement | null>(null);
  const minsRef = useRef<HTMLDivElement | null>(null);

  const today = useMemo(() => new Date(), []);
  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const activeDate = openSide === "to" ? value.to : value.from;

  const openFor = (side: "from" | "to") => {
    if (openSide === side) {
      setOpenSide(null);
      return;
    }
    const anchor = (side === "from" ? fromBtnRef.current : toBtnRef.current)?.getBoundingClientRect();
    if (anchor) {
      const popH = 312;
      const top =
        anchor.bottom + 6 + popH > window.innerHeight
          ? Math.max(12, anchor.top - popH - 6)
          : anchor.bottom + 6;
      const left = Math.min(anchor.left, window.innerWidth - 368);
      setPopoverPos({ top, left });
    }
    const d = side === "to" ? value.to : value.from;
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setOpenSide(side);
  };

  // Scroll selected hour and minute into view when popover opens.
  useEffect(() => {
    if (!openSide) return;
    window.requestAnimationFrame(() => {
      hoursRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "center" });
      minsRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "center" });
    });
  }, [openSide]);

  // Close on click outside or Escape.
  useEffect(() => {
    if (!openSide) return;
    const onPointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        fromBtnRef.current?.contains(target) ||
        toBtnRef.current?.contains(target)
      ) {
        return;
      }
      setOpenSide(null);
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setOpenSide(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openSide]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const updateActive = (nextDate: Date) => {
    if (openSide === "to") {
      onChange({
        from: nextDate < value.from ? nextDate : value.from,
        to: nextDate,
      });
    } else {
      onChange({
        from: nextDate,
        to: nextDate > value.to ? nextDate : value.to,
      });
    }
  };

  const pickDay = (day: Date) => {
    updateActive(new Date(day.getFullYear(), day.getMonth(), day.getDate(), activeDate.getHours(), activeDate.getMinutes()));
  };

  const pickHour = (hh: number) => {
    updateActive(new Date(activeDate.getFullYear(), activeDate.getMonth(), activeDate.getDate(), hh, activeDate.getMinutes()));
  };

  const pickMinute = (mm: number) => {
    updateActive(new Date(activeDate.getFullYear(), activeDate.getMonth(), activeDate.getDate(), activeDate.getHours(), mm));
  };

  const fromDayStart = startOfDay(value.from).getTime();
  const toDayStart = startOfDay(value.to).getTime();

  return (
    <div className={styles.wrap}>
      <div className={styles.fieldRow}>
        <span className={styles.fieldTag}>Dal</span>
        <button
          ref={fromBtnRef}
          type="button"
          className={`${styles.triggerBtn} ${openSide === "from" ? styles.triggerActive : ""}`}
          aria-expanded={openSide === "from"}
          aria-label="Scegli data e ora di inizio"
          onClick={() => openFor("from")}
        >
          <span className={styles.triggerText}>{formatField(value.from)}</span>
          <span className={styles.calIconWrap} aria-hidden="true">
            <Calendar size={14} />
          </span>
        </button>
      </div>

      <div className={styles.fieldRow}>
        <span className={styles.fieldTag}>Al</span>
        <button
          ref={toBtnRef}
          type="button"
          className={`${styles.triggerBtn} ${openSide === "to" ? styles.triggerActive : ""}`}
          aria-expanded={openSide === "to"}
          aria-label="Scegli data e ora di fine"
          onClick={() => openFor("to")}
        >
          <span className={styles.triggerText}>{formatField(value.to)}</span>
          <span className={styles.calIconWrap} aria-hidden="true">
            <Calendar size={14} />
          </span>
        </button>
      </div>

      {openSide && popoverPos ? (
        <div
          ref={popoverRef}
          className={styles.popover}
          style={{ top: popoverPos.top, left: popoverPos.left }}
          role="dialog"
          aria-label={`Calendario ${openSide === "from" ? "Dal" : "Al"}`}
        >
          <div className={styles.popBody}>
            {/* Left: Month calendar */}
            <div className={styles.calCol}>
              <div className={styles.calHead}>
                <button type="button" className={styles.navBtn} aria-label="Mese precedente" onClick={() => shiftMonth(-1)}>
                  <ChevronLeft size={14} aria-hidden="true" />
                </button>
                <span className={styles.monthLabel}>
                  {MONTHS_FULL[viewMonth]} {viewYear}
                </span>
                <button type="button" className={styles.navBtn} aria-label="Mese successivo" onClick={() => shiftMonth(1)}>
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
                  if (!day) return <span key={`e-${idx}`} className={styles.dayEmpty} />;
                  const t = day.getTime();
                  const isSelected = sameDay(day, activeDate);
                  const isOtherEnd = sameDay(day, openSide === "from" ? value.to : value.from);
                  const inRange = t > fromDayStart && t < toDayStart;
                  const isToday = sameDay(day, today);
                  return (
                    <button
                      key={t}
                      type="button"
                      className={`${styles.dayBtn} ${isSelected ? styles.daySelected : ""} ${
                        !isSelected && isOtherEnd ? styles.dayOtherEnd : ""
                      } ${inRange ? styles.dayInRange : ""} ${isToday ? styles.dayToday : ""}`}
                      aria-pressed={isSelected}
                      onClick={() => pickDay(day)}
                    >
                      {day.getDate()}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Vertical scrollable Hours & Minutes columns */}
            <div className={styles.timeCols}>
              <div className={styles.timeColWrap}>
                <span className={styles.timeColHead}>Ore</span>
                <div ref={hoursRef} className={styles.timeList} role="listbox" aria-label="Ore">
                  {HOURS.map((h) => {
                    const selected = activeDate.getHours() === h;
                    return (
                      <button
                        key={h}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`${styles.timeItem} ${selected ? styles.timeItemActive : ""}`}
                        onClick={() => pickHour(h)}
                      >
                        {pad(h)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.timeColWrap}>
                <span className={styles.timeColHead}>Min</span>
                <div ref={minsRef} className={styles.timeList} role="listbox" aria-label="Minuti">
                  {MINUTES.map((m) => {
                    const selected = activeDate.getMinutes() === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`${styles.timeItem} ${selected ? styles.timeItemActive : ""}`}
                        onClick={() => pickMinute(m)}
                      >
                        {pad(m)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className={styles.popFoot}>
            <button
              type="button"
              className={styles.footLink}
              onClick={() => {
                const now = new Date();
                setViewYear(now.getFullYear());
                setViewMonth(now.getMonth());
                updateActive(now);
              }}
            >
              Adesso
            </button>
            <button type="button" className={styles.okBtn} onClick={() => setOpenSide(null)}>
              Ok
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
