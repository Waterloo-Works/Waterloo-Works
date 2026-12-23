export const production = "https://waterloo.app";
export const markdownPath = (id: string) => "/api/jobs/" + encodeURIComponent(id) + ".md";
export const markdownUrl = (id: string) => production + markdownPath(id) + "?ref=waterloo.app";
