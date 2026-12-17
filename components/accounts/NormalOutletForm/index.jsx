import React, { useEffect, useState } from "react";
import CustomContainer from "../../CustomContainer";
import { Alert, AlertIcon } from "@chakra-ui/react";
import { Formik } from "formik";
import AccountForm from "./AccountForm";
import { useRouter } from "next/router";
import { useUser } from "../../../contexts/UserContext";
import toast from "react-hot-toast";
import { EMPTY_ACCOUNT_OBJECT } from "../../../constants/accounts";
import { ACCOUNT_VALIDATION_SCHEMA } from "../../../validations/accounts";
import FilesHelper from "../../../helper/asset";
import {
  checkSheetSaved,
  createAccount,
  getAccountById,
  updateAccount,
} from "../../../helper/accounts";

function NormalOutletForm() {
  const router = useRouter();

  const { storeId } = useUser().userConfig;
  const { mode, id: paramId } = router.query;
  const viewMode = mode === "view";

  const [isSaved, setIsSaved] = useState(false);
  const [initialValues, setInitialValues] = useState({
    date: new Date(),
    no_of_bills: null,
    total_sales: null,
    cash_handover_1: 0,
    cash_handover_2: 0,
    cash_handover_5: 0,
    cash_handover_10: 0,
    cash_handover_20: 0,
    cash_handover_50: 0,
    cash_handover_100: 0,
    cash_handover_200: 0,
    cash_handover_500: 0,
    card_sales: null,
    card_amount: null,
    edc_amount: null,
    upi_amount: null,
    loyalty: null,
    sales_return: null,
    wallet_receipt: "0.00",
    wallet_payment: "0.00",
    accounts: [EMPTY_ACCOUNT_OBJECT],
    cashier_id: null,
  });

  const addAccountHandler = (values) => {
    toast.promise(
      mode === "edit" ? updateAccountHandler(values) : addAccount(values),
      {
        loading: "Adding new Account Record!",
        success: (response) => {
          if (response.code === 200) {
            router.push("/accounts");
            return "Acount Record Added!";
          } else {
            throw err;
          }
        },
        error: (err) => {
          console.log(err);
          return "Error adding Account Record!";
        },
      }
    );
  };

  const addAccount = (values) => {
    return new Promise(async (resolve, reject) => {
      try {
        const sales = [];
        for (const item of values.accounts) {
          const tmpItem = structuredClone(item);
          let receiptPath = null;
          if (tmpItem.receipt) {
            try {
              const res = await FilesHelper.upload(
                tmpItem.receipt,
                tmpItem.receipt.name,
                "receipts"
              );

              if (res.code === 200) {
                receiptPath = res.remoteUrl;
              }
            } catch (err) {
              console.log(err);
            }
          }

          delete tmpItem.receipt;
          sales.push({
            ...tmpItem,
            receipt_path: receiptPath,
          });
        }

        const param = {
          ...values,
          sales,
          date:
            typeof values.date === "string"
              ? values.date
              : values.date.toISOString().slice(0, 19).replace("T", " "),
        };

        delete param.accounts;

        resolve(await createAccount(param));
      } catch (err) {
        reject(err);
      }
    });
  };

  const updateAccountHandler = (values) => {
    return new Promise(async (resolve, reject) => {
      try {
        const sales = [];

        for (const item of values.accounts) {
          const tmpItem = structuredClone(item);
          delete tmpItem.person_name;
          delete tmpItem.is_checked;
          sales.push(tmpItem);
        }

        const param = {
          ...values,
          sales,
          date:
            typeof values.date === "string"
              ? values.date.slice(0, 19).replace("T", " ")
              : values.date.toISOString().slice(0, 19).replace("T", " "),
        };

        delete param.accounts;
        delete param.created_at;
        delete param.cashier_name;
        delete param.store_id;

        resolve(await updateAccount(paramId, param));
      } catch (err) {
        reject(err);
      }
    });
  };

  useEffect(() => {
    async function fetchAccount() {
      if (paramId) {
        const response = await getAccountById(paramId);

        if (response.code === 200) {
          const data = response.data;
          data.accounts = data.sales;
          // A sheet saved before Wallet Transactions existed reads 0.00.
          data.wallet_receipt = data.wallet_receipt ?? "0.00";
          data.wallet_payment = data.wallet_payment ?? "0.00";
          // A sheet without the tender split shows its Card Sales as Card.
          if (data.card_amount === undefined || data.card_amount === null) {
            data.card_amount = data.card_sales ?? 0;
            data.edc_amount = data.edc_amount ?? 0;
            data.upi_amount = data.upi_amount ?? 0;
          }

          setIsSaved(response.is_saved);
          setInitialValues(data);
        }
      }
    }
    fetchAccount();
  }, [paramId]);

  const handleDateChange = async (date) => {
    if (!date) return;

    try {
      const response = await checkSheetSaved({
        date: date.toISOString().split("T")[0],
        store_id: storeId ?? 3,
      });

      if (response.code === 200) {
        setIsSaved(response.is_saved);
      }
    } catch (err) {
      console.error("Error checking sheet status:", err);
    }
  };

  useEffect(() => {
    handleDateChange(initialValues.date);
  }, [initialValues.date]);

  return (
    <CustomContainer title="Add New Account Sheet" filledHeader>
      {(mode === "create" || mode === "edit") && isSaved && (
        <Alert status="warning" mb="22px" borderRadius="10px">
          <AlertIcon />
          Data was already saved for this date
        </Alert>
      )}

      <Formik
        enableReinitialize
        initialValues={initialValues}
        validationSchema={ACCOUNT_VALIDATION_SCHEMA}
        onSubmit={addAccountHandler}
      >
        {(formikProps) => (
          <AccountForm
            formikProps={formikProps}
            isViewMode={viewMode}
            isSaved={isSaved}
            mode={mode}
            onDateChange={handleDateChange}
          />
        )}
      </Formik>
    </CustomContainer>
  );
}

export default NormalOutletForm;
