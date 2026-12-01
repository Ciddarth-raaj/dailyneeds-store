const { toIsoDate } = require("./joiningDate");

/**
 * THE JOB APPLICATION FORM, FILLED FROM THE EMPLOYEE MASTER.
 *
 * The company's job application form, generated from the employee's record -
 * no more filling it by hand. This module decides WHAT goes on it and
 * whether it is ready; the PDF is drawn by `util/jobApplicationPdf.js`.
 *
 * READY ONLY WHEN COMPLETE. The download is offered once every required
 * detail is recorded; until then the screen lists what is missing.
 *
 * Left blank on purpose, for a hand or a later decision: Expected Salary,
 * Salary Details, and both signatures. Introducer's name and details print
 * when the old record holds them; how they are captured is still to be
 * decided, so they are not required.
 */
const text = (v) => (v === undefined || v === null ? "" : String(v).replace(/\s+/g, " ").trim());

function ageOn(iso, today) {
  const [y, m, d] = iso.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let age = ty - y;
  if (tm < m || (tm === m && td < d)) age -= 1;
  return age;
}

const ddmmyyyy = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

/**
 * `{ ready, missing: [label], values }` for one employee. `placement` is
 * `currentPlacement(employee, lifecycle)` - the department and joining date
 * the profile itself shows. `today` is YYYY-MM-DD (for the age).
 * `aadhaarLast4` is the verified Aadhaar's, or the Aadhaar copy's.
 */
function buildJobApplication(employee = {}, placement = {}, today, { aadhaarLast4 = null } = {}) {
  const e = employee || {};
  const dob = toIsoDate(e.dob);
  const doj = toIsoDate(placement.date_of_joining || e.date_of_joining);
  const married = text(e.marital_status).toLowerCase() === "married";
  const gender = text(e.gender).toUpperCase();
  const qualification = [text(e.qualification), text(e.additional_course)]
    .filter((v) => v && !/^(none|nil|na|n\/a|-)$/i.test(v))
    .join("; ");

  const values = {
    full_name: text(e.employee_name),
    dob: dob ? `${ddmmyyyy(dob)}${today ? `  (${ageOn(dob, today)} years)` : ""}` : "",
    // The form offers M / F; another value is left for a hand to note.
    sex: gender === "M" || gender === "F" ? gender : "",
    gender_recorded: gender,
    gender_label: { M: "Male", F: "Female", O: "Other", T: "Transgender" }[gender] || "",
    marital: text(e.marital_status) ? (married ? "Married" : "Unmarried") : "",
    // The form asks for the FATHER's name.
    parent_name: text(e.father_name),
    spouse_name: married ? text(e.spouse_name) : "",
    permanent_address: text(e.permanent_address),
    temporary_address: text(e.residential_address),
    phone: text(e.primary_contact_number),
    phone_alt: text(e.alternate_contact_number),
    qualification,
    qualification_only: text(e.qualification),
    additional_course: /^(none|nil|na|n\/a|-)$/i.test(text(e.additional_course)) ? "" : text(e.additional_course),
    introducer_name: text(e.introducer_name),
    introducer_details: text(e.introducer_details),
    previous_experience: text(e.previous_experience),
    expected_salary: "",
    photo: /^data:image\//.test(text(e.employee_image)) ? text(e.employee_image) : "",
    registration_no: text(e.employee_id),
    date_of_joining: ddmmyyyy(doj),
    department: text(placement.department_name || e.department_name),
    designation: text(placement.designation_name || e.designation_name),
    branch: text(placement.outlet || e.outlet_name),
    salary_details: "",
    // Only the last four digits, ever - masked the way UIDAI prints it.
    aadhaar: /^\d{4}$/.test(text(aadhaarLast4)) ? `XXXX XXXX ${text(aadhaarLast4)}` : "",
  };

  const required = [
    ["full_name", "Name"],
    ["dob", "Date of birth"],
    ["gender_recorded", "Gender"],
    ["marital", "Marital status"],
    ["parent_name", "Father's name"],
    ["aadhaar", "Aadhaar (verify it, or upload the Aadhaar copy)"],
    ["permanent_address", "Permanent address"],
    ["temporary_address", "Residential address"],
    ["phone", "Mobile number"],
    ["qualification", "Qualification"],
    ["previous_experience", "Previous experience"],
    ["photo", "Photo"],
    ["date_of_joining", "Date of joining"],
    ["department", "Department"],
  ];
  if (married) required.push(["spouse_name", "Spouse name"]);
  const missing = required.filter(([key]) => !values[key]).map(([, label]) => label);
  return { ready: missing.length === 0, missing, values };
}

module.exports = { buildJobApplication };
