// src/shared/appEnv.ts
var PROD_BRIDGE_PORT = 13793;
var DEV_BRIDGE_PORT = 23793;
function getExtensionAppEnv() {
  const raw = (true ? "production" : "production").trim().toLowerCase();
  if (raw === "dev" || raw === "development") return "dev";
  if (raw === "staging" || raw === "stage") return "staging";
  return "production";
}
function getBridgePort(env = getExtensionAppEnv()) {
  return env === "dev" ? DEV_BRIDGE_PORT : PROD_BRIDGE_PORT;
}
function getBridgeBaseUrl(env) {
  if (env === void 0 && true && "http://127.0.0.1:13793".trim().length > 0) {
    return "http://127.0.0.1:13793".trim().replace(/\/+$/, "");
  }
  return `http://127.0.0.1:${getBridgePort(env ?? getExtensionAppEnv())}`;
}

// src/shared/browserApi.ts
function getExtensionApi() {
  const g = globalThis;
  return g.browser ?? g.chrome ?? chrome;
}
function detectBrowserName(userAgent = typeof navigator !== "undefined" ? navigator.userAgent : "", hasBraveGlobal = typeof navigator !== "undefined" && Boolean(navigator.brave)) {
  if (hasBraveGlobal) return "Brave";
  const ua = userAgent || "";
  if (/Edg\//i.test(ua)) return "Edge";
  if (/OPR\//i.test(ua) || /Opera/i.test(ua)) return "Opera";
  if (/Vivaldi\//i.test(ua)) return "Vivaldi";
  if (/Firefox\//i.test(ua) || /Gecko\/\d+.*Firefox/i.test(ua)) return "Firefox";
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua) && !/Chromium\//i.test(ua) && !/CriOS\//i.test(ua)) {
    return "Safari";
  }
  if (/Chrome\//i.test(ua) || /Chromium\//i.test(ua)) return "Chrome";
  return "Browser";
}
async function sendExtensionMessage(message2, api = getExtensionApi()) {
  try {
    const response = await api.runtime.sendMessage(message2);
    if (response && typeof response === "object" && "ok" in response) {
      return response;
    }
    return {
      ok: false,
      desktopReachable: false,
      error: "No response from Helm background service worker"
    };
  } catch (err) {
    return {
      ok: false,
      desktopReachable: false,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

// src/shared/consent.ts
var CONSENT_POLICY_VERSION = 1;
var DEFAULT_DATA_CONSENT = {
  status: "undecided",
  version: CONSENT_POLICY_VERSION,
  updatedAt: null,
  scopes: {
    activeTabActivity: false,
    tabsIndex: false,
    historyAndOnboarding: false
  }
};
function createDefaultConsent() {
  return {
    status: DEFAULT_DATA_CONSENT.status,
    version: DEFAULT_DATA_CONSENT.version,
    updatedAt: DEFAULT_DATA_CONSENT.updatedAt,
    scopes: { ...DEFAULT_DATA_CONSENT.scopes }
  };
}
function normalizeConsentState(raw) {
  if (!raw || typeof raw !== "object") {
    return createDefaultConsent();
  }
  const candidate = raw;
  if (candidate.version !== CONSENT_POLICY_VERSION) {
    return createDefaultConsent();
  }
  const updatedAt = typeof candidate.updatedAt === "number" && Number.isFinite(candidate.updatedAt) ? candidate.updatedAt : null;
  if (candidate.status === "declined") {
    return {
      status: "declined",
      version: CONSENT_POLICY_VERSION,
      updatedAt,
      scopes: {
        activeTabActivity: false,
        tabsIndex: false,
        historyAndOnboarding: false
      }
    };
  }
  if (candidate.status === "granted") {
    const rawScopes = candidate.scopes && typeof candidate.scopes === "object" ? candidate.scopes : {};
    return {
      status: "granted",
      version: CONSENT_POLICY_VERSION,
      updatedAt,
      scopes: {
        activeTabActivity: rawScopes.activeTabActivity === true,
        tabsIndex: rawScopes.tabsIndex === true,
        historyAndOnboarding: rawScopes.historyAndOnboarding === true
      }
    };
  }
  return createDefaultConsent();
}

// src/shared/protocol.ts
var HELM_BRIDGE_BASE_URL = getBridgeBaseUrl();
var HELM_DESKTOP_OFFLINE_MESSAGE = "Helm Desktop not running";

// ../../node_modules/date-fns/constants.js
var daysInYear = 365.2425;
var maxTime = Math.pow(10, 8) * 24 * 60 * 60 * 1e3;
var minTime = -maxTime;
var millisecondsInWeek = 6048e5;
var millisecondsInDay = 864e5;
var millisecondsInMinute = 6e4;
var millisecondsInHour = 36e5;
var secondsInHour = 3600;
var secondsInDay = secondsInHour * 24;
var secondsInWeek = secondsInDay * 7;
var secondsInYear = secondsInDay * daysInYear;
var secondsInMonth = secondsInYear / 12;
var secondsInQuarter = secondsInMonth * 3;
var constructFromSymbol = Symbol.for("constructDateFrom");

// ../../node_modules/date-fns/constructFrom.js
function constructFrom(date, value) {
  if (typeof date === "function") return date(value);
  if (date && typeof date === "object" && constructFromSymbol in date)
    return date[constructFromSymbol](value);
  if (date instanceof Date) return new date.constructor(value);
  return new Date(value);
}

// ../../node_modules/date-fns/toDate.js
function toDate(argument, context) {
  return constructFrom(context || argument, argument);
}

// ../../node_modules/date-fns/addDays.js
function addDays(date, amount, options) {
  const _date = toDate(date, options?.in);
  if (isNaN(amount)) return constructFrom(options?.in || date, NaN);
  if (!amount) return _date;
  _date.setDate(_date.getDate() + amount);
  return _date;
}

// ../../node_modules/date-fns/_lib/defaultOptions.js
var defaultOptions = {};
function getDefaultOptions() {
  return defaultOptions;
}

// ../../node_modules/date-fns/startOfWeek.js
function startOfWeek(date, options) {
  const defaultOptions2 = getDefaultOptions();
  const weekStartsOn = options?.weekStartsOn ?? options?.locale?.options?.weekStartsOn ?? defaultOptions2.weekStartsOn ?? defaultOptions2.locale?.options?.weekStartsOn ?? 0;
  const _date = toDate(date, options?.in);
  const day = _date.getDay();
  const diff = (day < weekStartsOn ? 7 : 0) + day - weekStartsOn;
  _date.setDate(_date.getDate() - diff);
  _date.setHours(0, 0, 0, 0);
  return _date;
}

// ../../node_modules/date-fns/startOfISOWeek.js
function startOfISOWeek(date, options) {
  return startOfWeek(date, { ...options, weekStartsOn: 1 });
}

// ../../node_modules/date-fns/getISOWeekYear.js
function getISOWeekYear(date, options) {
  const _date = toDate(date, options?.in);
  const year = _date.getFullYear();
  const fourthOfJanuaryOfNextYear = constructFrom(_date, 0);
  fourthOfJanuaryOfNextYear.setFullYear(year + 1, 0, 4);
  fourthOfJanuaryOfNextYear.setHours(0, 0, 0, 0);
  const startOfNextYear = startOfISOWeek(fourthOfJanuaryOfNextYear);
  const fourthOfJanuaryOfThisYear = constructFrom(_date, 0);
  fourthOfJanuaryOfThisYear.setFullYear(year, 0, 4);
  fourthOfJanuaryOfThisYear.setHours(0, 0, 0, 0);
  const startOfThisYear = startOfISOWeek(fourthOfJanuaryOfThisYear);
  if (_date.getTime() >= startOfNextYear.getTime()) {
    return year + 1;
  } else if (_date.getTime() >= startOfThisYear.getTime()) {
    return year;
  } else {
    return year - 1;
  }
}

// ../../node_modules/date-fns/_lib/getTimezoneOffsetInMilliseconds.js
function getTimezoneOffsetInMilliseconds(date) {
  const _date = toDate(date);
  const utcDate = new Date(
    Date.UTC(
      _date.getFullYear(),
      _date.getMonth(),
      _date.getDate(),
      _date.getHours(),
      _date.getMinutes(),
      _date.getSeconds(),
      _date.getMilliseconds()
    )
  );
  utcDate.setUTCFullYear(_date.getFullYear());
  return +date - +utcDate;
}

// ../../node_modules/date-fns/_lib/normalizeDates.js
function normalizeDates(context, ...dates) {
  const normalize = constructFrom.bind(
    null,
    context || dates.find((date) => typeof date === "object")
  );
  return dates.map(normalize);
}

// ../../node_modules/date-fns/startOfDay.js
function startOfDay(date, options) {
  const _date = toDate(date, options?.in);
  _date.setHours(0, 0, 0, 0);
  return _date;
}

// ../../node_modules/date-fns/differenceInCalendarDays.js
function differenceInCalendarDays(laterDate, earlierDate, options) {
  const [laterDate_, earlierDate_] = normalizeDates(
    options?.in,
    laterDate,
    earlierDate
  );
  const laterStartOfDay = startOfDay(laterDate_);
  const earlierStartOfDay = startOfDay(earlierDate_);
  const laterTimestamp = +laterStartOfDay - getTimezoneOffsetInMilliseconds(laterStartOfDay);
  const earlierTimestamp = +earlierStartOfDay - getTimezoneOffsetInMilliseconds(earlierStartOfDay);
  return Math.round((laterTimestamp - earlierTimestamp) / millisecondsInDay);
}

// ../../node_modules/date-fns/startOfISOWeekYear.js
function startOfISOWeekYear(date, options) {
  const year = getISOWeekYear(date, options);
  const fourthOfJanuary = constructFrom(options?.in || date, 0);
  fourthOfJanuary.setFullYear(year, 0, 4);
  fourthOfJanuary.setHours(0, 0, 0, 0);
  return startOfISOWeek(fourthOfJanuary);
}

// ../../node_modules/date-fns/isDate.js
function isDate(value) {
  return value instanceof Date || typeof value === "object" && Object.prototype.toString.call(value) === "[object Date]";
}

// ../../node_modules/date-fns/isValid.js
function isValid(date) {
  return !(!isDate(date) && typeof date !== "number" || isNaN(+toDate(date)));
}

// ../../node_modules/date-fns/startOfYear.js
function startOfYear(date, options) {
  const date_ = toDate(date, options?.in);
  date_.setFullYear(date_.getFullYear(), 0, 1);
  date_.setHours(0, 0, 0, 0);
  return date_;
}

// ../../node_modules/date-fns/locale/en-US/_lib/formatDistance.js
var formatDistanceLocale = {
  lessThanXSeconds: {
    one: "less than a second",
    other: "less than {{count}} seconds"
  },
  xSeconds: {
    one: "1 second",
    other: "{{count}} seconds"
  },
  halfAMinute: "half a minute",
  lessThanXMinutes: {
    one: "less than a minute",
    other: "less than {{count}} minutes"
  },
  xMinutes: {
    one: "1 minute",
    other: "{{count}} minutes"
  },
  aboutXHours: {
    one: "about 1 hour",
    other: "about {{count}} hours"
  },
  xHours: {
    one: "1 hour",
    other: "{{count}} hours"
  },
  xDays: {
    one: "1 day",
    other: "{{count}} days"
  },
  aboutXWeeks: {
    one: "about 1 week",
    other: "about {{count}} weeks"
  },
  xWeeks: {
    one: "1 week",
    other: "{{count}} weeks"
  },
  aboutXMonths: {
    one: "about 1 month",
    other: "about {{count}} months"
  },
  xMonths: {
    one: "1 month",
    other: "{{count}} months"
  },
  aboutXYears: {
    one: "about 1 year",
    other: "about {{count}} years"
  },
  xYears: {
    one: "1 year",
    other: "{{count}} years"
  },
  overXYears: {
    one: "over 1 year",
    other: "over {{count}} years"
  },
  almostXYears: {
    one: "almost 1 year",
    other: "almost {{count}} years"
  }
};
var formatDistance = (token, count, options) => {
  let result;
  const tokenValue = formatDistanceLocale[token];
  if (typeof tokenValue === "string") {
    result = tokenValue;
  } else if (count === 1) {
    result = tokenValue.one;
  } else {
    result = tokenValue.other.replace("{{count}}", count.toString());
  }
  if (options?.addSuffix) {
    if (options.comparison && options.comparison > 0) {
      return "in " + result;
    } else {
      return result + " ago";
    }
  }
  return result;
};

// ../../node_modules/date-fns/locale/_lib/buildFormatLongFn.js
function buildFormatLongFn(args) {
  return (options = {}) => {
    const width = options.width ? String(options.width) : args.defaultWidth;
    const format2 = args.formats[width] || args.formats[args.defaultWidth];
    return format2;
  };
}

// ../../node_modules/date-fns/locale/en-US/_lib/formatLong.js
var dateFormats = {
  full: "EEEE, MMMM do, y",
  long: "MMMM do, y",
  medium: "MMM d, y",
  short: "MM/dd/yyyy"
};
var timeFormats = {
  full: "h:mm:ss a zzzz",
  long: "h:mm:ss a z",
  medium: "h:mm:ss a",
  short: "h:mm a"
};
var dateTimeFormats = {
  full: "{{date}} 'at' {{time}}",
  long: "{{date}} 'at' {{time}}",
  medium: "{{date}}, {{time}}",
  short: "{{date}}, {{time}}"
};
var formatLong = {
  date: buildFormatLongFn({
    formats: dateFormats,
    defaultWidth: "full"
  }),
  time: buildFormatLongFn({
    formats: timeFormats,
    defaultWidth: "full"
  }),
  dateTime: buildFormatLongFn({
    formats: dateTimeFormats,
    defaultWidth: "full"
  })
};

// ../../node_modules/date-fns/locale/en-US/_lib/formatRelative.js
var formatRelativeLocale = {
  lastWeek: "'last' eeee 'at' p",
  yesterday: "'yesterday at' p",
  today: "'today at' p",
  tomorrow: "'tomorrow at' p",
  nextWeek: "eeee 'at' p",
  other: "P"
};
var formatRelative = (token, _date, _baseDate, _options) => formatRelativeLocale[token];

// ../../node_modules/date-fns/locale/_lib/buildLocalizeFn.js
function buildLocalizeFn(args) {
  return (value, options) => {
    const context = options?.context ? String(options.context) : "standalone";
    let valuesArray;
    if (context === "formatting" && args.formattingValues) {
      const defaultWidth = args.defaultFormattingWidth || args.defaultWidth;
      const width = options?.width ? String(options.width) : defaultWidth;
      valuesArray = args.formattingValues[width] || args.formattingValues[defaultWidth];
    } else {
      const defaultWidth = args.defaultWidth;
      const width = options?.width ? String(options.width) : args.defaultWidth;
      valuesArray = args.values[width] || args.values[defaultWidth];
    }
    const index = args.argumentCallback ? args.argumentCallback(value) : value;
    return valuesArray[index];
  };
}

// ../../node_modules/date-fns/locale/en-US/_lib/localize.js
var eraValues = {
  narrow: ["B", "A"],
  abbreviated: ["BC", "AD"],
  wide: ["Before Christ", "Anno Domini"]
};
var quarterValues = {
  narrow: ["1", "2", "3", "4"],
  abbreviated: ["Q1", "Q2", "Q3", "Q4"],
  wide: ["1st quarter", "2nd quarter", "3rd quarter", "4th quarter"]
};
var monthValues = {
  narrow: ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"],
  abbreviated: [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec"
  ],
  wide: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December"
  ]
};
var dayValues = {
  narrow: ["S", "M", "T", "W", "T", "F", "S"],
  short: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
  abbreviated: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  wide: [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday"
  ]
};
var dayPeriodValues = {
  narrow: {
    am: "a",
    pm: "p",
    midnight: "mi",
    noon: "n",
    morning: "morning",
    afternoon: "afternoon",
    evening: "evening",
    night: "night"
  },
  abbreviated: {
    am: "AM",
    pm: "PM",
    midnight: "midnight",
    noon: "noon",
    morning: "morning",
    afternoon: "afternoon",
    evening: "evening",
    night: "night"
  },
  wide: {
    am: "a.m.",
    pm: "p.m.",
    midnight: "midnight",
    noon: "noon",
    morning: "morning",
    afternoon: "afternoon",
    evening: "evening",
    night: "night"
  }
};
var formattingDayPeriodValues = {
  narrow: {
    am: "a",
    pm: "p",
    midnight: "mi",
    noon: "n",
    morning: "in the morning",
    afternoon: "in the afternoon",
    evening: "in the evening",
    night: "at night"
  },
  abbreviated: {
    am: "AM",
    pm: "PM",
    midnight: "midnight",
    noon: "noon",
    morning: "in the morning",
    afternoon: "in the afternoon",
    evening: "in the evening",
    night: "at night"
  },
  wide: {
    am: "a.m.",
    pm: "p.m.",
    midnight: "midnight",
    noon: "noon",
    morning: "in the morning",
    afternoon: "in the afternoon",
    evening: "in the evening",
    night: "at night"
  }
};
var ordinalNumber = (dirtyNumber, _options) => {
  const number = Number(dirtyNumber);
  const rem100 = number % 100;
  if (rem100 > 20 || rem100 < 10) {
    switch (rem100 % 10) {
      case 1:
        return number + "st";
      case 2:
        return number + "nd";
      case 3:
        return number + "rd";
    }
  }
  return number + "th";
};
var localize = {
  ordinalNumber,
  era: buildLocalizeFn({
    values: eraValues,
    defaultWidth: "wide"
  }),
  quarter: buildLocalizeFn({
    values: quarterValues,
    defaultWidth: "wide",
    argumentCallback: (quarter) => quarter - 1
  }),
  month: buildLocalizeFn({
    values: monthValues,
    defaultWidth: "wide"
  }),
  day: buildLocalizeFn({
    values: dayValues,
    defaultWidth: "wide"
  }),
  dayPeriod: buildLocalizeFn({
    values: dayPeriodValues,
    defaultWidth: "wide",
    formattingValues: formattingDayPeriodValues,
    defaultFormattingWidth: "wide"
  })
};

// ../../node_modules/date-fns/locale/_lib/buildMatchFn.js
function buildMatchFn(args) {
  return (string, options = {}) => {
    const width = options.width;
    const matchPattern = width && args.matchPatterns[width] || args.matchPatterns[args.defaultMatchWidth];
    const matchResult = string.match(matchPattern);
    if (!matchResult) {
      return null;
    }
    const matchedString = matchResult[0];
    const parsePatterns = width && args.parsePatterns[width] || args.parsePatterns[args.defaultParseWidth];
    const key = Array.isArray(parsePatterns) ? findIndex(parsePatterns, (pattern) => pattern.test(matchedString)) : (
      // [TODO] -- I challenge you to fix the type
      findKey(parsePatterns, (pattern) => pattern.test(matchedString))
    );
    let value;
    value = args.valueCallback ? args.valueCallback(key) : key;
    value = options.valueCallback ? (
      // [TODO] -- I challenge you to fix the type
      options.valueCallback(value)
    ) : value;
    const rest = string.slice(matchedString.length);
    return { value, rest };
  };
}
function findKey(object, predicate) {
  for (const key in object) {
    if (Object.prototype.hasOwnProperty.call(object, key) && predicate(object[key])) {
      return key;
    }
  }
  return void 0;
}
function findIndex(array, predicate) {
  for (let key = 0; key < array.length; key++) {
    if (predicate(array[key])) {
      return key;
    }
  }
  return void 0;
}

// ../../node_modules/date-fns/locale/_lib/buildMatchPatternFn.js
function buildMatchPatternFn(args) {
  return (string, options = {}) => {
    const matchResult = string.match(args.matchPattern);
    if (!matchResult) return null;
    const matchedString = matchResult[0];
    const parseResult = string.match(args.parsePattern);
    if (!parseResult) return null;
    let value = args.valueCallback ? args.valueCallback(parseResult[0]) : parseResult[0];
    value = options.valueCallback ? options.valueCallback(value) : value;
    const rest = string.slice(matchedString.length);
    return { value, rest };
  };
}

// ../../node_modules/date-fns/locale/en-US/_lib/match.js
var matchOrdinalNumberPattern = /^(\d+)(th|st|nd|rd)?/i;
var parseOrdinalNumberPattern = /\d+/i;
var matchEraPatterns = {
  narrow: /^(b|a)/i,
  abbreviated: /^(b\.?\s?c\.?|b\.?\s?c\.?\s?e\.?|a\.?\s?d\.?|c\.?\s?e\.?)/i,
  wide: /^(before christ|before common era|anno domini|common era)/i
};
var parseEraPatterns = {
  any: [/^b/i, /^(a|c)/i]
};
var matchQuarterPatterns = {
  narrow: /^[1234]/i,
  abbreviated: /^q[1234]/i,
  wide: /^[1234](th|st|nd|rd)? quarter/i
};
var parseQuarterPatterns = {
  any: [/1/i, /2/i, /3/i, /4/i]
};
var matchMonthPatterns = {
  narrow: /^[jfmasond]/i,
  abbreviated: /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i,
  wide: /^(january|february|march|april|may|june|july|august|september|october|november|december)/i
};
var parseMonthPatterns = {
  narrow: [
    /^j/i,
    /^f/i,
    /^m/i,
    /^a/i,
    /^m/i,
    /^j/i,
    /^j/i,
    /^a/i,
    /^s/i,
    /^o/i,
    /^n/i,
    /^d/i
  ],
  any: [
    /^ja/i,
    /^f/i,
    /^mar/i,
    /^ap/i,
    /^may/i,
    /^jun/i,
    /^jul/i,
    /^au/i,
    /^s/i,
    /^o/i,
    /^n/i,
    /^d/i
  ]
};
var matchDayPatterns = {
  narrow: /^[smtwf]/i,
  short: /^(su|mo|tu|we|th|fr|sa)/i,
  abbreviated: /^(sun|mon|tue|wed|thu|fri|sat)/i,
  wide: /^(sunday|monday|tuesday|wednesday|thursday|friday|saturday)/i
};
var parseDayPatterns = {
  narrow: [/^s/i, /^m/i, /^t/i, /^w/i, /^t/i, /^f/i, /^s/i],
  any: [/^su/i, /^m/i, /^tu/i, /^w/i, /^th/i, /^f/i, /^sa/i]
};
var matchDayPeriodPatterns = {
  narrow: /^(a|p|mi|n|(in the|at) (morning|afternoon|evening|night))/i,
  any: /^([ap]\.?\s?m\.?|midnight|noon|(in the|at) (morning|afternoon|evening|night))/i
};
var parseDayPeriodPatterns = {
  any: {
    am: /^a/i,
    pm: /^p/i,
    midnight: /^mi/i,
    noon: /^no/i,
    morning: /morning/i,
    afternoon: /afternoon/i,
    evening: /evening/i,
    night: /night/i
  }
};
var match = {
  ordinalNumber: buildMatchPatternFn({
    matchPattern: matchOrdinalNumberPattern,
    parsePattern: parseOrdinalNumberPattern,
    valueCallback: (value) => parseInt(value, 10)
  }),
  era: buildMatchFn({
    matchPatterns: matchEraPatterns,
    defaultMatchWidth: "wide",
    parsePatterns: parseEraPatterns,
    defaultParseWidth: "any"
  }),
  quarter: buildMatchFn({
    matchPatterns: matchQuarterPatterns,
    defaultMatchWidth: "wide",
    parsePatterns: parseQuarterPatterns,
    defaultParseWidth: "any",
    valueCallback: (index) => index + 1
  }),
  month: buildMatchFn({
    matchPatterns: matchMonthPatterns,
    defaultMatchWidth: "wide",
    parsePatterns: parseMonthPatterns,
    defaultParseWidth: "any"
  }),
  day: buildMatchFn({
    matchPatterns: matchDayPatterns,
    defaultMatchWidth: "wide",
    parsePatterns: parseDayPatterns,
    defaultParseWidth: "any"
  }),
  dayPeriod: buildMatchFn({
    matchPatterns: matchDayPeriodPatterns,
    defaultMatchWidth: "any",
    parsePatterns: parseDayPeriodPatterns,
    defaultParseWidth: "any"
  })
};

// ../../node_modules/date-fns/locale/en-US.js
var enUS = {
  code: "en-US",
  formatDistance,
  formatLong,
  formatRelative,
  localize,
  match,
  options: {
    weekStartsOn: 0,
    firstWeekContainsDate: 1
  }
};

// ../../node_modules/date-fns/getDayOfYear.js
function getDayOfYear(date, options) {
  const _date = toDate(date, options?.in);
  const diff = differenceInCalendarDays(_date, startOfYear(_date));
  const dayOfYear = diff + 1;
  return dayOfYear;
}

// ../../node_modules/date-fns/getISOWeek.js
function getISOWeek(date, options) {
  const _date = toDate(date, options?.in);
  const diff = +startOfISOWeek(_date) - +startOfISOWeekYear(_date);
  return Math.round(diff / millisecondsInWeek) + 1;
}

// ../../node_modules/date-fns/getWeekYear.js
function getWeekYear(date, options) {
  const _date = toDate(date, options?.in);
  const year = _date.getFullYear();
  const defaultOptions2 = getDefaultOptions();
  const firstWeekContainsDate = options?.firstWeekContainsDate ?? options?.locale?.options?.firstWeekContainsDate ?? defaultOptions2.firstWeekContainsDate ?? defaultOptions2.locale?.options?.firstWeekContainsDate ?? 1;
  const firstWeekOfNextYear = constructFrom(options?.in || date, 0);
  firstWeekOfNextYear.setFullYear(year + 1, 0, firstWeekContainsDate);
  firstWeekOfNextYear.setHours(0, 0, 0, 0);
  const startOfNextYear = startOfWeek(firstWeekOfNextYear, options);
  const firstWeekOfThisYear = constructFrom(options?.in || date, 0);
  firstWeekOfThisYear.setFullYear(year, 0, firstWeekContainsDate);
  firstWeekOfThisYear.setHours(0, 0, 0, 0);
  const startOfThisYear = startOfWeek(firstWeekOfThisYear, options);
  if (+_date >= +startOfNextYear) {
    return year + 1;
  } else if (+_date >= +startOfThisYear) {
    return year;
  } else {
    return year - 1;
  }
}

// ../../node_modules/date-fns/startOfWeekYear.js
function startOfWeekYear(date, options) {
  const defaultOptions2 = getDefaultOptions();
  const firstWeekContainsDate = options?.firstWeekContainsDate ?? options?.locale?.options?.firstWeekContainsDate ?? defaultOptions2.firstWeekContainsDate ?? defaultOptions2.locale?.options?.firstWeekContainsDate ?? 1;
  const year = getWeekYear(date, options);
  const firstWeek = constructFrom(options?.in || date, 0);
  firstWeek.setFullYear(year, 0, firstWeekContainsDate);
  firstWeek.setHours(0, 0, 0, 0);
  const _date = startOfWeek(firstWeek, options);
  return _date;
}

// ../../node_modules/date-fns/getWeek.js
function getWeek(date, options) {
  const _date = toDate(date, options?.in);
  const diff = +startOfWeek(_date, options) - +startOfWeekYear(_date, options);
  return Math.round(diff / millisecondsInWeek) + 1;
}

// ../../node_modules/date-fns/_lib/addLeadingZeros.js
function addLeadingZeros(number, targetLength) {
  const sign = number < 0 ? "-" : "";
  const output = Math.abs(number).toString().padStart(targetLength, "0");
  return sign + output;
}

// ../../node_modules/date-fns/_lib/format/lightFormatters.js
var lightFormatters = {
  // Year
  y(date, token) {
    const signedYear = date.getFullYear();
    const year = signedYear > 0 ? signedYear : 1 - signedYear;
    return addLeadingZeros(token === "yy" ? year % 100 : year, token.length);
  },
  // Month
  M(date, token) {
    const month = date.getMonth();
    return token === "M" ? String(month + 1) : addLeadingZeros(month + 1, 2);
  },
  // Day of the month
  d(date, token) {
    return addLeadingZeros(date.getDate(), token.length);
  },
  // AM or PM
  a(date, token) {
    const dayPeriodEnumValue = date.getHours() / 12 >= 1 ? "pm" : "am";
    switch (token) {
      case "a":
      case "aa":
        return dayPeriodEnumValue.toUpperCase();
      case "aaa":
        return dayPeriodEnumValue;
      case "aaaaa":
        return dayPeriodEnumValue[0];
      case "aaaa":
      default:
        return dayPeriodEnumValue === "am" ? "a.m." : "p.m.";
    }
  },
  // Hour [1-12]
  h(date, token) {
    return addLeadingZeros(date.getHours() % 12 || 12, token.length);
  },
  // Hour [0-23]
  H(date, token) {
    return addLeadingZeros(date.getHours(), token.length);
  },
  // Minute
  m(date, token) {
    return addLeadingZeros(date.getMinutes(), token.length);
  },
  // Second
  s(date, token) {
    return addLeadingZeros(date.getSeconds(), token.length);
  },
  // Fraction of second
  S(date, token) {
    const numberOfDigits = token.length;
    const milliseconds = date.getMilliseconds();
    const fractionalSeconds = Math.trunc(
      milliseconds * Math.pow(10, numberOfDigits - 3)
    );
    return addLeadingZeros(fractionalSeconds, token.length);
  }
};

// ../../node_modules/date-fns/_lib/format/formatters.js
var dayPeriodEnum = {
  am: "am",
  pm: "pm",
  midnight: "midnight",
  noon: "noon",
  morning: "morning",
  afternoon: "afternoon",
  evening: "evening",
  night: "night"
};
var formatters = {
  // Era
  G: function(date, token, localize2) {
    const era = date.getFullYear() > 0 ? 1 : 0;
    switch (token) {
      // AD, BC
      case "G":
      case "GG":
      case "GGG":
        return localize2.era(era, { width: "abbreviated" });
      // A, B
      case "GGGGG":
        return localize2.era(era, { width: "narrow" });
      // Anno Domini, Before Christ
      case "GGGG":
      default:
        return localize2.era(era, { width: "wide" });
    }
  },
  // Year
  y: function(date, token, localize2) {
    if (token === "yo") {
      const signedYear = date.getFullYear();
      const year = signedYear > 0 ? signedYear : 1 - signedYear;
      return localize2.ordinalNumber(year, { unit: "year" });
    }
    return lightFormatters.y(date, token);
  },
  // Local week-numbering year
  Y: function(date, token, localize2, options) {
    const signedWeekYear = getWeekYear(date, options);
    const weekYear = signedWeekYear > 0 ? signedWeekYear : 1 - signedWeekYear;
    if (token === "YY") {
      const twoDigitYear = weekYear % 100;
      return addLeadingZeros(twoDigitYear, 2);
    }
    if (token === "Yo") {
      return localize2.ordinalNumber(weekYear, { unit: "year" });
    }
    return addLeadingZeros(weekYear, token.length);
  },
  // ISO week-numbering year
  R: function(date, token) {
    const isoWeekYear = getISOWeekYear(date);
    return addLeadingZeros(isoWeekYear, token.length);
  },
  // Extended year. This is a single number designating the year of this calendar system.
  // The main difference between `y` and `u` localizers are B.C. years:
  // | Year | `y` | `u` |
  // |------|-----|-----|
  // | AC 1 |   1 |   1 |
  // | BC 1 |   1 |   0 |
  // | BC 2 |   2 |  -1 |
  // Also `yy` always returns the last two digits of a year,
  // while `uu` pads single digit years to 2 characters and returns other years unchanged.
  u: function(date, token) {
    const year = date.getFullYear();
    return addLeadingZeros(year, token.length);
  },
  // Quarter
  Q: function(date, token, localize2) {
    const quarter = Math.ceil((date.getMonth() + 1) / 3);
    switch (token) {
      // 1, 2, 3, 4
      case "Q":
        return String(quarter);
      // 01, 02, 03, 04
      case "QQ":
        return addLeadingZeros(quarter, 2);
      // 1st, 2nd, 3rd, 4th
      case "Qo":
        return localize2.ordinalNumber(quarter, { unit: "quarter" });
      // Q1, Q2, Q3, Q4
      case "QQQ":
        return localize2.quarter(quarter, {
          width: "abbreviated",
          context: "formatting"
        });
      // 1, 2, 3, 4 (narrow quarter; could be not numerical)
      case "QQQQQ":
        return localize2.quarter(quarter, {
          width: "narrow",
          context: "formatting"
        });
      // 1st quarter, 2nd quarter, ...
      case "QQQQ":
      default:
        return localize2.quarter(quarter, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // Stand-alone quarter
  q: function(date, token, localize2) {
    const quarter = Math.ceil((date.getMonth() + 1) / 3);
    switch (token) {
      // 1, 2, 3, 4
      case "q":
        return String(quarter);
      // 01, 02, 03, 04
      case "qq":
        return addLeadingZeros(quarter, 2);
      // 1st, 2nd, 3rd, 4th
      case "qo":
        return localize2.ordinalNumber(quarter, { unit: "quarter" });
      // Q1, Q2, Q3, Q4
      case "qqq":
        return localize2.quarter(quarter, {
          width: "abbreviated",
          context: "standalone"
        });
      // 1, 2, 3, 4 (narrow quarter; could be not numerical)
      case "qqqqq":
        return localize2.quarter(quarter, {
          width: "narrow",
          context: "standalone"
        });
      // 1st quarter, 2nd quarter, ...
      case "qqqq":
      default:
        return localize2.quarter(quarter, {
          width: "wide",
          context: "standalone"
        });
    }
  },
  // Month
  M: function(date, token, localize2) {
    const month = date.getMonth();
    switch (token) {
      case "M":
      case "MM":
        return lightFormatters.M(date, token);
      // 1st, 2nd, ..., 12th
      case "Mo":
        return localize2.ordinalNumber(month + 1, { unit: "month" });
      // Jan, Feb, ..., Dec
      case "MMM":
        return localize2.month(month, {
          width: "abbreviated",
          context: "formatting"
        });
      // J, F, ..., D
      case "MMMMM":
        return localize2.month(month, {
          width: "narrow",
          context: "formatting"
        });
      // January, February, ..., December
      case "MMMM":
      default:
        return localize2.month(month, { width: "wide", context: "formatting" });
    }
  },
  // Stand-alone month
  L: function(date, token, localize2) {
    const month = date.getMonth();
    switch (token) {
      // 1, 2, ..., 12
      case "L":
        return String(month + 1);
      // 01, 02, ..., 12
      case "LL":
        return addLeadingZeros(month + 1, 2);
      // 1st, 2nd, ..., 12th
      case "Lo":
        return localize2.ordinalNumber(month + 1, { unit: "month" });
      // Jan, Feb, ..., Dec
      case "LLL":
        return localize2.month(month, {
          width: "abbreviated",
          context: "standalone"
        });
      // J, F, ..., D
      case "LLLLL":
        return localize2.month(month, {
          width: "narrow",
          context: "standalone"
        });
      // January, February, ..., December
      case "LLLL":
      default:
        return localize2.month(month, { width: "wide", context: "standalone" });
    }
  },
  // Local week of year
  w: function(date, token, localize2, options) {
    const week = getWeek(date, options);
    if (token === "wo") {
      return localize2.ordinalNumber(week, { unit: "week" });
    }
    return addLeadingZeros(week, token.length);
  },
  // ISO week of year
  I: function(date, token, localize2) {
    const isoWeek = getISOWeek(date);
    if (token === "Io") {
      return localize2.ordinalNumber(isoWeek, { unit: "week" });
    }
    return addLeadingZeros(isoWeek, token.length);
  },
  // Day of the month
  d: function(date, token, localize2) {
    if (token === "do") {
      return localize2.ordinalNumber(date.getDate(), { unit: "date" });
    }
    return lightFormatters.d(date, token);
  },
  // Day of year
  D: function(date, token, localize2) {
    const dayOfYear = getDayOfYear(date);
    if (token === "Do") {
      return localize2.ordinalNumber(dayOfYear, { unit: "dayOfYear" });
    }
    return addLeadingZeros(dayOfYear, token.length);
  },
  // Day of week
  E: function(date, token, localize2) {
    const dayOfWeek = date.getDay();
    switch (token) {
      // Tue
      case "E":
      case "EE":
      case "EEE":
        return localize2.day(dayOfWeek, {
          width: "abbreviated",
          context: "formatting"
        });
      // T
      case "EEEEE":
        return localize2.day(dayOfWeek, {
          width: "narrow",
          context: "formatting"
        });
      // Tu
      case "EEEEEE":
        return localize2.day(dayOfWeek, {
          width: "short",
          context: "formatting"
        });
      // Tuesday
      case "EEEE":
      default:
        return localize2.day(dayOfWeek, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // Local day of week
  e: function(date, token, localize2, options) {
    const dayOfWeek = date.getDay();
    const localDayOfWeek = (dayOfWeek - options.weekStartsOn + 8) % 7 || 7;
    switch (token) {
      // Numerical value (Nth day of week with current locale or weekStartsOn)
      case "e":
        return String(localDayOfWeek);
      // Padded numerical value
      case "ee":
        return addLeadingZeros(localDayOfWeek, 2);
      // 1st, 2nd, ..., 7th
      case "eo":
        return localize2.ordinalNumber(localDayOfWeek, { unit: "day" });
      case "eee":
        return localize2.day(dayOfWeek, {
          width: "abbreviated",
          context: "formatting"
        });
      // T
      case "eeeee":
        return localize2.day(dayOfWeek, {
          width: "narrow",
          context: "formatting"
        });
      // Tu
      case "eeeeee":
        return localize2.day(dayOfWeek, {
          width: "short",
          context: "formatting"
        });
      // Tuesday
      case "eeee":
      default:
        return localize2.day(dayOfWeek, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // Stand-alone local day of week
  c: function(date, token, localize2, options) {
    const dayOfWeek = date.getDay();
    const localDayOfWeek = (dayOfWeek - options.weekStartsOn + 8) % 7 || 7;
    switch (token) {
      // Numerical value (same as in `e`)
      case "c":
        return String(localDayOfWeek);
      // Padded numerical value
      case "cc":
        return addLeadingZeros(localDayOfWeek, token.length);
      // 1st, 2nd, ..., 7th
      case "co":
        return localize2.ordinalNumber(localDayOfWeek, { unit: "day" });
      case "ccc":
        return localize2.day(dayOfWeek, {
          width: "abbreviated",
          context: "standalone"
        });
      // T
      case "ccccc":
        return localize2.day(dayOfWeek, {
          width: "narrow",
          context: "standalone"
        });
      // Tu
      case "cccccc":
        return localize2.day(dayOfWeek, {
          width: "short",
          context: "standalone"
        });
      // Tuesday
      case "cccc":
      default:
        return localize2.day(dayOfWeek, {
          width: "wide",
          context: "standalone"
        });
    }
  },
  // ISO day of week
  i: function(date, token, localize2) {
    const dayOfWeek = date.getDay();
    const isoDayOfWeek = dayOfWeek === 0 ? 7 : dayOfWeek;
    switch (token) {
      // 2
      case "i":
        return String(isoDayOfWeek);
      // 02
      case "ii":
        return addLeadingZeros(isoDayOfWeek, token.length);
      // 2nd
      case "io":
        return localize2.ordinalNumber(isoDayOfWeek, { unit: "day" });
      // Tue
      case "iii":
        return localize2.day(dayOfWeek, {
          width: "abbreviated",
          context: "formatting"
        });
      // T
      case "iiiii":
        return localize2.day(dayOfWeek, {
          width: "narrow",
          context: "formatting"
        });
      // Tu
      case "iiiiii":
        return localize2.day(dayOfWeek, {
          width: "short",
          context: "formatting"
        });
      // Tuesday
      case "iiii":
      default:
        return localize2.day(dayOfWeek, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // AM or PM
  a: function(date, token, localize2) {
    const hours = date.getHours();
    const dayPeriodEnumValue = hours / 12 >= 1 ? "pm" : "am";
    switch (token) {
      case "a":
      case "aa":
        return localize2.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting"
        });
      case "aaa":
        return localize2.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting"
        }).toLowerCase();
      case "aaaaa":
        return localize2.dayPeriod(dayPeriodEnumValue, {
          width: "narrow",
          context: "formatting"
        });
      case "aaaa":
      default:
        return localize2.dayPeriod(dayPeriodEnumValue, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // AM, PM, midnight, noon
  b: function(date, token, localize2) {
    const hours = date.getHours();
    let dayPeriodEnumValue;
    if (hours === 12) {
      dayPeriodEnumValue = dayPeriodEnum.noon;
    } else if (hours === 0) {
      dayPeriodEnumValue = dayPeriodEnum.midnight;
    } else {
      dayPeriodEnumValue = hours / 12 >= 1 ? "pm" : "am";
    }
    switch (token) {
      case "b":
      case "bb":
        return localize2.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting"
        });
      case "bbb":
        return localize2.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting"
        }).toLowerCase();
      case "bbbbb":
        return localize2.dayPeriod(dayPeriodEnumValue, {
          width: "narrow",
          context: "formatting"
        });
      case "bbbb":
      default:
        return localize2.dayPeriod(dayPeriodEnumValue, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // in the morning, in the afternoon, in the evening, at night
  B: function(date, token, localize2) {
    const hours = date.getHours();
    let dayPeriodEnumValue;
    if (hours >= 17) {
      dayPeriodEnumValue = dayPeriodEnum.evening;
    } else if (hours >= 12) {
      dayPeriodEnumValue = dayPeriodEnum.afternoon;
    } else if (hours >= 4) {
      dayPeriodEnumValue = dayPeriodEnum.morning;
    } else {
      dayPeriodEnumValue = dayPeriodEnum.night;
    }
    switch (token) {
      case "B":
      case "BB":
      case "BBB":
        return localize2.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting"
        });
      case "BBBBB":
        return localize2.dayPeriod(dayPeriodEnumValue, {
          width: "narrow",
          context: "formatting"
        });
      case "BBBB":
      default:
        return localize2.dayPeriod(dayPeriodEnumValue, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // Hour [1-12]
  h: function(date, token, localize2) {
    if (token === "ho") {
      let hours = date.getHours() % 12;
      if (hours === 0) hours = 12;
      return localize2.ordinalNumber(hours, { unit: "hour" });
    }
    return lightFormatters.h(date, token);
  },
  // Hour [0-23]
  H: function(date, token, localize2) {
    if (token === "Ho") {
      return localize2.ordinalNumber(date.getHours(), { unit: "hour" });
    }
    return lightFormatters.H(date, token);
  },
  // Hour [0-11]
  K: function(date, token, localize2) {
    const hours = date.getHours() % 12;
    if (token === "Ko") {
      return localize2.ordinalNumber(hours, { unit: "hour" });
    }
    return addLeadingZeros(hours, token.length);
  },
  // Hour [1-24]
  k: function(date, token, localize2) {
    let hours = date.getHours();
    if (hours === 0) hours = 24;
    if (token === "ko") {
      return localize2.ordinalNumber(hours, { unit: "hour" });
    }
    return addLeadingZeros(hours, token.length);
  },
  // Minute
  m: function(date, token, localize2) {
    if (token === "mo") {
      return localize2.ordinalNumber(date.getMinutes(), { unit: "minute" });
    }
    return lightFormatters.m(date, token);
  },
  // Second
  s: function(date, token, localize2) {
    if (token === "so") {
      return localize2.ordinalNumber(date.getSeconds(), { unit: "second" });
    }
    return lightFormatters.s(date, token);
  },
  // Fraction of second
  S: function(date, token) {
    return lightFormatters.S(date, token);
  },
  // Timezone (ISO-8601. If offset is 0, output is always `'Z'`)
  X: function(date, token, _localize) {
    const timezoneOffset = date.getTimezoneOffset();
    if (timezoneOffset === 0) {
      return "Z";
    }
    switch (token) {
      // Hours and optional minutes
      case "X":
        return formatTimezoneWithOptionalMinutes(timezoneOffset);
      // Hours, minutes and optional seconds without `:` delimiter
      // Note: neither ISO-8601 nor JavaScript supports seconds in timezone offsets
      // so this token always has the same output as `XX`
      case "XXXX":
      case "XX":
        return formatTimezone(timezoneOffset);
      // Hours, minutes and optional seconds with `:` delimiter
      // Note: neither ISO-8601 nor JavaScript supports seconds in timezone offsets
      // so this token always has the same output as `XXX`
      case "XXXXX":
      case "XXX":
      // Hours and minutes with `:` delimiter
      default:
        return formatTimezone(timezoneOffset, ":");
    }
  },
  // Timezone (ISO-8601. If offset is 0, output is `'+00:00'` or equivalent)
  x: function(date, token, _localize) {
    const timezoneOffset = date.getTimezoneOffset();
    switch (token) {
      // Hours and optional minutes
      case "x":
        return formatTimezoneWithOptionalMinutes(timezoneOffset);
      // Hours, minutes and optional seconds without `:` delimiter
      // Note: neither ISO-8601 nor JavaScript supports seconds in timezone offsets
      // so this token always has the same output as `xx`
      case "xxxx":
      case "xx":
        return formatTimezone(timezoneOffset);
      // Hours, minutes and optional seconds with `:` delimiter
      // Note: neither ISO-8601 nor JavaScript supports seconds in timezone offsets
      // so this token always has the same output as `xxx`
      case "xxxxx":
      case "xxx":
      // Hours and minutes with `:` delimiter
      default:
        return formatTimezone(timezoneOffset, ":");
    }
  },
  // Timezone (GMT)
  O: function(date, token, _localize) {
    const timezoneOffset = date.getTimezoneOffset();
    switch (token) {
      // Short
      case "O":
      case "OO":
      case "OOO":
        return "GMT" + formatTimezoneShort(timezoneOffset, ":");
      // Long
      case "OOOO":
      default:
        return "GMT" + formatTimezone(timezoneOffset, ":");
    }
  },
  // Timezone (specific non-location)
  z: function(date, token, _localize) {
    const timezoneOffset = date.getTimezoneOffset();
    switch (token) {
      // Short
      case "z":
      case "zz":
      case "zzz":
        return "GMT" + formatTimezoneShort(timezoneOffset, ":");
      // Long
      case "zzzz":
      default:
        return "GMT" + formatTimezone(timezoneOffset, ":");
    }
  },
  // Seconds timestamp
  t: function(date, token, _localize) {
    const timestamp = Math.trunc(+date / 1e3);
    return addLeadingZeros(timestamp, token.length);
  },
  // Milliseconds timestamp
  T: function(date, token, _localize) {
    return addLeadingZeros(+date, token.length);
  }
};
function formatTimezoneShort(offset, delimiter = "") {
  const sign = offset > 0 ? "-" : "+";
  const absOffset = Math.abs(offset);
  const hours = Math.trunc(absOffset / 60);
  const minutes = absOffset % 60;
  if (minutes === 0) {
    return sign + String(hours);
  }
  return sign + String(hours) + delimiter + addLeadingZeros(minutes, 2);
}
function formatTimezoneWithOptionalMinutes(offset, delimiter) {
  if (offset % 60 === 0) {
    const sign = offset > 0 ? "-" : "+";
    return sign + addLeadingZeros(Math.abs(offset) / 60, 2);
  }
  return formatTimezone(offset, delimiter);
}
function formatTimezone(offset, delimiter = "") {
  const sign = offset > 0 ? "-" : "+";
  const absOffset = Math.abs(offset);
  const hours = addLeadingZeros(Math.trunc(absOffset / 60), 2);
  const minutes = addLeadingZeros(absOffset % 60, 2);
  return sign + hours + delimiter + minutes;
}

// ../../node_modules/date-fns/_lib/format/longFormatters.js
var dateLongFormatter = (pattern, formatLong2) => {
  switch (pattern) {
    case "P":
      return formatLong2.date({ width: "short" });
    case "PP":
      return formatLong2.date({ width: "medium" });
    case "PPP":
      return formatLong2.date({ width: "long" });
    case "PPPP":
    default:
      return formatLong2.date({ width: "full" });
  }
};
var timeLongFormatter = (pattern, formatLong2) => {
  switch (pattern) {
    case "p":
      return formatLong2.time({ width: "short" });
    case "pp":
      return formatLong2.time({ width: "medium" });
    case "ppp":
      return formatLong2.time({ width: "long" });
    case "pppp":
    default:
      return formatLong2.time({ width: "full" });
  }
};
var dateTimeLongFormatter = (pattern, formatLong2) => {
  const matchResult = pattern.match(/(P+)(p+)?/) || [];
  const datePattern = matchResult[1];
  const timePattern = matchResult[2];
  if (!timePattern) {
    return dateLongFormatter(pattern, formatLong2);
  }
  let dateTimeFormat;
  switch (datePattern) {
    case "P":
      dateTimeFormat = formatLong2.dateTime({ width: "short" });
      break;
    case "PP":
      dateTimeFormat = formatLong2.dateTime({ width: "medium" });
      break;
    case "PPP":
      dateTimeFormat = formatLong2.dateTime({ width: "long" });
      break;
    case "PPPP":
    default:
      dateTimeFormat = formatLong2.dateTime({ width: "full" });
      break;
  }
  return dateTimeFormat.replace("{{date}}", dateLongFormatter(datePattern, formatLong2)).replace("{{time}}", timeLongFormatter(timePattern, formatLong2));
};
var longFormatters = {
  p: timeLongFormatter,
  P: dateTimeLongFormatter
};

// ../../node_modules/date-fns/_lib/protectedTokens.js
var dayOfYearTokenRE = /^D+$/;
var weekYearTokenRE = /^Y+$/;
var throwTokens = ["D", "DD", "YY", "YYYY"];
function isProtectedDayOfYearToken(token) {
  return dayOfYearTokenRE.test(token);
}
function isProtectedWeekYearToken(token) {
  return weekYearTokenRE.test(token);
}
function warnOrThrowProtectedError(token, format2, input) {
  const _message = message(token, format2, input);
  console.warn(_message);
  if (throwTokens.includes(token)) throw new RangeError(_message);
}
function message(token, format2, input) {
  const subject = token[0] === "Y" ? "years" : "days of the month";
  return `Use \`${token.toLowerCase()}\` instead of \`${token}\` (in \`${format2}\`) for formatting ${subject} to the input \`${input}\`; see: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md`;
}

// ../../node_modules/date-fns/format.js
var formattingTokensRegExp = /[yYQqMLwIdDecihHKkms]o|(\w)\1*|''|'(''|[^'])+('|$)|./g;
var longFormattingTokensRegExp = /P+p+|P+|p+|''|'(''|[^'])+('|$)|./g;
var escapedStringRegExp = /^'([^]*?)'?$/;
var doubleQuoteRegExp = /''/g;
var unescapedLatinCharacterRegExp = /[a-zA-Z]/;
function format(date, formatStr, options) {
  const defaultOptions2 = getDefaultOptions();
  const locale = options?.locale ?? defaultOptions2.locale ?? enUS;
  const firstWeekContainsDate = options?.firstWeekContainsDate ?? options?.locale?.options?.firstWeekContainsDate ?? defaultOptions2.firstWeekContainsDate ?? defaultOptions2.locale?.options?.firstWeekContainsDate ?? 1;
  const weekStartsOn = options?.weekStartsOn ?? options?.locale?.options?.weekStartsOn ?? defaultOptions2.weekStartsOn ?? defaultOptions2.locale?.options?.weekStartsOn ?? 0;
  const originalDate = toDate(date, options?.in);
  if (!isValid(originalDate)) {
    throw new RangeError("Invalid time value");
  }
  let parts = formatStr.match(longFormattingTokensRegExp).map((substring) => {
    const firstCharacter = substring[0];
    if (firstCharacter === "p" || firstCharacter === "P") {
      const longFormatter = longFormatters[firstCharacter];
      return longFormatter(substring, locale.formatLong);
    }
    return substring;
  }).join("").match(formattingTokensRegExp).map((substring) => {
    if (substring === "''") {
      return { isToken: false, value: "'" };
    }
    const firstCharacter = substring[0];
    if (firstCharacter === "'") {
      return { isToken: false, value: cleanEscapedString(substring) };
    }
    if (formatters[firstCharacter]) {
      return { isToken: true, value: substring };
    }
    if (firstCharacter.match(unescapedLatinCharacterRegExp)) {
      throw new RangeError(
        "Format string contains an unescaped latin alphabet character `" + firstCharacter + "`"
      );
    }
    return { isToken: false, value: substring };
  });
  if (locale.localize.preprocessor) {
    parts = locale.localize.preprocessor(originalDate, parts);
  }
  const formatterOptions = {
    firstWeekContainsDate,
    weekStartsOn,
    locale
  };
  return parts.map((part) => {
    if (!part.isToken) return part.value;
    const token = part.value;
    if (!options?.useAdditionalWeekYearTokens && isProtectedWeekYearToken(token) || !options?.useAdditionalDayOfYearTokens && isProtectedDayOfYearToken(token)) {
      warnOrThrowProtectedError(token, formatStr, String(date));
    }
    const formatter = formatters[token[0]];
    return formatter(originalDate, token, locale.localize, formatterOptions);
  }).join("");
}
function cleanEscapedString(input) {
  const matched = input.match(escapedStringRegExp);
  if (!matched) {
    return input;
  }
  return matched[1].replace(doubleQuoteRegExp, "'");
}

// ../../node_modules/date-fns/parseISO.js
function parseISO(argument, options) {
  const invalidDate = () => constructFrom(options?.in, NaN);
  const additionalDigits = options?.additionalDigits ?? 2;
  const dateStrings = splitDateString(argument);
  let date;
  if (dateStrings.date) {
    const parseYearResult = parseYear(dateStrings.date, additionalDigits);
    date = parseDate(parseYearResult.restDateString, parseYearResult.year);
  }
  if (!date || isNaN(+date)) return invalidDate();
  const timestamp = +date;
  let time = 0;
  let offset;
  if (dateStrings.time) {
    time = parseTime(dateStrings.time);
    if (isNaN(time)) return invalidDate();
  }
  if (dateStrings.timezone) {
    offset = parseTimezone(dateStrings.timezone);
    if (isNaN(offset)) return invalidDate();
  } else {
    const tmpDate = new Date(timestamp + time);
    const result = toDate(0, options?.in);
    result.setFullYear(
      tmpDate.getUTCFullYear(),
      tmpDate.getUTCMonth(),
      tmpDate.getUTCDate()
    );
    result.setHours(
      tmpDate.getUTCHours(),
      tmpDate.getUTCMinutes(),
      tmpDate.getUTCSeconds(),
      tmpDate.getUTCMilliseconds()
    );
    return result;
  }
  return toDate(timestamp + time + offset, options?.in);
}
var patterns = {
  dateTimeDelimiter: /[T ]/,
  timeZoneDelimiter: /[Z ]/i,
  timezone: /([Z+-].*)$/
};
var dateRegex = /^-?(?:(\d{3})|(\d{2})(?:-?(\d{2}))?|W(\d{2})(?:-?(\d{1}))?|)$/;
var timeRegex = /^(\d{2}(?:[.,]\d*)?)(?::?(\d{2}(?:[.,]\d*)?))?(?::?(\d{2}(?:[.,]\d*)?))?$/;
var timezoneRegex = /^([+-])(\d{2})(?::?(\d{2}))?$/;
function splitDateString(dateString) {
  const dateStrings = {};
  const array = dateString.split(patterns.dateTimeDelimiter);
  let timeString;
  if (array.length > 2) {
    return dateStrings;
  }
  if (/:/.test(array[0])) {
    timeString = array[0];
  } else {
    dateStrings.date = array[0];
    timeString = array[1];
    if (patterns.timeZoneDelimiter.test(dateStrings.date)) {
      dateStrings.date = dateString.split(patterns.timeZoneDelimiter)[0];
      timeString = dateString.substr(
        dateStrings.date.length,
        dateString.length
      );
    }
  }
  if (timeString) {
    const token = patterns.timezone.exec(timeString);
    if (token) {
      dateStrings.time = timeString.replace(token[1], "");
      dateStrings.timezone = token[1];
    } else {
      dateStrings.time = timeString;
    }
  }
  return dateStrings;
}
function parseYear(dateString, additionalDigits) {
  const regex = new RegExp(
    "^(?:(\\d{4}|[+-]\\d{" + (4 + additionalDigits) + "})|(\\d{2}|[+-]\\d{" + (2 + additionalDigits) + "})$)"
  );
  const captures = dateString.match(regex);
  if (!captures) return { year: NaN, restDateString: "" };
  const year = captures[1] ? parseInt(captures[1]) : null;
  const century = captures[2] ? parseInt(captures[2]) : null;
  return {
    year: century === null ? year : century * 100,
    restDateString: dateString.slice((captures[1] || captures[2]).length)
  };
}
function parseDate(dateString, year) {
  if (year === null) return /* @__PURE__ */ new Date(NaN);
  const captures = dateString.match(dateRegex);
  if (!captures) return /* @__PURE__ */ new Date(NaN);
  const isWeekDate = !!captures[4];
  const dayOfYear = parseDateUnit(captures[1]);
  const month = parseDateUnit(captures[2]) - 1;
  const day = parseDateUnit(captures[3]);
  const week = parseDateUnit(captures[4]);
  const dayOfWeek = parseDateUnit(captures[5]) - 1;
  if (isWeekDate) {
    if (!validateWeekDate(year, week, dayOfWeek)) {
      return /* @__PURE__ */ new Date(NaN);
    }
    return dayOfISOWeekYear(year, week, dayOfWeek);
  } else {
    const date = /* @__PURE__ */ new Date(0);
    if (!validateDate(year, month, day) || !validateDayOfYearDate(year, dayOfYear)) {
      return /* @__PURE__ */ new Date(NaN);
    }
    date.setUTCFullYear(year, month, Math.max(dayOfYear, day));
    return date;
  }
}
function parseDateUnit(value) {
  return value ? parseInt(value) : 1;
}
function parseTime(timeString) {
  const captures = timeString.match(timeRegex);
  if (!captures) return NaN;
  const hours = parseTimeUnit(captures[1]);
  const minutes = parseTimeUnit(captures[2]);
  const seconds = parseTimeUnit(captures[3]);
  if (!validateTime(hours, minutes, seconds)) {
    return NaN;
  }
  return hours * millisecondsInHour + minutes * millisecondsInMinute + seconds * 1e3;
}
function parseTimeUnit(value) {
  return value && parseFloat(value.replace(",", ".")) || 0;
}
function parseTimezone(timezoneString) {
  if (timezoneString === "Z") return 0;
  const captures = timezoneString.match(timezoneRegex);
  if (!captures) return 0;
  const sign = captures[1] === "+" ? -1 : 1;
  const hours = parseInt(captures[2]);
  const minutes = captures[3] && parseInt(captures[3]) || 0;
  if (!validateTimezone(hours, minutes)) {
    return NaN;
  }
  return sign * (hours * millisecondsInHour + minutes * millisecondsInMinute);
}
function dayOfISOWeekYear(isoWeekYear, week, day) {
  const date = /* @__PURE__ */ new Date(0);
  date.setUTCFullYear(isoWeekYear, 0, 4);
  const fourthOfJanuaryDay = date.getUTCDay() || 7;
  const diff = (week - 1) * 7 + day + 1 - fourthOfJanuaryDay;
  date.setUTCDate(date.getUTCDate() + diff);
  return date;
}
var daysInMonths = [31, null, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function isLeapYearIndex(year) {
  return year % 400 === 0 || year % 4 === 0 && year % 100 !== 0;
}
function validateDate(year, month, date) {
  return month >= 0 && month <= 11 && date >= 1 && date <= (daysInMonths[month] || (isLeapYearIndex(year) ? 29 : 28));
}
function validateDayOfYearDate(year, dayOfYear) {
  return dayOfYear >= 1 && dayOfYear <= (isLeapYearIndex(year) ? 366 : 365);
}
function validateWeekDate(_year, week, day) {
  return week >= 1 && week <= 53 && day >= 0 && day <= 6;
}
function validateTime(hours, minutes, seconds) {
  if (hours === 24) {
    return minutes === 0 && seconds === 0;
  }
  return seconds >= 0 && seconds < 60 && minutes >= 0 && minutes < 60 && hours >= 0 && hours < 25;
}
function validateTimezone(_hours, minutes) {
  return minutes >= 0 && minutes <= 59;
}

// ../../packages/core/src/domain/calendarMath.ts
var PIXELS_PER_HOUR = 66;
var PIXELS_PER_MINUTE = PIXELS_PER_HOUR / 60;
var TOTAL_DAY_MINUTES = 24 * 60;

// ../../packages/core/src/domain/standingRules.ts
var DEFAULT_WORK_DAYS = [1, 2, 3, 4, 5];
var DEFAULT_WORKDAY_START_MINUTES = 9 * 60;
var DEFAULT_WORKDAY_END_MINUTES = 18 * 60;
var STANDING_RULE_PRESETS = [
  {
    id: "rule-no-deep-work-16",
    label: "No deep work after 16:00",
    kind: "no_deep_work_after",
    enabled: true,
    startMinutes: 16 * 60
  },
  {
    id: "rule-buffer-15",
    label: "Keep 15m buffer between blocks",
    kind: "min_buffer_minutes",
    enabled: true,
    bufferMinutes: 15
  },
  {
    id: "rule-protect-peak",
    label: "Protect Peak Focus Window",
    kind: "protect_peak_focus",
    enabled: true
  },
  {
    id: "rule-lunch-12",
    label: "Keep lunch free 12:00\u201313:00",
    kind: "protect_window",
    enabled: true,
    startMinutes: 12 * 60,
    endMinutes: 13 * 60
  },
  {
    id: "rule-no-tasks-before-0930",
    label: "No tasks before 09:30",
    kind: "no_tasks_before",
    enabled: true,
    startMinutes: 9 * 60 + 30
  }
];

// ../../packages/core/src/domain/types.ts
var DEFAULT_PRIMARY_COLOR = "#7c3aed";
var DEFAULT_UX_PREFERENCES = {
  pipMode: "full",
  showCircleStrip: false,
  showMonetaryRoi: true,
  dailyCapacityMinutes: 360,
  peakFocusStartMinutes: null,
  peakFocusEndMinutes: null,
  primaryColor: DEFAULT_PRIMARY_COLOR,
  wrapUpReminderEnabled: true,
  wrapUpReminderMinutes: 16 * 60 + 55,
  weeklyReviewReminderEnabled: true,
  weeklyReviewReminderDay: 5,
  weeklyReviewReminderMinutes: 16 * 60 + 55,
  streakEnabled: true,
  comboMultiplierEnabled: true,
  soundEffectsEnabled: true,
  pipNotificationsEnabled: true,
  personalBestsEnabled: true,
  showTimeSavedPill: true,
  showDailyCapacity: true,
  showDailyHacks: true,
  showDailyRituals: true,
  showTwoMinuteStart: true,
  defaultTaskDurationMinutes: 30,
  goalDefaultDurations: {},
  miniModeStyle: "both",
  trayTitleFormat: "icon_time_title",
  autoEnterFocusView: false,
  requireHoldToStartFocus: false,
  fullScreenRituals: false,
  workDays: [...DEFAULT_WORK_DAYS],
  workdayStartMinutes: DEFAULT_WORKDAY_START_MINUTES,
  workdayEndMinutes: DEFAULT_WORKDAY_END_MINUTES,
  standingRules: []
};

// ../../packages/core/src/domain/integrations.ts
var TIER1_SYNC_SLA_MS = 15 * 60 * 1e3;
var DEFAULT_SYNC_SLA_MS = 60 * 60 * 1e3;
var DEGRADED_ESCALATION_MS = 30 * 60 * 1e3;

// ../../packages/core/src/domain/taskParser.ts
function toLocalDateKey(date = /* @__PURE__ */ new Date()) {
  return format(date, "yyyy-MM-dd");
}
function isValidIsoDateKey(candidate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return false;
  const parsed = parseISO(candidate);
  return isValid(parsed) && format(parsed, "yyyy-MM-dd") === candidate;
}
function parseRapidTaskInput(rawInput, baseDate = /* @__PURE__ */ new Date(), defaultBucket = "today", activeGoals, defaultDurationMinutes = 30, goalDefaultDurations) {
  const matchedTokens = [];
  let working = rawInput.trim();
  const normalizedDefaultDuration = Number.isFinite(defaultDurationMinutes) && defaultDurationMinutes > 0 ? Math.max(15, Math.min(480, Math.round(defaultDurationMinutes / 15) * 15 || 15)) : 30;
  let durationMinutes = normalizedDefaultDuration;
  let bucket = defaultBucket === "done" ? "today" : defaultBucket;
  let explicitDateKey = null;
  let priority = "medium";
  let targetApp = null;
  let goalSlug = null;
  let goalId = null;
  const todayKey = toLocalDateKey(baseDate);
  const tomorrowKey = toLocalDateKey(addDays(baseDate, 1));
  let hasExplicitDuration = false;
  let hasExplicitBucket = false;
  let hasExplicitPriority = false;
  let hasExplicitApp = false;
  working = working.replace(
    /(?:^|\s)~(-?\d+(?:\.\d+)?|\S+)(?=\s|$)/gi,
    (full, tokenBody) => {
      const m = /^(-?\d+(?:\.\d+)?)(h|m)?$/i.exec(tokenBody);
      if (!m) {
        return full;
      }
      const num = Number.parseFloat(m[1] ?? "");
      const unit = m[2];
      if (!Number.isFinite(num) || num <= 0) {
        return " ";
      }
      const mins = unit?.toLowerCase() === "h" ? Math.round(num * 60) : Math.round(num);
      const clamped = Math.max(15, Math.min(480, Math.round(mins / 15) * 15 || 15));
      durationMinutes = clamped;
      hasExplicitDuration = true;
      matchedTokens.push(full.trim());
      return " ";
    }
  );
  working = working.replace(
    /(?:^|\s)@([A-Za-z0-9-]+)(?=\s|$)/gi,
    (full, tag) => {
      const lower = tag.toLowerCase();
      if (lower === "today") {
        bucket = "today";
        explicitDateKey = todayKey;
        hasExplicitBucket = true;
        matchedTokens.push(full.trim());
        return " ";
      }
      if (lower === "tomorrow" || lower === "tmrw") {
        bucket = "tomorrow";
        explicitDateKey = tomorrowKey;
        hasExplicitBucket = true;
        matchedTokens.push(full.trim());
        return " ";
      }
      if (lower === "backlog") {
        bucket = "backlog";
        explicitDateKey = null;
        hasExplicitBucket = true;
        matchedTokens.push(full.trim());
        return " ";
      }
      if (isValidIsoDateKey(lower)) {
        explicitDateKey = lower;
        bucket = lower === tomorrowKey ? "tomorrow" : "today";
        hasExplicitBucket = true;
        matchedTokens.push(full.trim());
        return " ";
      }
      return full;
    }
  );
  working = working.replace(/(?:^|\s)!(high|medium|med|low)(?=\s|$)/gi, (full, level) => {
    const lower = level.toLowerCase();
    if (lower === "high") priority = "high";
    else if (lower === "low") priority = "low";
    else priority = "medium";
    hasExplicitPriority = true;
    matchedTokens.push(full.trim());
    return " ";
  });
  working = working.replace(/(?:^|\s)#([A-Za-z][A-Za-z0-9._-]*)(?=\s|$)/g, (full, appName) => {
    targetApp = appName;
    hasExplicitApp = true;
    matchedTokens.push(full.trim());
    return " ";
  });
  working = working.replace(/(?:^|\s)\^([A-Za-z0-9_-]+)(?=\s|$)/g, (full, slug) => {
    const normalizedSlug = slug.toLowerCase();
    if (activeGoals !== void 0) {
      const matched = activeGoals.find((g) => g.slug.toLowerCase() === normalizedSlug);
      if (!matched) {
        return full;
      }
      goalSlug = matched.slug;
      goalId = matched.id;
      matchedTokens.push(`^${matched.slug}`);
      return " ";
    }
    goalSlug = normalizedSlug;
    matchedTokens.push(`^${normalizedSlug}`);
    return " ";
  });
  if (!hasExplicitDuration) {
    working = working.replace(
      /(?:^|\s)(?:for\s+)?(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)(?=\s|$|[,.!?])/i,
      (full, numStr, unitRaw) => {
        const num = Number.parseFloat(numStr);
        if (!Number.isFinite(num) || num <= 0) return full;
        const isHours = /^h/i.test(unitRaw);
        const mins = isHours ? Math.round(num * 60) : Math.round(num);
        if (mins < 5 || mins > 480) return full;
        durationMinutes = Math.max(15, Math.min(480, Math.round(mins / 15) * 15 || 15));
        hasExplicitDuration = true;
        matchedTokens.push(`~${durationMinutes}m`);
        return " ";
      }
    );
  }
  if (!hasExplicitBucket) {
    working = working.replace(/(?:^|\s)(?:for\s+|on\s+)?tomorrow(?=\s|$|[,.!?])/i, () => {
      bucket = "tomorrow";
      explicitDateKey = tomorrowKey;
      hasExplicitBucket = true;
      matchedTokens.push("@tomorrow");
      return " ";
    });
  }
  if (!hasExplicitBucket) {
    working = working.replace(/(?:^|\s)(?:in\s+|to\s+)?(?:the\s+)?backlog(?=\s|$|[,.!?])/i, () => {
      bucket = "backlog";
      explicitDateKey = null;
      hasExplicitBucket = true;
      matchedTokens.push("@backlog");
      return " ";
    });
  }
  if (!hasExplicitPriority) {
    working = working.replace(/(?:^|\s)(?:high\s+priority|urgent)(?=\s|$|[,.!?])/i, () => {
      priority = "high";
      hasExplicitPriority = true;
      matchedTokens.push("!high");
      return " ";
    });
  }
  if (!hasExplicitPriority) {
    working = working.replace(/(?:^|\s)low\s+priority(?=\s|$|[,.!?])/i, () => {
      priority = "low";
      hasExplicitPriority = true;
      matchedTokens.push("!low");
      return " ";
    });
  }
  if (!hasExplicitApp) {
    working = working.replace(
      /(?:^|\s)in\s+(Chrome|Figma|Cursor|VSCode|Code|Safari|Slack|Notion|Linear|Terminal|Xcode|Arc|Mail|Notes|Pages|Keynote|Numbers|Zoom|Warp)(?=\s|$|[,.!?])/i,
      (_full, appName) => {
        targetApp = appName;
        hasExplicitApp = true;
        matchedTokens.push(`#${appName}`);
        return " ";
      }
    );
  }
  const resolvedGoalSlug = goalSlug;
  if (!hasExplicitDuration && resolvedGoalSlug && goalDefaultDurations) {
    const goalMins = goalDefaultDurations[resolvedGoalSlug.toLowerCase()];
    if (typeof goalMins === "number" && Number.isFinite(goalMins) && goalMins > 0) {
      durationMinutes = Math.max(15, Math.min(480, Math.round(goalMins / 15) * 15 || 15));
    }
  }
  const cleanTitle = working.replace(/\s+/g, " ").trim();
  let plannedDate = explicitDateKey;
  if (plannedDate === null) {
    if (bucket === "today") plannedDate = todayKey;
    else if (bucket === "tomorrow") plannedDate = tomorrowKey;
  }
  if (bucket === "backlog") {
    plannedDate = null;
  }
  return {
    cleanTitle,
    durationMinutes,
    bucket,
    plannedDate,
    priority,
    targetApp,
    goalSlug,
    goalId,
    matchedTokens
  };
}

// ../../packages/core/src/domain/brainDump.ts
var IMPERATIVE_TASK_VERBS = [
  "email",
  "call",
  "send",
  "draft",
  "write",
  "review",
  "fix",
  "update",
  "finish",
  "buy",
  "book",
  "schedule",
  "prep",
  "prepare",
  "clean",
  "check",
  "reply",
  "follow up",
  "submit",
  "ship",
  "deploy",
  "test",
  "plan",
  "meet",
  "pay",
  "order",
  "pick up",
  "drop off",
  "read",
  "research",
  "design",
  "build",
  "refactor",
  "sync",
  "organize",
  "talk to",
  "text",
  "message",
  "cancel",
  "renew",
  "confirm",
  "sign",
  "upload",
  "download",
  "record",
  "edit",
  "publish",
  "pitch",
  "outline",
  "audit",
  "debug",
  "merge",
  "release",
  "file",
  "archive"
];
var VERB_PATTERN = IMPERATIVE_TASK_VERBS.map((v) => v.replace(/\s+/g, "\\s+")).join("|");

// ../../packages/core/src/domain/timeSlotFrames.ts
var TIME_SLOT_FRAME_PRESETS = [
  {
    id: "deep-work",
    title: "Deep Work",
    category: "deep_work",
    color: "#6366f1",
    startMinutes: 9 * 60,
    durationMinutes: 120,
    recurrence: "workdays"
  },
  {
    id: "admin-inbox",
    title: "Admin & Inbox",
    category: "admin",
    color: "#0d9488",
    startMinutes: 11 * 60 + 30,
    durationMinutes: 60,
    recurrence: "workdays"
  },
  {
    id: "comms",
    title: "Comms",
    category: "comms",
    color: "#d97706",
    startMinutes: 15 * 60,
    durationMinutes: 60,
    recurrence: "workdays"
  },
  {
    id: "general-focus",
    title: "General Focus",
    category: "general",
    color: "#64748b",
    startMinutes: 13 * 60 + 30,
    durationMinutes: 90,
    recurrence: "workdays"
  }
];

// ../../packages/core/src/domain/milestones.ts
var CAPTAIN_PIP_MILESTONES = [
  // Time Reclaimed
  {
    id: "time_1h",
    category: "time_reclaimed",
    title: "First 1 Hour Saved",
    description: "Reclaimed your first full hour through intentional timeboxing and focus.",
    pipSpeech: "Woof! Your first full hour reclaimed \u2014 calm, steady momentum.",
    tier: "free",
    targetSeconds: 3600,
    sortOrder: 0
  },
  {
    id: "time_10h",
    category: "time_reclaimed",
    title: "10 Hours Reclaimed",
    description: "Reclaimed 10 real hours from friction and context switching.",
    pipSpeech: "10 hours back on your compass! That is more than a whole workday saved.",
    tier: "free",
    targetSeconds: 36e3,
    sortOrder: 1
  },
  {
    id: "time_50h",
    category: "time_reclaimed",
    title: "50 Hours Reclaimed",
    description: "Reclaimed 50 real hours across focus blocks, habits, and planning.",
    pipSpeech: "50 hours reclaimed! Quiet consistency really compounds.",
    tier: "free",
    targetSeconds: 18e4,
    sortOrder: 2
  },
  {
    id: "time_100h",
    category: "time_reclaimed",
    title: "100 Hours Reclaimed",
    description: "Reclaimed 100 real hours of deep, deliberate work.",
    pipSpeech: "100 hours reclaimed, Captain! Smooth seas and focused sails.",
    tier: "free",
    targetSeconds: 36e4,
    sortOrder: 3
  },
  // Focus Craft
  {
    id: "first_two_minute_warmup",
    category: "focus_craft",
    title: "First 2-Minute Warm-Up",
    description: "Started a low-friction 2-minute warm-up to overcome starting inertia.",
    pipSpeech: "Starting small counts big \u2014 nicely launched with a 2-minute warm-up!",
    tier: "free",
    sortOrder: 4
  },
  {
    id: "flow_chain_2x",
    category: "focus_craft",
    title: "Flow Chain 2.0\xD7 Unlocked",
    description: "Held uninterrupted deep focus long enough to reach a 2.0\xD7 Flow Chain.",
    pipSpeech: "Smooth sailing in deep focus \u2014 you unlocked a 2.0\xD7 Flow Chain!",
    tier: "free",
    sortOrder: 5
  },
  {
    id: "first_streak_freeze",
    category: "focus_craft",
    title: "First Streak Freeze Earned (5-day consistency)",
    description: "Built 5 steady focus days to bank a guilt-free Streak Freeze.",
    pipSpeech: "5 steady days earned you a Streak Freeze \u2014 rest when you need it!",
    tier: "free",
    sortOrder: 6
  },
  // Resilience & Boundaries
  {
    id: "first_sad_pip_redirect",
    category: "resilience_boundaries",
    title: "First Sad Pip Redirect (+2m saved)",
    description: "Steered back to Helm from a distracting site and banked +2m saved.",
    pipSpeech: "You caught the drift and steered right back \u2014 +2m reclaimed!",
    tier: "free",
    sortOrder: 7
  },
  {
    id: "protected_peak_window",
    category: "resilience_boundaries",
    title: "Protected Peak Focus Window",
    description: "Protected your highest-energy focus window for Auto Add and Replan.",
    pipSpeech: "Peak Focus Window protected \u2014 your best hours now belong to what matters.",
    tier: "pro",
    proFeature: "pattern_coach",
    sortOrder: 8
  },
  {
    id: "clean_begin_again_reset",
    category: "resilience_boundaries",
    title: "Clean Begin Again Reset",
    description: "Cleared carry-over or replanned your day calmly without guilt.",
    pipSpeech: "Fresh compass, zero guilt \u2014 love a clean Begin Again reset.",
    tier: "free",
    sortOrder: 9
  }
];
var MILESTONE_BY_ID = new Map(
  CAPTAIN_PIP_MILESTONES.map((m) => [m.id, m])
);

// ../../packages/core/src/domain/pipTypes.ts
var PIP_HISTORY_WINDOW_MS = 20 * 60 * 1e3;

// ../../packages/core/src/domain/proFeatures.ts
var FREE_PRIMARY_CALENDAR_LIMIT = 1;
var FREE_TASK_IMPORT_LIMIT = 2;
var FREE_INTEGRATION_LIMIT = FREE_PRIMARY_CALENDAR_LIMIT + FREE_TASK_IMPORT_LIMIT;
var ALL_PRO_FEATURES = [
  "unlimited_integrations",
  "two_way_sync",
  "multi_day_calendar",
  "auto_schedule",
  "shield_mode",
  "slack_status_sync",
  "ai_agents",
  "pattern_coach",
  "voice_capture",
  "seasons_goals",
  "zapier_automation",
  "monetary_roi",
  "cloud_sync",
  "local_mcp"
];
var PRO_FEATURES = {
  unlimited_integrations: {
    id: "unlimited_integrations",
    title: "Unlimited Integrations (37+ Apps) & Multi-Account",
    shortLabel: "Unlimited Apps",
    description: "Connect Linear, Notion, Jira, Todoist, Asana, Gmail, Google Calendar, Outlook, Slack, and 30+ more tools simultaneously \u2014 including multiple accounts per app.",
    freeSummary: "Free plan includes 1 primary calendar, .ics feeds, and up to 2 read-only task imports."
  },
  two_way_sync: {
    id: "two_way_sync",
    title: "2-Way Live Sync",
    shortLabel: "2-Way Sync",
    description: "Automatically push task completions and schedule changes back to connected external tools in real time.",
    freeSummary: "Free plan includes read-only task imports. 2-way writeback requires Helm Pro."
  },
  multi_day_calendar: {
    id: "multi_day_calendar",
    title: "Multi-Day Calendar Views (5 & 7-Day)",
    shortLabel: "Multi-Day Grid",
    description: "Plan your full week across 5-day and 7-day time-blocking columns with drag-and-drop scheduling.",
    freeSummary: "Free plan includes 1-Day and 3-Day calendar views."
  },
  auto_schedule: {
    id: "auto_schedule",
    title: "One-Click Auto Add",
    shortLabel: "Auto Add",
    description: "Automatically pack unscheduled tasks into Peak Focus Windows and open slots while avoiding external meetings.",
    freeSummary: "Free plan supports manual drag-and-drop time-blocking."
  },
  shield_mode: {
    id: "shield_mode",
    title: "Shield Mode & Browser Guard Pro",
    shortLabel: "Shield & Guard",
    description: "Active drift friction in Mini HUD plus Captain\u2019s Lockdown, Calm Mode feed blocker (YouTube/LinkedIn/X/Reddit), Allowlist Only mode, and Anti-Impulse Challenges.",
    freeSummary: "Free plan includes Mini timer, scheduled site blocking, daily allowances, and URL path rules."
  },
  slack_status_sync: {
    id: "slack_status_sync",
    title: "Slack Focus Status Sync",
    shortLabel: "Slack Sync",
    description: 'Automatically set your Slack status to "In a Focus Block" when you start focusing and clear it when done.',
    freeSummary: "Available with Helm Pro."
  },
  ai_agents: {
    id: "ai_agents",
    title: "AI Workflows (BYOK: Gemini, ChatGPT & Claude)",
    shortLabel: "AI Workflows",
    description: "Captain Pip executable co-pilot + memory, AI Input, AI Voice Brain-Dump, and AI Weekly Patterns \u2014 zero AI credit caps, zero token markup.",
    freeSummary: "Free plan uses the local heuristic planner."
  },
  pattern_coach: {
    id: "pattern_coach",
    title: "Weekly Pattern Coach",
    shortLabel: "Pattern Coach",
    description: "Analyze local SQLite focus logs to uncover Peak Focus Windows, top drift apps, and stuck tasks rolled over 3+ times.",
    freeSummary: "Available with Helm Pro."
  },
  voice_capture: {
    id: "voice_capture",
    title: "Multi-Task AI Voice Brain-Dump",
    shortLabel: "AI Voice Brain-Dump",
    description: "Ramble naturally and split multi-task voice dumps into structured tasks with durations, ^Season tags, and Today/Tomorrow/Backlog routing.",
    freeSummary: "Free plan includes single-task voice dictation (\u2318\u21E7V) into rapid-add tokens."
  },
  seasons_goals: {
    id: "seasons_goals",
    title: "Quarterly Seasons (Big Goals)",
    shortLabel: "Season Goals",
    description: "Track up to 3 quarterly goals with ^slug tagging and measure actual focus minutes invested per goal in Shutdown.",
    freeSummary: "Available with Helm Pro."
  },
  zapier_automation: {
    id: "zapier_automation",
    title: "Zapier Webhooks & Local Ingest",
    shortLabel: "Zapier Automation",
    description: "Fire outgoing Zaps on task or focus events and push external tasks into Helm via the local authenticated webhook.",
    freeSummary: "Available with Helm Pro."
  },
  monetary_roi: {
    id: "monetary_roi",
    title: "Historical Focus ROI & Season Goal ROI",
    shortLabel: "Historical ROI",
    description: "Unlock multi-week Focus ROI trends in Weekly Patterns, Season Goal ROI tracking, and historical analytics.",
    freeSummary: "Free plan includes live TopBar and End-of-Day Shutdown monetary Focus ROI."
  },
  cloud_sync: {
    id: "cloud_sync",
    title: "Encrypted Cloud Sync V3 & Mobile Companion",
    shortLabel: "Cloud Sync & Mobile",
    description: "Sync your workspace with AES-256-GCM encryption across up to 5 Desktop & Mobile devices.",
    freeSummary: "Free plan runs locally on Desktop with opt-in local helm-backup.db."
  },
  local_mcp: {
    id: "local_mcp",
    title: "Local MCP Server",
    shortLabel: "Local MCP",
    description: "Connect Claude Desktop, Cursor, and local AI coding agents directly to your Helm workspace over localhost MCP.",
    freeSummary: "Available with Helm Pro."
  }
};
var PRO_FEATURE_LIST = ALL_PRO_FEATURES.map((id) => PRO_FEATURES[id]);

// ../../packages/core/src/domain/ritualReminders.ts
var DEFAULT_WRAP_UP_REMINDER_MINUTES = 16 * 60 + 55;
var DEFAULT_WEEKLY_REVIEW_REMINDER_MINUTES = 16 * 60 + 55;

// ../../packages/core/src/crypto/snapshotCrypto.ts
var textEncoder = new TextEncoder();
var textDecoder = new TextDecoder();

// ../../packages/core/src/db/merge.ts
var TOMBSTONE_RETENTION_MS = 30 * 24 * 60 * 60 * 1e3;

// src/shared/taskParser.ts
function parseRapidTaskInput2(rawInput, baseDate = /* @__PURE__ */ new Date(), defaultBucket = "today") {
  const parsed = parseRapidTaskInput(rawInput, baseDate, defaultBucket);
  return {
    cleanTitle: parsed.cleanTitle,
    durationMinutes: parsed.durationMinutes,
    bucket: parsed.bucket === "done" ? "today" : parsed.bucket,
    plannedDate: parsed.plannedDate,
    priority: parsed.priority,
    targetApp: parsed.targetApp ?? "Chrome",
    matchedTokens: parsed.matchedTokens
  };
}

// src/popup/popup.ts
var bridgeHostLabel = getBridgeBaseUrl().replace(/^https?:\/\//, "");
var ext = getExtensionApi();
var isOnboardingPage = new URLSearchParams(window.location.search).get("onboarding") === "1";
document.body.classList.toggle("onboarding-page", isOnboardingPage);
var selectedBucket = "today";
var selectedDuration = 30;
var selectedPriority = "medium";
var currentUrl = null;
var currentDomain = null;
var isDomainBlocked = false;
var currentCalmPlatform = null;
var isCalmEnabled = false;
var isLockdownActive = false;
var browserName = detectBrowserName();
var consentState = DEFAULT_DATA_CONSENT;
var historySupported = false;
var historyGranted = false;
var consentScreenEl = document.getElementById("consent-screen");
var consentTitleEl = document.getElementById("consent-title");
var consentStatusPill = document.getElementById("consent-status-pill");
var consentActionsPrompt = document.getElementById("consent-actions-prompt");
var consentActionsManage = document.getElementById("consent-actions-manage");
var consentAllowBtn = document.getElementById("consent-allow-btn");
var consentDeclineBtn = document.getElementById("consent-decline-btn");
var consentPromptBackBtn = document.getElementById("consent-prompt-back-btn");
var consentRevokeBtn = document.getElementById("consent-revoke-btn");
var consentBackBtn = document.getElementById("consent-back-btn");
var consentFeedbackEl = document.getElementById("consent-feedback");
var onboardingDoneEl = document.getElementById("onboarding-done");
var onboardingDoneTitleEl = document.getElementById("onboarding-done-title");
var onboardingDoneBodyEl = document.getElementById("onboarding-done-body");
var onboardingCloseBtn = document.getElementById("onboarding-close-btn");
var onboardingReviewBtn = document.getElementById("onboarding-review-btn");
var mainAppEl = document.getElementById("main-app");
var privacyBarTextEl = document.getElementById("privacy-bar-text");
var managePrivacyBtn = document.getElementById("manage-privacy-btn");
var taskInput = document.getElementById("task-input");
var parsedTokensEl = document.getElementById("parsed-tokens");
var pageChipEl = document.getElementById("page-chip");
var pageDomainEl = document.getElementById("page-domain");
var pageUrlEl = document.getElementById("page-url");
var connectionPill = document.getElementById("connection-pill");
var connectionLabel = document.getElementById("connection-label");
var desktopOfflineBanner = document.getElementById("desktop-offline-banner");
var envBadgeEl = document.getElementById("env-badge");
var submitBtn = document.getElementById("submit-btn");
var feedbackEl = document.getElementById("feedback");
var historyOptInRow = document.getElementById("history-optin-row");
var enableHistoryBtn = document.getElementById("enable-history-btn");
var toggleCalmBtn = document.getElementById("toggle-calm-btn");
var toggleBlockBtn = document.getElementById("toggle-block-btn");
var openHelmBtn = document.getElementById("open-helm-btn");
var form = document.getElementById("task-form");
function showFeedback(text, kind) {
  feedbackEl.textContent = text;
  feedbackEl.className = `feedback ${kind}`;
}
function setDesktopConnectedUi(connected) {
  connectionPill.className = `status-pill ${connected ? "connected" : "disconnected"}`;
  connectionLabel.textContent = connected ? "Helm Active" : HELM_DESKTOP_OFFLINE_MESSAGE;
  if (desktopOfflineBanner) {
    desktopOfflineBanner.classList.toggle("hidden", connected);
  }
}
function showConsentFeedback(text, kind) {
  consentFeedbackEl.textContent = text;
  consentFeedbackEl.className = `feedback ${kind}`;
}
function clearConsentFeedback() {
  consentFeedbackEl.textContent = "";
  consentFeedbackEl.className = "feedback hidden";
}
function setConsentButtonsDisabled(disabled) {
  consentAllowBtn.disabled = disabled;
  consentDeclineBtn.disabled = disabled;
  consentRevokeBtn.disabled = disabled;
  consentBackBtn.disabled = disabled;
  consentPromptBackBtn.disabled = disabled;
}
function updatePrivacyBar() {
  if (consentState.status === "granted") {
    privacyBarTextEl.textContent = `Local sync: On (${bridgeHostLabel})`;
    managePrivacyBtn.textContent = "Manage / Revoke";
  } else {
    privacyBarTextEl.textContent = "Tab & history sync: Off";
    managePrivacyBtn.textContent = "Review & Enable";
  }
  if (consentState.status === "granted" && historySupported && (!historyGranted || !consentState.scopes.historyAndOnboarding)) {
    historyOptInRow.classList.remove("hidden");
  } else {
    historyOptInRow.classList.add("hidden");
  }
}
function showConsentView(manageMode = false) {
  clearConsentFeedback();
  consentScreenEl.classList.remove("hidden");
  onboardingDoneEl.classList.add("hidden");
  mainAppEl.classList.add("hidden");
  if (consentState.status === "granted") {
    consentStatusPill.textContent = consentState.scopes.historyAndOnboarding ? "Currently connected (tabs, active tab & 90-day history)" : "Currently connected (tabs & active tab; history optional)";
    consentStatusPill.className = "consent-status-pill granted";
    consentStatusPill.classList.remove("hidden");
  } else if (consentState.status === "declined") {
    consentStatusPill.textContent = "Currently declined \u2014 Quick Add & Browser Guard only";
    consentStatusPill.className = "consent-status-pill declined";
    consentStatusPill.classList.remove("hidden");
  } else {
    consentStatusPill.className = "consent-status-pill hidden";
  }
  if (manageMode && consentState.status === "granted") {
    consentActionsPrompt.classList.add("hidden");
    consentActionsManage.classList.remove("hidden");
    consentBackBtn.classList.toggle("hidden", isOnboardingPage);
  } else {
    consentActionsPrompt.classList.remove("hidden");
    consentActionsManage.classList.add("hidden");
    consentPromptBackBtn.classList.toggle(
      "hidden",
      isOnboardingPage || consentState.status === "undecided"
    );
  }
  consentTitleEl?.focus();
}
function showOnboardingDoneView(granted) {
  consentScreenEl.classList.add("hidden");
  mainAppEl.classList.add("hidden");
  onboardingDoneEl.classList.remove("hidden");
  if (granted) {
    onboardingDoneTitleEl.textContent = "Connected to Helm Desktop";
    onboardingDoneBodyEl.textContent = historyGranted ? `Tab indexing, active tab Browser Guard, and 90-day history search are enabled over ${bridgeHostLabel}. You can revoke consent anytime from the Helm toolbar popup.` : `Tab indexing and active tab Browser Guard are enabled over ${bridgeHostLabel}. History remains off unless you enable it later. You can revoke consent anytime from the Helm toolbar popup.`;
  } else {
    onboardingDoneTitleEl.textContent = "Local-only mode active";
    onboardingDoneBodyEl.textContent = "No browsing history, tab lists, or onboarding site data were read or sent. Quick Add, Browser Guard, and Calm Mode still work normally, and you can connect later from the Helm popup.";
  }
  onboardingDoneTitleEl?.focus();
}
function showMainView() {
  consentScreenEl.classList.add("hidden");
  onboardingDoneEl.classList.add("hidden");
  mainAppEl.classList.remove("hidden");
  updatePrivacyBar();
  updateBlockButtonLabel();
  updateParsedPreview();
}
function updateParsedPreview() {
  const parsed = parseRapidTaskInput2(taskInput.value, /* @__PURE__ */ new Date(), selectedBucket);
  parsedTokensEl.innerHTML = "";
  for (const token of parsed.matchedTokens) {
    const chip = document.createElement("span");
    chip.className = "token-chip";
    chip.textContent = token;
    parsedTokensEl.appendChild(chip);
  }
}
function setActiveButton(selector, dataAttr, value) {
  document.querySelectorAll(selector).forEach((btn) => {
    btn.classList.toggle("active", btn.dataset[dataAttr] === value);
  });
}
function updateBlockButtonLabel() {
  if (!currentDomain) {
    toggleBlockBtn.classList.add("hidden");
  } else {
    toggleBlockBtn.classList.remove("hidden");
    if (isDomainBlocked && isLockdownActive) {
      toggleBlockBtn.textContent = `Locked (${currentDomain})`;
      toggleBlockBtn.disabled = true;
    } else {
      toggleBlockBtn.disabled = false;
      toggleBlockBtn.textContent = isDomainBlocked ? `Unblock ${currentDomain}` : `Block ${currentDomain}`;
    }
  }
  if (!currentCalmPlatform) {
    toggleCalmBtn.classList.add("hidden");
  } else {
    toggleCalmBtn.classList.remove("hidden");
    toggleCalmBtn.textContent = isCalmEnabled ? "Calm Mode: ON" : "Calm Mode: OFF";
  }
}
function renderEnvBadge() {
  if (!envBadgeEl) return;
  const env = getExtensionAppEnv();
  if (env === "production") {
    envBadgeEl.classList.add("hidden");
    return;
  }
  envBadgeEl.textContent = env === "dev" ? "DEV" : "STAGING";
  envBadgeEl.className = `env-badge ${env}`;
  envBadgeEl.title = `Helm Extension ${env === "dev" ? "Development" : "Staging"} build (bridge port ${getBridgePort(env)})`;
}
async function init() {
  renderEnvBadge();
  const res = await sendExtensionMessage({ type: "GET_POPUP_STATE" }, ext);
  if (res.ok) {
    setDesktopConnectedUi(Boolean(res.connected));
    if (res.browserName) {
      browserName = res.browserName;
    }
    consentState = normalizeConsentState(res.consent);
    historySupported = Boolean(res.historySupported);
    historyGranted = Boolean(res.historyGranted);
    if (res.tab) {
      currentUrl = res.tab.url || null;
      currentDomain = res.tab.domain || null;
      if (res.tab.title) {
        taskInput.value = res.tab.title;
        taskInput.select();
      }
      if (currentDomain && currentUrl) {
        pageDomainEl.textContent = currentDomain;
        pageUrlEl.textContent = currentUrl;
        pageChipEl.classList.remove("hidden");
      }
    }
    isDomainBlocked = Boolean(res.blockStatus.isProcrastinationSite);
    isLockdownActive = Boolean(res.lockdownActive);
    currentCalmPlatform = res.calmPlatform;
    isCalmEnabled = Boolean(res.calmPlatformEnabled);
    if (isOnboardingPage || consentState.status === "undecided") {
      showConsentView(consentState.status === "granted");
    } else {
      showMainView();
    }
  } else {
    setDesktopConnectedUi(false);
    consentState = DEFAULT_DATA_CONSENT;
    updateBlockButtonLabel();
    updateParsedPreview();
    showConsentView(false);
  }
}
consentAllowBtn.addEventListener("click", async () => {
  setConsentButtonsDisabled(true);
  const shouldRequestHistory = historySupported && !historyGranted && Boolean(ext.permissions?.request);
  const historyPermissionPromise = shouldRequestHistory ? Promise.resolve(ext.permissions.request({ permissions: ["history"] })).catch(() => false) : Promise.resolve(historyGranted);
  const initialConsentPromise = sendExtensionMessage(
    {
      type: "SET_DATA_CONSENT",
      decision: "granted",
      includeHistory: historyGranted
    },
    ext
  );
  try {
    const [initialRes, includeHistory] = await Promise.all([
      initialConsentPromise,
      historyPermissionPromise
    ]);
    if (!initialRes.ok) {
      showConsentFeedback("Could not save consent preference. Please try again.", "error");
      return;
    }
    let finalConsent = normalizeConsentState(initialRes.consent);
    let finalHistoryGranted = Boolean(initialRes.historyGranted);
    if (includeHistory && !finalConsent.scopes.historyAndOnboarding) {
      const historyRes = await sendExtensionMessage({ type: "HISTORY_PERMISSION_GRANTED" }, ext);
      if (historyRes.ok) {
        finalConsent = normalizeConsentState(historyRes.consent);
        finalHistoryGranted = Boolean(historyRes.historyGranted ?? true);
      }
    }
    consentState = finalConsent;
    historyGranted = finalHistoryGranted;
    if (isOnboardingPage) {
      showOnboardingDoneView(true);
    } else {
      showMainView();
      showFeedback(`Connected to Helm Desktop over ${bridgeHostLabel}.`, "success");
    }
  } catch {
    showConsentFeedback("Could not reach Helm extension background service.", "error");
  } finally {
    setConsentButtonsDisabled(false);
  }
});
async function handleDeclineOrRevoke(revoked) {
  setConsentButtonsDisabled(true);
  try {
    const res = await sendExtensionMessage(
      {
        type: "SET_DATA_CONSENT",
        decision: "declined"
      },
      ext
    );
    if (res.ok) {
      consentState = normalizeConsentState(res.consent);
      historyGranted = Boolean(res.historyGranted);
      if (isOnboardingPage) {
        showOnboardingDoneView(false);
      } else {
        showMainView();
        showFeedback(
          revoked ? "Consent revoked. History, tab, and activity sync stopped." : "Local-only mode active. Quick Add & Browser Guard work normally.",
          "success"
        );
      }
    } else {
      showConsentFeedback("Could not save privacy preference. Please try again.", "error");
    }
  } catch {
    showConsentFeedback("Could not reach Helm extension background service.", "error");
  } finally {
    setConsentButtonsDisabled(false);
  }
}
consentDeclineBtn.addEventListener("click", () => {
  void handleDeclineOrRevoke(false);
});
consentRevokeBtn.addEventListener("click", () => {
  void handleDeclineOrRevoke(true);
});
consentBackBtn.addEventListener("click", () => {
  showMainView();
});
consentPromptBackBtn.addEventListener("click", () => {
  showMainView();
});
managePrivacyBtn.addEventListener("click", () => {
  showConsentView(consentState.status === "granted");
});
onboardingCloseBtn.addEventListener("click", () => {
  window.close();
});
onboardingReviewBtn.addEventListener("click", () => {
  showConsentView(consentState.status === "granted");
});
document.querySelectorAll(".seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const bucket = btn.dataset.bucket;
    if (!bucket) return;
    selectedBucket = bucket;
    setActiveButton(".seg-btn", "bucket", bucket);
    updateParsedPreview();
  });
});
document.querySelectorAll(".dur-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const mins = Number(btn.dataset.duration);
    if (!Number.isFinite(mins)) return;
    selectedDuration = mins;
    setActiveButton(".dur-btn", "duration", String(mins));
  });
});
document.querySelectorAll(".pri-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const pri = btn.dataset.priority;
    if (!pri) return;
    selectedPriority = pri;
    setActiveButton(".pri-btn", "priority", pri);
  });
});
taskInput.addEventListener("input", updateParsedPreview);
taskInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.isComposing) {
    e.preventDefault();
  }
});
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const raw = taskInput.value.trim();
  if (!raw) return;
  submitBtn.disabled = true;
  const parsed = parseRapidTaskInput2(raw, /* @__PURE__ */ new Date(), selectedBucket);
  const hasDurationToken = parsed.matchedTokens.some((t) => t.startsWith("~"));
  const hasPriorityToken = parsed.matchedTokens.some((t) => t.startsWith("!"));
  const hasAppToken = parsed.matchedTokens.some((t) => t.startsWith("#"));
  const payload = {
    rawInput: raw,
    title: parsed.cleanTitle || raw,
    url: currentUrl,
    notes: currentUrl ? `Saved from ${browserName}: ${currentUrl}` : "",
    bucket: parsed.bucket,
    plannedDate: parsed.plannedDate,
    durationMinutes: hasDurationToken ? parsed.durationMinutes : selectedDuration,
    priority: hasPriorityToken ? parsed.priority : selectedPriority,
    targetApp: hasAppToken ? parsed.targetApp : browserName
  };
  const res = await sendExtensionMessage({ type: "CREATE_TASK", payload }, ext);
  submitBtn.disabled = false;
  if (res.ok) {
    setDesktopConnectedUi(true);
    showFeedback(`Added to ${payload.bucket} in Helm!`, "success");
    window.setTimeout(() => window.close(), 750);
  } else {
    setDesktopConnectedUi(false);
    showFeedback(
      `${HELM_DESKTOP_OFFLINE_MESSAGE}. Site blocking & Calm Mode still work standalone.`,
      "error"
    );
  }
});
enableHistoryBtn.addEventListener("click", async () => {
  try {
    const granted = historyGranted ? true : await ext.permissions.request({ permissions: ["history"] });
    if (granted) {
      const res = await sendExtensionMessage({ type: "HISTORY_PERMISSION_GRANTED" }, ext);
      if (res.ok) {
        historyGranted = Boolean(res.historyGranted ?? true);
        consentState = normalizeConsentState(res.consent);
        updatePrivacyBar();
        showFeedback("History search enabled for Helm.", "success");
      } else {
        showFeedback(
          String(res.error ?? "Please allow browser data sync before enabling history."),
          "error"
        );
      }
    } else {
      showFeedback("History access stays off. All other features work normally.", "error");
    }
  } catch {
    showFeedback("History search is not supported in this browser.", "error");
  }
});
toggleCalmBtn.addEventListener("click", async () => {
  if (!currentCalmPlatform) return;
  const res = await sendExtensionMessage(
    {
      type: "TOGGLE_CALM_PLATFORM",
      platform: currentCalmPlatform
    },
    ext
  );
  if (res.ok) {
    isCalmEnabled = Boolean(res.enabled);
    setDesktopConnectedUi(res.syncedToDesktop);
    updateBlockButtonLabel();
    showFeedback(
      isCalmEnabled ? "Calm Mode enabled for this site." : "Calm Mode disabled for this site.",
      "success"
    );
  }
});
toggleBlockBtn.addEventListener("click", async () => {
  if (!currentDomain) return;
  const res = await sendExtensionMessage(
    {
      type: "TOGGLE_BLOCK_DOMAIN",
      domain: currentDomain
    },
    ext
  );
  if (res.ok) {
    isDomainBlocked = Boolean(res.blocked);
    setDesktopConnectedUi(res.syncedToDesktop);
    updateBlockButtonLabel();
    showFeedback(
      isDomainBlocked ? `Pip will now guard ${currentDomain}.` : `Removed ${currentDomain} from blocklist.`,
      "success"
    );
  } else if (res.error) {
    showFeedback(String(res.error), "error");
  }
});
openHelmBtn.addEventListener("click", async () => {
  const res = await sendExtensionMessage({ type: "FOCUS_HELM", closeTab: false }, ext);
  if (res.ok) {
    window.close();
  } else {
    setDesktopConnectedUi(false);
    showFeedback(
      `${HELM_DESKTOP_OFFLINE_MESSAGE}. Launch Helm Desktop to open it.`,
      "error"
    );
  }
});
void init();
