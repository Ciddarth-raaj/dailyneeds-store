/**
 * DRAWS THE EMPLOYEE REGISTRATION FORM as a PDF (jsPDF) - browser only.
 *
 * The company's form, laid out afresh rather than printed over the old scan:
 * the same sections and declaration, real text throughout (sharp at any
 * zoom, and long addresses wrap instead of being squeezed onto one rule),
 * and the office section also carries designation and branch. What goes on
 * it is `util/employeeRegistrationForm.js`; blanks are left as ruled lines to be
 * written by hand (Salary Details, the signatures).
 */
const COMPANY = "Daily Needs";
/** The app's own logo (as on the login page), 600 x 120. */
const LOGO = "/assets/dnds-logo.png";
const A4 = { w: 595.28, h: 841.89 };
const M = 40; // page margin
const INK = [25, 25, 35];
const MUTED = [110, 110, 120];
const RULE = [190, 190, 200];
const ACCENT = [88, 60, 180];

function sectionTitle(doc, title, y) {
  doc.setFillColor(243, 240, 252);
  doc.rect(M, y, A4.w - 2 * M, 18, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...ACCENT);
  doc.text(title.toUpperCase(), M + 8, y + 12.5);
  return y + 26;
}

/**
 * A label and its value, the value on a ruled line - wrapped onto as many
 * lines as it needs, or left as an empty rule to fill by hand.
 */
function field(doc, label, value, x, y, w, { labelW = 120, minLines = 1 } = {}) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(label, x, y);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...INK);
  const valueW = w - labelW;
  const lines = value ? doc.splitTextToSize(String(value), valueW - 4) : [];
  const count = Math.max(minLines, lines.length || 1);
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.6);
  for (let i = 0; i < count; i += 1) {
    const ly = y + i * 15;
    if (lines[i]) doc.text(lines[i], x + labelW + 2, ly);
    doc.line(x + labelW, ly + 3.5, x + w, ly + 3.5);
  }
  return y + count * 15 + 6;
}

/** A labelled box for an address. */
function addressBox(doc, label, value, x, y, w, h) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(label, x, y);
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.6);
  doc.roundedRect(x, y + 5, w, h, 3, 3, "S");
  if (value) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    let size = 10;
    let lines = doc.splitTextToSize(String(value), w - 14);
    while (lines.length * size * 1.3 > h - 10 && size > 7) {
      size -= 0.5;
      doc.setFontSize(size);
      lines = doc.splitTextToSize(String(value), w - 14);
    }
    lines.forEach((line, i) => doc.text(line, x + 7, y + 18 + i * size * 1.3));
  }
}

/** A same-site image as a data URL, or null if it cannot be loaded. */
function loadDataUrl(url) {
  return fetch(url)
    .then((r) => (r.ok ? r.blob() : null))
    .then(
      (blob) =>
        blob &&
        new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        })
    )
    .catch(() => null);
}

function imageSize(dataUrl) {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function drawForm(v) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = A4.w - 2 * M;

  // ------------------------------------------------------------- header
  const logo = await loadDataUrl(LOGO);
  if (logo) {
    // 600 x 120 -> 150 x 30 points, sitting on the header rule.
    doc.addImage(logo, "PNG", M - 4, M - 10, 150, 30);
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(...ACCENT);
    doc.text(COMPANY, M, M + 14);
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...INK);
  doc.text("EMPLOYEE REGISTRATION FORM", A4.w - M, M + 14, { align: "right" });
  doc.setDrawColor(...ACCENT);
  doc.setLineWidth(1.5);
  doc.line(M, M + 24, A4.w - M, M + 24);

  // --------------------------------------------------- personal + photo
  const photo = { w: 92, h: 115 };
  const photoX = A4.w - M - photo.w;
  let y = sectionTitle(doc, "Personal details", M + 36);
  const photoTop = y - 4;
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.8);
  doc.rect(photoX, photoTop, photo.w, photo.h, "S");
  if (v.photo) {
    const size = await imageSize(v.photo);
    if (size) {
      const scale = Math.min((photo.w - 4) / size.w, (photo.h - 4) / size.h);
      const w = size.w * scale;
      const h = size.h * scale;
      const format = /^data:image\/png/i.test(v.photo) ? "PNG" : "JPEG";
      doc.addImage(v.photo, format, photoX + (photo.w - w) / 2, photoTop + (photo.h - h) / 2, w, h);
    }
  } else {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text("Passport size photo", photoX + photo.w / 2, photoTop + photo.h / 2, { align: "center" });
  }

  const leftW = W - photo.w - 16;
  y = field(doc, "Full name", v.full_name, M, y + 6, leftW);
  y = field(doc, "Age / Date of birth", v.dob, M, y, leftW);
  y = field(doc, "Sex", v.gender_label, M, y, leftW);
  y = field(doc, "Marital status", v.marital, M, y, leftW);
  y = field(doc, "Father's name", v.parent_name, M, y, leftW);
  y = field(doc, "Spouse name", v.spouse_name, M, y, leftW);
  y = field(doc, "Aadhaar number", v.aadhaar, M, y, leftW);
  y = Math.max(y, photoTop + photo.h + 10);

  // ------------------------------------------------------------ contact
  y = sectionTitle(doc, "Contact & address", y + 4);
  const half = (W - 16) / 2;
  y = field(doc, "Mobile", v.phone, M, y + 6, half, { labelW: 70 });
  field(doc, "Alternate number", v.phone_alt, M + half + 16, y - 21, half, { labelW: 95 });
  addressBox(doc, "Permanent address", v.permanent_address, M, y + 4, half, 66);
  addressBox(doc, "Residential (temporary) address", v.temporary_address, M + half + 16, y + 4, half, 66);
  y += 90;

  // ------------------------------------------------ education & experience
  y = sectionTitle(doc, "Education & experience", y);
  y = field(doc, "Educational qualification", v.qualification_only, M, y + 6, W, { labelW: 150 });
  y = field(doc, "Additional course", v.additional_course, M, y, W, { labelW: 150 });
  y = field(doc, "Previous experience", v.previous_experience, M, y, W, { labelW: 150, minLines: 2 });

  // ------------------------------------------------------------ reference
  y = sectionTitle(doc, "Reference", y + 2);
  y = field(doc, "Introducer's name", v.introducer_name, M, y + 6, W, { labelW: 150 });
  y = field(doc, "Introducer's details", v.introducer_details, M, y, W, { labelW: 150 });

  // ---------------------------------------------------------- declaration
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...INK);
  const declaration = doc.splitTextToSize(
    "All the above said information is true to my knowledge. If any fault is found, the management's decision will be final.",
    W
  );
  doc.text(declaration, M, y);
  y += declaration.length * 12 + 26;
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.6);
  doc.line(M, y, M + 150, y);
  doc.line(A4.w - M - 180, y, A4.w - M, y);
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text("Date", M, y + 11);
  doc.text("Signature of the employee", A4.w - M, y + 11, { align: "right" });
  y += 24;
  doc.setFontSize(8);
  doc.text(
    "Attach: passport size photo, and photocopies of the permanent address proof and ID proof.",
    M,
    y
  );

  // ------------------------------------------------------------ office use
  y += 14;
  const boxTop = y;
  y = sectionTitle(doc, "For office use", y);
  const col = (W - 16) / 2;
  const right = M + col + 16;
  const rowStart = y + 6;
  let ly = field(doc, "Registration no.", v.registration_no, M, rowStart, col, { labelW: 95 });
  ly = field(doc, "Date of joining", v.date_of_joining, M, ly, col, { labelW: 95 });
  ly = field(doc, "Department", v.department, M, ly, col, { labelW: 95 });
  let ry = field(doc, "Designation", v.designation, right, rowStart, col, { labelW: 80 });
  ry = field(doc, "Branch", v.branch, right, ry, col, { labelW: 80 });
  ry = field(doc, "Salary details", v.salary_details, right, ry, col, { labelW: 80 });
  y = Math.max(ly, ry) + 30;
  doc.setDrawColor(...INK);
  doc.line(A4.w - M - 180, y, A4.w - M, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text("Authorised signatory", A4.w - M, y + 11, { align: "right" });
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.6);
  doc.roundedRect(M - 6, boxTop - 6, W + 12, y + 20 - boxTop, 4, 4, "S");

  return doc;
}

export { drawForm };
