import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, AlertIcon, Button, Checkbox, Stack, Text } from "@chakra-ui/react";
import toast from "react-hot-toast";

import AgGrid from "../../../components/AgGrid";
import { MIN_PASSWORD_LENGTH, PasswordField } from "../../../components/ChangePassword";
import CustomContainer from "../../../components/CustomContainer";
import CustomModal from "../../../components/CustomModal";
import GlobalWrapper from "../../../components/globalWrapper/globalWrapper";
import usePermissions from "../../../customHooks/usePermissions";
import UserHelper from "../../../helper/user";

const PERMISSION_KEY = ["manage_user_accounts"];

const EMPTY = { next: "", confirm: "", mustChange: true };

/**
 * HR → Employee Master → Login Passwords: an administrator sets an employee's password.
 *
 * The server decides who may be changed and whether the password is good
 * enough; its wording is shown as it comes.
 */
function LoginPasswords() {
  const canManage = usePermissions(PERMISSION_KEY);

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    UserHelper.getAccounts()
      .then(setRows)
      .catch((err) => toast.error(err?.message || "Could not load logins"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (canManage) load();
  }, [canManage, load]);

  // Closing also drops the typed password from state.
  const close = () => {
    setEditing(null);
    setForm(EMPTY);
    setError(null);
  };

  const set = (field) => (value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setError(null);
  };

  const save = async () => {
    if (!editing || saving) return;
    if (form.next.length < MIN_PASSWORD_LENGTH) {
      setError({ field: "next", message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
      return;
    }
    if (form.confirm !== form.next) {
      setError({ field: "confirm", message: "The two passwords do not match" });
      return;
    }

    setSaving(true);
    try {
      await UserHelper.setPasswordFor(editing.user_id, form.next, form.mustChange);
      toast.success(`Password changed for ${editing.employee_name || editing.username}`);
      close();
      load();
    } catch (err) {
      setError({ field: "next", message: err?.message || "Could not change password" });
    } finally {
      setSaving(false);
    }
  };

  const errorFor = (field) => (error?.field === field ? error.message : null);

  const colDefs = useMemo(
    () => [
      {
        field: "employee_name",
        headerName: "Employee",
        flex: 2,
        valueGetter: (params) => params.data?.employee_name || params.data?.username || "-",
      },
      { field: "username", headerName: "Username", flex: 1 },
      {
        field: "store_name",
        headerName: "Branch",
        flex: 1.5,
        valueGetter: (params) => params.data?.store_name || "-",
      },
      {
        field: "designation_name",
        headerName: "Designation",
        flex: 1.5,
        valueGetter: (params) => params.data?.designation_name || "-",
      },
      {
        field: "must_change_password",
        headerName: "Status",
        type: "badge-column",
        valueGetter: (params) =>
          Number(params.data?.must_change_password) === 1
            ? { label: "Must change at sign-in", colorScheme: "orange" }
            : { label: "OK", colorScheme: "green" },
      },
      {
        field: "actions",
        type: "action-icons",
        headerName: "Actions",
        valueGetter: (params) => [
          {
            label: "Change password",
            icon: "fa-solid fa-key",
            onClick: () => setEditing(params.data),
          },
        ],
      },
    ],
    []
  );

  return (
    <GlobalWrapper title="Login Passwords" permissionKey={PERMISSION_KEY}>
      <CustomContainer
        title="Login Passwords"
        filledHeader
        rightSection={
          <Button size="sm" colorScheme="purple" onClick={load}>
            Refresh
          </Button>
        }
      >
        <Text marginBottom="12px" fontSize="13px" color="gray.600">
          Set a new password for an employee who cannot sign in. Existing passwords cannot be viewed.
        </Text>

        {loading ? (
          <Text>Loading...</Text>
        ) : (
          <AgGrid
            rowData={rows}
            columnDefs={colDefs}
            tableKey="login-passwords"
            gridOptions={{
              getRowId: (params) => String(params.data?.user_id ?? ""),
            }}
          />
        )}
      </CustomContainer>

      <CustomModal
        isOpen={editing !== null}
        onClose={saving ? () => {} : close}
        title={`Change password: ${editing?.employee_name || editing?.username || ""}`}
        size="md"
        footer={
          <>
            <Button variant="ghost" mr="10px" onClick={close} isDisabled={saving}>
              Cancel
            </Button>
            <Button colorScheme="purple" onClick={save} isLoading={saving}>
              Change Password
            </Button>
          </>
        }
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <Stack spacing="16px">
            <Text fontSize="13px" color="gray.600">
              Username: <b>{editing?.username}</b>. At least {MIN_PASSWORD_LENGTH} characters, and not their
              username, employee code or mobile number.
            </Text>
            <PasswordField
              label="New password"
              value={form.next}
              onChange={set("next")}
              error={errorFor("next")}
              autoFocus
            />
            <PasswordField
              label="Confirm new password"
              value={form.confirm}
              onChange={set("confirm")}
              error={errorFor("confirm")}
            />
            <Checkbox
              colorScheme="purple"
              isChecked={form.mustChange}
              onChange={(event) => set("mustChange")(event.target.checked)}
            >
              <Text fontSize="14px">Ask them to choose their own password at next sign-in</Text>
            </Checkbox>
            <Alert status="info" borderRadius="md" fontSize="13px">
              <AlertIcon />
              The old password stops working immediately. Tell the employee the new one yourself; it is not sent to
              them.
            </Alert>
            {/* Lets Enter submit the form without a visible second button. */}
            <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
          </Stack>
        </form>
      </CustomModal>
    </GlobalWrapper>
  );
}

export default LoginPasswords;
