// Alone so the job search bundle does not parse the phone filter. That filter uses a lookbehind, which Safari and iOS before 16.4 reject.
export const unescapeText = (body: string) => body.replace(/\\([\\\x60*_[\]~|<>#+-])/g, "$1");
