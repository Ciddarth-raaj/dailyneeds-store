const test = require("node:test");
const assert = require("node:assert");
const { buildJobApplication } = require("./jobApplicationForm");

// MADE-UP DATA ONLY.
const employee = {
  employee_id: 2321,
  employee_name: "Kavitha Raman",
  dob: "1990-02-11",
  gender: "F",
  marital_status: "Married",
  father_name: "Raman Kumar",
  spouse_name: "Suresh Babu",
  permanent_address: "12, Gandhi Street, Anna Nagar, Chennai 600053",
  residential_address: "4, Lake Road, Velachery, Chennai 600042",
  primary_contact_number: "9876543210",
  alternate_contact_number: "9876500000",
  qualification: "B.Com",
  additional_course: "Tally",
  previous_experience: "2 years, billing at a supermarket",
  employee_image: "data:image/jpeg;base64,AA==",
  employment_type: "Contract",
};
const placement = { date_of_joining: "2026-11-24", department_name: "Sales" };

test("a complete record is ready, and every line is filled the way the form asks", () => {
  const { ready, missing, values } = buildJobApplication(employee, placement, "2026-12-01", { aadhaarLast4: "0124" });
  assert.deepStrictEqual(missing, []);
  assert.strictEqual(ready, true);
  assert.strictEqual(values.dob, "11/02/1990  (36 years)");
  assert.strictEqual(values.sex, "F");
  assert.strictEqual(values.marital, "Married");
  assert.strictEqual(values.qualification, "B.Com; Tally");
  assert.strictEqual(values.registration_no, "2321");
  assert.strictEqual(values.date_of_joining, "24/11/2026");
  assert.strictEqual(values.department, "Sales");
  assert.strictEqual(values.aadhaar, "XXXX XXXX 0124", "only the last four, masked");
  assert.strictEqual(values.expected_salary, "");
  assert.strictEqual(values.salary_details, "", "salary is left for the office to write");
});

test("until the record is complete, the missing details are named", () => {
  const { ready, missing } = buildJobApplication(
    { ...employee, employee_image: "", previous_experience: "", spouse_name: "" },
    { date_of_joining: "2026-11-24", department_name: "" },
    "2026-12-01"
  );
  assert.strictEqual(ready, false);
  assert.deepStrictEqual(missing, [
    "Aadhaar (verify it, or upload the Aadhaar copy)",
    "Previous experience",
    "Photo",
    "Department",
    "Spouse name",
  ]);
});

test("unmarried needs no spouse; 'None' is not a course; another gender is not circled but does not block", () => {
  const { missing, values } = buildJobApplication(
    { ...employee, marital_status: "Single", spouse_name: "", additional_course: "None", gender: "O" },
    placement,
    "2026-12-01",
    { aadhaarLast4: "0124" }
  );
  assert.strictEqual(values.marital, "Unmarried");
  assert.strictEqual(values.spouse_name, "");
  assert.strictEqual(values.qualification, "B.Com");
  assert.strictEqual(values.sex, "");
  assert.ok(!missing.includes("Gender"));
  assert.ok(!missing.includes("Spouse name"));
});
