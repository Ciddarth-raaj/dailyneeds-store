import * as Yup from "yup";
import { isValidWalletAmount } from "../util/accountWallet";

// Optional; blank counts as 0.
const walletAmount = () =>
  Yup.mixed().test(
    "wallet-amount",
    "Enter a non-negative amount (up to 2 decimals)",
    (value) => isValidWalletAmount(value)
  );

export const ACCOUNT_VALIDATION_SCHEMA = Yup.object({
  date: Yup.date().required("Fill Date"),
  cashier_id: Yup.number()
    .typeError("Select a Cashier")
    .required("Select a Cashier"),
  no_of_bills: Yup.number()
    .typeError("Must be a number")
    .required("Fill No of Bills"),
  total_sales: Yup.number()
    .typeError("Must be a number")
    .required("Fill Total Sales"),
  card_amount: Yup.number()
    .typeError("Must be a number")
    .min(0, "Must not be negative")
    .required("Fill Card"),
  edc_amount: Yup.number()
    .typeError("Must be a number")
    .min(0, "Must not be negative")
    .required("Fill EDC"),
  upi_amount: Yup.number()
    .typeError("Must be a number")
    .min(0, "Must not be negative")
    .required("Fill UPI"),
  loyalty: Yup.number().typeError("Must be a number").required("Fill Loyalty"),
  sales_return: Yup.number()
    .typeError("Must be a number")
    .required("Fill Sales Return"),
  wallet_receipt: walletAmount(),
  wallet_payment: walletAmount(),
  accounts: Yup.array(
    Yup.object({
      person_type: Yup.number()
        .typeError("Select a Type")
        .required("Select a Type"),
      payment_type: Yup.number()
        .typeError("Select a Type")
        .required("Select a Type"),
      person_id: Yup.number()
        .typeError("Select a Person")
        .required("Select a Person"),
      description: Yup.string()
        .typeError("Fill the description")
        .required("Fill the description"),
      amount: Yup.number()
        .typeError("Fill the amount")
        .required("Fill the amount"),
    }).required("Fill Accounts")
  ),
});

export const DIGIAL_PAYMENT_VALIDATION_SCHEMA = Yup.object({
  s_no: Yup.string().optional(),
  store_id: Yup.number()
    .typeError("Select a Outlet")
    .required("Select a Outlet"),
  payment_mid: Yup.string().optional(),
  paytm_aggregator_id: Yup.string().optional(),
  payment_tid: Yup.string().optional(),
  bank_mid: Yup.string().optional(),
  bank_tid: Yup.string().optional(),
  key: Yup.string().optional(),
  pluxe_outlet_id: Yup.string().optional(),
});
