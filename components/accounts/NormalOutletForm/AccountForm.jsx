import React, { useEffect, useState } from "react";
import {
  getAmmountDifference,
  getTotalCashHandover,
} from "../../../util/account";
import CustomInput from "../../customInput/customInput";
import { Badge, Button, Flex, IconButton } from "@chakra-ui/react";
import { FieldArray } from "formik";
import {
  EMPTY_ACCOUNT_OBJECT,
  MODIFIED_PEOPLE_TYPES,
} from "../../../constants/accounts";
import currencyFormatter from "../../../util/currencyFormatter";
import { getDifferenceStatus } from "../../../util/accountDifference";
import { getNetWalletMovement } from "../../../util/accountWallet";
import { getCardSales } from "../../../util/accountTender";
import styles from "../../../styles/master.module.css";
import { PAYMENT_TYPES_ACCOUNTS } from "../../../constants/values";
import usePeople from "../../../customHooks/usePeople";
import useEmployeeDirectory from "../../../customHooks/useEmployeeDirectory";
import { CASHIER_DESIGNATION } from "../../../constants/designations";

// Short (positive) is red and Excess (negative) green, as before; a balanced
// sheet is neutral.
const DIFFERENCE_COLORS = { SHORT: "red", EXCESS: "green", BALANCED: "inherit" };

// -₹259.87 / ₹0.00 / ₹1,234.50
const formatSignedRupees = (amount) =>
  `${amount < 0 ? "-" : ""}₹${currencyFormatter(Math.abs(amount))}`;

function AccountForm({ formikProps, isViewMode, isSaved, onDateChange, mode }) {
  const { handleSubmit, resetForm, values, setFieldValue } = formikProps;
  const editable = !isViewMode;

  // custom hooks
  const { peopleList } = usePeople();
  // The directory returns id and name for the caller's own outlet and needs
  // no HR permission. `useEmployees` calls /employee/employees, which B2 gates
  // on `view_employees` - a permission accounts and outlet staff do not hold,
  // which is what left this dropdown empty. The outlet is derived from the
  // session on the server, so nothing is passed from here.
  const { employees: allEmployees } = useEmployeeDirectory();

  const [isDenominationOpen, setIsDenominationOpen] = useState(false);

  // Recomputed on every render from the live form values, so it follows each
  // keystroke, row add/delete and Payment/Receipt change without a save.
  // Card Sales is no longer typed in: it is Card + EDC + UPI from the slip's
  // tender mix, kept in step so the difference and the save use it.
  const cardSales = getCardSales(values);
  const differenceAmount = getAmmountDifference({
    ...values,
    card_sales: cardSales,
  });
  const differenceStatus = getDifferenceStatus(differenceAmount);
  // Wallet amounts are shown on their own; they never enter the difference.
  const netWalletMovement = getNetWalletMovement(values);
  useEffect(() => {
    if (Number(values.card_sales) !== cardSales) {
      setFieldValue("card_sales", cardSales, false);
    }
  }, [cardSales, values.card_sales, setFieldValue]);

  // Already sorted by name in the hook.
  const EMPLOYEES_MENU = allEmployees
    .map((item) => ({
      id: item.employee_id,
      value: item.employee_name,
    }));

  const getPeopleList = (personType) => {
    if (personType === undefined) {
      return [];
    }

    if (personType == 5) {
      return allEmployees.map((item) => ({
        id: item.employee_id,
        value: item.employee_name,
      }));
    }

    return peopleList
      .filter((item) => item.person_type == personType)
      .map((item) => ({ id: item.person_id, value: item.name }));
  };

  return (
    <div className={styles.inputContainer}>
      <div className={styles.leftRightContainer}>
        <div className={styles.leftContainer}>
          <CustomInput
            label="Date *"
            name="date"
            type="text"
            method="datepicker"
            editable={editable}
            disabled={mode === "create" ? false : isSaved}
            onChange={(date) => {
              setFieldValue("date", date);
              onDateChange?.(date);
            }}
          />
          <CustomInput
            label="Cashier *"
            name={`cashier_id`}
            type="number"
            values={EMPLOYEES_MENU}
            method="switch"
            editable={editable}
            disabled={isSaved}
          />
          <CustomInput
            label="No of Bills *"
            name="no_of_bills"
            type="number"
            editable={editable}
            disabled={isSaved}
          />
          <CustomInput
            label="Total Sales *"
            name="total_sales"
            type="number"
            editable={editable}
            disabled={isSaved}
          />
          <CustomInput
            label="Sales Return *"
            name="sales_return"
            type="number"
            editable={editable}
            disabled={isSaved}
          />
          <CustomInput
            label="Card *"
            name="card_amount"
            type="number"
            editable={editable}
            disabled={isSaved}
          />
          <CustomInput
            label="EDC *"
            name="edc_amount"
            type="number"
            editable={editable}
            disabled={isSaved}
          />
          <CustomInput
            label="Loyalty *"
            name="loyalty"
            type="number"
            editable={editable}
            disabled={isSaved}
          />
          <CustomInput
            label="UPI *"
            name="upi_amount"
            type="number"
            editable={editable}
            disabled={isSaved}
          />
          <CustomInput
            label="Card Sales (Card + EDC + UPI)"
            name="card_sales"
            type="number"
            editable={false}
          />
        </div>

        <div>
          <label className={styles.label}>Cash Handover</label>
          <div className={styles.cashHandoverContainer}>
            <Flex justifyContent="center">
              <Button
                variant="ghost"
                colorScheme="purple"
                size="sm"
                onClick={() => setIsDenominationOpen(!isDenominationOpen)}
              >
                {isDenominationOpen ? "Close" : "Expand"}
              </Button>
            </Flex>

            {isDenominationOpen && (
              <>
                <CustomInput
                  label="₹500"
                  name="cash_handover_500"
                  type="number"
                  position="left"
                  labelWidth="50px"
                  editable={editable}
                  disabled={isSaved}
                />
                <CustomInput
                  label="₹200"
                  name="cash_handover_200"
                  type="number"
                  position="left"
                  labelWidth="50px"
                  editable={editable}
                  disabled={isSaved}
                />
                <CustomInput
                  label="₹100"
                  name="cash_handover_100"
                  type="number"
                  position="left"
                  labelWidth="50px"
                  editable={editable}
                  disabled={isSaved}
                />
                <CustomInput
                  label="₹50"
                  name="cash_handover_50"
                  type="number"
                  position="left"
                  labelWidth="50px"
                  editable={editable}
                  disabled={isSaved}
                />
                <CustomInput
                  label="₹20"
                  name="cash_handover_20"
                  type="number"
                  position="left"
                  labelWidth="50px"
                  editable={editable}
                  disabled={isSaved}
                />
                <CustomInput
                  label="₹10"
                  name="cash_handover_10"
                  type="number"
                  position="left"
                  labelWidth="50px"
                  editable={editable}
                  disabled={isSaved}
                />
                <CustomInput
                  label="₹5"
                  name="cash_handover_5"
                  type="number"
                  position="left"
                  labelWidth="50px"
                  editable={editable}
                  disabled={isSaved}
                />
                <CustomInput
                  label="₹2"
                  name="cash_handover_2"
                  type="number"
                  position="left"
                  labelWidth="50px"
                  editable={editable}
                  disabled={isSaved}
                />
                <CustomInput
                  label="₹1"
                  name="cash_handover_1"
                  type="number"
                  position="left"
                  labelWidth="50px"
                  editable={editable}
                  disabled={isSaved}
                />
              </>
            )}

            <Badge className={styles.badgeStyle}>{`Total ${getTotalCashHandover(
              values
            )}`}</Badge>
          </div>

          <label className={styles.label} style={{ marginTop: "22px" }}>
            Wallet Transactions
          </label>
          <div className={styles.cashHandoverContainer}>
            <CustomInput
              label="Wallet Receipt (₹)"
              name="wallet_receipt"
              type="number"
              editable={editable}
              disabled={isSaved}
            />
            <CustomInput
              label="Wallet Payment (₹)"
              name="wallet_payment"
              type="number"
              editable={editable}
              disabled={isSaved}
            />
            <Badge className={styles.badgeStyle}>
              Net Wallet Movement
              <p>{formatSignedRupees(netWalletMovement)}</p>
            </Badge>
          </div>
        </div>
      </div>

      <div className="line" />

      <FieldArray
        name="accounts"
        render={(arrayHelpers) => (
          <div>
            {values.accounts?.map((account, index) => (
              <div key={index} className={styles.inputSubContainer}>
                <CustomInput
                  label="Type *"
                  name={`accounts.${index}.person_type`}
                  type="number"
                  values={MODIFIED_PEOPLE_TYPES}
                  method="switch"
                  editable={editable}
                  disabled={isSaved}
                />
                <CustomInput
                  label="Payment Type *"
                  name={`accounts.${index}.payment_type`}
                  type="number"
                  values={PAYMENT_TYPES_ACCOUNTS}
                  method="switch"
                  editable={editable}
                  disabled={isSaved}
                />
                <CustomInput
                  label="Name *"
                  name={`accounts.${index}.person_id`}
                  type="number"
                  values={getPeopleList(account.person_type)}
                  method="switch"
                  editable={editable}
                  disabled={isSaved}
                />
                <CustomInput
                  label="Narration *"
                  name={`accounts.${index}.description`}
                  type="text"
                  editable={editable}
                  disabled={isSaved}
                />
                <CustomInput
                  label="Amount *"
                  name={`accounts.${index}.amount`}
                  type="number"
                  editable={editable}
                  disabled={isSaved}
                />

                <CustomInput
                  label="Receipt"
                  name={`accounts.${index}.receipt`}
                  method="file"
                  editable={editable}
                  disabled={isSaved}
                />

                {editable && (
                  <IconButton
                    mb="24px"
                    variant="outline"
                    colorScheme="red"
                    onClick={() => arrayHelpers.remove(index)}
                    disabled={isSaved}
                  >
                    <i className="fa fa-trash" aria-hidden="true" />
                  </IconButton>
                )}
              </div>
            ))}

            {editable && (
              <Button
                onClick={() => arrayHelpers.push(EMPTY_ACCOUNT_OBJECT)}
                variant="ghost"
                colorScheme="purple"
                disabled={isSaved}
              >
                Add Row
              </Button>
            )}
          </div>
        )}
      />

      <div className={styles.buttonContainer}>
        <Badge className={styles.badgeStyle} style={{ marginTop: 0 }}>
          Total Difference
          <p style={{ color: DIFFERENCE_COLORS[differenceStatus] }}>
            {formatSignedRupees(differenceAmount)}
            {differenceStatus !== "BALANCED" &&
              ` (${differenceStatus === "SHORT" ? "Short" : "Excess"})`}
          </p>
        </Badge>

        {editable && (
          <>
            <Button
              variant="outline"
              colorScheme="red"
              onClick={() => resetForm()}
              disabled={isSaved}
            >
              Reset
            </Button>

            <Button
              colorScheme="purple"
              onClick={() => {
                handleSubmit();
              }}
              disabled={isSaved}
            >
              {mode === "create" ? "Create" : "Update"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export default AccountForm;
