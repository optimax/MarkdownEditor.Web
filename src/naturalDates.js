// Dates said in English, as they are typed after "@" (a port of MaxPad's NaturalDates and DateSuggestions, MarkdownTools'
// MaxMark/Services/NaturalDates.cs; its user's TO-DO "Insert Dates with @", as the Obsidian plugin Natural Language Dates
// Redux has it): "today", "next friday", "in 3 days", "end of month", "nov 9", "tomorrow at 5pm"... each read as the day
// it names, and the time where one is named. A week starts on Monday. The phrases are English whatever the computer's
// language, and nothing here depends on it: a date written as a language writes it (12/25) is not read.

const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october',
    'november', 'december'];
const NUMBERS = new Map([['a', 1], ['an', 1], ['one', 1], ['two', 2], ['three', 3], ['four', 4], ['five', 5], ['six', 6],
    ['seven', 7], ['eight', 8], ['nine', 9], ['ten', 10], ['eleven', 11], ['twelve', 12], ['couple', 2], ['few', 3]]);

const reOffset = /^(?:in\s+)?([0-9]+|[a-z]+)\s*([a-z]+)(?:\s+(ago|from now|later|hence))?$/;
const reWeekday = /^(?:(this|next|last|previous)\s+)?([a-z]+)$/;
const rePeriod = /^(this|next|last|previous)\s+(week|month|year)$/;
const reEdge = /^(start|beginning|end)\s+of\s+(?:the\s+)?(?:(this|next|last|previous)\s+)?(week|month|year)$/;
const reWithTime = /^(.*?)\s*(?:\bat\s+)?([0-9]{1,2}(?::[0-9]{2})?\s*(?:am|pm)|[0-9]{1,2}:[0-9]{2}|noon|midnight)$/;
const reClock = /^([0-9]{1,2})(?::([0-9]{2}))?\s*(am|pm)?$/;
const reDayMonth = /^([0-9]{1,2})(?:st|nd|rd|th)?\s*(?:of\s+)?([a-z]+)(?:,?\s*([0-9]{4}))?$/;
const reMonthDay = /^([a-z]+)\s*([0-9]{1,2})(?:st|nd|rd|th)?(?:,?\s*([0-9]{4}))?$/;
const reIso = /^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:[ t]([0-9]{2}):([0-9]{2})(?::([0-9]{2}))?)?$/;

const daysInMonth = (year, month) => new Date(year, month + 1, 0).getDate(); // (month 0 to 11)
const dayOnly = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
// (as .NET's AddMonths: the day kept, or the month's last where it has fewer)
function addMonths(date, months) {
    const total = date.getFullYear() * 12 + date.getMonth() + months;
    const year = Math.floor(total / 12), month = total - year * 12;
    return new Date(year, month, Math.min(date.getDate(), daysInMonth(year, month)));
}
const dayIndex = (date) => (date.getDay() + 6) % 7; // (Monday 0 to Sunday 6)
const mondayOf = (date) => addDays(date, -dayIndex(date));
const inYears = (date) => date.getFullYear() >= 1 && date.getFullYear() <= 9999;

/**
 * The day (and the time) `phrase` names, read at `now`: `{ when: Date, hasTime }`, or null for none. "now" is the
 * moment, with its time; a day named alone has none.
 */
export function parseNaturalDate(phrase, now = new Date()) {
    const text = String(phrase ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!text) return null;
    if (text === 'now') return { when: new Date(now), hasTime: true };
    // (a time of day after the date, "tomorrow at 5pm", "friday 17:30", or alone: today's)
    const timed = reWithTime.exec(text);
    const time = timed && timeOf(timed[2]);
    if (time) {
        const datePart = timed[1].trim();
        const day = datePart ? dayOf(datePart, now)?.when : dayOnly(now);
        if (day) {
            const when = new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.hours, time.minutes);
            return inYears(when) ? { when, hasTime: true } : null;
        }
    }
    const day = dayOf(text, now);
    return day && inYears(day.when) ? day : null;
}

function timeOf(text) {
    if (text === 'noon') return { hours: 12, minutes: 0 };
    if (text === 'midnight') return { hours: 0, minutes: 0 };
    const clock = reClock.exec(text);
    if (!clock) return null;
    let hours = Number(clock[1]);
    const minutes = clock[2] ? Number(clock[2]) : 0;
    if (clock[3]) {
        if (hours < 1 || hours > 12) return null;
        hours = (hours % 12) + (clock[3] === 'pm' ? 12 : 0);
    }
    return hours <= 23 && minutes <= 59 ? { hours, minutes } : null;
}

function dayOf(text, now) {
    const today = dayOnly(now);
    const day = (when) => ({ when, hasTime: false });
    switch (text) {
        case 'today': case 'tod': return day(today);
        case 'tomorrow': case 'tmr': case 'tmrw': case 'tom': return day(addDays(today, 1));
        case 'yesterday': case 'yest': return day(addDays(today, -1));
        case 'day after tomorrow': case 'the day after tomorrow': return day(addDays(today, 2));
        case 'day before yesterday': case 'the day before yesterday': return day(addDays(today, -2));
        default: break;
    }
    const period = rePeriod.exec(text);
    if (period) {
        const by = period[1] === 'next' ? 1 : period[1] === 'this' ? 0 : -1;
        if (period[2] === 'week') return day(addDays(today, 7 * by));
        return day(period[2] === 'month' ? addMonths(today, by) : addMonths(today, 12 * by));
    }
    const edge = reEdge.exec(text);
    if (edge) {
        const by = edge[2] === 'next' ? 1 : edge[2] === 'last' || edge[2] === 'previous' ? -1 : 0;
        const end = edge[1] === 'end';
        if (edge[3] === 'week') {
            const monday = addDays(mondayOf(today), 7 * by);
            return day(end ? addDays(monday, 6) : monday);
        }
        if (edge[3] === 'month') {
            const first = addMonths(new Date(today.getFullYear(), today.getMonth(), 1), by);
            return day(end ? addDays(addMonths(first, 1), -1) : first);
        }
        const year = today.getFullYear() + by;
        return day(end ? new Date(year, 11, 31) : new Date(year, 0, 1));
    }
    const weekday = reWeekday.exec(text);
    const wanted = weekday && weekdayOf(weekday[2]);
    if (wanted !== null && wanted !== undefined) {
        const monday = mondayOf(today);
        switch (weekday[1]) {
            case 'this': return day(addDays(monday, wanted));
            case 'next': return day(addDays(monday, 7 + wanted));
            case 'last': case 'previous': return day(addDays(monday, wanted - 7));
            default: return day(addDays(today, (wanted - dayIndex(today) + 7) % 7)); // (the first from today on)
        }
    }
    const offset = reOffset.exec(text);
    const count = offset && numberOf(offset[1]);
    if (count && (text.startsWith('in ') || offset[3])) {
        const sign = offset[3] === 'ago' ? -1 : 1;
        switch (offset[2]) {
            case 'minute': case 'minutes': case 'min': case 'mins':
                return { when: new Date(now.getTime() + sign * count * 60000), hasTime: true };
            case 'hour': case 'hours': case 'hr': case 'hrs': case 'h':
                return { when: new Date(now.getTime() + sign * count * 3600000), hasTime: true };
            case 'day': case 'days': case 'd': return day(addDays(today, sign * count));
            case 'week': case 'weeks': case 'wk': case 'wks': case 'w': return day(addDays(today, 7 * sign * count));
            case 'month': case 'months': case 'mo': case 'mos': return day(addMonths(today, sign * count));
            case 'year': case 'years': case 'yr': case 'yrs': case 'y': return day(addMonths(today, 12 * sign * count));
            default: return null;
        }
    }
    // (a date written out: 2026-11-30, with a time or not; 30 November 2026, Nov 30, Nov9, 25Dec)
    const iso = reIso.exec(text);
    if (iso) {
        const [year, month, date] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
        if (month < 1 || month > 12 || date < 1 || date > daysInMonth(year, month - 1)) return null;
        const hours = iso[4] ? Number(iso[4]) : 0, minutes = iso[5] ? Number(iso[5]) : 0;
        if (hours > 23 || minutes > 59) return null;
        return { when: new Date(year, month - 1, date, hours, minutes), hasTime: hours !== 0 || minutes !== 0 };
    }
    const named = reDayMonth.exec(text) ?? reMonthDay.exec(text);
    if (named) {
        const first = /^[0-9]/.test(named[1]);
        const month = monthOf(first ? named[2] : named[1]);
        if (month !== null) {
            const date = Number(first ? named[1] : named[2]);
            const year = named[3] ? Number(named[3]) : today.getFullYear();
            if (date >= 1 && year >= 1 && year <= 9999 && date <= daysInMonth(year, month)) {
                return day(new Date(year, month, date));
            }
            return null;
        }
    }
    return null;
}

// A weekday's index, Monday 0, from its name or its start of 3 to 5 letters ("fri", "thurs").
function weekdayOf(name) {
    const index = WEEKDAYS.findIndex((each) => each === name ||
        (name.length >= 3 && name.length <= 5 && each.startsWith(name)));
    return index >= 0 ? index : null;
}

// A month's index, January 0, from its name's start of 3 letters or more ("nov", "sept").
function monthOf(name) {
    if (name.length < 3) return null;
    const index = MONTHS.findIndex((each) => each.startsWith(name));
    return index >= 0 ? index : null;
}

function numberOf(text) {
    if (/^[0-9]+$/.test(text)) {
        const number = Number(text);
        return number > 0 && number <= 10000 ? number : null;
    }
    return NUMBERS.get(text) ?? null;
}

// The phrases offered, in the order they are offered in: what is typed is matched against their starts.
const OFFERED = [
    'today', 'tomorrow', 'yesterday', 'now', 'next week', 'next month', 'next year', 'last week', 'last month',
    'last year', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'next monday',
    'next tuesday', 'next wednesday', 'next thursday', 'next friday', 'next saturday', 'next sunday', 'last monday',
    'last tuesday', 'last wednesday', 'last thursday', 'last friday', 'last saturday', 'last sunday', 'this monday',
    'this tuesday', 'this wednesday', 'this thursday', 'this friday', 'this saturday', 'this sunday',
    'day after tomorrow', 'day before yesterday', 'in 2 days', 'in 3 days', 'in a week', 'in 2 weeks', 'in a month',
    'in an hour', '2 days ago', 'a week ago', 'a month ago', 'end of week', 'end of month', 'end of year',
    'start of month', 'end of next month',
];

const sameDate = (a, b) => a.hasTime === b.hasTime && a.when.getTime() === b.when.getTime();

/**
 * The phrases offered for what is typed after "@" (`[{ phrase, date }]`, at most `most`): the phrases it is the start
 * of; first what is typed itself, where it names a day none of them names ("nov 9", "fri"); and for a number, with
 * "in" before it or not and perhaps the start of a unit, the units it could be ("in 3 days", "3 days ago").
 */
export function suggestDates(typed, now = new Date(), most = 8) {
    const text = String(typed ?? '').trimStart().toLowerCase().replace(/\s+/g, ' ');
    const phrases = OFFERED.filter((phrase) => phrase.startsWith(text));
    const typedDay = parseNaturalDate(text, now);
    if (typedDay && !phrases.some((phrase) => {
        const date = parseNaturalDate(phrase, now);
        return date && sameDate(date, typedDay);
    })) phrases.unshift(text.trimEnd());
    const counted = /^(in )?([0-9]{1,4}) ?([a-z]*)$/.exec(text);
    if (counted) {
        const [, isIn, n, unit] = counted;
        for (const name of ['day', 'week', 'month', 'year', 'hour', 'minute']) {
            const units = n === '1' ? name : name + 's';
            if (!units.startsWith(unit)) continue;
            phrases.push(`in ${n} ${units}`);
            if (!isIn) phrases.push(`${n} ${units} ago`);
        }
    }
    const offered = [];
    for (const phrase of [...new Set(phrases)]) {
        const date = parseNaturalDate(phrase, now);
        if (date) offered.push({ phrase, date });
        if (offered.length >= most) break;
    }
    return offered;
}

const two = (n) => String(n).padStart(2, '0');

/**
 * A date as it is put in the text (MaxPad's default formats, `yyyy-MM-dd` and `HH:mm`): the day, and the time after it
 * where one was named. Plain text: Markdown has no date of its own.
 */
export function dateText({ when, hasTime }) {
    const day = `${String(when.getFullYear()).padStart(4, '0')}-${two(when.getMonth() + 1)}-${two(when.getDate())}`;
    return hasTime ? `${day} ${two(when.getHours())}:${two(when.getMinutes())}` : day;
}
