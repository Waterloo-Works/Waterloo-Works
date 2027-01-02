import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "../parse.ts";

function check(rows: string[], expected: string[][]) {
  const review = parse([["Experience", ...rows].join("\n")]);
  assert.deepEqual(review.workHistory.map(({ position, company, startDate, endDate }) =>
    [position, company, startDate, endDate]), expected, rows.join(" / "));
}

const shopify = "Shopify, Toronto, Canada", oak = "Oak Grill, Toronto, Canada";
const jobs = [["Developer", "Shopify", "May 2024", "Present"], ["Cashier", "Oak Grill", "May 2023", "April 2024"]];

test("a work type or a heading alone on a line does not replace an employer before a country", () => {
  check(["Developer", shopify, "May 2024 – Present", "Contract"], [jobs[0]]);
  for (const label of ["Full-time", "Part time", "Contract", "Permanent", "Temporary", "Seasonal", "Casual", "Summer term",
    "(Full-time)", "Full-time · Remote", "Full-time Remote", "Contract, Hybrid", "In-person", "In person", "Responsibilities", "Key responsibilities", "Main duties", "Tasks",
    "Key projects", "Achievements", "Accomplishments", "Highlights", "Overview", "Job description"]) {
    check(["Developer", shopify, "May 2024 – Present", label, "Cashier", oak, "May 2023 – April 2024", label], jobs);
    check(["Developer | May 2024 – Present", shopify, label, "Cashier | May 2023 – April 2024", oak, label], jobs);
    check(["Developer", "May 2024 – Present", shopify, label, "Cashier", "May 2023 – April 2024", oak, label], jobs);
  }
});

test("a work type with a work mode does not replace an employer under a title the reader does not know", () => {
  for (const label of ["Contract (Remote)", "Part-time (Hybrid)", "Full-time Remote", "Internship (On-site)", "In-person"]) {
    check(["Line Cook", shopify, "May 2024 – Present", label], [["Line Cook", ...jobs[0].slice(1)]]);
    check([label, "Research Assistant | May 2024 – Present", "lululemon"], [["Research Assistant", "lululemon", "May 2024", "Present"]]);
  }
});

test("Volunteer and Internship can be titles but never employers", () => {
  for (const title of ["Volunteer", "Internship", "Apprenticeship", "Co-op"]) {
    check([title, "Food Bank", "May 2024 – Present"], [[title, "Food Bank", "May 2024", "Present"]]);
    check(["Food Bank", title, "May 2024 – Present"], [[title, "Food Bank", "May 2024", "Present"]]);
    check([`${title} (Remote)`, "Food Bank", "May 2024 – Present"], [[`${title} (Remote)`, "Food Bank", "May 2024", "Present"]]);
    check([title, shopify, "May 2024 – Present", "Cashier", oak, "May 2023 – April 2024"], [[title, ...jobs[0].slice(1)], jobs[1]]);
    for (const line of [title, `(${title})`, `${title} · Remote`]) {
      check(["Developer", shopify, "May 2024 – Present", line], [jobs[0]]);
      check(["Developer | May 2024 – Present", shopify, line, "Designer | May 2023 – April 2024", oak, line],
        [jobs[0], ["Designer", ...jobs[1].slice(1)]]);
    }
  }
});

test("a work type beside an employer or a date on its line can still be the title", () => {
  for (const title of ["Contract", "Seasonal"]) {
    check([`${title} at Kite Works`, "May 2024 – Present"], [[title, "Kite Works", "May 2024", "Present"]]);
    check([`${title}, Kite Works`, "May 2024 – Present"], [[title, "Kite Works", "May 2024", "Present"]]);
  }
  check(["Seasonal | May 2024 – Present", "Food Bank"], [["Seasonal", "Food Bank", "May 2024", "Present"]]);
});

test("a work type beside a place does not replace a title or an employer", () => {
  check(["Hybrid, Toronto, ON", "May 2024 – Present", "Lifeguard", "Oak Grill"], [["Lifeguard", "Oak Grill", "May 2024", "Present"]]);
  check(["Line Cook", "May 2024 – Present", "Cedar", "Co-op, Waterloo, ON"], [["Line Cook", "Cedar", "May 2024", "Present"]]);
  check(["Developer", shopify, "May 2024 – Present", "Hybrid, Toronto, ON"], [jobs[0]]);
  for (const line of ["Hybrid, Toronto, ON", "Co-op, Waterloo, ON", "Volunteer, Toronto, ON", "Full-time, Toronto, ON", "Part-time, Waterloo, Ontario",
    "Remote, Canada", "Remote, Toronto, Ontario, Canada", "Toronto, ON, Hybrid", "Full-time | Toronto, ON", "Toronto, ON | Full-time",
    "Contract · Toronto, Canada", "Remote | Canada", "In-person, Toronto, ON", "Full-time Hybrid, Toronto, ON", "Toronto, ON, In-person"]) {
    check([line, "Developer", shopify, "May 2024 – Present", "Cashier", oak, "May 2023 – April 2024"], jobs);
    check(["Developer", shopify, "May 2024 – Present", line, "Cashier", oak, "May 2023 – April 2024", line], jobs);
    check(["Developer", shopify, `May 2024 – Present | ${line}`, "Cashier", oak, `May 2023 – April 2024 | ${line}`], jobs);
    check([`Developer | ${shopify} | ${line}`, "May 2024 – Present", `Cashier | ${oak} | ${line}`, "May 2023 – April 2024"], jobs);
  }
  for (const line of ["Hybrid, Toronto, ON", "Full-time, Toronto, ON", "Co-op, Waterloo, ON"]) {
    check([`Developer | ${line}`, "Cedar", "May 2024 – Present"], [["Developer", "Cedar", "May 2024", "Present"]]);
  }
  for (const place of ["Toronto, ON", "Hybrid, Toronto, ON"]) check([`Developer | May 2024 – Present, ${place}`, shopify], [jobs[0]]);
});

test("a work type after an employer and its country leaves the employer", () => {
  for (const kind of ["Remote", "Contract", "Full-time · Remote", "Hybrid, Toronto, ON"]) {
    check(["Developer", `${shopify} | ${kind}`, "May 2024 – Present", "Cashier", `${oak} | ${kind}`, "May 2023 – April 2024"], jobs);
    check([`Developer | ${shopify} | ${kind}`, "May 2024 – Present"], [jobs[0]]);
  }
  check(["Contract | Kite Works", "May 2024 – Present"], [["Contract", "Kite Works", "May 2024", "Present"]]);
});

test("a work type on a line with a title and an employer replaces neither", () => {
  for (const type of ["Internship", "Co-op", "Contract"]) {
    for (const line of [`Developer | ${shopify} | ${type}`, `${type} | Developer | ${shopify}`, `Developer | ${type} | ${shopify}`]) {
      check([`${line} | May 2024 – Present`], [jobs[0]]);
      check([line, "May 2024 – Present"], [jobs[0]]);
    }
    check([`Developer | ${type} | Shopify`, "May 2024 – Present"], [jobs[0]]);
  }
  for (const line of [`Internship | ${shopify} | Contract`, `Internship | Contract | ${shopify}`]) {
    check([line, "May 2024 – Present"], [["Internship", "Shopify", "May 2024", "Present"]]);
  }
});

test("a work type that opens a line is the title beside an employer and its place or team", () => {
  const day = "May 2024 – Present";
  for (const title of ["Volunteer", "Internship", "Co-op", "Apprenticeship", "Volunteer (Remote)"]) {
    for (const employer of ["Red Cross", "University of Waterloo", "Uber"]) {
      for (const extra of ["Toronto, Canada", "Waterloo, Canada", "Toronto", "Events Team"]) {
        for (const rows of [[`${title} | ${employer} | ${extra} | ${day}`], [`${title} | ${employer} | ${extra}`, day], [`${day} | ${title} | ${employer} | ${extra}`]]) {
          check(rows, [[title, employer, "May 2024", "Present"]]);
        }
      }
    }
  }
  check([`Seasonal | Kite Works | Toronto | ${day}`], [["Seasonal", "Kite Works", "May 2024", "Present"]]);
});

test("a work type that comes last, or beside a known title, is not the title", () => {
  const day = "May 2024 – Present";
  for (const type of ["Internship", "Volunteer", "Contract"]) {
    for (const title of ["Developer", "Cashier"]) {
      for (const line of [`${title} | Oak Grill | ${type}`, `${title} | ${type} | Oak Grill`, `${title} | ${type} | ${oak}`]) {
        check([line, day], [[title, "Oak Grill", "May 2024", "Present"]]);
        check([`${line} | ${day}`], [[title, "Oak Grill", "May 2024", "Present"]]);
      }
    }
    check([`Line Cook | Oak Grill | ${type}`, day], [["Line Cook", "Oak Grill", "May 2024", "Present"]]);
    check([`Line Cook | ${oak} | ${type} | ${day}`], [["Line Cook", "Oak Grill", "May 2024", "Present"]]);
  }
  check(["Food Bank | Volunteer", day], [["Volunteer", "Food Bank", "May 2024", "Present"]]);
});

test("Co-op after the dates is the title beside an employer before a country", () => {
  const coOp = (employer: string) => [["Co-op", employer, "May 2024", "Present"]];
  for (const [line, employer] of [
    ["Shopify, Ottawa, Canada", "Shopify"], ["Shopify, Toronto, Ontario, Canada", "Shopify"],
    ["Shopify, Bengaluru, Karnataka, India", "Shopify, Bengaluru"], ["RBC, Capital Markets, Toronto, Canada", "RBC, Capital Markets"],
  ]) {
    for (const rows of [[`${line} | May 2024 – Present | Co-op`], [`${line} | May 2024 – Present (Co-op)`], [line, "May 2024 – Present | Co-op"],
      ["May 2024 – Present | Co-op", line]]) {
      check(rows, coOp(employer));
      check([...rows, "• Wrote weekly reports"], coOp(employer));
    }
  }
});

test("a place on its own line does not replace Co-op after the dates", () => {
  const [day, earlier] = ["May 2024 – Present | Co-op", "May 2023 – April 2024 | Co-op"];
  for (const place of ["Toronto, Ontario, Canada", "Toronto, ON"]) {
    for (const rows of [["Manulife", day, place], ["Manulife", place, day], [`Manulife | ${day}`, place]]) {
      check(rows, [["Co-op", "Manulife", "May 2024", "Present"]]);
    }
    check(["Manulife", day, place, "Oak Grill", earlier, place],
      [["Co-op", "Manulife", "May 2024", "Present"], ["Co-op", "Oak Grill", "May 2023", "April 2024"]]);
  }
  for (const title of ["Developer", "Barista"]) {
    for (const rows of [[title, shopify, day], [shopify, title, day], [title, "Shopify", day, "Toronto, Ontario, Canada"],
      [`${title}, Shopify, Toronto, ON | ${day}`]]) {
      check(rows, [[title, "Shopify", "May 2024", "Present"]]);
    }
  }
  check(["Line Cook", shopify, day, "Cashier", oak, earlier], [["Line Cook", ...jobs[0].slice(1)], jobs[1]]);
});

test("the heading of another section never names a job above or below it", () => {
  const employers = [["Shopify, Toronto, Canada", "Shopify"], ["Holt Law, P.C.", "Holt Law, P.C."]];
  for (const heading of ["Volunteer Experience", "RESEARCH EXPERIENCE", "Co-op Experience", "Extracurricular Activities", "Clubs",
    "Awards & Honours", "Publications", "Relevant Coursework", "Languages", "Volunteer Work", "Internships", "Selected Projects",
    "Student Leadership", "Technical Skills & Tools", "Work Experience (continued)", "Work Experience & Volunteer", "Education & Co-op"]) {
    for (const [line, company] of employers) for (const title of ["Tutor", "Line Cook"]) {
      const expected = [["Developer", company, "May 2024", "Present"], [title, company, "May 2023", "April 2024"]];
      for (const layout of [(name: string, date: string) => [name, line, date], (name: string, date: string) => [line, name, date]]) {
        const [first, second] = [layout("Developer", "May 2024 – Present"), layout(title, "May 2023 – April 2024")];
        check([...first, heading, ...second], expected);
        check([heading, ...first, ...second], expected);
        check([...first, ...second, heading, "Dean's List"], expected);
      }
    }
    check(["Developer", "Shopify", "May 2024 – Present", heading, "Software Engineer, Payments | Holt Law, P.C.", "May 2023 – April 2024"],
      [jobs[0], ["Software Engineer, Payments", "Holt Law, P.C.", "May 2023", "April 2024"]]);
  }
});

test("a name that ends like a heading still names its job", () => {
  for (const rows of [["Developer", "Juno Awards"], ["Juno Awards", "Developer"]]) {
    check([...rows, "May 2024 – Present"], [["Developer", "Juno Awards", "May 2024", "Present"]]);
  }
  for (const employer of ["The Chocolate Experience", "Microsoft Research", "Kite Projects"]) {
    const expected = [["Developer", employer, "May 2024", "Present"], jobs[1]];
    check(["Developer", employer, "May 2024 – Present", "Cashier", oak, "May 2023 – April 2024"], expected);
    check([employer, "Developer", "May 2024 – Present", oak, "Cashier", "May 2023 – April 2024"], expected);
  }
  for (const title of ["Guest Experience", "Director of Student Activities"]) {
    check([title, "Shopify", "May 2024 – Present", "Toronto"], [[title, ...jobs[0].slice(1)]]);
  }
  check(["Developer", "Juno Awards", "May 2024 – Present", "Python, SQL"], [["Developer", "Juno Awards", "May 2024", "Present"]]);
});

test("a title that joins a heading's word to another keeps its job", () => {
  for (const title of ["Education and Outreach Coordinator", "Projects & Events Worker", "Education and Outreach Volunteer", "Awards/Events Intern"]) {
    for (const below of ["Toronto", "Python, SQL", "Toronto, Ontario, Canada"]) {
      for (const layout of [(name: string, employer: string) => [name, employer], (name: string, employer: string) => [employer, name]]) {
        check([...layout(title, "Shopify"), "May 2024 – Present", below, ...layout("Cashier", "Oak Grill"), "May 2023 – April 2024", below],
          [[title, ...jobs[0].slice(1)], jobs[1]]);
      }
    }
  }
});
