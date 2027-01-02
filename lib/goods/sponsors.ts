export type Sponsor = {
  /** "index" is the place after the sixth good on a list. "good" is the place under a good. */
  placement: "index" | "good";
  name: string;
  /** One line in the sponsor's own words. */
  description: string;
  url: string;
};

/** The places that are sold. A place that is not sold draws nothing. */
export const sponsors: Sponsor[] = [];
