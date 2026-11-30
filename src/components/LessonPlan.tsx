import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  buildRemarkOptions,
  getCommonResources,
  getReference,
  INTRODUCTION,
  LESSON_PARTS,
  METHOD_TEMPLATES,
  resolveLessonSubject,
  STAGE_MINUTES_DOUBLE,
  STAGE_MINUTES_SINGLE,
  supportedFormsFor,
  UNITS,
} from '@/data/LessonPlanData';
import { SLOTS } from '@/lib/timetableConfig';
import './LessonPlan.css';

interface LessonPlanProps {
  teacherName: string;
  assignments: { cls: string; sub: string }[];
  schoolName: string;
  districtName: string;
  schoolLogo: string;
  /** Right-hand logo (optional). Empty/missing keeps an empty spacer. */
  schoolLogoRight?: string;
  /** Registered students per class name (from the database). */
  registeredCounts: Record<string, { regB: number; regG: number }>;
}

interface TimeSlot {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  isBreak?: boolean;
  isActivity?: boolean;
}

interface RegisteredCounts {
  regB: number;
  regG: number;
}

type PeriodType = '' | 'single' | 'double';

// Lesson periods, breaks and activities come from the school timetable layout (lib/timetableConfig.ts).
const STORED_TIME_SLOTS: TimeSlot[] = SLOTS.map((slot, index) => ({
  id: `slot-${index}`,
  name: slot.kind === 'lesson' ? `Period ${slot.n}` : slot.label,
  startTime: slot.start,
  endTime: slot.end,
  isBreak: slot.kind === 'break' || slot.kind === 'lunch',
  isActivity: slot.kind === 'assembly' || slot.kind === 'extra',
}));

// A lesson plan must print on ONE A4 page (297 mm, front only). The sheet is fitted to PRINT_TARGET_MM,
// which leaves a safe margin because some printers cannot print to the very edge.
// The fit is measured on screen with the same width/padding as the printout, so it does not depend on
// the browser reporting the "print" media state correctly.
const PRINT_TARGET_MM = 285;
const PRINT_HIDE_ATTR = 'data-lp-print-hide';
const PRINT_PATH_ATTR = 'data-lp-print-path';

function clearPrintTree() {
  document.querySelectorAll(`[${PRINT_HIDE_ATTR}], [${PRINT_PATH_ATTR}]`).forEach(element => {
    element.removeAttribute(PRINT_HIDE_ATTR);
    element.removeAttribute(PRINT_PATH_ATTR);
  });
}

// When printing, everything in the app except the lesson plan sheet must not take any space.
// Elements that only had "visibility: hidden" still made the document longer than one page, which
// printed a second, duplicate page. The marked elements are hidden/neutralised by CSS in @media print only.
function markPrintTree(sheet: HTMLElement) {
  clearPrintTree();
  let node: HTMLElement = sheet;
  while (node.parentElement) {
    const parent: HTMLElement = node.parentElement;
    Array.from(parent.children).forEach(child => {
      if (child !== node) child.setAttribute(PRINT_HIDE_ATTR, '');
    });
    if (parent === document.body || parent === document.documentElement) break;
    parent.setAttribute(PRINT_PATH_ATTR, '');
    node = parent;
  }
}

function useFitToPage(
  sheetRef: RefObject<HTMLElement | null>,
  dependencies: readonly unknown[],
) {
  const fitToPage = useCallback(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;

    const limit = PRINT_TARGET_MM * 96 / 25.4;
    // offsetHeight is the real layout height (the on-screen preview is scaled with a transform).
    const fits = () => sheet.offsetHeight <= limit;

    const fit = () => {
      sheet.style.removeProperty('--cell-padding-y');
      sheet.style.removeProperty('--block-gap');
      sheet.style.removeProperty('--process-row-padding-y');
      // Use the page: one smooth "size" knob t (-1 = very compact, 0 = normal, 1 = roomy) that scales the text
      // and the spacing together. Take the largest t that still fits on one page, so short lessons fill the
      // page and long ones are squeezed just enough.
      for (let step = 50; step >= -50; step -= 1) {
        const t = step / 50;
        const roomy = Math.max(t, 0);
        const tight = Math.min(t, 0);
        sheet.style.setProperty('--fs', `${(10.5 + 2.5 * roomy).toFixed(2)}pt`);
        sheet.style.setProperty('--cell-padding-y', `${(1 + 2.5 * roomy + 0.5 * tight).toFixed(2)}mm`);
        sheet.style.setProperty('--block-gap', `${(3 + 5 * roomy + 1 * tight).toFixed(2)}mm`);
        sheet.style.setProperty('--process-row-padding-y', `${(1 + 3 * roomy + 0.5 * tight).toFixed(2)}mm`);
        if (fits()) return;
      }
      sheet.style.removeProperty('--cell-padding-y');
      sheet.style.removeProperty('--block-gap');
      sheet.style.removeProperty('--process-row-padding-y');

      const compactSpacing = [[1, 3], [0.75, 2.5], [0.5, 2]];
      for (const [padding, gap] of compactSpacing) {
        sheet.style.setProperty('--cell-padding-y', `${padding}mm`);
        sheet.style.setProperty('--process-row-padding-y', `${padding}mm`);
        sheet.style.setProperty('--block-gap', `${gap}mm`);
        if (fits()) return;
      }

      for (let fontSize = 10.25; fontSize >= 8; fontSize -= 0.25) {
        sheet.style.setProperty('--fs', `${fontSize}pt`);
        if (fits()) return;
      }
    };

    fit();
    markPrintTree(sheet);
  }, [sheetRef]);

  useLayoutEffect(() => {
    let active = true;
    fitToPage();
    void document.fonts.ready.then(() => {
      if (active) fitToPage();
    });
    window.addEventListener('beforeprint', fitToPage);
    return () => {
      active = false;
      window.removeEventListener('beforeprint', fitToPage);
    };
  }, [fitToPage, ...dependencies]);

  useEffect(() => clearPrintTree, []);

  return fitToPage;
}

const normalizeForm = (className: string): 1 | 2 | 3 | 4 | null => {
  const name = className.trim().toUpperCase();
  const match = name.match(/^(?:FORM\s*|F\s*)(IV|III|II|I|[1-4]|ONE|TWO|THREE|FOUR)(?=$|[\sA-Z])/);
  if (!match) return null;
  const value = match[1];
  if (value === 'I' || value === '1' || value === 'ONE') return 1;
  if (value === 'II' || value === '2' || value === 'TWO') return 2;
  if (value === 'III' || value === '3' || value === 'THREE') return 3;
  if (value === 'IV' || value === '4' || value === 'FOUR') return 4;
  return null;
};

const readCount = (value: unknown): number => {
  const count = Number(value);
  return Number.isInteger(count) && count >= 0 ? count : 0;
};

const formatDate = (value: string): string => {
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
};

export function LessonPlan({
  teacherName,
  assignments,
  schoolName,
  districtName,
  schoolLogo,
  schoolLogoRight,
  registeredCounts,
}: LessonPlanProps) {
  const registeredStudents: Record<string, RegisteredCounts> = registeredCounts;
  const storedTimeSlots = STORED_TIME_SLOTS;
  const timeSlots = storedTimeSlots.filter(slot => !slot.isBreak && !slot.isActivity);

  const subjects = [...new Set(assignments.map(assignment => assignment.sub).filter(Boolean))];
  const [subject, setSubject] = useState('');
  const [className, setClassName] = useState('');
  const [date, setDate] = useState('');
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [periodType, setPeriodType] = useState<PeriodType>('');
  const [topic, setTopic] = useState('');
  const [subtopic, setSubtopic] = useState('');
  const [partId, setPartId] = useState('');
  const [registeredGirlsValue, setRegisteredGirlsValue] = useState('');
  const [registeredBoysValue, setRegisteredBoysValue] = useState('');
  const [registeredGirlsError, setRegisteredGirlsError] = useState('');
  const [registeredBoysError, setRegisteredBoysError] = useState('');
  const [presentGirls, setPresentGirls] = useState('');
  const [presentBoys, setPresentBoys] = useState('');
  const [previewScale, setPreviewScale] = useState(1);
  const [selectedResources, setSelectedResources] = useState<string[]>([]);
  const [selectedRemark, setSelectedRemark] = useState('');
  const printSheetRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const printStyle = document.createElement('style');
    printStyle.dataset.lessonPlanPrint = 'true';
    printStyle.textContent = '@media print { @page { size: A4 portrait; margin: 0; } }';
    document.head.appendChild(printStyle);
    document.documentElement.classList.add('lesson-plan-print-mode');
    document.body.classList.add('lesson-plan-print-mode');

    return () => {
      document.documentElement.classList.remove('lesson-plan-print-mode');
      document.body.classList.remove('lesson-plan-print-mode');
      printStyle.remove();
    };
  }, []);

  useEffect(() => {
    const updatePreviewScale = () => {
      const printableWidth = 210 * 96 / 25.4;
      setPreviewScale(Math.min(1, Math.max(0.3, (window.innerWidth - 24) / printableWidth)));
    };
    updatePreviewScale();
    window.addEventListener('resize', updatePreviewScale);
    return () => window.removeEventListener('resize', updatePreviewScale);
  }, []);

  const classes = [...new Set(
    assignments.filter(assignment => assignment.sub === subject).map(assignment => assignment.cls),
  )];
  const selectedForm = normalizeForm(className);
  const lessonSubject = resolveLessonSubject(subject);
  // Forms that already have lesson-plan data for this subject.
  const supportedForms: number[] = lessonSubject ? supportedFormsFor(lessonSubject) : [];
  const isSupportedClass = !!lessonSubject && !!selectedForm && supportedForms.includes(selectedForm);
  const unsupportedSubject = subject && !lessonSubject
    ? subject
    : subject && selectedForm && !isSupportedClass
      ? `${lessonSubject} (Form ${selectedForm})`
      : subject && className && !isSupportedClass
        ? `${lessonSubject} (${className})`
        : '';

  const formParts = isSupportedClass
    ? LESSON_PARTS.filter(lessonPart => lessonPart.subject === lessonSubject && lessonPart.form === selectedForm)
    : [];
  const topics = [...new Set(formParts.map(lessonPart => lessonPart.topic))];
  const subtopics = [...new Set(formParts.filter(lessonPart => lessonPart.topic === topic).map(lessonPart => lessonPart.subtopic))];
  const matchingParts = formParts.filter(lessonPart =>
    lessonPart.topic === topic && lessonPart.subtopic === subtopic,
  );
  const selectedPart = matchingParts.find(lessonPart => lessonPart.id === partId);
  const unit = selectedPart ? UNITS[selectedPart.unit] : undefined;
  const availableResources = selectedPart
    ? [...new Set([...(unit?.resources ?? []), ...(lessonSubject ? getCommonResources(lessonSubject) : [])])]
    : [];
  const availableMethods = unit?.methods ?? [];
  const selectedMethod = availableMethods[0];
  const remarkOptions = selectedPart ? buildRemarkOptions(selectedPart) : [];

  const registered = registeredStudents[className];
  const adminRegisteredGirls = readCount(registered?.regG);
  const adminRegisteredBoys = readCount(registered?.regB);
  const registeredGirlsValid = /^\d+$/.test(registeredGirlsValue) &&
    Number(registeredGirlsValue) <= adminRegisteredGirls;
  const registeredBoysValid = /^\d+$/.test(registeredBoysValue) &&
    Number(registeredBoysValue) <= adminRegisteredBoys;
  const registeredGirls = registeredGirlsValid ? Number(registeredGirlsValue) : 0;
  const registeredBoys = registeredBoysValid ? Number(registeredBoysValue) : 0;
  const girlsValueValid = presentGirls !== '' && /^\d+$/.test(presentGirls) &&
    Number.isInteger(Number(presentGirls)) && Number(presentGirls) >= 0 &&
    Number(presentGirls) <= registeredGirls;
  const boysValueValid = presentBoys !== '' && /^\d+$/.test(presentBoys) &&
    Number.isInteger(Number(presentBoys)) && Number(presentBoys) >= 0 &&
    Number(presentBoys) <= registeredBoys;
  const presentGirlsCount = girlsValueValid ? Number(presentGirls) : 0;
  const presentBoysCount = boysValueValid ? Number(presentBoys) : 0;
  const registeredTotal = registeredGirls + registeredBoys;
  const presentTotal = presentGirlsCount + presentBoysCount;
  const absentGirls = registeredGirls - presentGirlsCount;
  const absentBoys = registeredBoys - presentBoysCount;
  const absentTotal = absentGirls + absentBoys;

  const selectedSlotIndex = storedTimeSlots.findIndex(slot => slot.id === selectedSlotId);
  const selectedSlot = timeSlots.find(slot => slot.id === selectedSlotId);
  const secondSlot = periodType === 'double' && selectedSlotIndex >= 0
    ? storedTimeSlots[selectedSlotIndex + 1]
    : undefined;
  const canSelectSlot = (slot: TimeSlot) => {
    if (periodType !== 'double') return true;
    const slotIndex = storedTimeSlots.findIndex(candidate => candidate.id === slot.id);
    const nextSlot = storedTimeSlots[slotIndex + 1];
    if (!nextSlot || nextSlot.isBreak || nextSlot.isActivity || typeof nextSlot.endTime !== 'string') return false;
    // Double periods are fixed blocks that never overlap: within each run of lessons (between breaks)
    // they are Period 1+2, 3+4, ... so only the 1st, 3rd, 5th... lesson of a run can start one.
    let positionInRun = 0;
    for (let i = slotIndex - 1; i >= 0; i -= 1) {
      const previous = storedTimeSlots[i];
      if (previous.isBreak || previous.isActivity) break;
      positionInRun += 1;
    }
    return positionInRun % 2 === 0;
  };
  const printedTime = selectedSlot && periodType
    ? `${selectedSlot.startTime} - ${periodType === 'double' && secondSlot ? secondSlot.endTime : selectedSlot.endTime}`
    : '';
  const attendanceIsValid = girlsValueValid && boysValueValid;
  const complete = !!subject && !!className && !!date && !!periodType &&
    !!topic && !!subtopic && !!selectedPart && registeredGirlsValid && registeredBoysValid &&
    registeredGirlsValue !== '' && registeredBoysValue !== '' && attendanceIsValid &&
    selectedResources.length > 0 &&
    (timeSlots.length === 0 || !!selectedSlot);

  const processRows = selectedPart && selectedMethod
    ? [
        {
          stage: 'Introduction',
          minutes: periodType === 'double' ? STAGE_MINUTES_DOUBLE.introduction : STAGE_MINUTES_SINGLE.introduction,
          text: INTRODUCTION,
        },
        {
          stage: 'Competence development',
          minutes: periodType === 'double' ? STAGE_MINUTES_DOUBLE.development : STAGE_MINUTES_SINGLE.development,
          text: METHOD_TEMPLATES[selectedMethod].development,
        },
        {
          stage: 'Design',
          minutes: periodType === 'double' ? STAGE_MINUTES_DOUBLE.design : STAGE_MINUTES_SINGLE.design,
          text: METHOD_TEMPLATES[selectedMethod].design,
        },
        {
          stage: 'Realization',
          minutes: periodType === 'double' ? STAGE_MINUTES_DOUBLE.realization : STAGE_MINUTES_SINGLE.realization,
          text: METHOD_TEMPLATES[selectedMethod].realization,
        },
      ]
    : [];
  const replacePart = (text: string) => text.split('{part}').join(selectedPart?.part ?? '');
  const printedRemark = selectedRemark && selectedRemark !== 'No remark (leave blank lines)'
    ? selectedRemark
    : '';
  const fitToPage = useFitToPage(printSheetRef, [
    className,
    date,
    districtName,
    periodType,
    printedTime,
    processRows,
    schoolName,
    selectedPart,
    selectedRemark,
    selectedResources,
    selectedSlotId,
    subject,
    teacherName,
    registeredGirls,
    registeredBoys,
    presentGirls,
    presentBoys,
  ]);

  const resetTopicAndBelow = () => {
    setTopic('');
    setSubtopic('');
    setPartId('');
    setSelectedResources([]);
    setSelectedRemark('');
  };

  const handleClassChange = (nextClassName: string) => {
    const nextRegistered = registeredStudents[nextClassName];
    setClassName(nextClassName);
    setRegisteredGirlsValue(String(readCount(nextRegistered?.regG)));
    setRegisteredBoysValue(String(readCount(nextRegistered?.regB)));
    setRegisteredGirlsError('');
    setRegisteredBoysError('');
    setPresentGirls('');
    setPresentBoys('');
    resetTopicAndBelow();
  };

  const updateRegisteredCount = (
    value: string,
    adminMaximum: number,
    setValue: (next: string) => void,
    setError: (next: string) => void,
    setPresentValue: Dispatch<SetStateAction<string>>,
  ) => {
    if (value === '') {
      setValue('');
      setError('');
      setPresentValue('');
      return;
    }
    if (!/^\d+$/.test(value)) {
      setError('Enter a whole number greater than or equal to 0.');
      return;
    }

    const requestedCount = Number(value);
    const count = Math.min(requestedCount, adminMaximum);
    setValue(String(count));
    setError(requestedCount > adminMaximum
      ? `Cannot be more than the registered number set by admin (${adminMaximum})`
      : '');
    setPresentValue(current => {
      if (!/^\d+$/.test(current)) return current;
      return Number(current) > count ? String(count) : current;
    });
  };

  const numberInput = (
    value: string,
    onChange: (next: string) => void,
    registeredCount: number,
    label: string,
    valid: boolean,
  ) => (
    <div>
      <input
        type="number"
        min="0"
        max={registeredCount}
        step="1"
        inputMode="numeric"
        aria-label={label}
        value={value}
        onChange={event => onChange(event.target.value)}
        className={`w-full rounded border px-2 py-1 text-sm ${!valid && value !== '' ? 'border-red-500' : ''}`}
      />
      {!valid && value !== '' && (
        <p className="mt-1 text-[11px] text-red-600">Enter a whole number from 0 to {registeredCount}.</p>
      )}
    </div>
  );

  if (assignments.length === 0) {
    return <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Hujapangiwa somo na darasa bado. Wasiliana na admin.</p>;
  }

  return (
    <section className="lesson-plan-page space-y-5">
      <div className="no-print rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">Lesson Plan</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-600">
            Subject
            <select
              value={subject}
              onChange={event => {
                setSubject(event.target.value);
                setClassName('');
                setRegisteredGirlsValue('');
                setRegisteredBoysValue('');
                setRegisteredGirlsError('');
                setRegisteredBoysError('');
                setDate('');
                setSelectedSlotId('');
                setPeriodType('');
                setPresentGirls('');
                setPresentBoys('');
                resetTopicAndBelow();
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">Select subject</option>
              {subjects.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          {subject && !unsupportedSubject && (
            <label className="text-xs font-semibold text-slate-600">
              Class
              <select
                value={className}
                onChange={event => handleClassChange(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                <option value="">Select class</option>
                {classes.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
          )}

          {isSupportedClass && (
            <>
              <label className="text-xs font-semibold text-slate-600">
                Date
                <input
                  type="date"
                  value={date}
                  onChange={event => setDate(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Period type
                <select
                  value={periodType}
                  onChange={event => {
                    setPeriodType(event.target.value as PeriodType);
                    setSelectedSlotId('');
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">Select period type</option>
                  <option value="single">Single (40 min)</option>
                  <option value="double">Double (80 min)</option>
                </select>
              </label>
              {timeSlots.length > 0 && (
                <label className="text-xs font-semibold text-slate-600">
                  Time / period
                  <select
                    value={selectedSlotId}
                    onChange={event => setSelectedSlotId(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="">Select time / period</option>
                    {timeSlots.filter(canSelectSlot).map(slot => {
                      const slotIndex = storedTimeSlots.findIndex(candidate => candidate.id === slot.id);
                      const end = periodType === 'double'
                        ? storedTimeSlots[slotIndex + 1]?.endTime
                        : slot.endTime;
                      const nextName = periodType === 'double' ? storedTimeSlots[slotIndex + 1]?.name : '';
                      const label = nextName ? `${slot.name} + ${nextName}` : slot.name;
                      return <option key={slot.id} value={slot.id}>{label}: {slot.startTime} - {end}</option>;
                    })}
                  </select>
                </label>
              )}
              <label className="text-xs font-semibold text-slate-600">
                Topic
                <select
                  value={topic}
                  onChange={event => {
                    setTopic(event.target.value);
                    setSubtopic('');
                    setPartId('');
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">Select topic</option>
                  {topics.map(value => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Subtopic
                <select
                  value={subtopic}
                  disabled={!topic}
                  onChange={event => {
                    setSubtopic(event.target.value);
                    setPartId('');
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm disabled:bg-slate-100"
                >
                  <option value="">Select subtopic</option>
                  {subtopics.map(value => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Lesson part
                <select
                  value={partId}
                  disabled={!subtopic}
                  onChange={event => {
                    const nextPartId = event.target.value;
                    setPartId(nextPartId);
                    const nextPart = matchingParts.find(value => value.id === nextPartId);
                    setSelectedResources(nextPart ? [...UNITS[nextPart.unit].resources] : []);
                    setSelectedRemark('');
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm disabled:bg-slate-100"
                >
                  <option value="">Select lesson part</option>
                  {matchingParts.map(value => <option key={value.id} value={value.id}>{value.part}</option>)}
                </select>
              </label>
            </>
          )}
        </div>
        {unsupportedSubject && (
          <p className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm font-medium text-indigo-900">
            Lesson plan for "{unsupportedSubject}" is coming soon.
          </p>
        )}
        {selectedPart && (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <fieldset className="min-w-0">
              <legend className="text-xs font-semibold text-slate-600">Teaching and learning resources</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {availableResources.map(resource => (
                  <label
                    key={resource}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${
                      selectedResources.includes(resource)
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedResources.includes(resource)}
                      onChange={() => setSelectedResources(current =>
                        current.includes(resource)
                          ? current.filter(value => value !== resource)
                          : [...current, resource],
                      )}
                      className="accent-indigo-600"
                    />
                    {resource}
                  </label>
                ))}
              </div>
              {selectedResources.length === 0 && (
                <p className="mt-2 text-xs text-red-600">Select at least one resource to print.</p>
              )}
            </fieldset>
            <label className="text-xs font-semibold text-slate-600">
              Remarks
              <select
                value={selectedRemark}
                onChange={event => setSelectedRemark(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                <option value="">Optional — choose a suggested remark</option>
                {remarkOptions.map(remark => <option key={remark} value={remark}>{remark}</option>)}
              </select>
            </label>
          </div>
        )}
        {isSupportedClass && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[360px] border-collapse text-sm">
              <caption className="p-2 text-center font-semibold">Number of students</caption>
              <thead>
                <tr>
                  <th className="border border-slate-300 p-2">Registration</th>
                  {['Girls', 'Boys', 'Total'].map(label => <th key={label} className="border border-slate-300 p-2">{label}</th>)}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th className="border border-slate-300 p-2 text-left">Registered</th>
                  <td className="border border-slate-300 p-2">
                    <input
                      type="number"
                      min="0"
                      max={adminRegisteredGirls}
                      step="1"
                      inputMode="numeric"
                      aria-label="Registered girls"
                      value={registeredGirlsValue}
                      onChange={event => updateRegisteredCount(
                        event.target.value,
                        adminRegisteredGirls,
                        setRegisteredGirlsValue,
                        setRegisteredGirlsError,
                        setPresentGirls,
                      )}
                      className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">max {adminRegisteredGirls}</p>
                    {registeredGirlsError && <p className="mt-1 text-[11px] text-red-600">{registeredGirlsError}</p>}
                  </td>
                  <td className="border border-slate-300 p-2">
                    <input
                      type="number"
                      min="0"
                      max={adminRegisteredBoys}
                      step="1"
                      inputMode="numeric"
                      aria-label="Registered boys"
                      value={registeredBoysValue}
                      onChange={event => updateRegisteredCount(
                        event.target.value,
                        adminRegisteredBoys,
                        setRegisteredBoysValue,
                        setRegisteredBoysError,
                        setPresentBoys,
                      )}
                      className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">max {adminRegisteredBoys}</p>
                    {registeredBoysError && <p className="mt-1 text-[11px] text-red-600">{registeredBoysError}</p>}
                  </td>
                  <td className="border border-slate-300 p-2 text-center">{registeredTotal}</td>
                </tr>
                <tr>
                  <th className="border border-slate-300 p-2 text-left">Present</th>
                  <td className="border border-slate-300 p-2">
                    {numberInput(presentGirls, setPresentGirls, registeredGirls, 'Present girls', girlsValueValid)}
                  </td>
                  <td className="border border-slate-300 p-2">
                    {numberInput(presentBoys, setPresentBoys, registeredBoys, 'Present boys', boysValueValid)}
                  </td>
                  <td className="border border-slate-300 p-2 text-center">{presentTotal}</td>
                </tr>
                <tr>
                  <th className="border border-slate-300 p-2 text-left">Absent</th>
                  <td className="border border-slate-300 p-2 text-center">{absentGirls}</td>
                  <td className="border border-slate-300 p-2 text-center">{absentBoys}</td>
                  <td className="border border-slate-300 p-2 text-center">{absentTotal}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <div className="no-print mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!complete}
            onClick={() => {
              window.print();
            }}
            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            Print Lesson Plan
          </button>
          {!complete && isSupportedClass && <span className="text-xs text-slate-500">Complete the required fields, select at least one resource, and enter valid present counts to print.</span>}
        </div>
      </div>

      {isSupportedClass && (
        <div className="lesson-plan-preview-scroll">
          <div
            className="lesson-plan-preview-frame"
            style={{
              width: `calc(210mm * ${previewScale})`,
              height: `calc(297mm * ${previewScale})`,
            }}
          >
          <div
            className="lesson-plan-preview-scaled"
            style={{ transform: `scale(${previewScale})` }}
          >
          <article ref={printSheetRef} className="lesson-plan-print exam-print-area">
            <div className="lesson-plan-sheet">
            <div className="lesson-plan-header">
              <div className="lesson-plan-header-logo">
                {schoolLogo && <img src={schoolLogo} alt="School logo" />}
              </div>
              <div className="lesson-plan-header-copy">
                <h1>LESSON PLAN</h1>
                <p className="lesson-plan-council">{districtName}</p>
                <p className="lesson-plan-school-name">{schoolName}</p>
              </div>
              {schoolLogoRight ? (
                <div className="lesson-plan-header-logo">
                  <img src={schoolLogoRight} alt="School logo (right)" />
                </div>
              ) : (
                <div className="lesson-plan-header-spacer" aria-hidden="true" />
              )}
            </div>

            <table className="lesson-plan-meta">
              <tbody>
                <tr>
                  <th>TEACHER</th><td>{teacherName}</td>
                  <th>SUBJECT</th><td>{subject}</td>
                </tr>
                <tr>
                  <th>CLASS</th><td>{className}</td>
                  <th>DATE</th><td>{date ? formatDate(date) : ''}</td>
                </tr>
                <tr>
                  <th>TIME</th><td>{printedTime}</td>
                  <th>PERIOD TYPE</th><td>{periodType === 'double' ? 'Double (80 min)' : periodType === 'single' ? 'Single (40 min)' : ''}</td>
                </tr>
              </tbody>
            </table>

            <section className="lesson-plan-block lesson-plan-students-block">
              <h2 className="lesson-plan-block-title">NUMBER OF STUDENTS</h2>
              <table className="lesson-plan-students">
                <thead>
                  <tr><th>REGISTRATION</th><th>GIRLS</th><th>BOYS</th><th>TOTAL</th></tr>
                </thead>
                <tbody>
                  <tr><th>REGISTERED</th><td>{registeredGirls}</td><td>{registeredBoys}</td><td>{registeredTotal}</td></tr>
                  <tr><th>PRESENT</th><td>{presentGirlsCount}</td><td>{presentBoysCount}</td><td>{presentTotal}</td></tr>
                  <tr><th>ABSENT</th><td>{absentGirls}</td><td>{absentBoys}</td><td>{absentTotal}</td></tr>
                </tbody>
              </table>
            </section>

            <section className="lesson-plan-block lesson-plan-details-block">
              <table className="lesson-plan-details">
                <tbody>
                  <tr><th>MAIN COMPETENCE</th><td>{unit?.mainCompetence}</td></tr>
                  <tr><th>SPECIFIC COMPETENCE</th><td>{unit?.specificCompetence}</td></tr>
                  <tr><th>MAIN ACTIVITY</th><td>{unit && selectedPart ? `${unit.mainActivity} – focus: ${selectedPart.part}` : unit?.mainActivity}</td></tr>
                  <tr>
                    <th>SPECIFIC ACTIVITIES</th>
                    <td>{selectedPart && <ol>{selectedPart.specificActivities.map(activity => <li key={activity}>{activity}</li>)}</ol>}</td>
                  </tr>
                  <tr><th>TEACHING &amp; LEARNING RESOURCES</th><td>{selectedResources.join(', ')}</td></tr>
                  <tr><th>REFERENCES</th><td>{selectedForm && lessonSubject ? getReference(lessonSubject, selectedForm) : ''}</td></tr>
                </tbody>
              </table>
            </section>

            <section className="lesson-plan-block lesson-plan-process-section">
              <h2 className="lesson-plan-block-title">TEACHING AND LEARNING PROCESS</h2>
              <table className="lesson-plan-process">
                <thead>
                  <tr><th>STAGE</th><th>TIME (MIN)</th><th>TEACHING ACTIVITIES</th><th>LEARNING ACTIVITIES</th></tr>
                </thead>
                <tbody>
                  {processRows.map(row => (
                    <tr key={row.stage}>
                      <th>{row.stage.toUpperCase()}</th>
                      <td>{row.minutes}</td>
                      <td>{replacePart(row.text.teacher)}</td>
                      <td>{replacePart(row.text.learners)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {/* REMARKS is always printed, last on the page: the chosen remark, or blank lines to write on. */}
            <div className="lesson-plan-remarks">
              <strong>REMARKS:</strong>
              {printedRemark ? (
                <span className="lesson-plan-remarks-text"> {printedRemark}</span>
              ) : (
                <div className="lesson-plan-remark-lines" aria-hidden="true">
                  <span />
                  <span />
                </div>
              )}
            </div>
            </div>
          </article>
          </div>
          </div>
        </div>
      )}
    </section>
  );
}
