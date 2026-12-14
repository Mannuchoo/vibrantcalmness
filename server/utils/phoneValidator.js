import { parsePhoneNumberFromString } from "libphonenumber-js";

export const COUNTRY_CODE_REQUIRED_MESSAGE =
  "Include your country code starting with + (e.g. +254712345678).";

export function validatePhoneNumber(value) {
  if (typeof value !== "string" || value.length === 0) {
    return { isValid: false, error: "Enter a phone number." };
  }

  const phone = value.trim();
  if (!phone.startsWith("+")) {
    return { isValid: false, error: COUNTRY_CODE_REQUIRED_MESSAGE };
  }

  const parsed = parsePhoneNumberFromString(phone);
  if (!parsed || !parsed.isValid()) {
    return {
      isValid: false,
      error: "Enter a valid international phone number with its + country code.",
    };
  }

  return { isValid: true, error: "", normalizedPhone: parsed.number };
}
