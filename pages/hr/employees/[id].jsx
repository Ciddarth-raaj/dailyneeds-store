import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import {
  Button,
  Stack,
  Alert,
  AlertIcon,
  Spinner,
  Divider,
  useToast,
} from "@chakra-ui/react";
import GlobalWrapper from "../../../components/globalWrapper/globalWrapper";
import CustomContainer from "../../../components/CustomContainer";
import LifecycleTimeline from "../../../components/hr/LifecycleTimeline";
import AadhaarVerifyModal from "../../../components/hr/AadhaarVerifyModal";
import {
  ResignModal,
  RejoinModal,
  HistoricalJoiningDateModal,
  CorrectResignationDateModal,
} from "../../../components/hr/LifecycleActionModals";
import { canCorrectJoiningDateHistorically } from "../../../util/joiningDateWindow";
import AadhaarSection from "../../../components/hr/profile/AadhaarSection";
import AadhaarCopySection from "../../../components/hr/profile/AadhaarCopySection";
import AadhaarManualApproveModal from "../../../components/hr/AadhaarManualApproveModal";
import PersonalSection from "../../../components/hr/profile/PersonalSection";
import EmployeePhotoHeader from "../../../components/hr/profile/EmployeePhotoHeader";
import AttendanceRequiredSection from "../../../components/hr/profile/AttendanceRequiredSection";
import LocationScopeSection from "../../../components/hr/profile/LocationScopeSection";
import TelegramSection from "../../../components/hr/profile/TelegramSection";
import { canManageTelegram } from "../../../util/employeeTelegram";
import { canViewExitInterview } from "../../../util/fnfAccess";
import EmploymentSection from "../../../components/hr/profile/EmploymentSection";
import EducationSection from "../../../components/hr/profile/EducationSection";
import PaymentDetailsSection from "../../../components/hr/profile/PaymentDetailsSection";
import StatutorySection from "../../../components/hr/profile/StatutorySection";
import PayrollSection from "../../../components/hr/profile/PayrollSection";
import PayrollEligibleSection from "../../../components/hr/profile/PayrollEligibleSection";
import DocumentsSection from "../../../components/hr/profile/DocumentsSection";
import EmployeeRegistrationFormSection from "../../../components/hr/profile/EmployeeRegistrationFormSection";
import BankDetailsEditor from "../../../components/hr/profile/BankDetailsEditor";
import usePermissions from "../../../customHooks/usePermissions";
import useEmployeeOutlets from "../../../customHooks/useEmployeeOutlets";
import useDepartments from "../../../customHooks/useDepartments";
import useDesignations from "../../../customHooks/useDesignations";
import useCurrentWorkShift from "../../../customHooks/useCurrentWorkShift";
import useWorkShiftOptions from "../../../customHooks/useWorkShiftOptions";
import { useUser } from "../../../contexts/UserContext";
import HrHelper from "../../../helper/hr";
import EmployeeHelper from "../../../helper/employee";
import EmployeeWorkShiftHelper from "../../../helper/employeeWorkShift";
import {
  canVerifyBank,
  canVerifyExistingAadhaar,
  mayManuallyApproveAadhaar,
  lifecycleActions,
  canCorrectResignationDate,
  currentPlacement,
} from "../../../util/hrStatus";
import { loadSection, dataOf } from "../../../util/sectionLoad";
import {
  buildHrPatch,
  buildSensitivePayload,
  canAssignShift,
  canEditEmployee,
  canEditPaymentDetails,
  canEditStatutoryDetails,
  canViewDocuments,
  canViewSalary,
  canViewSensitive,
  unwrapEmployee,
} from "../../../util/hrProfile";
/*
 * The salary permission rules, from the ONE module that holds them. They are
 * the same conjunctions `routes/employee_salary.js` demands, and importing
 * them rather than restating them here is what keeps the Employee Master's
 * opening-salary entry and Payroll's revision screen agreeing about who may do
 * what. NOTE what is NOT imported: nothing that approves, amends or rejects.
 */
import {
  canAddSalary,
  canEditPendingSalary,
  canOverrideComponents,
} from "../../../util/payrollAccess";

/**
 * The employee profile. The ONE employee master record, in the ONE order.
 *
 * The sections are the same eight, in the sequence `EMPLOYEE_MASTER_SECTIONS`
 * declares. The Add Employee wizard walks a store manager through the first
 * four of them and stops; the profile shows all eight. There is no separate
 * layout for editing an existing employee.
 *
 * EDUCATION & EXPERIENCE PRECEDES EMPLOYMENT DETAILS HERE and follows it in
 * the wizard - the same four sections, ordered by the one constraint the
 * wizard has and the profile does not: its Employment stage is what creates
 * the employee and allocates the ID that Education is then recorded against.
 * `util/hrProfile.js` holds that reasoning and the list itself.
 *
 *   1 Aadhaar Verification   Aadhaar status; Verify now under `employee_edit`
 *   2 Personal Details       `employee_edit`
 *   3 Education & Experience `employee_edit`
 *   4 Employment Details     `employee_edit`; the shift from the NEW work
 *                            shift master, changed here only under
 *                            `employee_edit` + `assign_employee_shift`
 *   5 Payment Details        Cash / Bank and the bank card, under the
 *                            sensitive pair + `edit_payment_details`
 *   6 Statutory Details      PAN / PF / ESI, sensitive pair +
 *                            `edit_statutory_details`
 *   7 Payroll                M3: the current approved salary, READ-ONLY,
 *                            under `view_employees` + `view_salary`. Nothing
 *                            can be typed here and nothing is calculated here
 *   8 Documents              read-only, `view_documents`
 *
 * Separate sections rather than one long form, because they are governed
 * differently, and a single Save across all of them would either need the
 * union of every permission or fail as a whole. `employee_create` alone
 * opens NOTHING on this page beyond what `employee_edit` opens: it is the
 * onboarding key, and onboarding is over once the ID exists.
 *
 * WHAT IS DELIBERATELY NOT HERE:
 *
 *   Salary entry         pay belongs to Payroll, which owns the structure,
 *                        the revisions, the approvals and the history. M3
 *                        SHOWS the currently effective approved salary on the
 *                        Payroll section and never edits it: no Edit button,
 *                        no Save, no revision or approval control.
 *   Employment History   shown only where there IS a history - see below.
 *
 * TWO WRITE PATHS, because the backend has two - see `util/hrProfile.js`. The
 * ordinary editor takes what `EDITABLE_FIELDS` allows; the payment and
 * statutory columns are deliberately absent from it and go through
 * /employee/updatedata, which B3 and the M1 section keys guard.
 *
 * NEVER RENDERED HERE: a full Aadhaar number, a full account number, any
 * fingerprint or ciphertext. `view_aadhaar_full` is granted to nobody by
 * design, so there is no reveal affordance at all.
 *
 * NEVER EDITED HERE: the employee ID and the employment status. The first is
 * allocated by the database; the second is lifecycle state that Resign and
 * Rejoin own and record a reason for. The joining date is lifecycle state too,
 * so it is NOT on the ordinary edit body: a wrongly recorded one is corrected
 * through its own audited action (`correctJoiningDate`), behind the same
 * `employee_edit` right as the rest of the record.
 */
function EmployeeProfile() {
  const router = useRouter();
  const toast = useToast();
  const { id } = router.query;

  const { userConfig } = useUser();
  const permissions = userConfig.permissions || [];
  const isAdmin = String(userConfig.userType) === "2";
  const actor = { permissions, isAdmin };

  const canEdit = canEditEmployee(actor);
  /*
   * HISTORICAL JOINING-DATE CORRECTION - a separate, labelled action for a
   * holder of `employee_joining_date_historical_correction` (with
   * `employee_edit`). The ordinary Employment Details edit keeps the 30-day
   * window; the backend decides the exception from the caller's own key.
   */
  const mayCorrectHistorically = canCorrectJoiningDateHistorically(actor);
  /**
   * Telegram setup. `employee_create` AND `employee_edit`, BOTH, exactly as
   * `routes/employee_telegram.js` now enforces with `requireAll` - and still
   * no new Telegram permission, deliberately: the two keys already exist on
   * the Permission Matrix, so only the connective between them changed.
   * Neither key alone offers Generate QR, Generate New QR, Change Telegram or
   * Disconnect. The branch scope the server also applies cannot be evaluated
   * here, so this hides a button the server would refuse anyway; it never
   * grants anything.
   */
  const mayManageTelegram = canManageTelegram(actor);
  const mayViewSensitive = canViewSensitive(actor);
  const mayEditPayment = canEditPaymentDetails(actor);
  const mayEditStatutory = canEditStatutoryDetails(actor);
  const mayAssignShift = canAssignShift(actor);
  const mayViewDocuments = canViewDocuments(actor);
  // M3. The Payroll section's own right, and the one the salary resolver
  // demands: `view_employees` AND `view_salary`. Without it the section
  // renders a no-access line and makes no request at all.
  const mayViewSalary = canViewSalary(actor);
  /*
   * ONBOARDING. The Payroll section is where an employee's FIRST salary is
   * entered, so it needs the create right as well as the read one - and the
   * override right, which is its own decision because moving Basic moves the
   * PF wage.
   *
   * `mayEditSalary` does NOT open a form here. It decides only whether the
   * card offers a LINK to Payroll > Salary Revision & History for amending an
   * outstanding proposal: the Employee Master never becomes a second
   * salary-revision screen.
   */
  const mayAddSalary = canAddSalary(actor);
  const mayEditSalary = canEditPendingSalary(actor);
  const mayOverrideSalary = canOverrideComponents(actor);
  const canViewLifecycle = usePermissions(["view_employee_lifecycle"]);

  /**
   * THE BRANCHES THIS USER MAY ASSIGN, NARROWED ON THE SERVER.
   *
   * Employment Details lets an editor change an employee's outlet, which is a
   * BRANCH TRANSFER. A branch-scoped editor must not be offered a branch they
   * could not move somebody into, and must not be sent the names of branches
   * they cannot reach. `/hr/employees/outlets` applies the same
   * `employee_branch_scope` that already decides whether this employee is
   * theirs at all.
   *
   * THE DROPDOWN IS UX, NOT THE BOUNDARY. `POST /hr/employee/:id/edit` runs
   * `checkTargetBranch` on `store_id` and refuses a transfer out of scope
   * (`OUT_OF_BRANCH_TRANSFER`) whatever this screen sends.
   */
  const { outlets } = useEmployeeOutlets();
  const { departments } = useDepartments();
  const { designations } = useDesignations();
  // Bumped after a shift assignment so the current-shift read runs again.
  const [shiftVersion, setShiftVersion] = useState(0);
  // The NEW shift mapping. `useShifts` - the legacy `/shift` master - is
  // deliberately not used on this screen.
  const currentShift = useCurrentWorkShift(id, shiftVersion);
  // The active shifts for the Employment dropdown. Fetched only for somebody
  // who may assign; everyone else sees the current shift as text.
  const { options: shiftOptions } = useWorkShiftOptions(mayAssignShift);

  const [lifecycle, setLifecycle] = useState(null);
  const [employee, setEmployee] = useState(null);
  // The whole load OUTCOME, not just a payload - the Aadhaar card must be
  // able to tell "no Aadhaar on record" from "you may not read this".
  const [aadhaarOutcome, setAadhaarOutcome] = useState(null);
  // The whole load OUTCOME as well as the payload: the Payment card must be
  // able to tell "you may not see this" from "this could not be loaded".
  const [bankOutcome, setBankOutcome] = useState(null);
  const [bank, setBank] = useState(null);
  // Employment Details -> Attendance Calculation Type (the GET answer).
  const [attendanceMode, setAttendanceMode] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [aadhaarOpen, setAadhaarOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  // Bumped whenever an Aadhaar copy is saved, so the Aadhaar Copy card re-reads.
  const [copyVersion, setCopyVersion] = useState(0);
  const [resignOpen, setResignOpen] = useState(false);
  const [rejoinOpen, setRejoinOpen] = useState(false);
  const [resignDateOpen, setResignDateOpen] = useState(false);
  const [historicalOpen, setHistoricalOpen] = useState(false);
  const [bankEditOpen, setBankEditOpen] = useState(false);

  /** Saves the Aadhaar photo from the Aadhaar dialog as the Aadhaar copy. */
  const saveAadhaarCopy = async (file) => {
    if (!file || !id) return;
    try {
      const up = await HrHelper.uploadAadhaarCopy(id, file);
      if (!up || (up.code && up.code !== 200)) {
        toast({
          title: "The Aadhaar copy was not saved",
          description: (up && up.msg) || "Upload it from the Aadhaar Copy section.",
          status: "error",
          duration: 8000,
          isClosable: true,
        });
      }
    } catch (err) {
      toast({ title: "The Aadhaar copy was not saved", description: "Could not reach the server.", status: "error", duration: 8000 });
    } finally {
      setCopyVersion((v) => v + 1);
    }
  };

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      // Independent reads. A permission refusal on any one of them must not
      // blank the page, so each is tolerated on its own and each section says
      // for itself what it could not show.
      //
      // EACH OUTCOME KEEPS ITS REASON. `loadSection` classifies every read as
      // OK / DENIED / MISSING / ERROR instead of the old `.catch(() => null)`,
      // which flattened a permission refusal, a 404, a server error and a
      // dropped connection into one indistinguishable `null` - and let a
      // section render that null as a fact about the employee. That is how a
      // store manager without `view_employee_lifecycle` was told an employee
      // had no Aadhaar on record.
      const [lc, emp, aa, bk, am] = await Promise.all([
        loadSection(HrHelper.getLifecycle(id)),
        loadSection(EmployeeHelper.getEmployeeByID(id)),
        loadSection(HrHelper.getAadhaarStatus(id)),
        loadSection(HrHelper.getBankStatus(id)),
        loadSection(HrHelper.getAttendanceCalculationMode(id)),
      ]);

      setLifecycle(dataOf(lc));
      setEmployee(unwrapEmployee(dataOf(emp)));
      // The whole OUTCOME, not the payload: the card needs the reason.
      setAadhaarOutcome(aa);
      setBank(dataOf(bk));
      setBankOutcome(bk);
      setAttendanceMode(am.ok ? dataOf(am) : null);

      // ONLY when NEITHER read produced anything. A refused lifecycle is an
      // ordinary outcome for a store manager and must not read as an error;
      // it used to set this message on every such load.
      if (!lc.ok && !emp.ok) {
        setLoadError(
          lc.denied && emp.denied
            ? "You do not have permission to view this employee."
            : emp.message || lc.message || "This employee could not be loaded."
        );
      }
    } catch (err) {
      setLoadError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  /** The backend refuses `{}` with "nothing to change"; say so without a request. */
  const nothingToSave = () => {
    toast({ title: "Nothing was changed", status: "info", duration: 2500 });
    return false;
  };

  const failed = (res) => res && res.code && res.code !== 200;

  /** Personal, Employment, Education — POST /hr/employee/:id/edit. */
  const saveOrdinary = async (form) => {
    const patch = buildHrPatch(employee || {}, form);
    if (Object.keys(patch).length === 0) return nothingToSave();

    setSaving(true);
    try {
      const res = await HrHelper.editEmployee(id, patch);
      if (failed(res)) {
        toast({ title: res.msg || "The change was not saved", status: "error", duration: 7000 });
        return false;
      }
      toast({ title: "Saved", status: "success", duration: 2500 });
      await load();
      return true;
    } catch (err) {
      toast({ title: "Could not reach the server", status: "error", duration: 5000 });
      return false;
    } finally {
      setSaving(false);
    }
  };

  /**
   * Attendance Required — POST /hr/employee/:id/attendance-required.
   *
   * Its own endpoint and not part of the ordinary edit, because it is the
   * one field on this page that HR may see and may not change. The server
   * checks `user_type = 2` itself; the card only offers the control to an
   * administrator so that nobody is invited into a 403.
   */
  /**
   * Duty Location - POST /hr/employee/:id/location-scope.
   *
   * Its own endpoint and not part of the ordinary edit, for the same reason
   * Attendance Required has one: HR may see it and may not change it. The
   * server checks `user_type = 2` itself; the card only offers the control to
   * an administrator so that nobody is invited into a 403.
   */
  const saveLocationScope = async (worksAllLocations) => {
    setSaving(true);
    try {
      const res = await HrHelper.setLocationScope(id, worksAllLocations);
      if (failed(res)) {
        toast({ title: res.msg || "The change was not saved", status: "error", duration: 7000 });
        return false;
      }
      toast({
        title: worksAllLocations
          ? "This employee now works across all locations and is counted in no single outlet's staffing"
          : "This employee is now expected at the outlet on their record",
        status: "success",
        duration: 3500,
      });
      await load();
      return true;
    } catch (err) {
      toast({ title: "Could not reach the server", status: "error", duration: 5000 });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const loadPayrollEligible = useCallback(() => (id ? HrHelper.getPayrollEligible(id) : Promise.resolve(null)), [id]);

  const savePayrollEligible = async (eligible) => {
    setSaving(true);
    try {
      const res = await HrHelper.setPayrollEligible(id, eligible);
      if (failed(res)) {
        toast({ title: res.msg || "The change was not saved", status: "error", duration: 7000 });
        return false;
      }
      toast({
        title: eligible
          ? "Payroll Eligible set to Yes"
          : "Payroll Eligible set to No - excluded from future payroll months",
        status: "success",
        duration: 3500,
      });
      await load();
      return true;
    } catch (err) {
      toast({ title: "Could not reach the server", status: "error", duration: 5000 });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveAttendanceRequired = async (required) => {
    setSaving(true);
    try {
      const res = await HrHelper.setAttendanceRequired(id, required);
      if (failed(res)) {
        toast({ title: res.msg || "The change was not saved", status: "error", duration: 7000 });
        return false;
      }
      toast({
        title: required
          ? "Biometric attendance is now required for this employee"
          : "This employee is now exempt from biometric attendance",
        status: "success",
        duration: 3500,
      });
      await load();
      return true;
    } catch (err) {
      toast({ title: "Could not reach the server", status: "error", duration: 5000 });
      return false;
    } finally {
      setSaving(false);
    }
  };

  /** Statutory, Salary, bank details — POST /employee/updatedata, B3-guarded. */
  const saveSensitive = async (form) => {
    const payload = buildSensitivePayload(id, employee || {}, form);
    // Null rather than an empty body on purpose: that endpoint ends in
    // `UPDATE ... SET ?`, where an empty object is invalid SQL.
    if (!payload) return nothingToSave();

    setSaving(true);
    try {
      const res = await EmployeeHelper.updateEmployeeDetails(payload);
      if (failed(res)) {
        toast({
          title: res.msg || "The change was not saved",
          description:
            res.code === 403
              ? "These fields need sensitive-edit access."
              : undefined,
          status: "error",
          duration: 7000,
        });
        return false;
      }
      toast({ title: "Saved", status: "success", duration: 2500 });
      await load();
      return true;
    } catch (err) {
      toast({ title: "Could not reach the server", status: "error", duration: 5000 });
      return false;
    } finally {
      setSaving(false);
    }
  };

  /**
   * The joining date, through its own action - POST /hr/employee/:id/joining-date,
   * `employee_edit`. The backend moves the current employment period with it
   * and writes the correction to the timeline, so the reload refreshes both.
   */
  const saveJoiningDate = async (dateOfJoining) => {
    setSaving(true);
    try {
      const res = await HrHelper.correctJoiningDate(id, dateOfJoining);
      if (failed(res)) {
        toast({ title: res.msg || "The joining date was not changed", status: "error", duration: 7000 });
        return false;
      }
      toast({ title: "Joining date corrected", status: "success", duration: 2500 });
      await load();
      return true;
    } catch (err) {
      toast({ title: "Could not reach the server", status: "error", duration: 5000 });
      return false;
    } finally {
      setSaving(false);
    }
  };

  /**
   * The shift, through Employee Shift Assignment's own single assign - the
   * same endpoint, the same all-or-nothing rule, the same permission pair.
   * Nothing here writes the legacy `shift_id`.
   */
  const assignShift = async (workShiftId) => {
    setSaving(true);
    try {
      const res = await EmployeeWorkShiftHelper.assignWorkShift([Number(id)], workShiftId);
      if (failed(res)) {
        toast({ title: res.msg || "The shift was not changed", status: "error", duration: 7000 });
        return false;
      }
      toast({ title: "Shift assigned", status: "success", duration: 2500 });
      // The shift read is its own hook; a reload of the page data refreshes
      // the rest, and the hook re-reads on the next render of the id.
      await load();
      setShiftVersion((v) => v + 1);
      return true;
    } catch (err) {
      toast({ title: "Could not reach the server", status: "error", duration: 5000 });
      return false;
    } finally {
      setSaving(false);
    }
  };

  /**
   * The Attendance Calculation Type - POST
   * /hr/employee/:id/attendance-calculation-mode, `employee_edit`. It appends
   * a dated history row; the server refuses a payroll-locked month and never
   * recalculates by itself, and its message says which dates need a
   * recalculation, so that message is what the toast shows.
   */
  const changeAttendanceMode = async ({ error, payload }) => {
    if (error) {
      toast({ title: error, status: "error", duration: 6000 });
      return false;
    }
    setSaving(true);
    try {
      const res = await HrHelper.changeAttendanceCalculationMode(id, payload);
      if (failed(res)) {
        toast({ title: res.msg || "The attendance type was not changed", status: "error", duration: 8000 });
        return false;
      }
      toast({
        title: "Attendance Calculation Type saved",
        description: res.msg,
        status: res.recalculation_required ? "warning" : "success",
        duration: res.recalculation_required ? 12000 : 4000,
        isClosable: true,
      });
      await load();
      return true;
    } catch (err) {
      toast({ title: "Could not reach the server", status: "error", duration: 5000 });
      return false;
    } finally {
      setSaving(false);
    }
  };

  /**
   * Bank: save the details, then verify the STORED account, in that order.
   *
   * Two existing backend operations called in sequence rather than one fused
   * transaction. They have different permissions, different audit entries and
   * different failure modes, and combining them server-side for one button
   * would make each harder to reason about. What the sequence buys is a single
   * HR action; what it costs is a partial outcome, which is reported honestly
   * rather than hidden.
   *
   * THE ENTERED ACCOUNT NUMBER IS NEVER SENT TO THE VERIFY CALL. That route
   * takes an employee id and reads the stored account itself - which is what
   * makes the fingerprint, and therefore the staleness protection, mean
   * anything.
   *
   * `phase` matters on a network failure: a connection that dies during the
   * save leaves it genuinely unknown whether the account was stored, and
   * claiming either way would be a guess. The status is refreshed and the
   * uncertainty is stated.
   */
  /**
   * The verification response was lost. Find out whether the check itself was.
   *
   * `GET /bank/verification` is a free read of what the backend stored, and the
   * backend stores the provider's answer before returning it. So a status that
   * has settled on a real verdict is evidence that the paid check DID run, and
   * the honest thing - as well as the cheap thing - is to report that verdict
   * rather than to invite a second one.
   *
   * PENDING is the case that stays unknown: it is equally the shape of "the
   * check never ran" and "it ran but stored nothing we can see yet", and
   * guessing either way is worse than saying so.
   */
  const reconcileLostVerification = async () => {
    const settled = (status) =>
      ["VERIFIED", "NAME_MISMATCH", "DUPLICATE_ACCOUNT", "FAILED"].includes(status);

    let fresh = null;
    try {
      fresh = await HrHelper.getBankStatus(id);
    } catch (readErr) {
      fresh = null;
    }
    const status = fresh && !fresh.code ? fresh.status : null;

    if (status === "VERIFIED") {
      // The check completed and passed. Only the answer went missing.
      toast({ title: "Bank details saved and verified", status: "success", duration: 4000 });
      return { saved: true, verified: true, status };
    }
    if (settled(status)) {
      // A real verdict, already paid for. Show it as the outcome it is - the
      // user corrects the details or deals with it on the card, exactly as if
      // the response had arrived.
      return {
        saved: true,
        verified: false,
        status,
        verdict: (fresh.verification && fresh.verification.name_match_verdict) || null,
      };
    }
    // Genuinely undetermined. The details ARE saved; what is unknown is
    // whether a check was spent. `indeterminate` stops the editor offering
    // another one until the user changes the details or goes to the card.
    return {
      saved: true,
      verified: false,
      indeterminate: true,
      message:
        "The details were saved, but the connection dropped before the bank check reported back - it may or may not have run. To avoid paying for a second check, use Verify Bank Details on the bank card once you have looked at the current status there.",
    };
  };

  const saveAndVerifyBank = async (form) => {
    const payload = buildSensitivePayload(id, employee || {}, form);
    let phase = "save";

    setSaving(true);
    try {
      if (payload) {
        const res = await EmployeeHelper.updateEmployeeDetails(payload);
        if (failed(res)) {
          // Nothing was stored, so nothing is verified and no paid call is
          // spent. The editor keeps what was typed.
          return { saved: false, message: res && res.msg };
        }
      }
      // No payload means the details on file already match what was typed -
      // not a failure, and no reason to skip the verification the user asked
      // for.

      phase = "verify";
      const verification = await HrHelper.verifyBank(id);
      await load();

      // A refusal from the route itself: not configured, no account on file,
      // or a permission the user turns out not to hold.
      if (verification && verification.code && verification.code !== 200) {
        return { saved: true, verified: false, message: verification.msg };
      }

      // A 200 carrying a non-VERIFIED status is the provider's real answer,
      // not an error. Its own message and status are passed through untouched.
      const status = verification && verification.status;
      if (status === "VERIFIED") {
        toast({ title: "Bank details saved and verified", status: "success", duration: 4000 });
        return { saved: true, verified: true, status };
      }
      return {
        saved: true,
        verified: false,
        status,
        message: verification && verification.message,
      };
    } catch (err) {
      // Refresh rather than retry: repeating the sequence blind could spend a
      // second paid verification for one HR action.
      await load();
      if (phase === "save") {
        return {
          saved: null,
          message:
            "The connection failed while saving, so it is not certain whether the details were stored. The bank card has been refreshed - check it before trying again.",
        };
      }
      // LOSING THE RESPONSE IS NOT LOSING THE VERIFICATION. The backend
      // records the provider's answer before it returns it, so a check that
      // was already paid for may well have completed and been stored while
      // the response never arrived. Offering "verify again" here would spend
      // a second one for nothing. So read the status back - a free read - and
      // let the stored result speak.
      return reconcileLostVerification();
    } finally {
      setSaving(false);
    }
  };


  if (loading) {
    return (
      <GlobalWrapper title="Employee">
        <CustomContainer title="Employee" filledHeader>
          <Stack align="center" py={10}>
            <Spinner />
          </Stack>
        </CustomContainer>
      </GlobalWrapper>
    );
  }

  /**
   * WHO THIS PAGE IS ABOUT, from whichever read the caller was allowed.
   *
   * THE BUG THIS FIXES. The page used to refuse to render at all unless the
   * LIFECYCLE read succeeded, and that read is gated on
   * `view_employee_lifecycle` - a permission about employment history, not
   * about the employee record. So a designation granted View Employees AND
   * Edit Employee, but not the history key, could open the list, click an
   * employee, and be told "You do not have permission to view this employee".
   * Edit Employee was granted, checked correctly everywhere, enforced
   * correctly by the backend - and completely unreachable, because an
   * unrelated permission stood in front of the screen that uses it.
   *
   * The employee record itself comes from `GET /employee/employee_id`, under
   * `view_employees`, and that is what the profile is: identity, personal,
   * education, employment, and the sections each guarded by their own right.
   * The lifecycle read adds the employment TIMELINE, which is already gated
   * separately (`canViewLifecycle`) and already rendered only where there is
   * a history to show.
   *
   * So EITHER read is enough to open the page, each section says for itself
   * what it could not load, and nothing here is widened: every field and
   * every action below is behind exactly the permission it was behind before.
   */
  const identity = {
    employee_id: (lifecycle && lifecycle.employee_id) || (employee && employee.employee_id) || id,
    employee_name: (lifecycle && lifecycle.employee_name) || (employee && employee.employee_name) || "",
  };

  /** The employee's outlet, for the Telegram card's header. Display only. */
  const telegramOutletName = (() => {
    const storeId = employee && employee.store_id;
    if (storeId === undefined || storeId === null) return "";
    const found = (outlets || []).find((o) => Number(o.outlet_id) === Number(storeId));
    return found ? found.outlet_name || "" : "";
  })();

  if (!lifecycle && !employee) {
    return (
      <GlobalWrapper title="Employee">
        <CustomContainer title="Employee" filledHeader>
          <Alert status="warning" fontSize="sm">
            <AlertIcon />
            {loadError || "You do not have permission to view this employee, or they do not exist."}
          </Alert>
          <Link href="/hr/employees" passHref>
            <Button size="sm" mt={4} variant="outline">
              Back to employees
            </Button>
          </Link>
        </CustomContainer>
      </GlobalWrapper>
    );
  }

  // More than one employment period means a resign and a rejoin: a real
  // service history, and the only case where the timeline says anything the
  // Employment card does not.
  const periodCount = lifecycle && Array.isArray(lifecycle.periods) ? lifecycle.periods.length : 0;
  const hasEmploymentHistory = periodCount > 1;

  /*
   * Resign and Rejoin need the lifecycle record itself - the modals are handed
   * it, and the decision is made from `is_active`. Without it they are simply
   * not offered, rather than offered against a guess: their own permissions
   * are unchanged and are still what the backend enforces.
   */
  const { canResign, canRejoin } = lifecycle
    ? lifecycleActions({ isActive: lifecycle.is_active, permissions, isAdmin })
    : { canResign: false, canRejoin: false };
  // The latest period's end is the recorded resignation date being corrected.
  const latestPeriod = periodCount > 0 ? lifecycle.periods[periodCount - 1] : null;
  const canFixResignDate =
    Boolean(lifecycle) &&
    latestPeriod !== null &&
    latestPeriod.period_state === "closed" &&
    canCorrectResignationDate({ isActive: lifecycle.is_active, permissions, isAdmin });

  return (
    <GlobalWrapper title={identity.employee_name || "Employee"}>
      <CustomContainer
        title={`${identity.employee_name} · ID ${identity.employee_id}`}
        filledHeader
        rightSection={
          <Stack direction="row" spacing={2}>
            {canResign ? (
              <Button size="sm" colorScheme="red" variant="outline" onClick={() => setResignOpen(true)}>
                Resign
              </Button>
            ) : null}
            {canRejoin ? (
              <Button size="sm" colorScheme="green" onClick={() => setRejoinOpen(true)}>
                Rejoin
              </Button>
            ) : null}
            {canFixResignDate ? (
              <Button size="sm" variant="outline" onClick={() => setResignDateOpen(true)}>
                Correct resignation date
              </Button>
            ) : null}
            {/* CONFIDENTIAL exit record: offered once the employee has ever left. */}
            {lifecycle && (lifecycle.is_active === false || hasEmploymentHistory) && canViewExitInterview({ permissions, isAdmin }) ? (
              <Button size="sm" variant="outline" onClick={() => router.push(`/hr/exit/${identity.employee_id}`)}>
                Exit &amp; Rehire
              </Button>
            ) : null}
            {mayCorrectHistorically && lifecycle ? (
              <Button size="sm" colorScheme="orange" variant="outline" onClick={() => setHistoricalOpen(true)}>
                Historical DOJ correction
              </Button>
            ) : null}
          </Stack>
        }
      >
        <Stack spacing={4}>
          {!employee ? (
            <Alert status="info" fontSize="sm">
              <AlertIcon />
              The full employee record could not be loaded, so only the lifecycle, Aadhaar, bank and
              document sections are shown.
            </Alert>
          ) : null}

          {/* ================================= 0. photo and name ==== */}
          <EmployeePhotoHeader
            employee={employee || identity}
            canEdit={canEdit && Boolean(employee)}
            onSave={saveOrdinary}
            saving={saving}
            toast={toast}
          />

          {/* ============================ 1. Aadhaar Verification ==== */}
          {/* "Verify now" needs the WHOLE workflow, not just Edit. It was
              offered on `canEdit` alone, so a store manager was shown a button
              that sent an OTP and then 403'd - the initiate call went to the
              ONBOARDING endpoint, which wants `employee_create` and
              `edit_employee_sensitive`. The existing-employee endpoints want
              `verify_employee_aadhaar` instead, and attaching the result still
              wants `employee_edit`, so all three are asked for here. Whether
              the Aadhaar is PENDING is the section's own rule and is applied
              on top of this; a VERIFIED or unreadable status offers nothing. */}
          <AadhaarSection
            aadhaarOutcome={aadhaarOutcome}
            canVerify={canVerifyExistingAadhaar(actor)}
            onVerify={() => setAadhaarOpen(true)}
            allowManualApproval={mayManuallyApproveAadhaar(actor)}
            onApprove={() => setApproveOpen(true)}
          >
            {/* The Aadhaar copy (compulsory unless verified), in the same card. */}
            <AadhaarCopySection
              employeeId={id}
              canView={mayViewSensitive}
              version={copyVersion}
              aadhaarVerified={
                String((dataOf(aadhaarOutcome) || {}).aadhaar_status || "").toUpperCase() === "VERIFIED"
              }
            />
          </AadhaarSection>

          {/* ================================ 2. Personal Details ==== */}
          <PersonalSection
            employee={employee || {}}
            aadhaar={dataOf(aadhaarOutcome)}
            canEdit={canEdit && Boolean(employee)}
            onSave={saveOrdinary}
            saving={saving}
            toast={toast}
          />

          {/* ============================= 2b. Attendance Required ==== */}
          <AttendanceRequiredSection
            value={employee ? employee.attendance_required !== 0 : true}
            isAdmin={isAdmin}
            onChange={saveAttendanceRequired}
            saving={saving}
          />

          {/* ============================== 2b-ii. Duty Location ===== */}
          {/* Which outlet's staffing this employee is counted into - the one
              on their record, or none of them individually. Its own endpoint
              and its own card for the same reason Attendance Required has
              them: HR may see it and may not change it. */}
          <LocationScopeSection
            value={employee ? employee.works_all_locations === 1 || employee.works_all_locations === true : false}
            outletName={employee ? employee.outlet_name || employee.outlet_nickname || null : null}
            isAdmin={isAdmin}
            onChange={saveLocationScope}
            saving={saving}
          />

          {/* ================================== 2c. Telegram ========= */}
          {/* The SECONDARY action point: the wizard sets a new hire up while
              they are standing there, and this is where the ~200 existing
              employees get theirs. `canManage` mirrors what
              `routes/employee_telegram.js` enforces - the server decides, and
              the branch scope it applies cannot be evaluated here at all. */}
          <TelegramSection
            employeeId={identity.employee_id}
            employeeName={identity.employee_name}
            outletName={telegramOutletName}
            canManage={mayManageTelegram && Boolean(employee)}
          />

          {/* ========================= 3. Education & Experience ==== */}
          <EducationSection
            employee={employee || {}}
            canEdit={canEdit && Boolean(employee)}
            onSave={saveOrdinary}
            saving={saving}
          />

          {/* ============================== 4. Employment Details ==== */}
          <EmploymentSection
            employee={employee || {}}
            lifecycle={lifecycle || {}}
            outlets={outlets}
            departments={departments}
            designations={designations}
            currentShift={currentShift}
            shiftOptions={shiftOptions}
            canEdit={canEdit && Boolean(employee)}
            canAssignShift={mayAssignShift}
            onSave={saveOrdinary}
            onSaveJoiningDate={saveJoiningDate}
            onAssignShift={assignShift}
            attendanceMode={attendanceMode}
            onChangeAttendanceMode={changeAttendanceMode}
            saving={saving}
          />

          {/* ================================= 5. Payment Details ==== */}
          <PaymentDetailsSection
            employee={employee || {}}
            bank={bank}
            bankOutcome={bankOutcome}
            lifecycle={lifecycle || {}}
            permissions={permissions}
            isAdmin={isAdmin}
            canView={mayViewSensitive}
            canEdit={mayEditPayment && Boolean(employee)}
            canEditBank={mayEditPayment}
            onSave={saveSensitive}
            onEditBankDetails={() => setBankEditOpen(true)}
            onBankChanged={load}
            saving={saving}
          />

          {/* =============================== 6. Statutory Details ==== */}
          <StatutorySection
            employee={employee || {}}
            canView={mayViewSensitive}
            canEdit={mayEditStatutory && Boolean(employee)}
            onSave={saveSensitive}
            saving={saving}
          />

          {/* Whether the employee is paid through payroll at all (No =
              Salary Not Applicable). Administrators only, like Attendance
              Required; everybody who may see the profile sees the value. */}
          <PayrollEligibleSection
            value={employee ? employee.payroll_eligible !== 0 : true}
            isAdmin={isAdmin}
            onChange={savePayrollEligible}
            saving={saving}
            loadDetails={loadPayrollEligible}
          />

          {/* ========================================= 7. Payroll ====
              THE OPENING SALARY, AND NOTHING ELSE. This is where an employee's
              FIRST salary is entered during onboarding - the one moment they
              have no salary at all, and the moment the person filling in their
              record knows what they should be on. Every later change is a
              revision made on Payroll > Salary Revision & History; this card
              displays and signposts, and holds no amend, approve or reject.
              Every figure is resolved by the salary API and never recalculated
              here. The id comes from the lifecycle read, which is the one
              record this page is certain of - a missing one means no request
              is made. */}
          <PayrollSection
            employeeId={identity.employee_id}
            canView={mayViewSalary}
            canAdd={mayAddSalary}
            canEdit={mayEditSalary}
            canOverride={mayOverrideSalary}
          />

          {/* ======================================= 8. Documents ==== */}
          <DocumentsSection employeeId={identity.employee_id} canView={mayViewDocuments} />

          {/* ========================= 9. Employee Registration Form ==== */}
          <EmployeeRegistrationFormSection
            employee={employee || {}}
            placement={currentPlacement(employee || {}, lifecycle || {})}
            employeeId={identity.employee_id}
            aadhaarLast4={(dataOf(aadhaarOutcome) || {}).aadhaar_last4 || null}
          />

          {/* -------------------------------------------------- lifecycle
              ONLY WHERE THERE IS A HISTORY TO SHOW. For the great majority of
              employees the timeline was one period, repeating the joining
              date the Employment card already carries - so the screen said
              the same thing twice and implied there was something to compare.
              A second period means a resign and a rejoin, which is exactly
              the service record this panel exists for.

              A MISSING JOINING DATE IS A DATA PROBLEM, NOT A REASON TO SHOW
              THIS. The old card leaned on the timeline to admit an undated
              period; that is a row to fix in the lifecycle review, and
              showing a redundant panel to 600 people is not how to say it. */}
          {canViewLifecycle && hasEmploymentHistory ? (
            <LifecycleTimeline lifecycle={lifecycle} />
          ) : null}

          <Divider />
          <Link href="/hr/employees" passHref>
            <Button size="sm" variant="ghost" alignSelf="flex-start">
              Back to employees
            </Button>
          </Link>
        </Stack>
      </CustomContainer>

      <AadhaarManualApproveModal
        isOpen={approveOpen}
        onClose={() => setApproveOpen(false)}
        employeeId={identity.employee_id}
        employeeName={identity.employee_name}
        canViewCopy={mayViewSensitive}
        onApproved={() => {
          setApproveOpen(false);
          toast({ title: "Aadhaar approved manually", status: "success", duration: 4000 });
          load();
        }}
      />
      <AadhaarVerifyModal
        isOpen={aadhaarOpen}
        onClose={() => setAadhaarOpen(false)}
        employeeName={identity.employee_name}
        // THE EMPLOYEE ALREADY EXISTS, so the modal uses the
        // existing-employee endpoints rather than onboarding's.
        employeeId={identity.employee_id}
        onPending={async ({ copyFile }) => {
          // The QR could not be read: the Aadhaar photo becomes the Aadhaar
          // copy, and the Aadhaar stays Pending until HR approves it.
          setAadhaarOpen(false);
          await saveAadhaarCopy(copyFile);
          toast({
            title: "Aadhaar copy saved - Aadhaar is Pending",
            description: "The QR could not be read. HR can check the original Aadhaar and approve it manually.",
            status: "warning",
            duration: 8000,
            isClosable: true,
          });
        }}
        onVerified={async (decision, outcome, { copyFile } = {}) => {
          setAadhaarOpen(false);
          if (!outcome) return;
          if (outcome.kind !== "create") {
            // The Aadhaar already belongs to somebody. Attaching it here would
            // be refused by the backend anyway; say so plainly instead.
            toast({
              title: outcome.title,
              description: outcome.detail,
              status: "error",
              duration: 9000,
            });
            return;
          }
          try {
            const res = await HrHelper.attachAadhaar(identity.employee_id, decision.verification_id);
            if (failed(res)) {
              toast({
                title: res.msg || "The Aadhaar could not be attached",
                description: res.existing_employee_id
                  ? `It already belongs to employee ${res.existing_employee_id}.`
                  : undefined,
                status: "error",
                duration: 9000,
              });
              return;
            }
            toast({
              title: `Aadhaar attached to employee ${identity.employee_id}`,
              status: "success",
              duration: 4000,
            });
            // The step-1 photo is kept as the Aadhaar copy too.
            await saveAadhaarCopy(copyFile);
            load();
          } catch (err) {
            toast({ title: "Could not reach the server", status: "error", duration: 5000 });
          }
        }}
      />

      <BankDetailsEditor
        isOpen={bankEditOpen}
        onClose={() => setBankEditOpen(false)}
        bank={bank || {}}
        onSave={saveSensitive}
        onSaveAndVerify={saveAndVerifyBank}
        // Both permissions, or the editor saves and stops rather than offering
        // a button that would predictably 403.
        canVerify={canVerifyBank({ permissions, isAdmin }) && mayEditPayment}
        saving={saving}
      />

      {/* Only mounted where the lifecycle record they act on was actually
          read. `canResign` / `canRejoin` are already false without it, so this
          removes a modal that could never open rather than an action. */}
      {lifecycle ? (
        <>
          <ResignModal
            isOpen={resignOpen}
            onClose={() => setResignOpen(false)}
            employee={lifecycle}
            onDone={load}
          />
          {canFixResignDate ? (
            <CorrectResignationDateModal
              isOpen={resignDateOpen}
              onClose={() => setResignDateOpen(false)}
              employee={lifecycle}
              currentDate={latestPeriod.ended_on || ""}
              onDone={load}
            />
          ) : null}
          <RejoinModal
            isOpen={rejoinOpen}
            onClose={() => setRejoinOpen(false)}
            employee={lifecycle}
            lifecycle={lifecycle}
            onDone={load}
          />
          {mayCorrectHistorically ? (
            <HistoricalJoiningDateModal
              isOpen={historicalOpen}
              onClose={() => setHistoricalOpen(false)}
              employee={lifecycle}
              currentJoiningDate={(employee && employee.date_of_joining) || null}
              onDone={load}
            />
          ) : null}
        </>
      ) : null}
    </GlobalWrapper>
  );
}

export default EmployeeProfile;
